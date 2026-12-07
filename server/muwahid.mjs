/**
 * دخول الموظفين عبر موحّد (OIDC + PKCE + private_key_jwt) — نفس عقد منصة اتصال.
 * - لا client_secret، والمفتاح الخاص من البيئة فقط.
 * - المحاولة تُستهلك مرة واحدة، والرمز يُتحقق منه (التوقيع، iss، aud، azp، nonce، الأزمنة)، ثم فحص السماح.
 * - لا يُنشأ حساب أبدًا. البريد يُستخدم لربط موظف موجود ونشط فقط (سياسة الثقة بالبريد أدناه)، وإلا طلب وصول معلّق بلا جلسة.
 * - موحّد لا يرسل email_verified. الثقة بالبريد مفتاحها MUWAHID_TRUST_EMAIL (يُطفأ بـ false).
 * الاعتماديات: node:crypto فقط.
 */
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, randomBytes, sign, timingSafeEqual, verify } from 'node:crypto';
import { MUWAHID_ISSUER } from './config.mjs';

export const START_PATH = '/auth/muwahid/start';
export const PENDING_PATH = '/auth/muwahid/pending';
export const ATTEMPT_TTL_MS = 300_000;
export const CSRF_TTL_MS = 300_000;
export const ASSERTION_TTL_SEC = 60;
export const ID_TOKEN_MAX_AGE_SEC = 300;
export const ID_TOKEN_CLOCK_SKEW_SEC = 120;
export const ACCESS_TOKEN_MAX_TTL_SEC = 1800;
export const CLIENT_ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';
export const TOKEN_SCOPE = 'muwahid:app_access';
const TOKEN_RE = /^[A-Za-z0-9_-]{43,128}$/;
const KID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const ID_TOKEN_CLAIMS = new Set(['iss', 'sub', 'aud', 'exp', 'iat', 'nbf', 'jti', 'nonce', 'azp', 'auth_time', 'at_hash', 'c_hash', 'sid', 'acr', 'amr', 'email', 'email_verified', 'name', 'identity_kind', 'email_source', 'email_synthetic', 'muwahid_login_alias']);
const ADMISSION_KEYS = ['active', 'app_allowed', 'app_id', 'aud', 'client_id', 'iss', 'schema_version', 'session_active', 'sub'];
const PRIVATE_JWK_FIELDS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'];

