/** وحدات بروتوكول موحّد: كل شرط أمني له اختبار يفشل إن أُزيل الشرط. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import * as M from '../server/muwahid.mjs';
import { MUWAHID_ISSUER } from '../server/config.mjs';

const portal = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...portal.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const keys = [jwk];
const CLIENT = 'art-client';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const NOW = 1_800_000_000;
const NONCE = M.randomToken();
const ACCESS = 'access-token-value';
const CODE = 'code-value';

function token({ header = {}, payload = {}, key = portal.privateKey, alg = 'RSA-SHA256' } = {}) {
  const h = { alg: 'RS256', kid: 'k1', typ: 'JWT', ...header };
  const p = { iss: MUWAHID_ISSUER, sub: 'sub-1', aud: CLIENT, iat: NOW, exp: NOW + 300, nonce: NONCE, email: 'a@b.co', email_verified: true, ...payload };
  for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
  const input = b64(h) + '.' + b64(p);
  return input + '.' + sign(alg, Buffer.from(input), key).toString('base64url');
}
const verifyOpts = (idToken, o = {}) => ({ idToken, keys, clientId: CLIENT, nonceHash: M.sha256Hex(NONCE), accessToken: ACCESS, code: CODE, nowSec: NOW, ...o });
const rejects = (idToken, code, o) => assert.throws(() => M.verifyIdToken(verifyOpts(idToken, o)), (e) => e instanceof M.MuwahidError && (!code || e.code === code));

test('id_token صالح يُقبل ويعيد بريداً مطبّعاً مع حالة التوثيق', () => {
  const r = M.verifyIdToken(verifyOpts(token({ payload: { email: ' A@B.co ' } })));
  assert.deepEqual(r, { iss: MUWAHID_ISSUER, sub: 'sub-1', email: 'a@b.co', emailVerified: true, synthetic: false, name: null });
});
test('id_token: nonce مفقود أو خاطئ أو فارغ يُرفض', () => {
  rejects(token({ payload: { nonce: undefined } }), 'BAD_NONCE');
  rejects(token({ payload: { nonce: M.randomToken() } }), 'BAD_NONCE');
  rejects(token({ payload: { nonce: '' } }), 'BAD_NONCE');
  rejects(token(), 'BAD_NONCE', { nonceHash: undefined });
});
test('id_token: aud/iss/azp/توقيع/خوارزمية/مفتاح مجهول/مطالبة زائدة', () => {
  rejects(token({ payload: { aud: 'other' } }), 'BAD_AUD');
  rejects(token({ payload: { aud: [CLIENT] } }), 'BAD_AUD');
  rejects(token({ payload: { iss: 'https://evil.example' } }), 'BAD_ISS');
  rejects(token({ payload: { azp: 'other' } }), 'BAD_AZP');
  rejects(token({ key: other.privateKey }), 'BAD_SIGNATURE');
  rejects(token({ header: { kid: 'unknown' } }), 'BAD_SIGNATURE');
  rejects(token({ header: { alg: 'HS256' } }), 'BAD_HEADER');
  rejects(token({ header: { alg: 'none' } }), 'BAD_HEADER');
  rejects(token({ payload: { admin: true } }), 'BAD_CLAIM');
  rejects('a.b', 'BAD_TOKEN');
});
test('id_token: الأزمنة وat_hash وc_hash', () => {
  rejects(token({ payload: { exp: NOW - 1000, iat: NOW - 1200 } }), 'expired');
  rejects(token({ payload: { iat: NOW + 1000, exp: NOW + 1300 } }), 'iat_in_future');
  rejects(token({ payload: { exp: NOW + 5000 } }), 'expired');
  rejects(token({ payload: { at_hash: 'AAAA' } }), 'BAD_AT_HASH');
  rejects(token({ payload: { c_hash: 'AAAA' } }), 'BAD_C_HASH');
  assert.ok(M.verifyIdToken(verifyOpts(token({ payload: { at_hash: M.oidcHalfHash(ACCESS), c_hash: M.oidcHalfHash(CODE) } }))));
});
test('ART/164: غياب email_verified (حال موحّد الحي) لا يُسقط البريد، وfalse الصريح يُسجَّل', () => {
  const live = M.verifyIdToken(verifyOpts(token({ payload: { email_verified: undefined } })));
  assert.equal(live.email, 'a@b.co'); assert.equal(live.emailVerified, null);
  assert.equal(M.verifyIdToken(verifyOpts(token({ payload: { email_verified: false } }))).emailVerified, false);
  assert.equal(M.verifyIdToken(verifyOpts(token({ payload: { email_verified: 'TRUE' } }))).emailVerified, true);
});
test('ART/164: ادعاءات email_source/email_synthetic/muwahid_login_alias مقبولة، وغيرها يُرفض', () => {
  const r = M.verifyIdToken(verifyOpts(token({ payload: { email_synthetic: true, email_source: 'synthetic', muwahid_login_alias: 'x', name: '  اسم   تجريبي ' } })));
  assert.equal(r.synthetic, true); assert.equal(r.name, 'اسم تجريبي');
  rejects(token({ payload: { unknown_claim: 1 } }), 'BAD_CLAIM');
});
test('ART/164: الحساب السريع quick-… اصطناعي حتى بلا علم، على أي نطاق', () => {
  const local = 'quick-' + 'a'.repeat(52);
  for (const email of [`${local}@alzaad.org.sa`, `${local}@example.com`, `QUICK-x@alzaad.org.sa`]) {
    assert.equal(M.verifyIdToken(verifyOpts(token({ payload: { email, email_verified: false } }))).synthetic, true, email);
  }
  assert.equal(M.verifyIdToken(verifyOpts(token({ payload: { email: 'quick@alzaad.org.sa' } }))).synthetic, false, 'quick بلا شرطة ليس اصطناعيًا');
  assert.equal(M.verifyIdToken(verifyOpts(token({ payload: { email: 'a@b.co', email_source: 'synthetic' } }))).synthetic, true);
});
test('ART/164: سياسة emailForLinking (الثقة بالبريد لربط موجود فقط)', () => {
  const id = (o) => ({ email: 'a@b.co', emailVerified: null, synthetic: false, ...o });
  assert.deepEqual(M.emailForLinking(id({})), { email: 'a@b.co', reason: null });
  assert.deepEqual(M.emailForLinking(id({ emailVerified: true })), { email: 'a@b.co', reason: null });
  assert.equal(M.emailForLinking(id({ emailVerified: false })).reason, 'unverified');
  assert.equal(M.emailForLinking(id({ synthetic: true })).reason, 'synthetic');
  assert.equal(M.emailForLinking(id({ email: null })).reason, 'no_email');
  assert.equal(M.emailForLinking(id({}), { trustEmail: false }).reason, 'trust_off');
  assert.equal(M.emailForLinking(id({ emailVerified: true }), { trustEmail: false }).reason, 'trust_off', 'المفتاح مطفأ كليًا حتى مع email_verified');
});

test('استجابة الرمز وJWKS وسماح التطبيق صارمة', () => {
  const ok = { access_token: 'a', token_type: 'Bearer', expires_in: 900, scope: 'muwahid:app_access', id_token: 'x' };
  assert.ok(M.parseTokenResponse(ok));
  for (const bad of [{ ...ok, expires_in: 99999 }, { ...ok, token_type: 'mac' }, { ...ok, scope: 'openid' }, { ...ok, extra: 1 }]) assert.throws(() => M.parseTokenResponse(bad));
  /* ART/164: نطاق الاستجابة مجموعة متسامحة */
  for (const scope of ['openid email muwahid:app_access', 'muwahid:app_access email', 'openid profile email muwahid:app_access']) assert.ok(M.parseTokenResponse({ ...ok, scope }), scope);
  for (const scope of ['', 'muwahid:app_access muwahid:app_access', 'muwahid:app_access admin', 'openid email', ' muwahid:app_access', 'muwahid:app_access  email', 'muwahid:app_accessx']) assert.throws(() => M.parseTokenResponse({ ...ok, scope }), scope);
  assert.throws(() => M.assertPublicJwks({ keys: [{ ...jwk, d: 'secret' }] }));
  assert.throws(() => M.assertPublicJwks({ keys: [] }));
  const cfg = { resource: 'https://portal.alzaad.org.sa/apps/art', clientId: CLIENT, appId: 'app' };
  const id = { sub: 's' };
  const adm = { schema_version: '1.0', iss: MUWAHID_ISSUER, aud: cfg.resource, client_id: CLIENT, app_id: 'app', sub: 's', active: true, session_active: true, app_allowed: true };
  assert.ok(M.validateAdmission(adm, cfg, id));
  for (const k of ['active', 'session_active', 'app_allowed']) assert.throws(() => M.validateAdmission({ ...adm, [k]: false }, cfg, id));
  assert.throws(() => M.validateAdmission({ ...adm, sub: 'other' }, cfg, id));
});

