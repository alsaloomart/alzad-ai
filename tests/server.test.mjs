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
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync, symlinkSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { loadConfig, MUWAHID_ISSUER } from '../server/config.mjs';
import { loadContent, fullKbFrom } from '../server/kb.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { createPool, migrate, createStore } from '../server/db.mjs';
import { oidcHalfHash, sha256Hex, randomToken } from '../server/muwahid.mjs';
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
    for (const [m, p] of [['GET', '/auth/start'], ['POST', '/auth/start'], ['GET', '/auth/callback?code=a&state=b'], ['GET', '/auth/pending'], ['GET', '/auth/anything']]) {
      const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { 'x-requested-with': 'zad' } });
      assert.equal(r.status, 404, m + ' ' + p);
      assert.equal(r.headers.get('set-cookie'), null, p);
    }
    assert.equal((await fetch(base + '/auth/logout', { method: 'POST', redirect: 'manual', headers: { 'x-requested-with': 'zad', 'sec-fetch-site': 'same-origin' } })).status, 200);
    assert.equal((await fetch(base + '/auth/local')).status, 503);
  } finally { srv.close(); }
});

const DB = process.env.TEST_DATABASE_URL;
const skipDb = !DB && 'TEST_DATABASE_URL غير مضبوط';
const APP_ORIGIN = 'https://art.example.test';

async function setup(clock, opts = {}) {
  const client = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portal = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const portalJwk = { ...portal.publicKey.export({ format: 'jwk' }), kid: 'portal-1', alg: 'RS256', use: 'sig' };
  const env = {
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: DB, SESSION_SECRET: 'x'.repeat(48),
    MUWAHID_ENABLED: 'true', MUWAHID_ENV: 'staging', MUWAHID_CLIENT_ID: 'art-test-client', MUWAHID_APP_ID: randomUUID(),
    MUWAHID_ISSUER, MUWAHID_RESOURCE: 'https://portal.alzaad.org.sa/apps/art', MUWAHID_REDIRECT_URI: APP_ORIGIN + '/auth/muwahid/callback',
    MUWAHID_START_URL: APP_ORIGIN + '/auth/muwahid/start', MUWAHID_KID: 'art-key-1', MUWAHID_REQUEST_EMAIL_SCOPE: 'true',
    MUWAHID_PRIVATE_KEY_PEM: client.privateKey.export({ type: 'pkcs8', format: 'pem' }), ...(opts.env || {})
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
  const st = { current: { sub: 'sub-1', email: 'Media.Staff@example.invalid', nonce: null, emailVerified: true }, admissionAllowed: true, admissionCalls: 0 };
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
        email: st.current.email, at_hash: oidcHalfHash(access), ...(st.current.claims || {}) };
      /* موحّد الحي لا يرسل email_verified: يُضاف فقط إن حدّده الاختبار. */
      if (st.current.emailVerified !== undefined) payload.email_verified = st.current.emailVerified;
      const input = b64({ alg: 'RS256', kid: 'portal-1', typ: 'JWT' }) + '.' + b64(payload);
      const idt = input + '.' + sign('RSA-SHA256', Buffer.from(input), portal.privateKey).toString('base64url');
      return new Response(JSON.stringify({ access_token: access, token_type: 'Bearer', expires_in: 900, scope: st.tokenScope || 'muwahid:app_access', id_token: idt }), { status: 200 });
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
    const s = await fetch(base + '/auth/muwahid/start');
    assert.equal(s.status, 200);
    assert.match(s.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    return { cookie: s.headers.get('set-cookie').split(';')[0], csrf: /name="csrf" value="([^"]+)"/.exec(await s.text())[1] };
  };
  const post = (f, { cookie = f.cookie, origin = APP_ORIGIN, csrf = f.csrf, extra = {} } = {}) => fetch(base + '/auth/muwahid/start', {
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
    const cb = await fetch(`${base}/auth/muwahid/callback?code=code-123&state=${state}&iss=${encodeURIComponent(MUWAHID_ISSUER)}${st.callbackExtra || ''}`, { redirect: 'manual' });
    const replay = await fetch(`${base}/auth/muwahid/callback?code=code-123&state=${state}`, { redirect: 'manual' });
    assert.equal(replay.headers.get('location'), '/auth/muwahid/start?e=1');
    return cb;
  };
  const me = async (sess) => (await fetch(base + '/api/auth/me', { headers: sess ? { cookie: sess } : {} })).json();
  const kb = async (sess) => (await fetch(base + '/knowledge-base.json', { headers: sess ? { cookie: sess } : {} })).text();
  return { base, srv, pool, store, st, login, startForm, post, me, kb, env, close: async () => { srv.close(); await pool.end(); } };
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
    assert.equal(cb2.headers.get('location'), '/auth/muwahid/pending');
    assert.equal(cb2.headers.get('set-cookie'), null);
    assert.equal((await t.pool.query('SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL')).rows[0].n, 1);
    assert.equal((await fetch(t.base + '/auth/muwahid/pending')).status, 200);
  } finally { await t.close(); }
});