export class MuwahidError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const bad = (code) => { throw new MuwahidError(code); };

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256Hex = (v) => createHash('sha256').update(v).digest('hex');
export const codeChallengeS256 = (v) => createHash('sha256').update(v).digest().toString('base64url');
export const oidcHalfHash = (v) => { const d = createHash('sha256').update(v).digest(); return d.subarray(0, d.length / 2).toString('base64url'); };
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function sealString(secret, plaintext) {
  const key = createHash('sha256').update(secret).digest();
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plaintext, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function unsealString(secret, sealed) {
  try {
    const buf = Buffer.from(sealed, 'base64url');
    if (buf.length < 29) return null;
    const key = createHash('sha256').update(secret).digest();
    const d = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}

const b64json = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function signClientAssertion(config, audience, nowSec, jti) {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(jti)) bad('ASSERTION');
  const header = { alg: 'RS256', kid: config.kid, typ: 'JWT' };
  const payload = { iss: config.clientId, sub: config.clientId, aud: audience, iat: nowSec, exp: nowSec + ASSERTION_TTL_SEC, jti };
  const input = b64json(header) + '.' + b64json(payload);
  const sig = sign('RSA-SHA256', Buffer.from(input), createPrivateKey(config.privateKeyPem));
  return input + '.' + sig.toString('base64url');
}

export function buildAuthorizeUrl(config, { state, nonce, challenge }) {
  const u = new URL(config.authorizationEndpoint);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('response_mode', 'query');
  u.searchParams.set('client_id', config.clientId);
  u.searchParams.set('redirect_uri', config.redirectUri);
  u.searchParams.set('resource', config.resource);
  u.searchParams.set('scope', config.requestEmailScope === false ? 'openid muwahid:app_access' : 'openid email muwahid:app_access');
  u.searchParams.set('state', state);
  u.searchParams.set('nonce', nonce);
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  return u.toString();
}

export function parseCallbackQuery(search) {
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
  /* موحّد الحي يعيد scope على رابط الرجوع: يُقبل ويُتجاهل بقيمته، ولا يوسّع نطاق الرمز. */
  const allowed = hasError ? ['error', 'error_description', 'state', 'iss', 'scope'] : ['code', 'state', 'iss', 'scope'];
  for (const k of map.keys()) if (!allowed.includes(k)) return { ok: false };
  const state = map.get('state') || '';
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(state)) return { ok: false };
  const iss = map.has('iss') ? map.get('iss') : null;
  if (iss != null && (!iss || iss.length > 200 || /[\s#?]/.test(iss))) return { ok: false };
  if (hasError) return { ok: true, error: true, state, iss, code: null };
  const code = map.get('code') || '';
  if (!/^[\x21-\x7E]{1,2048}$/.test(code)) return { ok: false };
  return { ok: true, error: false, state, iss, code };
}

const EXTRA_TOKEN_SCOPES = new Set(['openid', 'profile', 'email']);
/** نطاق استجابة الرمز مجموعة متسامحة: يجب أن يحوي muwahid:app_access، وما سواه لا يتجاوز openid/profile/email، بلا تكرار. */
export function tokenScopeOk(scope) {
  if (typeof scope !== 'string' || !scope || scope.length > 200) return false;
  const parts = scope.split(' ');
  if (parts.some((x) => !x) || new Set(parts).size !== parts.length) return false;
  return parts.includes(TOKEN_SCOPE) && parts.every((x) => x === TOKEN_SCOPE || EXTRA_TOKEN_SCOPES.has(x));
}

export function parseTokenResponse(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('TOKEN_RESPONSE');
  if (Object.keys(body).sort().join(',') !== 'access_token,expires_in,id_token,scope,token_type') bad('TOKEN_RESPONSE');
  const { access_token, token_type, expires_in, scope, id_token } = body;
  if (typeof access_token !== 'string' || !access_token || access_token.length > 4096) bad('TOKEN_RESPONSE');
  if (token_type !== 'Bearer') bad('TOKEN_RESPONSE');
  if (!Number.isInteger(expires_in) || expires_in < 1 || expires_in > ACCESS_TOKEN_MAX_TTL_SEC) bad('TOKEN_RESPONSE');
  if (!tokenScopeOk(scope)) bad('TOKEN_RESPONSE');
  if (typeof id_token !== 'string' || !id_token || id_token.length > 16384) bad('TOKEN_RESPONSE');
  return { accessToken: access_token, expiresIn: expires_in, idToken: id_token };
}

export function assertPublicJwks(body) {
  const keys = body && typeof body === 'object' && !Array.isArray(body) ? body.keys : null;
  if (!Array.isArray(keys) || keys.length < 1 || keys.length > 8) bad('JWKS');
  for (const k of keys) {
    if (!k || typeof k !== 'object' || Array.isArray(k)) bad('JWKS');
    for (const f of PRIVATE_JWK_FIELDS) if (f in k) bad('JWKS');
    if (k.kty !== 'RSA' || k.alg !== 'RS256' || k.use !== 'sig') bad('JWKS');
    if (typeof k.kid !== 'string' || !KID_RE.test(k.kid) || typeof k.n !== 'string' || typeof k.e !== 'string') bad('JWKS');
  }
  return keys;
}

function decodePart(part) {
  try { return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); } catch { bad('BAD_TOKEN'); }
}

export function verifyIdToken({ idToken, keys, clientId, nonceHash, accessToken, code, nowSec }) {
  const now = nowSec ?? Math.floor(Date.now() / 1000);
  const parts = String(idToken).split('.');
  if (parts.length !== 3) bad('BAD_TOKEN');
  const header = decodePart(parts[0]);
  const hk = Object.keys(header).sort().join(',');
  if (hk !== 'alg,kid,typ' && hk !== 'alg,kid') bad('BAD_HEADER');
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !KID_RE.test(header.kid)) bad('BAD_HEADER');
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) bad('BAD_SIGNATURE');
  const ok = verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]),
    createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  if (!ok) bad('BAD_SIGNATURE');
  const p = decodePart(parts[1]);
  for (const k of Object.keys(p)) if (!ID_TOKEN_CLAIMS.has(k)) bad('BAD_CLAIM');
  if (p.iss !== MUWAHID_ISSUER) bad('BAD_ISS');
  if (Array.isArray(p.aud) || p.aud !== clientId) bad('BAD_AUD');
  if (p.azp !== undefined && p.azp !== clientId) bad('BAD_AZP');
  if (!Number.isInteger(p.iat)) bad('missing_iat');
  if (!Number.isInteger(p.exp)) bad('missing_exp');
  if (p.iat > now + ID_TOKEN_CLOCK_SKEW_SEC) bad('iat_in_future');
  if (now >= p.exp + ID_TOKEN_CLOCK_SKEW_SEC) bad('expired');
  if (!(p.exp - p.iat > 0 && p.exp - p.iat <= ID_TOKEN_MAX_AGE_SEC)) bad('expired');
  if (now - p.iat > ID_TOKEN_MAX_AGE_SEC + ID_TOKEN_CLOCK_SKEW_SEC) bad('expired');
  if (p.nbf !== undefined && (!Number.isInteger(p.nbf) || p.nbf > now + ID_TOKEN_CLOCK_SKEW_SEC)) bad('nbf_in_future');
  if (p.auth_time !== undefined && (!Number.isInteger(p.auth_time) || p.auth_time > p.iat)) bad('expired');
  if (typeof p.nonce !== 'string' || !p.nonce || typeof nonceHash !== 'string' || !safeEqual(sha256Hex(p.nonce), nonceHash)) bad('BAD_NONCE');
  if (typeof p.sub !== 'string' || !p.sub || p.sub.length > 256 || p.sub !== p.sub.trim() || /[\u0000-\u001f\u007f]/.test(p.sub)) bad('BAD_SUB');
  if (p.at_hash !== undefined && p.at_hash !== oidcHalfHash(accessToken)) bad('BAD_AT_HASH');
  if (p.c_hash !== undefined && p.c_hash !== oidcHalfHash(code)) bad('BAD_C_HASH');
  const ev = p.email_verified;
  const emailVerified = ev === undefined ? null : (ev === true || (typeof ev === 'string' && ev.trim().toLowerCase() === 'true'));
  const email = normalizeEmail(p.email);
  const source = typeof p.email_source === 'string' ? p.email_source.trim().toLowerCase() : '';
  const flag = p.email_synthetic;
  const syntheticFlag = flag === true || (typeof flag === 'string' && ['true', '1', 'yes'].includes(flag.trim().toLowerCase())) || (typeof flag === 'number' && flag === 1);
  const synthetic = syntheticFlag || source === 'synthetic' || (!!email && email.split('@')[0].startsWith('quick-'));
  let name = typeof p.name === 'string' ? p.name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return { iss: MUWAHID_ISSUER, sub: p.sub, email, emailVerified, synthetic, name: name || null };
}

