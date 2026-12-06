/**
 * اختبارات الخادم: الصحة، الترويسات، المسارات المحجوبة، فصل الزائر/الموظف، سلامة الملفات الثابتة،
 * إلغاء الجلسة الفوري، وبوابة العلم، ودورة دخول موحّد كاملة مقابل بوابة وهمية.
 * اختبارات القاعدة تعمل عند ضبط TEST_DATABASE_URL (قاعدة اختبار فارغة تُمسح).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { loadConfig, MUWAHID_ISSUER } from '../server/config.mjs';
import { loadContent, fullKbFrom } from '../server/kb.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { createPool, migrate, createStore } from '../server/db.mjs';
import { oidcHalfHash } from '../server/muwahid.mjs';
import { fixtureFullKb, SENTINELS } from './helpers/fixture-kb.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = loadContent(root);
const quiet = createLogger('error', { write() {} });
const FORBIDDEN_KEYS = ['operationalPlan', 'letterTemplates', 'tweetTemplates', '_developerNotes', 'entryTemplates', 'templates'];
const EMBED_RE = /<script type="application\/json" id="zadChatKnowledge">([\s\S]*?)<\/script>/;

async function listen(handler) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}
const rawGet = (base, p) => new Promise((resolve, reject) => {
  http.get(base + p, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => resolve({ status: r.statusCode, body: Buffer.concat(c).toString() })); }).on('error', reject);
});
const assertPublicOnly = (kb, label) => {
  for (const k of FORBIDDEN_KEYS) assert.ok(!(k in kb), `${label}: ${k}`);
  assert.ok(kb.entries.every((e) => (e.scope || 'general') === 'general'), `${label}: scope`);
  assert.deepEqual(kb.departmentTemplates || {}, {}, `${label}: departmentTemplates`);
};

test('الملفات الثابتة في المستودع (التي تخدمها Pages) عامة فقط', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const embedded = JSON.parse(EMBED_RE.exec(html)[1]);
  assertPublicOnly(embedded, 'index.html');
  assertPublicOnly(JSON.parse(readFileSync(path.join(root, 'knowledge-base.json'), 'utf8')), 'knowledge-base.json');
  assert.ok(html.length < 6_000_000);
  assert.ok(!/demoAccounts|supervisorAutoLogin|type="password"|msal/i.test(html));
  const full = process.env.TEST_FULL_KB;
  if (full) { // علامات حقيقية من القاعدة الكاملة (خارج المستودع)
    const kb = JSON.parse(readFileSync(full, 'utf8'));
    const picks = [kb.operationalPlan.summary, kb.operationalPlan.projects[0].name, ...kb.entries.filter((e) => (e.scope || 'general') !== 'general').map((e) => e.answer)]
      .filter((x) => typeof x === 'string' && x.length > 40).map((x) => x.slice(0, 60));
    assert.ok(picks.length >= 5);
    const kbFile = readFileSync(path.join(root, 'knowledge-base.json'), 'utf8');
    for (const s of picks) { assert.ok(!html.includes(s), 'index.html leaks'); assert.ok(!kbFile.includes(s), 'knowledge-base.json leaks'); }
  }
});

test('دفاع في العمق: لو أُودعت القاعدة الكاملة بالخطأ في الملفين لا يخدمها الخادم للزائر', async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'art-root-'));
  writeFileSync(path.join(tmp, 'knowledge-base.json'), JSON.stringify(fixtureFullKb()));
  const html = readFileSync(path.join(root, 'index.html'), 'utf8').replace(EMBED_RE, (m) => m.replace(/>[\s\S]*<\/script>/, '>' + JSON.stringify(fixtureFullKb()) + '</script>'));
  writeFileSync(path.join(tmp, 'index.html'), html);
  symlinkSync(path.join(root, 'assets'), path.join(tmp, 'assets'));
  writeFileSync(path.join(tmp, 'package.json'), '{"version":"0"}');
  const { srv, base } = await listen(createApp({ cfg: loadConfig({}), content: loadContent(tmp), root: tmp, log: quiet }));
  try {
    const page = await (await fetch(base + '/')).text();
    const kbText = await (await fetch(base + '/knowledge-base.json')).text();
    for (const s of SENTINELS) { assert.ok(!page.includes(s), 'index ' + s); assert.ok(!kbText.includes(s), 'kb ' + s); }
    assertPublicOnly(JSON.parse(EMBED_RE.exec(page)[1]), 'served index');
    assertPublicOnly(JSON.parse(kbText), 'served kb');
  } finally { srv.close(); }
});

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
      assert.equal((await fetch(base + p, { method: p === '/api/chat' ? 'POST' : 'GET' })).status, 404, p);
    }
    assertPublicOnly(await (await fetch(base + '/knowledge-base.json')).json(), 'visitor kb');
    assert.deepEqual(await (await fetch(base + '/api/auth/me')).json(), { authenticated: false, muwahidEnabled: false, capabilities: { manageTemplates: false } });
    const v = await fetch(base + '/assets/js/zad-search.js', { headers: { Range: 'bytes=0-9' } });
    assert.equal(v.status, 206);
  } finally { srv.close(); }
});

test('تجاوز مسار الأصول: كل الصيغ المشفرة تعيد 404 بلا محتوى', async () => {
  const { srv, base } = await listen(createApp({ cfg: loadConfig({}), content, root, log: quiet }));
  try {
    for (const p of ['/assets/..%2fknowledge-base.json', '/assets/%2e%2e%2fknowledge-base.json',
      '/assets/%2e%2e%2fserver.mjs', '/assets/..%2fpackage.json', '/assets/js/..%2f..%2fserver.mjs', '/assets//etc/passwd', '/assets/%00', '/assets/js/', '/assets/js']) {
      const r = await rawGet(base, p);
      assert.equal(r.status, 404, p);
      assert.ok(!r.body.includes('"entries"') && !r.body.includes('createServer') && !r.body.includes('root:'), p);
    }
  } finally { srv.close(); }
});

test('الإعداد: موحّد مطفأ افتراضياً، وإعداد ناقص = invalid', () => {
  assert.equal(loadConfig({}).muwahidState, 'off');
  assert.equal(loadConfig({ MUWAHID_ENABLED: 'true' }).muwahidState, 'invalid');
});

test('العلم مطفأ: كل مسارات /auth/* تعيد 404 (ومنها logout وpending) ولا جلسة', async () => {
  const { srv, base } = await listen(createApp({ cfg: loadConfig({}), content, root, log: quiet }));
  try {
    for (const [m, p] of [['GET', '/auth/start'], ['POST', '/auth/start'], ['GET', '/auth/callback?code=a&state=b'], ['POST', '/auth/logout'], ['GET', '/auth/pending'], ['GET', '/auth/anything']]) {
      const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { 'x-requested-with': 'zad' } });
      assert.equal(r.status, 404, m + ' ' + p);
      assert.equal(r.headers.get('set-cookie'), null, p);
    }
  } finally { srv.close(); }
});

const DB = process.env.TEST_DATABASE_URL;
const skipDb = !DB && 'TEST_DATABASE_URL غير مضبوط';
const APP_ORIGIN = 'https://art.example.test';

async function setup(clock) {
  const client = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portal = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portalJwk = { ...portal.publicKey.export({ format: 'jwk' }), kid: 'portal-1', alg: 'RS256', use: 'sig' };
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
  await migrate(pool, quiet);
  const store = createStore(pool);
  await pool.query(`INSERT INTO art_staff (email, name, role, departments) VALUES ('media.staff@example.invalid', 'موظف إعلام', 'media', '["media"]')`);

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const st = { current: { sub: 'sub-1', email: 'Media.Staff@example.invalid', nonce: null }, admissionAllowed: true, admissionCalls: 0 };
  const fetchImpl = async (url, init) => {
    const u = String(url);
    assert.equal(init.redirect, 'error');
    if (u === MUWAHID_ISSUER + '/token') {
      const f = new URLSearchParams(init.body);
      const [h, p, s] = f.get('client_assertion').split('.');
      assert.ok(verify('RSA-SHA256', Buffer.from(h + '.' + p), client.publicKey, Buffer.from(s, 'base64url')));
      const now = Math.floor(Date.now() / 1000);
      const access = 'access-' + st.current.sub;
      const payload = { iss: MUWAHID_ISSUER, sub: st.current.sub, aud: env.MUWAHID_CLIENT_ID, iat: now, exp: now + 300, nonce: st.current.nonce,
        email: st.current.email, email_verified: true, at_hash: oidcHalfHash(access) };
      const input = b64({ alg: 'RS256', kid: 'portal-1', typ: 'JWT' }) + '.' + b64(payload);
      const idt = input + '.' + sign('RSA-SHA256', Buffer.from(input), portal.privateKey).toString('base64url');
      return new Response(JSON.stringify({ access_token: access, token_type: 'Bearer', expires_in: 900, scope: 'muwahid:app_access', id_token: idt }), { status: 200 });
    }
    if (u === MUWAHID_ISSUER + '/jwks') return new Response(JSON.stringify({ keys: [portalJwk] }), { status: 200 });
    if (u === 'https://portal.alzaad.org.sa/api/oidc-app-access') {
      st.admissionCalls++;
      const sub = init.headers.Authorization.replace('Bearer access-', '');
      return new Response(JSON.stringify({ schema_version: '1.0', iss: MUWAHID_ISSUER, aud: env.MUWAHID_RESOURCE, client_id: env.MUWAHID_CLIENT_ID,
        app_id: env.MUWAHID_APP_ID, sub, active: true, session_active: true, app_allowed: st.admissionAllowed }), { status: 200 });
    }
    throw new Error('unexpected ' + u);
  };
  const { srv, base } = await listen(createApp({ cfg, content, fullKb: fullKbFrom(store, 0), store, pool, fetchImpl, root, log: quiet, now: clock }));

  const startForm = async () => {
    const s = await fetch(base + '/auth/start');
    assert.equal(s.status, 200);
    assert.match(s.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    return { cookie: s.headers.get('set-cookie').split(';')[0], csrf: /name="csrf" value="([^"]+)"/.exec(await s.text())[1] };
  };
  const post = (f, { cookie = f.cookie, origin = APP_ORIGIN, csrf = f.csrf, extra = {} } = {}) => fetch(base + '/auth/start', {
    method: 'POST', redirect: 'manual',
    headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}), 'content-type': 'application/x-www-form-urlencoded', ...extra }, body: 'csrf=' + (csrf || '')
  });
  const login = async () => {
    const f = await startForm();
    const p = await post(f);
    assert.equal(p.status, 303);
    const az = new URL(p.headers.get('location'));
    assert.equal(az.origin + az.pathname, MUWAHID_ISSUER + '/auth');
    assert.equal(az.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(az.searchParams.get('scope'), 'openid email muwahid:app_access');
    st.current.nonce = az.searchParams.get('nonce');
    const state = az.searchParams.get('state');
    const cb = await fetch(`${base}/auth/callback?code=code-123&state=${state}&iss=${encodeURIComponent(MUWAHID_ISSUER)}`, { redirect: 'manual' });
    const replay = await fetch(`${base}/auth/callback?code=code-123&state=${state}`, { redirect: 'manual' });
    assert.equal(replay.headers.get('location'), '/auth/start?e=1');
    return cb;
  };
  const me = async (sess) => (await fetch(base + '/api/auth/me', { headers: sess ? { cookie: sess } : {} })).json();
  const kb = async (sess) => (await fetch(base + '/knowledge-base.json', { headers: sess ? { cookie: sess } : {} })).text();
  return { base, srv, pool, store, st, login, startForm, post, me, kb, close: async () => { srv.close(); await pool.end(); } };
}

test('دورة دخول موحّد كاملة + جلسة موظف + طلب معلّق + خروج', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    const cb = await t.login();
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/');
    assert.match(cb.headers.get('set-cookie'), /^art_session=[A-Za-z0-9_-]{43,}; Path=\/; HttpOnly; SameSite=Lax/);
    const sess = cb.headers.get('set-cookie').split(';')[0];
    const me = await t.me(sess);
    assert.equal(me.authenticated, true);
    assert.equal(me.user.role, 'media');
    assert.equal(me.user.email, 'media.staff@example.invalid');
    assert.equal((await t.pool.query('SELECT count(*)::int n FROM art_identity_links')).rows[0].n, 1);

    assert.equal((await fetch(t.base + '/auth/logout', { method: 'POST', headers: { cookie: sess, 'x-requested-with': 'zad' } })).status, 200);
    assert.equal((await t.me(sess)).authenticated, false);
    assert.equal((await fetch(t.base + '/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403);

    t.st.current = { sub: 'sub-unknown', email: 'stranger@example.invalid', nonce: null };
    const cb2 = await t.login();
    assert.equal(cb2.headers.get('location'), '/auth/pending');
    assert.equal(cb2.headers.get('set-cookie'), null);
    assert.equal((await t.pool.query('SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL')).rows[0].n, 1);
    assert.equal((await fetch(t.base + '/auth/pending')).status, 200);
  } finally { await t.close(); }
});

test('بدء الدخول: CSRF/Origin عبر الخادم الكامل، كل خرق يعيد e=1 بلا تحويل لموحّد', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    const denied = async (name, r) => { assert.equal(r.status, 303, name); assert.equal(r.headers.get('location'), '/auth/start?e=1', name); };
    let f = await t.startForm();
    await denied('بلا Origin', await t.post(f, { origin: null }));
    f = await t.startForm();
    await denied('Origin أجنبي', await t.post(f, { origin: 'https://evil.example' }));
    f = await t.startForm();
    await denied('بلا كوكي CSRF', await t.post(f, { cookie: null }));
    f = await t.startForm();
    await denied('CSRF مختلف', await t.post(f, { csrf: 'A'.repeat(43) }));
    f = await t.startForm();
    await denied('Sec-Fetch-Site عبر المواقع', await t.post(f, { extra: { 'sec-fetch-site': 'cross-site' } }));
    f = await t.startForm();
    assert.match((await t.post(f)).headers.get('location'), /^https:\/\/portal\.alzaad\.org\.sa\/api\/oidc\/auth\?/);
    await denied('إعادة استخدام نفس CSRF', await t.post(f));
    assert.equal((await t.pool.query('SELECT count(*)::int n FROM art_auth_attempts')).rows[0].n, 1);
  } finally { await t.close(); }
});

test('إلغاء الجلسة فوري حتى بعد تسخين الذاكرة المؤقتة', { skip: skipDb }, async () => {
  const clock = { t: Date.now() };
  const t = await setup(() => clock.t);
  try {
    const mk = async () => { t.st.current = { sub: 'sub-1', email: 'media.staff@example.invalid', nonce: null }; return (await t.login()).headers.get('set-cookie').split(';')[0]; };
    const warm = async (s) => { assert.equal((await t.me(s)).authenticated, true); assert.equal((await t.me(s)).authenticated, true); await t.kb(s); };

    // revoked_at
    let s = await mk(); await warm(s);
    await t.pool.query('UPDATE art_sessions SET revoked_at = now()');
    assert.equal((await t.me(s)).authenticated, false);
    // expires_at
    s = await mk(); await warm(s);
    await t.pool.query("UPDATE art_sessions SET expires_at = to_timestamp(0) WHERE revoked_at IS NULL");
    assert.equal((await t.me(s)).authenticated, false);
    // access_expires_at
    s = await mk(); await warm(s);
    await t.pool.query("UPDATE art_sessions SET access_expires_at = to_timestamp(0) WHERE revoked_at IS NULL AND expires_at > now()");
    assert.equal((await t.me(s)).authenticated, false);
    // تعطيل الموظف
    s = await mk(); await warm(s);
    await t.pool.query('UPDATE art_staff SET is_active = false');
    assert.equal((await t.me(s)).authenticated, false);
    await t.store.setFullKb(fixtureFullKb());
    const body = await t.kb(s);
    for (const x of SENTINELS) assert.ok(!body.includes(x), 'staff معطّل: ' + x);
    await t.pool.query('UPDATE art_staff SET is_active = true');

    // سحب السماح من موحّد: بيانات الموظفين تُمنع فوراً، وحالة me خلال 15 ث
    s = await mk(); await warm(s);
    assert.ok((await t.kb(s)).includes('SENTINEL_PLAN_9f3a'));
    t.st.admissionAllowed = false;
    for (const x of SENTINELS) assert.ok(!(await t.kb(s)).includes(x), 'سُحب السماح: ' + x);
    clock.t += 16_000;
    assert.equal((await t.me(s)).authenticated, false);
    t.st.admissionAllowed = true;
  } finally { await t.close(); }
});

test('قاعدة الموظفين الكاملة من PostgreSQL: للموظف فقط، والزائر لا يراها في أي مسار', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    await t.store.setFullKb(fixtureFullKb());
    const visitorKb = await t.kb(null);
    const visitorHtml = await (await fetch(t.base + '/')).text();
    const forged = 'art_session=' + 'A'.repeat(43);
    for (const body of [visitorKb, visitorHtml, await t.kb(forged), await (await fetch(t.base + '/', { headers: { cookie: forged } })).text()]) {
      for (const x of SENTINELS) assert.ok(!body.includes(x), 'تسرّب للزائر: ' + x);
    }
    t.st.current = { sub: 'sub-1', email: 'media.staff@example.invalid', nonce: null };
    const sess = (await t.login()).headers.get('set-cookie').split(';')[0];
    const staffKb = JSON.parse(await t.kb(sess));
    assert.ok(staffKb.operationalPlan && staffKb.letterTemplates && staffKb.tweetTemplates);
    assert.equal((await fetch(t.base + '/knowledge-base.json', { headers: { cookie: sess } })).headers.get('cache-control'), 'private, no-store');
    const staffHtml = await (await fetch(t.base + '/', { headers: { cookie: sess } })).text();
    for (const x of SENTINELS) assert.ok(!staffHtml.includes(x), 'الصفحة لا تحمل بيانات الموظفين حتى للموظف: ' + x);
    // بلا استيراد: الموظف يحصل على العامة (لا خطأ)
    await t.pool.query('DELETE FROM art_kb');
    assertPublicOnly(JSON.parse(await t.kb(sess)), 'staff without import');
  } finally { await t.close(); }
});