test('بدء الدخول: CSRF/Origin عبر الخادم الكامل، كل خرق يعيد e=1 بلا تحويل لموحّد', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    const denied = async (name, r) => { assert.equal(r.status, 303, name); assert.equal(r.headers.get('location'), '/auth/muwahid/start?e=1', name); };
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

/* ===================== ART/164: دخول موحّد المباشر بالبريد (مطابق لمقياس #89/#90/#91) ===================== */
const sessOf = (cb) => cb.headers.get('set-cookie').split(';')[0];
const addStaff = (t, email, extra = {}) => t.pool.query(
  `INSERT INTO art_staff (email, name, role, departments, is_active) VALUES ($1, $2, $3, $4::jsonb, $5) RETURNING id`,
  [email, extra.name || 'موظف', extra.role || 'staff', JSON.stringify(extra.departments || ['media']), extra.active !== false]).then((r) => r.rows[0].id);
const count = async (t, sql, args = []) => (await t.pool.query(sql, args)).rows[0].n;
const api = (t, sess) => async (p, body) => {
  const r = await fetch(t.base + p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie: sess, origin: APP_ORIGIN, 'x-requested-with': 'zad', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

test('ART/164: الدخول الحي كما يرسله موحّد (بلا email_verified، مع scope على الرجوع وفي الرمز) يربط بالبريد ويدخل', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    t.st.current = { sub: 'live-1', email: 'Media.Staff@example.invalid', nonce: null };
    t.st.tokenScope = 'openid email muwahid:app_access';
    t.st.callbackExtra = '&scope=openid%20email%20muwahid%3Aapp_access';
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/');
    assert.equal((await t.me(sessOf(cb))).authenticated, true);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links'), 1);
    assert.equal(await count(t, `SELECT count(*)::int n FROM art_audit_events WHERE action = 'identity.link'`), 1);
    // الدخول الثاني بالرابط نفسه (بلا مطابقة بريد) يعمل ولو تغيّر البريد في موحّد
    t.st.current = { sub: 'live-1', email: 'changed@example.invalid', nonce: null };
    assert.equal((await t.login()).headers.get('location'), '/');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links'), 1);
  } finally { await t.close(); }
});

test('ART/164: طلب معلّق قديم يُغلق (لا يُحذف) عند أول دخول ناجح لنفس الهوية', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    t.st.current = { sub: 'late-1', email: 'late.joiner@example.invalid', nonce: null };
    assert.equal((await t.login()).headers.get('location'), '/auth/muwahid/pending');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL'), 1);
    const sid = await addStaff(t, 'late.joiner@example.invalid');
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL'), 0);
    const closed = (await t.pool.query('SELECT decision, staff_id FROM art_access_requests')).rows;
    assert.deepEqual(closed.map((r) => [r.decision, r.staff_id]), [['APPROVED', sid]]);
  } finally { await t.close(); }
});

