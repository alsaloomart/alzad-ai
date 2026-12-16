/**
 * المدير المحلي: scrypt، دخول، قفل، وبقاء مسارات إنترَا دون تغيير.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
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

test('scrypt: تحقق صحيح ورفض خاطئ', async () => {
  const hash = await L.hashPassword('correct horse battery');
  assert.match(hash, /^scrypt\$/);
  assert.equal(await L.verifyPassword('correct horse battery', hash), true);
  assert.equal(await L.verifyPassword('wrong', hash), false);
  assert.equal(await L.verifyPassword('x', 'bad-format'), false);
});

test('تطبيع اسم مستخدم عربي بمسافات', () => {
  assert.equal(L.normalizeUsername('  مدير\u200C احتياطي  '), 'مدير احتياطي');
});

function memoryStore() {
  const csrf = new Map();
  const sessions = new Map();
  const admins = new Map();
  admins.set(USER_AR, {
    id: ADMIN_ID, username: USER_AR, passwordHash: '', failedAttempts: 0, lockedUntil: null
  });
  return {
    csrf, sessions, admins,
    async insertCsrf({ tokenHash, expiresAt }) { csrf.set(tokenHash, expiresAt); },
    async claimCsrf(h, now) {
      const exp = csrf.get(h);
      if (!exp || exp <= now) return false;
      csrf.delete(h);
      return true;
    },
    async findLocalAdminByUsername(username) {
      const a = admins.get(username);
      return a ? { ...a } : null;
    },
    async findLocalAdminById(id) {
      for (const a of admins.values()) if (a.id === id) return { ...a };
      return null;
    },
    async recordLocalLoginFailure(id, { now, lockoutAttempts, lockoutMs }) {
      for (const a of admins.values()) {
        if (a.id !== id) continue;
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
    async updateLocalAdminPassword(id, passwordHash) {
      for (const a of admins.values()) if (a.id === id) a.passwordHash = passwordHash;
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
        a = { id: ADMIN_ID, username, passwordHash, failedAttempts: 0, lockedUntil: null };
        admins.set(username, a);
        return { ok: true, id: a.id, created: true };
      }
      a.passwordHash = passwordHash;
      return { ok: true, id: a.id, created: false };
    }
  };
}

async function listen(handler) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

async function bootLocal(extra = {}) {
  const store = memoryStore();
  const goodPass = 'longpassword1';
  store.admins.get(USER_AR).passwordHash = await L.hashPassword(goodPass);
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test'
  });
  cfg.entra = null;
  cfg.muwahid = null;
  const app = createApp({
    cfg, content, store, root, log: quiet, now: () => NOW, fetchImpl: async () => ({ ok: false })
  });
  const { srv, base } = await listen(app);
  cfg.publicOrigin = base;
  return { srv, base, store, goodPass, appOrigin: base };
}

test('دخول محلي ناجح يفتح جلسة admin', async () => {
  const { srv, base, goodPass, appOrigin } = await bootLocal();
  try {
    const g = await fetch(base + '/auth/local');
    assert.equal(g.status, 200);
    const csrfCookie = /art_csrf=([^;]+)/.exec(g.headers.get('set-cookie'))[1];
    const body = new URLSearchParams({ csrf: csrfCookie, username: USER_AR, password: goodPass });
    const p = await fetch(base + '/auth/local', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `art_csrf=${csrfCookie}`, origin: appOrigin, 'sec-fetch-site': 'same-origin' },
      body, redirect: 'manual'
    });
    assert.equal(p.status, 303);
    const sess = /art_session=([^;]+)/.exec(p.headers.get('set-cookie'))[1];
    const me = await (await fetch(base + '/api/auth/me', { headers: { cookie: `art_session=${sess}` } })).json();
    assert.equal(me.authenticated, true);
    assert.equal(me.user.role, 'admin');
    assert.equal(me.user.name, USER_AR);
  } finally { srv.close(); }
});

test('كلمة مرور خاطئة وقفل بعد خمس محاولات', async () => {
  const { srv, base, store, appOrigin } = await bootLocal();
  try {
    for (let i = 0; i < 5; i++) {
      const g = await fetch(base + '/auth/local');
      const csrfCookie = /art_csrf=([^;]+)/.exec(g.headers.get('set-cookie'))[1];
      const body = new URLSearchParams({ csrf: csrfCookie, username: USER_AR, password: 'wrong-pass-' + i });
      const p = await fetch(base + '/auth/local', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `art_csrf=${csrfCookie}`, origin: appOrigin, 'sec-fetch-site': 'same-origin' },
        body
      });
      assert.equal(p.status, 200);
      assert.match(await p.text(), /بيانات الدخول غير صحيحة/);
    }
    const a = store.admins.get(USER_AR);
    assert.equal(a.failedAttempts, 5);
    assert.ok(a.lockedUntil > NOW);
    const g = await fetch(base + '/auth/local');
    const csrfCookie = /art_csrf=([^;]+)/.exec(g.headers.get('set-cookie'))[1];
    const body = new URLSearchParams({ csrf: csrfCookie, username: USER_AR, password: 'longpassword1' });
    const p = await fetch(base + '/auth/local', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `art_csrf=${csrfCookie}`, origin: appOrigin, 'sec-fetch-site': 'same-origin' },
      body
    });
    assert.match(await p.text(), /بيانات الدخول غير صحيحة/);
  } finally { srv.close(); }
});

test('إنترَا مطفأ: /auth/start ما زال 404 و /health ثابت', async () => {
  const { srv, base } = await bootLocal();
  try {
    assert.equal((await fetch(base + '/health')).status, 200);
    const h = await (await fetch(base + '/health')).json();
    assert.equal(h.ok, true);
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
    const startHtml = await startGet.text();
    assert.match(startHtml, /action="\/auth\/start"/);
    assert.equal((await fetch(base + '/auth/local')).status, 200);
    const cb = await fetch(base + '/auth/callback?code=bad&state=bad', { redirect: 'manual' });
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/auth/start?e=1');
  } finally { srv.close(); }
});