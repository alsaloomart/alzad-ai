/**
 * اختبارات الخادم: الصحة، الترويسات الأمنية، المسارات المحجوبة، فصل الزائر/الموظف،
 * ودورة دخول موحّد كاملة مقابل بوابة وهمية (مفاتيح RSA مولّدة وقت الاختبار).
 * اختبارات القاعدة تعمل عند ضبط TEST_DATABASE_URL فقط (قاعدة اختبار فارغة).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, createPublicKey, sign, verify, randomUUID } from 'node:crypto';
import { loadConfig, MUWAHID_ISSUER } from '../server/config.mjs';
import { loadContent } from '../server/kb.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { createPool, migrate, createStore } from '../server/db.mjs';
import { oidcHalfHash } from '../server/muwahid.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = loadContent(root);
const quiet = createLogger('error', { write() {} });

async function listen(handler) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

test('وضع الزائر بلا قاعدة: الصحة والترويسات والمسارات المحجوبة', async () => {
  const cfg = loadConfig({ PORT: '0' });
  const { srv, base } = await listen(createApp({ cfg, content, root, log: quiet }));
  try {
    const h = await fetch(base + '/health');
    assert.equal(h.status, 200);
    const hj = await h.json();
    assert.equal(hj.ok, true); assert.equal(hj.muwahid, 'off'); assert.equal(hj.ai, 'postponed');
    assert.match(h.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(h.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(h.headers.get('x-frame-options'), 'DENY');
    for (const p of ['/api/chat', '/chat-worker.js', '/wrangler.toml', '/HANDOFF.md', '/package.json', '/server.mjs', '/db/migrations/001_init.sql', '/.env', '/.git/config']) {
      const r = await fetch(base + p, { method: p === '/api/chat' ? 'POST' : 'GET' });
      assert.equal(r.status, 404, p);
    }
    const trav = await new Promise((res) => http.get(base + '/assets/../server.mjs', (r) => { r.resume(); res(r.statusCode); }));
    assert.equal(trav, 404);
    const kb = await (await fetch(base + '/knowledge-base.json')).json();
    assert.ok(!('operationalPlan' in kb) && !('letterTemplates' in kb) && !('tweetTemplates' in kb) && !('_developerNotes' in kb));
    assert.ok(kb.entries.every((e) => (e.scope || 'general') === 'general'));
    const me = await (await fetch(base + '/api/auth/me')).json();
    assert.deepEqual(me, { authenticated: false, muwahidEnabled: false });
    assert.equal((await fetch(base + '/auth/start')).status, 404);
    const html = await (await fetch(base + '/')).text();
    assert.ok(!html.includes('zad2026') && !html.includes('supervisorAutoLogin'));
    const v = await fetch(base + '/assets/js/zad-search.js', { headers: { Range: 'bytes=0-9' } });
    assert.equal(v.status, 206);
  } finally { srv.close(); }
});

test('الإعداد: موحّد مطفأ افتراضياً، وإعداد ناقص = invalid', () => {
  assert.equal(loadConfig({}).muwahidState, 'off');
  assert.equal(loadConfig({ MUWAHID_ENABLED: 'true' }).muwahidState, 'invalid');
});

const DB = process.env.TEST_DATABASE_URL;
test('دورة دخول موحّد كاملة + جلسة موظف + طلب معلّق', { skip: !DB && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const client = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portal = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portalJwk = { ...portal.publicKey.export({ format: 'jwk' }), kid: 'portal-1', alg: 'RS256', use: 'sig' };
  const APP_ORIGIN = 'https://art.example.test';
  const env = {
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: DB, SESSION_SECRET: 'x'.repeat(48),
    MUWAHID_ENABLED: 'true', MUWAHID_ENV: 'staging', MUWAHID_CLIENT_ID: 'art-test-client', MUWAHID_APP_ID: randomUUID(),
    MUWAHID_ISSUER, MUWAHID_RESOURCE: 'https://portal.alzaad.org.sa/apps/art', MUWAHID_REDIRECT_URI: APP_ORIGIN + '/auth/callback',
    MUWAHID_START_URL: APP_ORIGIN + '/auth/start', MUWAHID_KID: 'art-key-1', MUWAHID_REQUEST_EMAIL_SCOPE: 'true',
    MUWAHID_PRIVATE_KEY_PEM: client.privateKey.export({ type: 'pkcs8', format: 'pem' })
  };
  const cfg = loadConfig(env);
  assert.equal(cfg.muwahidState, 'on');

  const pool = createPool(cfg);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool, quiet);
  await migrate(pool, quiet); // مرتين: الترحيل لا يتكرر
  const store = createStore(pool);
  await pool.query(`INSERT INTO art_staff (email, name, role, departments) VALUES ('media.staff@example.invalid', 'موظف إعلام', 'media', '["media"]')`);

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  let current = { sub: 'sub-1', email: 'Media.Staff@example.invalid', nonce: null };
  let admissionAllowed = true;
  const fetchImpl = async (url, init) => {
    const u = String(url);
    assert.equal(init.redirect, 'error');
    if (u === MUWAHID_ISSUER + '/token') {
      const f = new URLSearchParams(init.body);
      const [h, p, s] = f.get('client_assertion').split('.');
      assert.ok(verify('RSA-SHA256', Buffer.from(h + '.' + p), client.publicKey, Buffer.from(s, 'base64url')));
      assert.ok(f.get('code_verifier').length >= 43);
      const now = Math.floor(Date.now() / 1000);
      const access = 'access-' + current.sub;
      const payload = { iss: MUWAHID_ISSUER, sub: current.sub, aud: env.MUWAHID_CLIENT_ID, iat: now, exp: now + 300, nonce: current.nonce,
        email: current.email, email_verified: true, at_hash: oidcHalfHash(access) };
      const input = b64({ alg: 'RS256', kid: 'portal-1', typ: 'JWT' }) + '.' + b64(payload);
      const idt = input + '.' + sign('RSA-SHA256', Buffer.from(input), portal.privateKey).toString('base64url');
      return new Response(JSON.stringify({ access_token: access, token_type: 'Bearer', expires_in: 900, scope: 'muwahid:app_access', id_token: idt }), { status: 200 });
    }
    if (u === MUWAHID_ISSUER + '/jwks') return new Response(JSON.stringify({ keys: [portalJwk] }), { status: 200 });
    if (u === 'https://portal.alzaad.org.sa/api/oidc-app-access') {
      const sub = init.headers.Authorization.replace('Bearer access-', '');
      return new Response(JSON.stringify({ schema_version: '1.0', iss: MUWAHID_ISSUER, aud: env.MUWAHID_RESOURCE, client_id: env.MUWAHID_CLIENT_ID,
        app_id: env.MUWAHID_APP_ID, sub, active: true, session_active: true, app_allowed: admissionAllowed }), { status: 200 });
    }
    throw new Error('unexpected ' + u);
  };

  const { srv, base } = await listen(createApp({ cfg, content, store, pool, fetchImpl, root, log: quiet }));
  const login = async () => {
    const s = await fetch(base + '/auth/start');
    assert.equal(s.status, 200);
    const csrfCookie = s.headers.get('set-cookie').split(';')[0];
    assert.match(s.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    const csrf = /name="csrf" value="([^"]+)"/.exec(await s.text())[1];
    // بلا Origin: مرفوض
    const bad = await fetch(base + '/auth/start', { method: 'POST', redirect: 'manual', headers: { cookie: csrfCookie, 'content-type': 'application/x-www-form-urlencoded' }, body: 'csrf=' + csrf });
    assert.equal(bad.headers.get('location'), '/auth/start?e=1');
    const s2 = await fetch(base + '/auth/start');
    const ck2 = s2.headers.get('set-cookie').split(';')[0];
    const csrf2 = /name="csrf" value="([^"]+)"/.exec(await s2.text())[1];
    const p = await fetch(base + '/auth/start', { method: 'POST', redirect: 'manual',
      headers: { cookie: ck2, origin: APP_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' }, body: 'csrf=' + csrf2 });
    assert.equal(p.status, 303);
    const az = new URL(p.headers.get('location'));
    assert.equal(az.origin + az.pathname, MUWAHID_ISSUER + '/auth');
    assert.equal(az.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(az.searchParams.get('scope'), 'openid email muwahid:app_access');
    current.nonce = az.searchParams.get('nonce');
    const state = az.searchParams.get('state');
    const cb = await fetch(`${base}/auth/callback?code=code-123&state=${state}&iss=${encodeURIComponent(MUWAHID_ISSUER)}`, { redirect: 'manual' });
    // إعادة استخدام نفس state مرفوضة
    const replay = await fetch(`${base}/auth/callback?code=code-123&state=${state}`, { redirect: 'manual' });
    assert.equal(replay.headers.get('location'), '/auth/start?e=1');
    return cb;
  };

  try {
    const cb = await login();
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/');
    const sc = cb.headers.get('set-cookie');
    assert.match(sc, /^art_session=[A-Za-z0-9_-]{43,}; Path=\/; HttpOnly; SameSite=Lax/);
    const sess = sc.split(';')[0];
    const me = await (await fetch(base + '/api/auth/me', { headers: { cookie: sess } })).json();
    assert.equal(me.authenticated, true);
    assert.equal(me.user.role, 'media');
    assert.equal(me.user.email, 'media.staff@example.invalid');
    const kb = await (await fetch(base + '/knowledge-base.json', { headers: { cookie: sess } })).json();
    assert.ok('operationalPlan' in kb, 'الموظف يرى الخطة');
    const link = await pool.query('SELECT count(*)::int n FROM art_identity_links');
    assert.equal(link.rows[0].n, 1);

    // تسجيل الخروج يلغي الجلسة
    const lo = await fetch(base + '/auth/logout', { method: 'POST', headers: { cookie: sess, 'x-requested-with': 'zad' } });
    assert.equal(lo.status, 200);
    const me2 = await (await fetch(base + '/api/auth/me', { headers: { cookie: sess } })).json();
    assert.equal(me2.authenticated, false);
    const lo403 = await fetch(base + '/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } });
    assert.equal(lo403.status, 403);

    // هوية بلا موظف مطابق → طلب معلّق بلا جلسة
    current = { sub: 'sub-unknown', email: 'stranger@example.invalid', nonce: null };
    const cb2 = await login();
    assert.equal(cb2.headers.get('location'), '/auth/pending');
    assert.equal(cb2.headers.get('set-cookie'), null);
    const pend = await pool.query('SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL');
    assert.equal(pend.rows[0].n, 1);

    // سحب السماح من موحّد يُبطل الجلسة الحيّة
    current = { sub: 'sub-1', email: 'media.staff@example.invalid', nonce: null };
    const cb3 = await login();
    const sess3 = cb3.headers.get('set-cookie').split(';')[0];
    admissionAllowed = false;
    const me3 = await (await fetch(base + '/api/auth/me', { headers: { cookie: sess3 } })).json();
    assert.equal(me3.authenticated, false);
  } finally {
    srv.close();
    await pool.end();
  }
});