test('ART/164: بريد quick-… أو email_synthetic لا يربط ولا يدخل حتى لو طابق موظفًا، ولا يُنشأ حساب', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    const quick = 'quick-' + 'a'.repeat(52) + '@alzaad.org.sa';
    await addStaff(t, quick);
    const staffBefore = await count(t, 'SELECT count(*)::int n FROM art_staff');
    t.st.current = { sub: 'q-1', email: quick, nonce: null, emailVerified: false };
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/auth/muwahid/pending');
    assert.equal(cb.headers.get('set-cookie'), null);
    // علم email_synthetic مع بريد يطابق موظفًا حقيقيًا
    t.st.current = { sub: 'q-2', email: 'media.staff@example.invalid', nonce: null, claims: { email_synthetic: true, email_source: 'synthetic' } };
    const cb2 = await t.login();
    assert.equal(cb2.headers.get('location'), '/auth/muwahid/pending');
    // email_verified=false صريح مع بريد حقيقي: يُرفض أيضًا
    t.st.current = { sub: 'q-3', email: 'media.staff@example.invalid', nonce: null, emailVerified: false };
    assert.equal((await t.login()).headers.get('location'), '/auth/muwahid/pending');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links'), 0);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_staff'), staffBefore, 'لا إنشاء تلقائي');
    const reqs = (await t.pool.query('SELECT subject, email FROM art_access_requests ORDER BY subject')).rows;
    assert.equal(reqs.find((r) => r.subject === 'q-1').email, null, 'البريد الاصطناعي لا يُخزَّن للعرض');
  } finally { await t.close(); }
});

test('ART/164: مفتاح MUWAHID_TRUST_EMAIL=false يطفئ الربط بالبريد كليًا، والروابط القائمة تعمل', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now(), { env: { MUWAHID_TRUST_EMAIL: 'false' } });
  try {
    t.st.current = { sub: 'off-1', email: 'media.staff@example.invalid', nonce: null, emailVerified: true };
    assert.equal((await t.login()).headers.get('location'), '/auth/muwahid/pending');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links'), 0);
    const sid = (await t.pool.query(`SELECT id FROM art_staff WHERE email = 'media.staff@example.invalid'`)).rows[0].id;
    await t.pool.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [MUWAHID_ISSUER, 'off-1', sid]);
    assert.equal((await t.login()).headers.get('location'), '/');
  } finally { await t.close(); }
});

test('ART/164: موظف موقوف يُمنع برسالة واضحة، ولا يُنشأ له طلب', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    await addStaff(t, 'stopped@example.invalid', { active: false });
    t.st.current = { sub: 'in-1', email: 'stopped@example.invalid', nonce: null };
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/auth/muwahid/start?e=inactive');
    assert.equal(cb.headers.get('set-cookie'), null);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_access_requests'), 0);
    assert.match(await (await fetch(t.base + '/auth/muwahid/start?e=inactive')).text(), /موقوف/);
  } finally { await t.close(); }
});

test('ART/164: هوية موحّد ثانية لنفس الموظف ترفض (conflict)، وبعد فك الربط من المدير يعمل الربط بالبريد من جديد', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    const adminId = await addStaff(t, 'boss@example.invalid', { role: 'admin', departments: '*' });
    t.st.current = { sub: 'boss-1', email: 'boss@example.invalid', nonce: null };
    const adminSess = sessOf(await t.login());
    t.st.current = { sub: 'sub-A', email: 'media.staff@example.invalid', nonce: null };
    assert.equal((await t.login()).headers.get('location'), '/');
    t.st.current = { sub: 'sub-B', email: 'media.staff@example.invalid', nonce: null };
    const bad = await t.login();
    assert.equal(bad.headers.get('location'), '/auth/muwahid/start?e=conflict');
    assert.equal(bad.headers.get('set-cookie'), null);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links'), 2);

    const a = api(t, adminSess);
    const list = await a('/api/admin/staff');
    assert.equal(list.status, 200);
    assert.equal(list.json.muwahid.enabled, true);
    assert.equal(list.json.muwahid.trustEmail, true);
    assert.equal(list.json.muwahid.links.length, 2);
    assert.match(list.json.muwahid.thumbprint, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(!JSON.stringify(list.json).includes('PRIVATE KEY'));
    const mediaId = (await t.pool.query(`SELECT id FROM art_staff WHERE email = 'media.staff@example.invalid'`)).rows[0].id;
    const un = await a('/api/admin/muwahid/links/' + mediaId + '/unlink', {});
    assert.equal(un.status, 200);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links WHERE staff_id = $1', [mediaId]), 0);
    assert.equal(await count(t, `SELECT count(*)::int n FROM art_audit_events WHERE action = 'identity.unlink'`), 1);
    assert.equal((await a('/api/admin/muwahid/links/' + mediaId + '/unlink', {})).status, 404, 'فك ثانٍ: غير موجود');
    // بعد الفك: هوية sub-B تُربط بالبريد
    assert.equal((await t.login()).headers.get('location'), '/');
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links WHERE staff_id = $1', [mediaId]), 1);
    // مدير الجلسة نفسه لم يتأثر، وغير المدير لا يصل لمسارات الربط
    assert.equal((await t.me(adminSess)).authenticated, true);
    assert.ok(adminId);
    const staffSess = sessOf(await t.login());
    assert.equal((await api(t, staffSess)('/api/admin/muwahid/links/' + mediaId + '/unlink', {})).status, 403);
  } finally { await t.close(); }
});