test('الاستدعاء: معاملات مكررة/ناقصة/زائدة تُرفض', () => {
  const st = M.randomToken();
  assert.equal(M.parseCallbackQuery(`?code=abc&state=${st}`).ok, true);
  assert.equal(M.parseCallbackQuery(`?code=abc&state=${st}&iss=x&scope=openid%20email%20muwahid%3Aapp_access`).ok, true, 'scope يُقبل ويُتجاهل');
  assert.equal(M.parseCallbackQuery(`?error=access_denied&state=${st}&scope=openid`).ok, true);
  assert.equal(M.parseCallbackQuery(`?code=abc&scope=a&scope=b&state=${st}`).ok, false, 'scope مكرر يُرفض');
  for (const q of ['', `?code=a&code=b&state=${st}`, `?code=a&state=short`, `?code=a&error=x&state=${st}`, `?code=a&state=${st}&evil=1`, `?state=${st}`]) assert.equal(M.parseCallbackQuery(q).ok, false, q);
});

/* ---- بدء التفويض: CSRF وOrigin ---- */
function fakeStore() {
  const csrf = new Set(), attempts = [];
  return {
    attempts,
    async insertCsrf({ tokenHash }) { csrf.add(tokenHash); },
    async claimCsrf(h) { return csrf.delete(h); },
    async insertAttempt(a) { attempts.push(a); }
  };
}
const cfg = {
  appOrigin: 'https://art.example.test', clientId: CLIENT, redirectUri: 'https://art.example.test/auth/muwahid/callback', resource: 'https://portal.alzaad.org.sa/apps/art',
  authorizationEndpoint: MUWAHID_ISSUER + '/auth', requestEmailScope: false, trustEmail: true, sealSecret: 'x'.repeat(40)
};
async function begin(mutate = {}) {
  const store = fakeStore();
  const deps = { config: cfg, store, nowMs: Date.now() };
  const form = await M.issueLoginForm(deps);
  const input = { origin: cfg.appOrigin, secFetchSite: 'same-origin', csrfCookie: form.token, csrfForm: form.token, ...mutate };
  if (mutate.reuse) { await M.beginAuthorization(deps, { ...input, reuse: undefined }); }
  const r = await M.beginAuthorization(deps, input);
  return { r, store };
}
test('بدء التفويض: الحالة السليمة تحوّل إلى موحّد وتخزّن محاولة واحدة', async () => {
  const { r, store } = await begin();
  assert.equal(r.outcome, 'redirect');
  assert.equal(store.attempts.length, 1);
  const u = new URL(r.location);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
});
test('بدء التفويض: CSRF مفقود/مختلف/مُعاد/صيغة خاطئة يُرفض ولا تُسجَّل محاولة', async () => {
  for (const [name, m, reason] of [
    ['cookie مفقود', { csrfCookie: null }, 'csrf_missing'],
    ['form مفقود', { csrfForm: '' }, 'csrf_missing'],
    ['غير متطابق', { csrfForm: M.randomToken() }, 'csrf_mismatch'],
    ['صيغة خاطئة', { csrfCookie: 'short', csrfForm: 'short' }, 'csrf_format'],
    ['مُعاد الاستخدام', { reuse: true }, 'csrf_used'],
    ['رمز لم يصدر من الخادم', (() => { const t = M.randomToken(); return { csrfCookie: t, csrfForm: t }; })(), 'csrf_used']
  ]) {
    const { r, store } = await begin(m);
    assert.equal(r.outcome, 'deny', name);
    assert.equal(r.reason, reason, name);
    assert.equal(store.attempts.length, reason === 'csrf_used' && m.reuse ? 1 : 0, name);
  }
});
test('بدء التفويض: Origin أجنبي أو مفقود أو Sec-Fetch-Site غير same-origin يُرفض', async () => {
  assert.equal((await begin({ origin: 'https://evil.example' })).r.reason, 'origin_foreign');
  assert.equal((await begin({ origin: null })).r.reason, 'origin_missing');
  assert.equal((await begin({ secFetchSite: 'cross-site' })).r.reason, 'fetch_site');
  assert.equal((await begin({ origin: 'null', secFetchSite: 'cross-site' })).r.reason, 'fetch_site');
});

test('إتمام الاستدعاء: state مجهول أو iss مختلف يُرفض بلا طلبات شبكة', async () => {
  let calls = 0;
  const store = { async claimAttempt() { return null; } };
  const deps = { config: { ...cfg, issuer: MUWAHID_ISSUER, kid: 'k', privateKeyPem: other.privateKey.export({ type: 'pkcs8', format: 'pem' }), tokenEndpoint: MUWAHID_ISSUER + '/token', jwksUri: MUWAHID_ISSUER + '/jwks', admissionEndpoint: 'https://portal.alzaad.org.sa/x', appId: 'a' }, store, fetchImpl: async () => { calls++; throw new Error('no'); }, nowMs: Date.now() };
  const st = M.randomToken();
  assert.equal((await M.completeCallback(deps, `?code=abc&state=${st}`)).outcome, 'deny');
  const store2 = { async claimAttempt() { return { nonceHash: 'x', verifierSeal: M.sealString(cfg.sealSecret, M.randomToken()) }; } };
  assert.equal((await M.completeCallback({ ...deps, store: store2 }, `?code=abc&state=${st}&iss=${encodeURIComponent('https://evil.example')}`)).outcome, 'deny');
  assert.equal(calls, 0);
});
