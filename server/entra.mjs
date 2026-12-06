/**
 * دخول موظفي جمعية الزاد عبر مايكروسوفت إنترَا (OIDC، رمز التفويض، PKCE، عميل سرّي).
 * مستأجر واحد: التوقيع من JWKS المستأجر، وiss وaud وtid وnonce وexp.
 * المطابقة الأولى باسم المستخدم الأساسي فقط، ثم يُثبَّت oid مع مُصدِر المستأجر.
 * أي حساب موثّق في المستأجر يدخل بدور موظف ونطاق القسم المحفوظ مع المحاولة.
 * صف art_staff إن وُجد (دور أو إدارات مقفلة) يتقدم على الاختيار. الربط يبقى oid مع المستأجر.
 * التعقيد: البدء والجلسة O(1) زمنًا ومساحة. التحقق O(k) لمفاتيح JWKS (k ثابت صغير) مع RSA بحجم ثابت.
 * الاعتماديات: node:crypto ووحدات موحّد العامة (الختم والبصمة) دون تغيير مسار موحّد.
 */
import { createPublicKey, verify } from 'node:crypto';
import { MSA_TENANT } from './config.mjs';
import {
  ATTEMPT_TTL_MS, codeChallengeS256, issueLoginForm, normalizeEmail, oidcHalfHash, pinnedFetch,
  randomToken, safeEqual, sealString, sha256Hex, unsealString, validateStartOrigin
} from './muwahid.mjs';
import { isSessionScope, resolveChoice, staffMatchesChoice } from './departments.mjs';

export { issueLoginForm };

const TOKEN_RE = /^[A-Za-z0-9_-]{43,128}$/;
const KID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIVATE_JWK_FIELDS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'];
const SCOPE = 'openid profile';
const SKEW_SEC = 120;
const MAX_LIFE_SEC = 7200;

export class EntraError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const bad = (code) => { throw new EntraError(code); };

export function buildAuthorizeUrl(config, { state, nonce, challenge }) {
  const u = new URL(config.authorizationEndpoint);
  u.searchParams.set('client_id', config.clientId);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', config.redirectUri);
  u.searchParams.set('response_mode', 'query');
  u.searchParams.set('scope', SCOPE);
  u.searchParams.set('state', state);
  u.searchParams.set('nonce', nonce);
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('prompt', 'select_account');
  return u.toString();
}

export function endSessionUrl(config) {
  const u = new URL(config.endSessionEndpoint);
  u.searchParams.set('post_logout_redirect_uri', config.appOrigin + '/');
  return u.toString();
}