test('ART/164: فك الربط يُلغي جلسات موحّد للموظف فورًا', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    await addStaff(t, 'boss@example.invalid', { role: 'admin', departments: '*' });
    t.st.current = { sub: 'boss-1', email: 'boss@example.invalid', nonce: null };
    const adminSess = sessOf(await t.login());
    t.st.current = { sub: 'sub-A', email: 'media.staff@example.invalid', nonce: null };
    const s = sessOf(await t.login());
    assert.equal((await t.me(s)).authenticated, true);
    const mediaId = (await t.pool.query(`SELECT id FROM art_staff WHERE email = 'media.staff@example.invalid'`)).rows[0].id;
    assert.equal((await api(t, adminSess)('/api/admin/muwahid/links/' + mediaId + '/unlink', {})).status, 200);
    assert.equal((await t.me(s)).authenticated, false);
  } finally { await t.close(); }
});

test('ART/164: ربط طلب معلّق بموظف موجود من المدير (بدل إنشاء موظف)، وحراسه', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    await addStaff(t, 'boss@example.invalid', { role: 'admin', departments: '*' });
    t.st.current = { sub: 'boss-1', email: 'boss@example.invalid', nonce: null };
    const adminSess = sessOf(await t.login());
    // بريد موحّد لا يطابق أي موظف: طلب معلّق
    t.st.current = { sub: 'odd-1', email: 'personal.mail@example.invalid', nonce: null };
    assert.equal((await t.login()).headers.get('location'), '/auth/muwahid/pending');
    const a = api(t, adminSess);
    const before = await a('/api/admin/staff');
    const reqRow = before.json.requests.find((r) => r.email === 'personal.mail@example.invalid');
    assert.equal(reqRow.provider, 'muwahid');
    assert.deepEqual(reqRow.candidates, []);
    const mediaId = (await t.pool.query(`SELECT id FROM art_staff WHERE email = 'media.staff@example.invalid'`)).rows[0].id;
    const stopped = await addStaff(t, 'off@example.invalid', { active: false });
    assert.equal((await a('/api/admin/requests/' + reqRow.id + '/link', { staffId: stopped })).status, 409, 'موقوف');
    assert.equal((await a('/api/admin/requests/' + reqRow.id + '/link', { staffId: 'not-a-uuid' })).status, 404);
    const ok = await a('/api/admin/requests/' + reqRow.id + '/link', { staffId: mediaId });
    assert.equal(ok.status, 200);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_access_requests WHERE closed_at IS NULL'), 0);
    // الدخول التالي بالهوية نفسها يدخل كالموظف المربوط
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/');
    assert.equal((await t.me(sessOf(cb))).user.email, 'media.staff@example.invalid');
    assert.equal((await a('/api/admin/requests/' + reqRow.id + '/link', { staffId: mediaId })).status, 404, 'الطلب أُغلق');
  } finally { await t.close(); }
});