/**
 * سياسة الثقة بالبريد (ART/164، مطابقة لمقياس #90):
 * موحّد لا يرسل email_verified، فنثق بالبريد لـ«ربط موظف موجود ونشط» فقط، لا لإنشاء حساب.
 * يُرفض: المفتاح مطفأ، بريد غائب، بريد اصطناعي (quick-… أو email_synthetic أو email_source=synthetic)،
 * أو email_verified موجود وغير صحيح. يعيد البريد المعياري أو سبب الرفض.
 */
export function emailForLinking(identity, { trustEmail = true } = {}) {
  if (trustEmail === false) return { email: null, reason: 'trust_off' };
  if (!identity.email) return { email: null, reason: 'no_email' };
  if (identity.synthetic) return { email: null, reason: 'synthetic' };
  if (identity.emailVerified === false) return { email: null, reason: 'unverified' };
  return { email: identity.email, reason: null };
}

export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().toLowerCase();
  if (!t || t.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return null;
  return t;
}

export function validateAdmission(value, config, identity) {
  const r = value;
  if (!r || typeof r !== 'object' || Array.isArray(r)) bad('ADMISSION_REJECTED');
  if (Object.keys(r).sort().join(',') !== ADMISSION_KEYS.join(',')) bad('ADMISSION_REJECTED');
  if (r.schema_version !== '1.0' || r.iss !== MUWAHID_ISSUER || r.aud !== config.resource || r.client_id !== config.clientId ||
      r.app_id !== config.appId || r.sub !== identity.sub || r.active !== true || r.session_active !== true || r.app_allowed !== true) {
    bad('ADMISSION_REJECTED');
  }
  return true;
}

/** طلب شبكي مثبّت: بلا تحويل، بمهلة وحد حجم، وبلا كوكي أو Origin. */
export async function pinnedFetch(fetchImpl, url, { method, headers, body, timeoutMs, maxBytes }) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method, headers, body, redirect: 'error', signal: ac.signal });
    const text = await res.text();
    if (Buffer.byteLength(text) > maxBytes) bad('TOO_LARGE');
    return { status: res.status, body: text };
  } finally { clearTimeout(timer); }
}

