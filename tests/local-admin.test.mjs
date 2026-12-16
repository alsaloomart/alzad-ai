/**
 * المدير المحلي: scrypt، دخول، قفل، وبقاء مسارات إنترَا دون تغيير.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { mock } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';
import * as L from '../server/local-admin.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = loadContent(root);
const quiet = createLogger('error', { write() {} });
const NOW = 1_900_000_000_000;
const ADMIN_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001';
const USER_AR = 'مدير احتياطي';

function unlockIfExpired(a, now) {
  if (a.lockedUntil != null && a.lockedUntil <= now) {
    a.failedAttempts = 0;
    a.lockedUntil = null;
  }
}

test('scrypt: تحقق صحيح ورفض خاطئ', async () => {
  const hash = await L.hashPassword('correct horse battery');
  assert.match(hash, /^scrypt\$/);
  assert.equal(await L.verifyPassword('correct horse battery', hash), true);
  assert.equal(await L.verifyPassword('wrong', hash), false);
  assert.equal(await L.verifyPassword('x', 'bad-format'), false);
});

test('verifyPassword يستدعي timingSafeEqual', async () => {
  const hash = await L.hashPassword('secret-password');
  const real = crypto.timingSafeEqual;
  let calls = 0;
  mock.method(crypto, 'timingSafeEqual', (a, b) => { calls += 1; return real(a, b); });
  try {
    assert.equal(await L.verifyPassword('secret-password', hash), true);
    assert.ok(calls >= 1);
  } finally {
    mock.restoreAll();
  }
});

test('verifyPassword يعتمد على timingSafeEqual في المسار الناجح', async () => {
  const hash = await L.hashPassword('secret-password');
  mock.method(crypto, 'timingSafeEqual', () => false);
  try {
    assert.equal(await L.verifyPassword('secret-password', hash), false);
  } finally {
    mock.restoreAll();
  }
});

test('مستخدم مجهول: scrypt يُستدعى عبر verifyLoginPassword', async () => {
  L.resetDummyPasswordHashForTests();
  const scryptSpy = mock.method(crypto, 'scrypt', crypto.scrypt);
  try {
    await L.verifyLoginPassword('any', null, NOW);
    assert.ok(scryptSpy.mock.calls.length >= 1);
  } finally {
    mock.restoreAll();
  }
});

test('تطبيع اسم مستخدم عربي بمسافات', () => {
  assert.equal(L.normalizeUsername('  مدير\u200C احتياطي  '), 'مدير احتياطي');
});

test('authorizeLocalSession يعرض display_name عند توفره', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const staff = await L.authorizeLocalSession(
    { store: { async findLocalAdminById() { return { id, username: 'login-user', displayName: 'الاسم الظاهر', disabled: false }; } }, nowMs: NOW },
    { issuer: L.LOCAL_ISSUER, localAdminId: id, accessExpiresAt: NOW + 60_000 }
  );
  assert.equal(staff.name, 'الاسم الظاهر');
});

test('authorizeLocalSession يستخدم username عند غياب display_name', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const base = { id, username: 'login-user', disabled: false };
  for (const displayName of [null, '', '   ']) {
    const staff = await L.authorizeLocalSession(
      { store: { async findLocalAdminById() { return { ...base, displayName }; } }, nowMs: NOW },
      { issuer: L.LOCAL_ISSUER, localAdminId: id, accessExpiresAt: NOW + 60_000 }
    );
    assert.equal(staff.name, 'login-user');
  }
});

function memoryStore(nowMs = () => NOW) {
  const csrf = new Map();
  const sessions = new Map();
  const admins = new Map();
  admins.set(USER_AR, {
    id: ADMIN_ID, username: USER_AR, passwordHash: '', failedAttempts: 0, lockedUntil: null, disabled: false
  });
  const row = (a) => {
    unlockIfExpired(a, nowMs());
    return {
      ...a,
      failedAttempts: a.failedAttempts,
      lockedUntil: a.lockedUntil,
      disabled: !!a.disabled
    };
  };
  return {
    csrf, sessions, admins, nowMs,
    async insertCsrf({ tokenHash, expiresAt }) { csrf.set(tokenHash, expiresAt); },
    async claimCsrf(h, now) {
      const exp = csrf.get(h);
      if (!exp || exp <= now) return false;
      csrf.delete(h);
      return true;
    },
    async findLocalAdminByUsername(username, now = nowMs()) {
      const a = admins.get(username);
      if (!a) return null;
      unlockIfExpired(a, now);
      return row(a);
    },
    async findLocalAdminById(id, now = nowMs()) {
      for (const a of admins.values()) {
        if (a.id === id) {
          unlockIfExpired(a, now);
          return row(a);
        }
      }
      return null;
    },
    async recordLocalLoginFailure(id, { now, lockoutAttempts, lockoutMs }) {
      for (const a of admins.values()) {
        if (a.id !== id) continue;
        unlockIfExpired(a, now);
        a.failedAttempts += 1;
        if (a.failedAttempts >= lockoutAttempts) a.lockedUntil = now + lockoutMs;
        return a.failedAttempts;
      }
      return 0;
    },
    async recordLocalLoginSuccess(id, now) {
      for (const a of admins.values()) {
        if (a.id === id) { a.failedAttempts = 0; a.lockedUntil = null; }
      }
    },
    async updateLocalAdminPassword(id, passwordHash, now, keepTokenHash = null) {
      for (const a of admins.values()) {
        if (a.id !== id) continue;
        a.passwordHash = passwordHash;
        a.failedAttempts = 0;
        a.lockedUntil = null;
      }
      for (const [h, s] of sessions) {
        if (s.localAdminId !== id || s.revoked) continue;
        if (keepTokenHash && h === keepTokenHash) continue;
        s.revoked = true;
      }
    },
    async createLocalAdminSession(row) {
      sessions.set(row.tokenHash, {
        localAdminId: row.localAdminId, issuer: L.LOCAL_ISSUER, subject: String(row.localAdminId),
        accessSeal: row.accessSeal, accessExpiresAt: row.accessExpiresAt, expiresAt: row.expiresAt, revoked: false
      });
    },
    async findSession(tokenHash, now) {
      const row = sessions.get(tokenHash);
      if (!row || row.revoked || row.expiresAt <= now) return null;
      return {
        staffId: null, localAdminId: row.localAdminId, issuer: row.issuer, subject: row.subject,
        accessSeal: row.accessSeal, accessExpiresAt: row.accessExpiresAt,
        scopeId: null, guestEmail: null, guestName: null
      };
    },
    async revokeSession(tokenHash) { const row = sessions.get(tokenHash); if (row) row.revoked = true; },
    async findStaff() { return null; },
    async upsertLocalAdmin({ username, passwordHash }) {
      let a = admins.get(username);
      if (!a) {
        a = { id: ADMIN_ID, username, passwordHash, failedAttempts: 0, lockedUntil: null, disabled: false };
        admins.set(username, a);
        return { ok: true, id: a.id, created: true };
      }
      a.passwordHash = passwordHash;
      a.disabled = false;
      return { ok: true, id: a.id, created: false };
    }
  };
}

async function listen(handler) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

async function bootLocal(now = () => NOW) {
  const store = memoryStore(now);
  const goodPass = 'longpassword1';
  store.admins.get(USER_AR).passwordHash = await L.hashPassword(goodPass);
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test'
  });
  cfg.entra = null;
  cfg.muwahid = null;
  const app = createApp({
    cfg, content, store, root, log: quiet, now, fetchImpl: async () => ({ ok: false })
  });
  const { srv, base } = await listen(app);
  cfg.publicOrigin = base;
  return { srv, base, store, goodPass, appOrigin: base };
}

async function localPost(base, appOrigin, fields, cookie = '') {
  const g = await fetch(base + '/auth/local');
  const csrfCookie = /art_csrf=([^;]+)/.exec(g.headers.get('set-cookie'))[1];
  const body = new URLSearchParams({ ...fields, csrf: fields.csrf === undefined ? csrfCookie : fields.csrf });
  return fetch(base + '/auth/local', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: cookie ? `${cookie}; art_csrf=${csrfCookie}` : `art_csrf=${csrfCookie}`,
      origin: appOrigin,
      'sec-fetch-site': 'same-origin'
    },
    body,
    redirect: 'manual'
  });
}

test('دخول محلي ناجح يفتح جلسة admin', async () => {
  const { srv, base, goodPass, appOrigin } = await bootLocal();
  try {
    assert.equal((await fetch(base + '/auth/local')).status, 200);
    const p = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    assert.equal(p.status, 303);
    const sess = /art_session=([^;]+)/.exec(p.headers.get('set-cookie'))[1];
    const me = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${sess}` } })).json();
    assert.equal(me.authenticated, true);
    assert.equal(me.user.role, 'admin');
  } finally { srv.close(); }
});

test('طلبان دخول يُنتجان رمزي جلسة مختلفين', async () => {
  const { srv, base, goodPass, appOrigin } = await bootLocal();
  try {
    const p1 = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const p2 = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const s1 = /art_session=([^;]+)/.exec(p1.headers.get('set-cookie'))[1];
    const s2 = /art_session=([^;]+)/.exec(p2.headers.get('set-cookie'))[1];
    assert.notEqual(s1, s2);
  } finally { srv.close(); }
});

test('POST بلا رمز CSRF يعيد 403', async () => {
  const { srv, base, goodPass, appOrigin } = await bootLocal();
  try {
    const p = await localPost(base, appOrigin, { username: USER_AR, password: goodPass, csrf: '' });
    assert.equal(p.status, 403);
  } finally { srv.close(); }
});

test('الطلب 31 من عنوان IP واحد يعيد 429', async () => {
  const { srv, base } = await bootLocal();
  try {
    let last = 200;
    for (let i = 0; i < 31; i++) last = (await fetch(base + '/auth/local')).status;
    assert.equal(last, 429);
  } finally { srv.close(); }
});

test('كلمة مرور خاطئة وقفل بعد خمس محاولات', async () => {
  const { srv, base, store, appOrigin } = await bootLocal();
  try {
    for (let i = 0; i < 5; i++) {
      const p = await localPost(base, appOrigin, { username: USER_AR, password: 'wrong-pass-' + i });
      assert.equal(p.status, 200);
      assert.match(await p.text(), /بيانات الدخول غير صحيحة/);
    }
    const a = store.admins.get(USER_AR);
    assert.equal(a.failedAttempts, 5);
    assert.ok(a.lockedUntil > NOW);
  } finally { srv.close(); }
});

test('انتهاء القفل يصفّر العداد ويسمح بالدخول', async () => {
  const lockEnded = NOW + L.LOCKOUT_MS + 1000;
  let t = NOW;
  const { srv, base, store, goodPass, appOrigin } = await bootLocal(() => t);
  try {
    store.admins.get(USER_AR).failedAttempts = 5;
    store.admins.get(USER_AR).lockedUntil = NOW + L.LOCKOUT_MS;
    t = lockEnded;
    const p = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    assert.equal(p.status, 303);
    assert.equal(store.admins.get(USER_AR).failedAttempts, 0);
    assert.equal(store.admins.get(USER_AR).lockedUntil, null);
  } finally { srv.close(); }
});

test('القفل لا يقطع جلسة محلية قائمة', async () => {
  const { srv, base, store, goodPass, appOrigin } = await bootLocal();
  try {
    const p = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const sess = /art_session=([^;]+)/.exec(p.headers.get('set-cookie'))[1];
    store.admins.get(USER_AR).failedAttempts = 5;
    store.admins.get(USER_AR).lockedUntil = NOW + L.LOCKOUT_MS;
    const me = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${sess}` } })).json();
    assert.equal(me.authenticated, true);
  } finally { srv.close(); }
});

test('تسجيل الخروج يعمل وإنترَا وموحّد مطفآن', async () => {
  const { srv, base, goodPass, appOrigin } = await bootLocal();
  try {
    const p = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const sess = /art_session=([^;]+)/.exec(p.headers.get('set-cookie'))[1];
    const out = await fetch(base + '/auth/logout', {
      method: 'POST',
      headers: { origin: appOrigin, 'sec-fetch-site': 'same-origin', cookie: `art_session=${sess}` }
    });
    assert.equal(out.status, 200);
    const me = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${sess}` } })).json();
    assert.equal(me.authenticated, false);
  } finally { srv.close(); }
});

test('تغيير كلمة المرور يلغي جلسات الحساب الأخرى', async () => {
  const { srv, base, store, goodPass, appOrigin } = await bootLocal();
  try {
    const p1 = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const p2 = await localPost(base, appOrigin, { username: USER_AR, password: goodPass });
    const s1 = /art_session=([^;]+)/.exec(p1.headers.get('set-cookie'))[1];
    const s2 = /art_session=([^;]+)/.exec(p2.headers.get('set-cookie'))[1];
    const g = await fetch(base + '/auth/local/password', { headers: { cookie: `art_session=${s1}` } });
    const csrfCookie = /art_csrf=([^;]+)/.exec(g.headers.get('set-cookie'))[1];
    const ch = await fetch(base + '/auth/local/password', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        cookie: `art_session=${s1}; art_csrf=${csrfCookie}`,
        origin: appOrigin,
        'sec-fetch-site': 'same-origin'
      },
      body: new URLSearchParams({ csrf: csrfCookie, current: goodPass, next: 'newpassword12' })
    });
    assert.equal(ch.status, 200);
    const me1 = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${s1}` } })).json();
    const me2 = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${s2}` } })).json();
    assert.equal(me1.authenticated, true);
    assert.equal(me2.authenticated, false);
    assert.ok([...store.sessions.values()].filter((x) => x.localAdminId === ADMIN_ID && !x.revoked).length === 1);
  } finally { srv.close(); }
});

test('إنترَا مطفأ: /auth/start ما زال 404 و /health ثابت', async () => {
  const { srv, base } = await bootLocal();
  try {
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/auth/start', { redirect: 'manual' })).status, 404);
    assert.equal((await fetch(base + '/auth/local')).status, 200);
  } finally { srv.close(); }
});

test('إنترَا مفعّل: مسارات البدء والاستدعاء لم تتغير', async () => {
  const ORIGIN = 'https://art.example.test';
  const TENANT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const CLIENT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
  const store = memoryStore();
  store.findStaff = async () => null;
  store.insertAttempt = async () => {};
  store.claimAttempt = async () => null;
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', SESSION_SECRET: 's'.repeat(48), DATABASE_URL: 'postgres://127.0.0.1/art_test',
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: CLIENT,
    ENTRA_CLIENT_SECRET: 'test-only-not-a-secret', ENTRA_REDIRECT_URI: ORIGIN + '/auth/callback'
  });
  assert.equal(cfg.entraState, 'on');
  const app = createApp({
    cfg, content, store, root, log: quiet, now: () => NOW, fetchImpl: async () => ({ ok: false })
  });
  const { srv, base } = await listen(app);
  cfg.publicOrigin = ORIGIN;
  try {
    const startGet = await fetch(base + '/auth/start');
    assert.equal(startGet.status, 200);
    assert.match(await startGet.text(), /action="\/auth\/start"/);
    assert.equal((await fetch(base + '/auth/local')).status, 200);
    const cb = await fetch(base + '/auth/callback?code=bad&state=bad', { redirect: 'manual' });
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/auth/start?e=1');
  } finally { srv.close(); }
});