test('ART/164: البدء المباشر من بطاقة التطبيق: تنقّل فقط، ومسار موحّد الجديد يخدم الزر الرسمي', { skip: skipDb }, async () => {
  const t = await setup(() => Date.now());
  try {
    /* fetch يفرض ترويسات Sec-Fetch بنفسه؛ نستخدم http الخام لمحاكاة تنقّل المتصفح وغيره. */
    const raw = (headers) => new Promise((resolve, reject) => {
      http.get(t.base + '/auth/muwahid/direct', { headers }, (r) => { r.resume(); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers })); }).on('error', reject);
    });
    const d = await raw({ 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' });
    assert.equal(d.status, 303);
    const az = new URL(d.headers.location);
    assert.equal(az.origin + az.pathname, MUWAHID_ISSUER + '/auth');
    assert.equal(az.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(az.searchParams.get('redirect_uri'), APP_ORIGIN + '/auth/muwahid/callback');
    assert.equal(d.headers['set-cookie'], undefined);
    assert.equal((await raw({})).status, 303, 'بلا ترويسات Sec-Fetch (عميل قديم) يُقبل كتنقّل');
    assert.equal((await raw({ 'sec-fetch-mode': 'no-cors' })).status, 400);
    assert.equal((await raw({ 'sec-fetch-mode': 'cors' })).status, 400);
    assert.equal((await raw({ 'sec-fetch-dest': 'image' })).status, 400);
    // المسار القديم لموحّد وحده يحوّل إلى الجديد
    const old = await fetch(t.base + '/auth/start', { redirect: 'manual' });
    assert.equal(old.status, 303); assert.equal(old.headers.get('location'), '/auth/muwahid/start');
    assert.equal((await fetch(t.base + '/auth/callback?code=a&state=b', { redirect: 'manual' })).status, 404);
    // صفحة البدء: الزر الرسمي ونصه الكامل في HTML + رابط CSS محلي بالبصمة
    const page = await (await fetch(t.base + '/auth/muwahid/start')).text();
    assert.match(page, /class="mw-signin-v1 mw-signin-v1--02"/);
    assert.match(page, /الدخول باستخدام/);
    const href = /<link rel="stylesheet" href="(\/muwahid-button\/[a-f0-9]{64}\.css)"/.exec(page)[1];
    const css = await fetch(t.base + href);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /^text\/css/);
    assert.equal(css.headers.get('x-content-type-options'), 'nosniff');
    const body = await css.text();
    assert.equal(sha256Hex(body), href.match(/([a-f0-9]{64})\.css/)[1]);
    assert.match(body, /\.mw-signin-v1\{/);
    assert.equal((await fetch(t.base + '/muwahid-button/' + 'a'.repeat(64) + '.css')).status, 404);
    assert.equal((await fetch(t.base + '/muwahid-button/..%2Fserver.css')).status, 404);
    const me = await t.me(null);
    assert.equal(me.muwahidEnabled, true);
    assert.equal(me.muwahidButtonCss, href);
  } finally { await t.close(); }
});

