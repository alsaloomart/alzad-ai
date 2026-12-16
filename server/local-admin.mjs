/**
 * دخول مدير احتياطي محلي (scrypt، قفل بعد المحاولات، جلسة بدور admin).
 * التعقيد: التطبيع O(n) لطول اسم المستخدم؛ scrypt O(1) لكل محاولة؛ البحث O(1) بفهرس فريد.
 */
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { issueLoginForm, randomToken, safeEqual, sealString, sha256Hex, validateStartOrigin } from './muwahid.mjs';

const TOKEN_RE = /^[A-Za-z0-9_-]{43,128}$/;

function scryptDerive(password, salt, keylen, opts) {
  return promisify(crypto.scrypt)(password, salt, keylen, opts);
}

export const LOCAL_ISSUER = 'urn:alzad-art:local-admin';
export const LOCAL_SESSION_MAX_MS = 8 * 60 * 60 * 1000;
export const LOCKOUT_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
export const MIN_PASSWORD_LEN = 10;
const GENERIC_ERR = 'بيانات الدخول غير صحيحة.';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const DUMMY_PASSWORD_PLAINTEXT = '\0art-local-admin-timing-dummy\0';

let dummyHashPromise = null;

/** للاختبارات فقط */
export function resetDummyPasswordHashForTests() { dummyHashPromise = null; }

export async function dummyPasswordHash() {
  if (!dummyHashPromise) dummyHashPromise = hashPassword(DUMMY_PASSWORD_PLAINTEXT);
  return dummyHashPromise;
}