export function parseEntraCallbackQuery(search) {
  const raw = String(search || '').replace(/^\?/, '');
  if (!raw) return { ok: false };
  const map = new Map();
  for (const pair of raw.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    let k, v;
    try {
      k = decodeURIComponent((eq < 0 ? pair : pair.slice(0, eq)).replace(/\+/g, ' '));
      v = decodeURIComponent((eq < 0 ? '' : pair.slice(eq + 1)).replace(/\+/g, ' '));
    } catch { return { ok: false }; }
    if (map.has(k)) return { ok: false };
    map.set(k, v);
  }
  const hasError = map.has('error'), hasCode = map.has('code');
  if (hasError === hasCode) return { ok: false };
  const allowed = hasError
    ? ['error', 'error_description', 'error_uri', 'state', 'iss', 'session_state']
    : ['code', 'state', 'iss', 'session_state', 'client_info'];
  for (const k of map.keys()) if (!allowed.includes(k)) return { ok: false };
  const state = map.get('state') || '';
  if (!TOKEN_RE.test(state)) return { ok: false };
  if (map.has('session_state') && !/^[A-Za-z0-9._~-]{1,256}$/.test(map.get('session_state'))) return { ok: false };
  if (map.has('client_info')) {
    const c = map.get('client_info');
    if (!c || c.length > 4096 || /[^\x21-\x7E]/.test(c)) return { ok: false };
  }
  const iss = map.has('iss') ? map.get('iss') : null;
  if (iss != null && (!iss || iss.length > 300 || /[\s#?]/.test(iss))) return { ok: false };
  if (hasError) return { ok: true, error: true, state, iss, code: null };
  const code = map.get('code') || '';
  if (!/^[\x21-\x7E]{1,2048}$/.test(code)) return { ok: false };
  return { ok: true, error: false, state, iss, code };
}

export function parseTokenResponse(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('TOKEN_RESPONSE');
  const { access_token, token_type, expires_in, id_token } = body;
  if (typeof access_token !== 'string' || access_token.length < 20 || access_token.length > 32768) bad('TOKEN_RESPONSE');
  if (typeof token_type !== 'string' || token_type.toLowerCase() !== 'bearer') bad('TOKEN_RESPONSE');
  if (!Number.isInteger(expires_in) || expires_in < 1 || expires_in > 86400) bad('TOKEN_RESPONSE');
  if (typeof id_token !== 'string' || id_token.length < 20 || id_token.length > 32768) bad('TOKEN_RESPONSE');
  return { accessToken: access_token, expiresIn: expires_in, idToken: id_token };
}

export function assertEntraJwks(body) {
  const keys = body && typeof body === 'object' && !Array.isArray(body) ? body.keys : null;
  if (!Array.isArray(keys) || keys.length < 1 || keys.length > 12) bad('JWKS');
  const pub = [];
  for (const k of keys) {
    if (!k || typeof k !== 'object' || Array.isArray(k)) bad('JWKS');
    for (const f of PRIVATE_JWK_FIELDS) if (f in k) bad('JWKS');
    if (k.kty !== 'RSA') bad('JWKS');
    if (k.use !== undefined && k.use !== 'sig') continue;
    if (k.alg !== undefined && k.alg !== 'RS256') bad('JWKS');
    if (typeof k.kid !== 'string' || !KID_RE.test(k.kid) || typeof k.n !== 'string' || typeof k.e !== 'string') bad('JWKS');
    if (k.n.length < 32 || k.n.length > 2000) bad('JWKS');
    pub.push({ kty: 'RSA', kid: k.kid, n: k.n, e: k.e });
  }
  if (!pub.length) bad('JWKS');
  return pub;
}

function decodePart(part) {
  try { return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); } catch { bad('BAD_TOKEN'); }
}

/** اسم المستخدم الأساسي فقط. ادعاء email متغيّر ولا يُستخدم في المطابقة. التعقيد O(1). */
export function identityEmail(payload) {
  if (!payload || typeof payload.preferred_username !== 'string') return null;
  return normalizeEmail(payload.preferred_username);
}

function stableUpn(payload) {
  if (!payload || typeof payload.preferred_username !== 'string') return null;
  const t = payload.preferred_username.trim().toLowerCase();
  if (!t || t.length > 320 || /[\s<>"'\\]/.test(t)) return null;
  return t;
}

function displayName(payload, upn) {
  if (!payload || typeof payload.name !== 'string') return upn;
  const t = payload.name.replace(/[\u0000-\u001f]/g, '').trim();
  if (!t || t.length > 80) return upn;
  return t;
}

export function verifyIdToken({ idToken, keys, config, nonceHash, accessToken, code, nowSec }) {
  const now = nowSec ?? Math.floor(Date.now() / 1000);
  const parts = String(idToken).split('.');
  if (parts.length !== 3) bad('BAD_TOKEN');
  const header = decodePart(parts[0]);
  if (!header || typeof header !== 'object' || Array.isArray(header)) bad('BAD_HEADER');
  if (header.crit !== undefined) bad('BAD_HEADER');
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !KID_RE.test(header.kid)) bad('BAD_HEADER');
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) bad('BAD_SIGNATURE');
  let ok = false;
  try {
    ok = verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]),
      createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  } catch { ok = false; }
  if (!ok) bad('BAD_SIGNATURE');
  const p = decodePart(parts[1]);
  if (!p || typeof p !== 'object' || Array.isArray(p)) bad('BAD_TOKEN');
  if (typeof p.iss !== 'string' || p.iss.toLowerCase() !== config.issuer) bad('BAD_ISS');
  if (typeof p.aud === 'string') {
    if (p.aud.toLowerCase() !== config.clientId) bad('BAD_AUD');
  } else if (Array.isArray(p.aud) && p.aud.length > 0 && p.aud.every((a) => typeof a === 'string')) {
    if (!p.aud.map((a) => a.toLowerCase()).includes(config.clientId)) bad('BAD_AUD');
    if (typeof p.azp !== 'string' || p.azp.toLowerCase() !== config.clientId) bad('BAD_AZP');
  } else bad('BAD_AUD');
  if (p.ver !== '2.0') bad('BAD_VER');
  const tid = typeof p.tid === 'string' ? p.tid.toLowerCase() : '';
  if (!UUID_RE.test(tid) || tid === MSA_TENANT || tid !== config.tenantId) bad('BAD_TID');
  if (p.idp !== undefined) {
    if (typeof p.idp !== 'string') bad('BAD_IDP');
    const idp = p.idp.toLowerCase();
    const allowed = new Set([config.issuer, `https://sts.windows.net/${config.tenantId}/`]);
    if (idp === 'live.com' || idp.includes('live.com') || !allowed.has(idp)) bad('BAD_IDP');
  }
  if (p.acct === 1 || p.acct === '1') bad('BAD_ACCT');
  if (typeof p.preferred_username === 'string' && /#ext#/i.test(p.preferred_username)) bad('BAD_IDP');
  if (!Number.isInteger(p.iat) || !Number.isInteger(p.exp)) bad('expired');
  if (p.exp <= p.iat || p.exp - p.iat > MAX_LIFE_SEC) bad('expired');
  if (p.iat > now + SKEW_SEC) bad('iat_in_future');
  if (now >= p.exp + SKEW_SEC) bad('expired');
  if (now - p.iat > MAX_LIFE_SEC + SKEW_SEC) bad('expired');
  if (p.nbf !== undefined && (!Number.isInteger(p.nbf) || p.nbf > now + SKEW_SEC)) bad('nbf_in_future');
  if (typeof p.nonce !== 'string' || !p.nonce || typeof nonceHash !== 'string' || !safeEqual(sha256Hex(p.nonce), nonceHash)) bad('BAD_NONCE');
  const oid = typeof p.oid === 'string' ? p.oid.toLowerCase() : '';
  if (!UUID_RE.test(oid)) bad('BAD_SUB');
  if (p.at_hash !== undefined && accessToken && p.at_hash !== oidcHalfHash(accessToken)) bad('BAD_AT_HASH');
  if (p.c_hash !== undefined && code && p.c_hash !== oidcHalfHash(code)) bad('BAD_C_HASH');
  const upn = stableUpn(p);
  return { iss: config.issuer, sub: oid, email: identityEmail(p), upn, name: displayName(p, upn), exp: p.exp };
}

export async function beginAuthorization(deps, { origin, secFetchSite, csrfCookie, csrfForm, department, section }) {
  const reason = validateStartOrigin(origin, deps.config.appOrigin, secFetchSite);
  if (reason) return { outcome: 'deny', reason };
  const scopeId = resolveChoice(department, section);
  if (!scopeId) return { outcome: 'deny', reason: 'bad_department' };
  if (!csrfCookie || !csrfForm) return { outcome: 'deny', reason: 'csrf_missing' };
  if (!safeEqual(csrfCookie, csrfForm)) return { outcome: 'deny', reason: 'csrf_mismatch' };
  if (!TOKEN_RE.test(csrfCookie)) return { outcome: 'deny', reason: 'csrf_format' };
  if (!(await deps.store.claimCsrf(sha256Hex(csrfCookie), deps.nowMs))) return { outcome: 'deny', reason: 'csrf_used' };
  const state = randomToken(), nonce = randomToken(), verifier = randomToken();
  await deps.store.insertAttempt({
    stateHash: sha256Hex(state), nonceHash: sha256Hex(nonce),
    verifierSeal: sealString(deps.config.sealSecret, verifier), expiresAt: deps.nowMs + ATTEMPT_TTL_MS,
    scopeId
  });
  return {
    outcome: 'redirect',
    location: buildAuthorizeUrl(deps.config, { state, nonce, challenge: codeChallengeS256(verifier) }),
    state,
    maxAgeSec: Math.floor(ATTEMPT_TTL_MS / 1000)
  };
}

export async function completeCallback(deps, search) {
  const deny = { outcome: 'deny', location: '/auth/start?e=1' };
  const pending = { outcome: 'pending', location: '/auth/pending' };
  const wrongDept = { outcome: 'wrong_department', location: '/auth/start?e=dept' };
  const q = parseEntraCallbackQuery(search);
  if (!q.ok) return deny;
  if (typeof deps.stateCookie !== 'string' || !safeEqual(deps.stateCookie, q.state)) return deny;
  let claimed = null;
  try { claimed = await deps.store.claimAttempt(sha256Hex(q.state), deps.nowMs); } catch { return deny; }
  if (!claimed) return deny;
  if (q.iss && q.iss.toLowerCase() !== deps.config.issuer) return deny;
  if (q.error || !q.code) return deny;
  try {
    const verifier = unsealString(deps.config.sealSecret, claimed.verifierSeal);
    if (!verifier) return deny;
    const nowSec = Math.floor(deps.nowMs / 1000);
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: deps.config.clientId,
      client_secret: deps.config.clientSecret,
      redirect_uri: deps.config.redirectUri,
      code: q.code,
      code_verifier: verifier,
      scope: SCOPE
    });
    const tr = await pinnedFetch(deps.fetchImpl, deps.config.tokenEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(), timeoutMs: 5000, maxBytes: 65536
    });
    if (tr.status !== 200) return deny;
    const token = parseTokenResponse(JSON.parse(tr.body));
    const jr = await pinnedFetch(deps.fetchImpl, deps.config.jwksUri, {
      method: 'GET', headers: { Accept: 'application/json' }, timeoutMs: 5000, maxBytes: 131072
    });
    if (jr.status !== 200) return deny;
    const identity = verifyIdToken({
      idToken: token.idToken, keys: assertEntraJwks(JSON.parse(jr.body)), config: deps.config,
      nonceHash: claimed.nonceHash, accessToken: token.accessToken, code: q.code, nowSec
    });
    const remain = identity.exp - nowSec;
    const ttl = Math.min(remain, token.expiresIn);
    if (!Number.isFinite(ttl) || ttl < 60) return deny;

    if (!isSessionScope(claimed.scopeId)) return deny;
    const sessionToken = randomToken();
    const expiresAt = deps.nowMs + ttl * 1000;
    const seal = sealString(deps.config.sealSecret, token.accessToken);
    const tokenHash = sha256Hex(sessionToken);
    // الربط السابق بـ oid ومُصدِر المستأجر، ثم صف الدليل. الدخول لصف الدليل مسموح فقط إذا طابق القسم
    // المختار قسمه (المدير ودور media من أي قسم). من بلا صف يأخذ جلسة عامة ويُرفع له طلب انضمام.
    const link = await deps.store.findLink(identity.iss, identity.sub);
    let staffId = link ? link.staffId : null;
    if (!staffId && identity.email) {
      const m = await deps.store.matchStaffByEmail(identity.email);
      if (m.kind === 'inactive' || m.kind === 'ambiguous') return deny;
      if (m.kind === 'active') staffId = m.staffId;
    }
    if (staffId) {
      const row = await deps.store.findStaff(staffId);
      if (!row || !row.isActive) return deny;
      if (!staffMatchesChoice(row, claimed.scopeId)) return wrongDept;
      const res = await deps.store.linkAndCreateSession({
        issuer: identity.iss, subject: identity.sub, staffId, tokenHash,
        accessSeal: seal, accessExpiresAt: expiresAt, expiresAt
      });
      if (res !== 'ok') {
        if (res === 'staff_inactive') return deny;
        await deps.store.insertPending(identity.iss, identity.sub, identity.upn);
        return pending;
      }
    } else {
      // بلا صف: جلسة الأدوات العامة فقط (بلا قسم)، وطلب انضمام بالقسم الذي اختاره ليعتمده المدير.
      if (!identity.upn) return deny;
      await deps.store.insertRequest({
        issuer: identity.iss, subject: identity.sub, email: identity.upn,
        name: identity.name || identity.upn, scopeId: claimed.scopeId
      });
      await deps.store.createScopedSession({
        issuer: identity.iss, subject: identity.sub, scopeId: 'general',
        guestEmail: identity.upn, guestName: identity.name || identity.upn,
        tokenHash, accessSeal: seal, accessExpiresAt: expiresAt, expiresAt
      });
    }
    return { outcome: 'session', sessionToken, maxAgeSec: ttl, location: '/' };
  } catch (e) {
    if (deps.log && e instanceof EntraError) deps.log.warn('entra_callback_rejected', { reason: e.code });
    return deny;
  }
}

/** كل طلب: صفّ الجلسة (الإلغاء والانتهاء) وحالة الموظف من القاعدة. لا استدعاء شبكي لإنترَا في المسار الساخن. */
export async function authorizeLiveSession(deps, rawCookie) {
  if (!TOKEN_RE.test(rawCookie || '')) return null;
  try {
    const row = await deps.store.findSession(sha256Hex(rawCookie), deps.nowMs);
    if (!row || row.issuer !== deps.config.issuer) return null;
    if (row.accessExpiresAt <= deps.nowMs) return null;
    if (row.staffId) {
      const staff = await deps.store.findStaff(row.staffId);
      if (!staff || !staff.isActive) return null;
      return staff;
    }
    if (typeof row.guestEmail !== 'string' || !row.guestEmail) return null;
    if (row.scopeId !== 'general' && !isSessionScope(row.scopeId)) return null;
    // القسم المختار لا يمنح صلاحية. بلا صف في الدليل تبقى الأقسام فارغة ويرى الأدوات العامة فقط.
    return { id: null, email: row.guestEmail, name: row.guestName || row.guestEmail, role: 'staff', departments: [], isActive: true };
  } catch { return null; }
}
