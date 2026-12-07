/**
 * تسجيل مفتاح العميل لدى موحّد (sso-enroll): إثبات ملكية المفتاح برمز الاقتران. من الخادم/سطر الأوامر فقط، لا من المتصفح.
 * نجاح الطلب (PENDING_ADMIN_APPROVAL) يثبت الاستقبال فقط، والتفعيل قرار مسؤول موحّد.
 * لا يُسجَّل الرمز ولا proof ولا نص الطلب.
 */
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { pinnedFetch, randomToken, sha256Hex } from './muwahid.mjs';
import { MUWAHID_PORTAL_ORIGIN } from './config.mjs';

export const ENROLL_URL = MUWAHID_PORTAL_ORIGIN + '/api/sso-enroll';
const PAIRING = /^[A-Za-z0-9_-]{43}$/;
const KID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const b64json = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export const pairingCodeValid = (code) => typeof code === 'string' && PAIRING.test(code);

export function publicJwkFromPem(privateKeyPem, kid) {
  if (!KID_RE.test(kid || '')) throw new Error('BAD_KID');
  const jwk = createPublicKey(createPrivateKey(privateKeyPem)).export({ format: 'jwk' });
  if (jwk.kty !== 'RSA' || !jwk.n || !jwk.e) throw new Error('BAD_KEY');
  return { kty: 'RSA', alg: 'RS256', use: 'sig', kid, n: jwk.n, e: jwk.e };
}

/** بصمة JWK (RFC 7638) للمفتاح العام: تُعرض للمسؤول ليطابقها مع ما سجّله في موحّد. */
export function jwkThumbprint(jwk) {
  return createHash('sha256').update(JSON.stringify({ e: jwk.e, kty: 'RSA', n: jwk.n })).digest().toString('base64url');
}

export function enrollmentHeaders() {
  return { 'Content-Type': 'application/json', Accept: 'application/json', 'x-muwahid-sso-enroll': 'v1' };
}

export function buildEnrollmentBody({ clientId, environment, kid, privateKeyPem, pairingCode, nowSec = Math.floor(Date.now() / 1000), jti = randomToken(24) }) {
  if (!pairingCodeValid(pairingCode)) throw new Error('BAD_PAIRING_CODE');
  if (environment !== 'production' && environment !== 'staging') throw new Error('BAD_ENV');
  const header = { alg: 'RS256', kid, typ: 'JWT' };
  const payload = {
    iss: clientId, sub: clientId, aud: ENROLL_URL, iat: nowSec, exp: nowSec + 60, jti,
    enrollment_hash: sha256Hex(pairingCode)
  };
  const input = b64json(header) + '.' + b64json(payload);
  const proof = input + '.' + sign('RSA-SHA256', Buffer.from(input), createPrivateKey(privateKeyPem)).toString('base64url');
  const body = JSON.stringify({
    client_id: clientId, environment, jwks: { keys: [publicJwkFromPem(privateKeyPem, kid)] }, pairing_code: pairingCode, proof
  });
  if (Buffer.byteLength(body) > 24576) throw new Error('BODY_TOO_LARGE');
  return body;
}

export function classifyEnrollment(status, json) {
  if (status === 200 && json && typeof json === 'object' && !Array.isArray(json) && Object.keys(json).length === 1 && json.status === 'PENDING_ADMIN_APPROVAL') return 'pending';
  if (status === 403 || status === 404) return 'rejected';
  return 'uncertain';
}

/** إرسال واحد بلا إعادة تلقائية: بعد نتيجة ملتبسة يراجع المسؤول الحالة قبل أي محاولة ثانية. */
export async function enroll({ fetchImpl = fetch, clientId, environment, kid, privateKeyPem, pairingCode, nowSec }) {
  const body = buildEnrollmentBody({ clientId, environment, kid, privateKeyPem, pairingCode, nowSec });
  let res;
  try {
    res = await pinnedFetch(fetchImpl, ENROLL_URL, { method: 'POST', headers: enrollmentHeaders(), body, timeoutMs: 8000, maxBytes: 8192 });
  } catch { return 'uncertain'; }
  let json = null;
  try { json = JSON.parse(res.body); } catch { /* غير JSON */ }
  return classifyEnrollment(res.status, json);
}