export function normalizeUsername(raw) {
  return String(raw ?? '').normalize('NFC').replace(/\p{Cf}/gu, '').trim().replace(/\s+/g, ' ');
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scryptDerive(password, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${Buffer.from(key).toString('base64url')}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (N !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P) return false;
  let salt;
  let expect;
  try {
    salt = Buffer.from(parts[4], 'base64url');
    expect = Buffer.from(parts[5], 'base64url');
  } catch { return false; }
  if (expect.length !== KEY_LEN) return false;
  const key = await scryptDerive(password, salt, KEY_LEN, { N, r, p, maxmem: 64 * 1024 * 1024 });
  const got = Buffer.from(key);
  if (got.length !== expect.length) return false;
  return crypto.timingSafeEqual(got, expect);
}

function adminLocked(admin, nowMs) {
  return !!(admin && admin.lockedUntil && admin.lockedUntil > nowMs);
}

/** مسار تحقق موحّد: مجهول أو مقفول يستخدم بصمة وهمية ثابتة دائمًا. */
export async function verifyLoginPassword(password, admin, nowMs) {
  const useReal = admin && !admin.disabled && !adminLocked(admin, nowMs);
  const stored = useReal ? admin.passwordHash : await dummyPasswordHash();
  return verifyPassword(password || '', stored);
}

/** جلسة محلية: دور admin بلا صف في art_staff. القفل لا يلغي جلسة قائمة. */
export async function authorizeLocalSession(deps, row) {
  if (!row || row.issuer !== LOCAL_ISSUER || !row.localAdminId) return null;
  if (row.accessExpiresAt <= deps.nowMs) return null;
  try {
    const admin = await deps.store.findLocalAdminById(row.localAdminId, deps.nowMs);
    if (!admin || admin.disabled) return null;
    return {
      id: admin.id,
      email: `local-admin+${admin.id}@art.local`,
      name: (admin.displayName != null && String(admin.displayName).trim() !== '')
        ? String(admin.displayName).trim()
        : admin.username,
      role: 'admin',
      departments: '*',
      isActive: true,
      isLocalAdmin: true
    };
  } catch { return null; }
}

export function localLoginPage({ csrf, err = '' }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msg = err ? `<p class="err">${esc(err)}</p>` : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>دخول المدير المحلي — جمعية الزاد</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#941A41;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,sans-serif;color:#222}
main{background:#fff;border-radius:22px;padding:32px 28px;max-width:420px;width:calc(100% - 48px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25)}
img{width:120px;margin-bottom:12px}h1{font-size:20px;color:#941A41;margin:0 0 10px}p{color:#555;line-height:1.7}
label{display:block;text-align:right;margin-top:12px;color:#444;font-size:14px}
input{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border:1px solid #ddd;border-radius:12px;font:inherit}
button{display:block;width:100%;box-sizing:border-box;margin-top:14px;padding:13px;border:0;border-radius:14px;background:linear-gradient(270deg,#951A41 45%,#C3663C 100%);color:#fff;font:inherit;font-weight:700;cursor:pointer}
.err{color:#b00020}</style></head><body><main>
<img src="/assets/logo/logo-official.svg" alt="جمعية الزاد"><h1>دخول المدير المحلي</h1><p>مسار احتياطي لإدارة المنصة عند تعذّر دخول الموظفين.</p>${msg}
<form method="post" action="/auth/local" autocomplete="off">
<input type="hidden" name="csrf" value="${esc(csrf)}">
<label>اسم المستخدم<input name="username" required dir="auto" autocomplete="username"></label>
<label>كلمة المرور<input name="password" type="password" required dir="ltr" autocomplete="current-password"></label>
<button type="submit">دخول</button>
</form></main></body></html>`;
}

export function localPasswordPage({ csrf, err = '', ok = false }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msg = ok ? '<p style="color:#0a7">تم تحديث كلمة المرور.</p>' : err ? `<p class="err">${esc(err)}</p>` : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>تغيير كلمة المرور — جمعية الزاد</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#941A41;font:15px sans-serif;color:#222}
main{background:#fff;border-radius:22px;padding:32px 28px;max-width:420px;width:calc(100% - 48px)}
label{display:block;text-align:right;margin-top:12px}input{width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border:1px solid #ddd;border-radius:12px;font:inherit}
button{width:100%;margin-top:14px;padding:13px;border:0;border-radius:14px;background:#951A41;color:#fff;font:inherit;font-weight:700;cursor:pointer}
.err{color:#b00020}</style></head><body><main><h1>تغيير كلمة المرور</h1>${msg}
<form method="post" action="/auth/local/password" autocomplete="off">
<input type="hidden" name="csrf" value="${esc(csrf)}">
<label>كلمة المرور الحالية<input name="current" type="password" required dir="ltr" autocomplete="current-password"></label>
<label>كلمة المرور الجديدة<input name="next" type="password" required minlength="${MIN_PASSWORD_LEN}" dir="ltr" autocomplete="new-password"></label>
<button type="submit">حفظ</button>
</form></main></body></html>`;
}

export async function completeLocalLogin(deps, { username, password }) {
  const user = normalizeUsername(username);
  if (!user || user.length > 120) return { outcome: 'deny', message: GENERIC_ERR };
  const now = deps.nowMs;
  const admin = await deps.store.findLocalAdminByUsername(user, now);
  const match = await verifyLoginPassword(password, admin, now);
  const locked = adminLocked(admin, now);
  const canLogin = admin && !admin.disabled && !locked && match;
  if (!canLogin) {
    if (admin && !admin.disabled && !locked) {
      await deps.store.recordLocalLoginFailure(admin.id, { now, lockoutAttempts: LOCKOUT_ATTEMPTS, lockoutMs: LOCKOUT_MS });
    }
    return { outcome: 'deny', message: GENERIC_ERR };
  }
  await deps.store.recordLocalLoginSuccess(admin.id, now);
  const sessionToken = randomToken();
  const expiresAt = now + LOCAL_SESSION_MAX_MS;
  const accessSeal = sealString(deps.sealSecret, 'local-admin');
  await deps.store.createLocalAdminSession({
    localAdminId: admin.id,
    tokenHash: sha256Hex(sessionToken),
    accessSeal,
    accessExpiresAt: expiresAt,
    expiresAt
  });
  return { outcome: 'session', sessionToken, maxAgeSec: Math.floor(LOCAL_SESSION_MAX_MS / 1000), location: '/' };
}

export async function changeLocalPassword(deps, staff, { current, next, keepTokenHash = null }) {
  if (!staff || !staff.isLocalAdmin) return { error: 'forbidden' };
  if (String(next || '').length < MIN_PASSWORD_LEN) return { error: 'weak' };
  const now = deps.nowMs;
  const admin = await deps.store.findLocalAdminById(staff.id, now);
  if (!admin || admin.disabled) return { error: 'forbidden' };
  const match = await verifyLoginPassword(current, admin, now);
  const locked = adminLocked(admin, now);
  if (locked || !match) {
    if (!locked) await deps.store.recordLocalLoginFailure(admin.id, { now, lockoutAttempts: LOCKOUT_ATTEMPTS, lockoutMs: LOCKOUT_MS });
    return { error: 'bad_current' };
  }
  const passwordHash = await hashPassword(next);
  await deps.store.updateLocalAdminPassword(admin.id, passwordHash, now, keepTokenHash);
  return { ok: true };
}

export async function verifyLoginCsrf(deps, { origin, secFetchSite, csrfCookie, csrfForm, appOrigin }) {
  if (origin) {
    const reason = validateStartOrigin(origin, appOrigin, secFetchSite);
    if (reason) return false;
  } else if (secFetchSite !== 'same-origin') return false;
  if (!csrfCookie || !csrfForm || !safeEqual(csrfCookie, csrfForm)) return false;
  if (!TOKEN_RE.test(csrfCookie)) return false;
  return deps.store.claimCsrf(sha256Hex(csrfCookie), deps.nowMs);
}

export { issueLoginForm, GENERIC_ERR };