async function admission(deps, accessToken, identity) {
  const r = await pinnedFetch(deps.fetchImpl, deps.config.admissionEndpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ operation: 'admission', app_id: deps.config.appId }),
    timeoutMs: 5000, maxBytes: 4096
  });
  if (r.status !== 200) bad('ADMISSION_REJECTED');
  validateAdmission(JSON.parse(r.body), deps.config, identity);
}

export async function issueLoginForm(deps) {
  const token = randomToken();
  await deps.store.insertCsrf({ tokenHash: sha256Hex(token), expiresAt: deps.nowMs + CSRF_TTL_MS });
  return { token, maxAgeSec: Math.floor(CSRF_TTL_MS / 1000) };
}

export function validateStartOrigin(origin, expected, secFetchSite) {
  if (!origin) return 'origin_missing';
  if (origin === expected) return secFetchSite != null && secFetchSite !== 'same-origin' ? 'fetch_site' : null;
  if (origin === 'null') return secFetchSite === 'same-origin' ? null : 'fetch_site';
  return 'origin_foreign';
}

export async function beginAuthorization(deps, { origin, secFetchSite, csrfCookie, csrfForm }) {
  const reason = validateStartOrigin(origin, deps.config.appOrigin, secFetchSite);
  if (reason) return { outcome: 'deny', reason };
  if (!csrfCookie || !csrfForm) return { outcome: 'deny', reason: 'csrf_missing' };
  if (!safeEqual(csrfCookie, csrfForm)) return { outcome: 'deny', reason: 'csrf_mismatch' };
  if (!TOKEN_RE.test(csrfCookie)) return { outcome: 'deny', reason: 'csrf_format' };
  if (!(await deps.store.claimCsrf(sha256Hex(csrfCookie), deps.nowMs))) return { outcome: 'deny', reason: 'csrf_used' };
  return { outcome: 'redirect', location: await newAttempt(deps) };
}

async function newAttempt(deps) {
  const state = randomToken(), nonce = randomToken(), verifier = randomToken();
  await deps.store.insertAttempt({
    stateHash: sha256Hex(state), nonceHash: sha256Hex(nonce),
    verifierSeal: sealString(deps.config.sealSecret, verifier), expiresAt: deps.nowMs + ATTEMPT_TTL_MS
  });
  return buildAuthorizeUrl(deps.config, { state, nonce, challenge: codeChallengeS256(verifier) });
}

/** بدء مباشر من بطاقة التطبيق في بوابة موحّد (تنقّل GET فقط، بلا CSRF لأنه لا يغيّر حالة سوى محاولة تنتهي خلال 5 دقائق). */
export async function beginDirectAuthorization(deps, { secFetchMode, secFetchDest }) {
  if (secFetchMode && secFetchMode !== 'navigate') return { outcome: 'deny', reason: 'fetch_mode' };
  if (secFetchDest && secFetchDest !== 'document') return { outcome: 'deny', reason: 'fetch_dest' };
  return { outcome: 'redirect', location: await newAttempt(deps) };
}