test('ART/164: إنترَا وموحّد معًا: إنترَا كلاسيكي على /auth/start، موحّد على /auth/muwahid/*، والجلسة توجَّه بمُصدرها', { skip: skipDb }, async () => {
  const TENANT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const t = await setup(() => Date.now(), { env: {
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',
    ENTRA_CLIENT_SECRET: 'test-only-not-a-secret', ENTRA_REDIRECT_URI: APP_ORIGIN + '/auth/callback'
  } });
  try {
    const h = await (await fetch(t.base + '/health')).json();
    assert.equal(h.muwahid, 'on'); assert.equal(h.entra, 'on');
    const me0 = await t.me(null);
    assert.equal(me0.muwahidEnabled, true); assert.equal(me0.entraEnabled, true);
    const entraStart = await (await fetch(t.base + '/auth/start')).text();
    assert.match(entraStart, /name="department"/);
    assert.doesNotMatch(entraStart, /mw-signin-v1/);
    assert.match(await (await fetch(t.base + '/auth/muwahid/start')).text(), /mw-signin-v1/);

    // موظف له رابط إنترَا قائم يدخل بموحّد أيضًا (كان staff_linked ثم طلب معلّق)
    const mediaId = (await t.pool.query(`SELECT id FROM art_staff WHERE email = 'media.staff@example.invalid'`)).rows[0].id;
    const ENTRA_ISS = `https://login.microsoftonline.com/${TENANT}/v2.0`;
    await t.pool.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [ENTRA_ISS, 'entra-oid-1', mediaId]);
    t.st.current = { sub: 'sub-A', email: 'media.staff@example.invalid', nonce: null };
    const cb = await t.login();
    assert.equal(cb.headers.get('location'), '/');
    const mSess = sessOf(cb);
    assert.equal(await count(t, 'SELECT count(*)::int n FROM art_identity_links WHERE staff_id = $1', [mediaId]), 2);
    assert.equal((await t.me(mSess)).authenticated, true);

    // جلسة إنترَا حقيقية الصف: تُعتمد دون استدعاء موحّد
    const raw = randomToken();
    await t.pool.query(
      `INSERT INTO art_sessions (token_hash, staff_id, issuer, subject, access_seal, access_expires_at, expires_at)
       VALUES ($1, $2, $3, 'entra-oid-1', 'x', now() + interval '1 hour', now() + interval '1 hour')`, [sha256Hex(raw), mediaId, ENTRA_ISS]);
    const eSess = 'art_session=' + raw;
    const calls = t.st.admissionCalls;
    assert.equal((await t.me(eSess)).authenticated, true);
    assert.equal(t.st.admissionCalls, calls, 'إنترَا لا يستدعي فحص سماح موحّد');

    const out = (sess) => fetch(t.base + '/auth/logout', { method: 'POST', headers: { cookie: sess, 'x-requested-with': 'zad' } }).then((r) => r.json());
    assert.equal((await out(mSess)).endSessionUrl, undefined, 'جلسة موحّد: لا خروج مايكروسوفت');
    const eOut = await out(eSess);
    assert.match(eOut.endSessionUrl, /^https:\/\/login\.microsoftonline\.com\//);
  } finally { await t.close(); }
});

test('ART/164: الترحيل 011 يفصل تفرد الرابط لكل مزوّد دون حذف بيانات، ويتكرر بأمان', { skip: skipDb }, async () => {
  const pool = createPool({ databaseUrl: DB });
  const dir = new URL('../db/migrations/', import.meta.url);
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await pool.query('CREATE TABLE art_schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of readdirSync(dir).filter((x) => /^0(0\d|10)_.+\.sql$/.test(x)).sort()) {
      await pool.query(readFileSync(new URL(f, dir), 'utf8'));
      await pool.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
    }
    const sid = (await pool.query(`INSERT INTO art_staff (email, name, role, departments) VALUES ('m@example.invalid', 'م', 'staff', '[]') RETURNING id`)).rows[0].id;
    await pool.query(`INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ('entra-issuer', 'e1', $1)`, [sid]);
    await assert.rejects(pool.query(`INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ('muwahid-issuer', 'm1', $1)`, [sid]), /art_identity_links_staff_uq/, 'قبل 011: ممنوع');
    await migrate(pool, quiet); await migrate(pool, quiet);
    assert.equal((await pool.query('SELECT count(*)::int n FROM art_identity_links')).rows[0].n, 1, 'لا حذف بيانات');
    await pool.query(`INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ('muwahid-issuer', 'm1', $1)`, [sid]);
    await assert.rejects(pool.query(`INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ('muwahid-issuer', 'm2', $1)`, [sid]), /art_identity_links_staff_issuer_uq/, 'بعد 011: هوية واحدة لكل مزوّد');
    const idx = (await pool.query(`SELECT indexname FROM pg_indexes WHERE tablename = 'art_identity_links'`)).rows.map((r) => r.indexname);
    assert.ok(idx.includes('art_identity_links_staff_issuer_uq')); assert.ok(!idx.includes('art_identity_links_staff_uq'));
  } finally { await pool.end(); }
});