export async function completeCallback(deps, search) {
  const deny = { outcome: 'deny', location: START_PATH + '?e=1' };
  const inactive = { outcome: 'inactive', location: START_PATH + '?e=inactive' };
  const conflict = { outcome: 'conflict', location: START_PATH + '?e=conflict' };
  const pending = { outcome: 'pending', location: PENDING_PATH };
  const q = parseCallbackQuery(search);
  if (!q.ok) return deny;
  let claimed = null;
  try { claimed = await deps.store.claimAttempt(sha256Hex(q.state), deps.nowMs); } catch { return deny; }
  if (!claimed) return deny;
  if (q.iss && q.iss !== deps.config.issuer) return deny;
  if (q.error || !q.code) return deny;
  try {
    const verifier = unsealString(deps.config.sealSecret, claimed.verifierSeal);
    if (!verifier) return deny;
    const nowSec = Math.floor(deps.nowMs / 1000);
    const body = new URLSearchParams({
      grant_type: 'authorization_code', client_id: deps.config.clientId, redirect_uri: deps.config.redirectUri,
      resource: deps.config.resource, code: q.code, code_verifier: verifier,
      client_assertion_type: CLIENT_ASSERTION_TYPE,
      client_assertion: signClientAssertion(deps.config, deps.config.tokenEndpoint, nowSec, randomToken())
    });
    const tr = await pinnedFetch(deps.fetchImpl, deps.config.tokenEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(), timeoutMs: 5000, maxBytes: 32768
    });
    if (tr.status !== 200) return deny;
    const token = parseTokenResponse(JSON.parse(tr.body));
    const jr = await pinnedFetch(deps.fetchImpl, deps.config.jwksUri, {
      method: 'GET', headers: { Accept: 'application/jwk-set+json, application/json' }, timeoutMs: 5000, maxBytes: 65536
    });
    if (jr.status !== 200) return deny;
    const identity = verifyIdToken({
      idToken: token.idToken, keys: assertPublicJwks(JSON.parse(jr.body)), clientId: deps.config.clientId,
      nonceHash: claimed.nonceHash, accessToken: token.accessToken, code: q.code, nowSec
    });
    await admission(deps, token.accessToken, identity);

    const log = (event, f) => { if (deps.log) deps.log.info(event, f); };
    const trustEmail = deps.config.trustEmail !== false;
    let staffId = null, via = 'link';
    const link = await deps.store.findLink(identity.iss, identity.sub);
    if (link) {
      staffId = link.staffId;
    } else {
      /* هوية جديدة: البريد يربط موظفًا موجودًا ونشطًا فقط. لا إنشاء حساب هنا. */
      const decision = emailForLinking(identity, { trustEmail });
      const display = identity.synthetic ? null : identity.email;
      const request = () => deps.store.insertRequest({ issuer: identity.iss, subject: identity.sub, email: display, name: identity.name, scopeId: null });
      if (!decision.email) {
        log('muwahid_pending', { reason: decision.reason });
        await request();
        return pending;
      }
      const m = await deps.store.matchStaffByEmail(decision.email);
      if (m.kind === 'inactive') { log('muwahid_denied', { reason: 'staff_inactive' }); return inactive; }
      if (m.kind !== 'active') {
        log('muwahid_pending', { reason: m.kind === 'ambiguous' ? 'ambiguous' : 'no_match' });
        await request();
        return pending;
      }
      staffId = m.staffId;
      via = 'email';
    }
    const sessionToken = randomToken();
    const accessExpiresAt = deps.nowMs + token.expiresIn * 1000;
    const res = await deps.store.linkAndCreateSession({
      issuer: identity.iss, subject: identity.sub, staffId, tokenHash: sha256Hex(sessionToken),
      accessSeal: sealString(deps.config.sealSecret, token.accessToken), accessExpiresAt, expiresAt: accessExpiresAt, via
    });
    if (res !== 'ok') {
      log('muwahid_denied', { reason: res });
      return res === 'staff_inactive' ? inactive : conflict;
    }
    log('muwahid_login', { via });
    return { outcome: 'session', sessionToken, maxAgeSec: token.expiresIn, location: '/' };
  } catch (e) {
    if (deps.log && e instanceof MuwahidError) deps.log.warn('muwahid_callback_rejected', { reason: e.code });
    return deny;
  }
}

export const ADMISSION_CACHE_TTL_MS = 15_000;

/**
 * جلسة حيّة. صفّ الجلسة (الإلغاء، الانتهاء) وحالة الموظف يُفحصان من القاعدة في كل طلب دائماً.
 * فحص السماح لدى موحّد يُخزَّن مؤقتاً (deps.admissionCache) لمدة قصيرة فقط، ويُتجاوز عند opts.fresh.
 */
export async function authorizeLiveSession(deps, rawCookie, opts = {}) {
  if (!TOKEN_RE.test(rawCookie || '')) return null;
  const key = sha256Hex(rawCookie);
  try {
    const row = await deps.store.findSession(key, deps.nowMs);
    if (!row || row.issuer !== MUWAHID_ISSUER) { deps.admissionCache?.delete(key); return null; }
    if (row.accessExpiresAt <= deps.nowMs) { deps.admissionCache?.delete(key); return null; }
    const cache = deps.admissionCache;
    const until = cache ? cache.get(key) : 0;
    if (opts.fresh || !until || until <= deps.nowMs) {
      const accessToken = unsealString(deps.config.sealSecret, row.accessSeal);
      if (!accessToken) return null;
      await admission(deps, accessToken, { iss: row.issuer, sub: row.subject });
      if (cache) {
        cache.set(key, deps.nowMs + ADMISSION_CACHE_TTL_MS);
        if (cache.size > 5000) for (const [k, v] of cache) if (v <= deps.nowMs) cache.delete(k);
      }
    }
    const staff = await deps.store.findStaff(row.staffId);
    if (!staff || !staff.isActive) return null;
    return staff;
  } catch { deps.admissionCache?.delete(key); return null; }
}
