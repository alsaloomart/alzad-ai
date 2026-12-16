/**
 * دخول الموظفين عبر إنترَا: العلم مطفأ، المسار السليم، مستأجر خاطئ، nonce/state، انتهاء الرمز، والعلمان معًا.
 * بوابة إنترَا وJWKS وهميتان. لا شبكة ولا أسرار حقيقية.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadConfig, MSA_TENANT } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { compressAll, loadContent } from '../server/kb.mjs';
import { codeChallengeS256, randomToken, sha256Hex } from '../server/muwahid.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = loadContent(root);
const quiet = createLogger('error', { write() {} });
const TENANT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const CLIENT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const SECRET = 'test-only-not-a-secret';
const ORIGIN = 'https://art.example.test';
const REDIRECT = ORIGIN + '/auth/callback';
const ISSUER = `https://login.microsoftonline.com/${TENANT}/v2.0`;
const NOW = 1_800_000_000_000;
const NOW_SEC = Math.floor(NOW / 1000);
const STAFF_ID = '11111111-2222-4333-8444-555555555555';
const OID = 'cccccccc-dddd-4eee-8fff-000000000001';
const OTHER_TID = '99999999-9999-4999-8999-999999999999';
const MARKER = 'ENTRA_STAFF_ONLY_9f3a';
const portal = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const portalJwk = { ...portal.publicKey.export({ format: 'jwk' }), kid: 'entra-key-1', use: 'sig', x5t: 'dGVzdA' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function baseEnv(over = {}) {
  return {
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test',
    SESSION_SECRET: 's'.repeat(48), ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: CLIENT,
    ENTRA_CLIENT_SECRET: SECRET, ENTRA_REDIRECT_URI: REDIRECT, ...over
  };
}

function memoryStore() {
  const csrf = new Map(), attempts = new Map(), links = new Map(), sessions = new Map(), pending = [], requests = [];
  let seq = 0;
  const uid = () => 'dddddddd-0000-4000-8000-' + String(++seq).padStart(12, '0');
  const staff = [{ id: STAFF_ID, email: 'media.staff@example.invalid', name: 'موظف إعلام', role: 'media', departments: ['sec-media'], isActive: true }];
  return {
    sessions, pending, staff, attempts, requests, links, audit: [],
    async insertCsrf({ tokenHash, expiresAt }) { csrf.set(tokenHash, expiresAt); },
    async claimCsrf(h, now) { const exp = csrf.get(h); if (!exp || exp <= now) return false; csrf.delete(h); return true; },
    async insertAttempt(a) { attempts.set(a.stateHash, a); },
    async claimAttempt(h, now) {
      const a = attempts.get(h);
      if (!a || a.expiresAt <= now) return null;
      attempts.delete(h);
      return { nonceHash: a.nonceHash, verifierSeal: a.verifierSeal, scopeId: a.scopeId || null };
    },
    async findLink(iss, sub) { const staffId = links.get(iss + '\0' + sub); return staffId ? { staffId } : null; },
    async findStaff(id) {
      const s = staff.find((x) => x.id === id);
      return s ? { id: s.id, email: s.email, name: s.name, role: s.role, departments: s.departments, isActive: s.isActive } : null;
    },
    async matchStaffByEmail(email) {
      const hits = staff.filter((s) => s.email === email);
      if (!hits.length) return { kind: 'none' };
      if (hits.length > 1) return { kind: 'ambiguous' };
      return hits[0].isActive ? { kind: 'active', staffId: hits[0].id } : { kind: 'inactive', staffId: hits[0].id };
    },
    async linkAndCreateSession(row) {
      const s = staff.find((x) => x.id === row.staffId);
      if (!s || !s.isActive) return 'staff_inactive';
      const key = row.issuer + '\0' + row.subject;
      if (links.has(key) && links.get(key) !== row.staffId) return 'subject_linked';
      for (const [k, v] of links) if (v === row.staffId && k !== key) return 'staff_linked';
      links.set(key, row.staffId);
      sessions.set(row.tokenHash, { ...row, revoked: false });
      return 'ok';
    },
    async createScopedSession(row) {
      sessions.set(row.tokenHash, { ...row, staffId: null, revoked: false });
      return 'ok';
    },
    async insertPending(iss, sub, email) { pending.push({ iss, sub, email }); },
    async insertRequest(r) {
      const open = requests.find((x) => !x.closed && x.issuer === r.issuer && x.subject === r.subject);
      if (open) Object.assign(open, { email: r.email, name: r.name, scopeId: r.scopeId });
      else requests.push({ id: uid(), closed: false, ...r });
    },
    async listRequests() {
      return requests.filter((x) => !x.closed).map((x) => ({ id: x.id, email: x.email, name: x.name, scopeId: x.scopeId, createdAt: 0, updatedAt: 0 }));
    },
    async listStaff() { return staff.map((s) => ({ ...s })); },
    async createStaff(v) {
      if (staff.some((s) => s.email === v.email)) return { ok: false, error: 'duplicate' };
      const id = uid(); staff.push({ id, ...v, isActive: true }); return { ok: true, id };
    },
    async updateStaff(id, v, actor) {
      const s = staff.find((x) => x.id === id);
      if (!s) return { ok: false, error: 'not_found' };
      if (staff.some((x) => x.id !== id && x.email === v.email)) return { ok: false, error: 'duplicate' };
      const others = staff.filter((x) => x.id !== id && x.role === 'admin' && x.isActive);
      if (s.role === 'admin' && s.isActive && (v.role !== 'admin' || v.isActive === false) && !others.length) return { ok: false, error: 'last_admin' };
      const prev = { role: s.role, departments: JSON.stringify(s.departments), isActive: s.isActive };
      if (v.email !== s.email) for (const [k, sid] of links) if (sid === id) links.delete(k);
      Object.assign(s, v);
      if (v.role !== prev.role) this.audit.push({ action: 'staff.role', target: id, actor });
      if (JSON.stringify(s.departments) !== prev.departments) this.audit.push({ action: 'staff.departments', target: id, actor });
      if (s.isActive !== prev.isActive) this.audit.push({ action: s.isActive ? 'staff.activate' : 'staff.deactivate', target: id, actor });
      return { ok: true };
    },
    async deleteStaff(id, actor) {
      const s = staff.find((x) => x.id === id);
      if (!s) return { ok: false, error: 'not_found' };
      const others = staff.filter((x) => x.id !== id && x.role === 'admin' && x.isActive);
      if (s.role === 'admin' && s.isActive && !others.length) return { ok: false, error: 'last_admin' };
      if (s.isActive) {
        s.isActive = false;
        for (const row of sessions.values()) if (row.staffId === id) row.revoked = true;
        this.audit.push({ action: 'staff.deactivate', target: id, actor });
      }
      return { ok: true, archived: true };
    },
    async approveRequest(id, v) {
      const r = requests.find((x) => x.id === id && !x.closed);
      if (!r) return { ok: false, error: 'not_found' };
      if (staff.some((s) => s.email === v.email)) return { ok: false, error: 'duplicate' };
      const sid = uid(); staff.push({ id: sid, ...v, isActive: true });
      links.set(r.issuer + '\0' + r.subject, sid);
      r.closed = true; r.decision = 'APPROVED';
      return { ok: true, id: sid };
    },
    settings: new Map(),
    async getSetting(k) { return this.settings.has(k) ? JSON.parse(JSON.stringify(this.settings.get(k))) : null; },
    async setSetting(k, v) { this.settings.set(k, JSON.parse(JSON.stringify(v))); },
    async rejectRequest(id, actor = null) {
      const r = requests.find((x) => x.id === id && !x.closed);
      if (!r) return { ok: false, error: 'not_found' };
      r.closed = true; r.decision = 'REJECTED';
      this.audit.push({ action: 'request.reject', target: id, actor, detail: { email: r.email } });
      return { ok: true };
    },
    async listAudit(limit = 100) {
      return this.audit.slice(-Math.min(200, Number(limit) || 100)).reverse().map((e) => ({
        action: e.action, target: e.target, actorEmail: e.actor && e.actor.email || null, detail: e.detail || {}
      }));
    },
    async findSession(tokenHash, now) {
      const row = sessions.get(tokenHash);
      if (!row || row.revoked || row.expiresAt <= now) return null;
      return {
        staffId: row.staffId || null, issuer: row.issuer, subject: row.subject, accessSeal: row.accessSeal, accessExpiresAt: row.accessExpiresAt,
        scopeId: row.scopeId || null, guestEmail: row.guestEmail || null, guestName: row.guestName || null
      };
    },
    async revokeSession(tokenHash) { const row = sessions.get(tokenHash); if (row) row.revoked = true; }
  };
}

async function listen(handler) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

async function boot(opt = {}) {
  const cfg = loadConfig(baseEnv());
  assert.equal(cfg.entraState, 'on');
  assert.equal(cfg.muwahidState, 'off');
  const store = memoryStore();
  const calls = { n: 0 };
  const next = {};
  const resetNext = () => {
    next.email = 'Media.Staff@example.invalid';
    next.tid = TENANT;
    next.iss = ISSUER;
    next.iat = null;
    next.exp = null;
    next.oid = OID;
    next.idp = undefined;
    next.acct = undefined;
    next.key = portal.privateKey;
    next.kid = 'entra-key-1';
    next.expiresIn = 3600;
    next.nonce = null;
    next.challenge = null;
    next.aud = undefined;
    next.azp = undefined;
    next.alg = 'RS256';
    next.noneSig = false;
    next.mailClaim = undefined;
    next.stateCookie = null;
    next.department = pick.department;
    next.section = pick.section;
  };
  const pick = { department: 'dept-performance', section: 'sec-hr' };
  const fetchImpl = async (url, init) => {
    calls.n += 1;
    assert.equal(init.redirect, 'error');
    const u = String(url);
    if (u === cfg.entra.tokenEndpoint) {
      const f = new URLSearchParams(init.body);
      assert.equal(f.get('grant_type'), 'authorization_code');
      assert.equal(f.get('client_id'), CLIENT);
      assert.equal(f.get('client_secret'), SECRET);
      assert.equal(f.get('redirect_uri'), REDIRECT);
      assert.equal(f.get('scope'), 'openid profile');
      assert.equal(codeChallengeS256(f.get('code_verifier')), next.challenge);
      const iat = next.iat == null ? NOW_SEC : next.iat;
      const exp = next.exp == null ? NOW_SEC + 3600 : next.exp;
      const payload = {
        iss: next.iss, aud: next.aud === undefined ? CLIENT : next.aud, tid: next.tid, oid: next.oid, sub: 'pairwise-sub', ver: '2.0',
        iat, exp, nonce: next.nonce, preferred_username: next.email, name: 'موظف إعلام'
      };
      if (next.mailClaim !== undefined) payload.email = next.mailClaim;
      if (next.azp !== undefined) payload.azp = next.azp;
      if (next.idp !== undefined) payload.idp = next.idp;
      if (next.acct !== undefined) payload.acct = next.acct;
      const header = { alg: next.alg || 'RS256', kid: next.kid, typ: 'JWT' };
      const input = b64(header) + '.' + b64(payload);
      let idt;
      if (next.alg === 'none') idt = input + '.' + (next.noneSig ? sign('RSA-SHA256', Buffer.from(input), next.key).toString('base64url') : '');
      else if (next.alg === 'HS256') idt = input + '.' + b64('unsigned');
      else if (next.alg === 'missing') idt = input;
      else idt = input + '.' + sign('RSA-SHA256', Buffer.from(input), next.key).toString('base64url');
      return new Response(JSON.stringify({
        token_type: 'Bearer', scope: 'email openid profile', expires_in: next.expiresIn, ext_expires_in: next.expiresIn,
        access_token: 'access-token-value-0123456789', id_token: idt
      }), { status: 200 });
    }
    if (u === cfg.entra.jwksUri) return new Response(JSON.stringify({ keys: [portalJwk] }), { status: 200 });
    throw new Error('unexpected ' + u);
  };
  const full = compressAll(Buffer.from(JSON.stringify(opt.kb || { marker: MARKER, entries: [] })));
  const { srv, base } = await listen(createApp({
    cfg, content, fullKb: async () => full, store, fetchImpl, root, log: quiet, now: () => NOW
  }));
  const begin = async () => {
    const s = await fetch(base + '/auth/start');
    assert.equal(s.status, 200);
    const html = await s.text();
    assert.ok(!html.includes(SECRET));
    assert.match(html, /name="department"/);
    const cookie = s.headers.get('set-cookie').split(';')[0];
    const csrf = /name="csrf" value="([^"]+)"/.exec(html)[1];
    const p = await fetch(base + '/auth/start', {
      method: 'POST', redirect: 'manual',
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'csrf=' + encodeURIComponent(csrf) + '&department=' + encodeURIComponent(next.department) + '&section=' + encodeURIComponent(next.section || '')
    });
    assert.equal(p.status, 303);
    const az = new URL(p.headers.get('location'));
    assert.equal(az.origin, 'https://login.microsoftonline.com');
    assert.equal(az.pathname, `/${TENANT}/oauth2/v2.0/authorize`);
    assert.ok(!az.pathname.includes('/common') && !az.pathname.includes('/consumers') && !az.pathname.includes('/organizations'));
    assert.equal(az.searchParams.get('client_secret'), null);
    assert.ok(!az.toString().includes(SECRET));
    assert.equal(az.searchParams.get('response_type'), 'code');
    assert.equal(az.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(az.searchParams.get('redirect_uri'), REDIRECT);
    assert.equal(az.searchParams.get('scope'), 'openid profile');
    next.nonce = az.searchParams.get('nonce');
    next.challenge = az.searchParams.get('code_challenge');
    next.state = az.searchParams.get('state');
    const posted = typeof p.headers.getSetCookie === 'function' ? p.headers.getSetCookie() : [];
    next.stateCookie = (posted.find((c) => c.startsWith('art_state=')) || '').split(';')[0] || null;
    assert.ok(next.stateCookie && next.stateCookie.endsWith(next.state));
    return next.state;
  };
  const callback = (state, code = 'auth-code-1', opt = {}) => {
    const headers = {};
    const c = opt.cookie === null ? null : (opt.cookie || next.stateCookie);
    if (c) headers.cookie = c;
    return fetch(
      `${base}/auth/callback?code=${encodeURIComponent(code)}&state=${state}&session_state=00000000-0000-4000-8000-0000000000aa&client_info=eyJ0eXAiOiJqd3QifQ}${opt.extra ? '&' + opt.extra : ''}`,
      { redirect: 'manual', headers }
    );
  };
  const login = async (mutate) => {
    resetNext();
    const state = await begin();
    if (mutate) mutate();
    return callback(state);
  };
  const me = (sess) => fetch(base + '/api/auth/me', { headers: sess ? { cookie: sess } : {} }).then((r) => r.json());
  const kb = (sess) => fetch(base + '/knowledge-base.json', { headers: sess ? { cookie: sess } : {} }).then((r) => r.text());
  return { base, srv, store, calls, next, pick, login, callback, begin, resetNext, me, kb, close: () => new Promise((r) => srv.close(r)) };
}

test('العلم مطفأ: كل مسارات /auth/* تعيد 404 والصحة 200', async () => {
  for (const env of [{}, { ENTRA_ENABLED: 'false' }, { ENTRA_ENABLED: 'yes' }]) {
    const cfg = loadConfig(env);
    assert.equal(cfg.entraState, 'off');
    assert.equal(cfg.entra, null);
    const { srv, base } = await listen(createApp({ cfg, content, root, log: quiet }));
    try {
      const h = await (await fetch(base + '/health')).json();
      assert.equal(h.ok, true);
      assert.equal(h.entra, 'off');
      assert.equal(h.ai, 'postponed');
      for (const [m, p] of [['GET', '/auth/start'], ['POST', '/auth/start'], ['GET', '/auth/callback?code=a&state=b'], ['GET', '/auth/pending'], ['GET', '/auth/anything']]) {
        const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { 'x-requested-with': 'zad' } });
        assert.equal(r.status, 404, m + ' ' + p);
        assert.equal(r.headers.get('set-cookie'), null);
      }
      assert.equal((await fetch(base + '/auth/logout', { method: 'POST', redirect: 'manual', headers: { 'x-requested-with': 'zad', 'sec-fetch-site': 'same-origin' } })).status, 200);
      assert.equal((await fetch(base + '/auth/local')).status, 503);
      assert.deepEqual(await (await fetch(base + '/api/auth/me')).json(), { authenticated: false, muwahidEnabled: false, capabilities: { manageTemplates: false } });
      assert.equal((await fetch(base + '/api/chat', { method: 'POST' })).status, 404);
    } finally { srv.close(); }
  }
});

test('إعداد إنترَا الناقص أو مستأجر الحسابات الشخصية يُبقي الدخول مطفأً', async () => {
  const missing = baseEnv();
  delete missing.ENTRA_CLIENT_SECRET;
  assert.equal(loadConfig(missing).entraState, 'invalid');
  assert.equal(loadConfig(baseEnv({ ENTRA_TENANT_ID: 'common' })).entraState, 'invalid');
  assert.equal(loadConfig(baseEnv({ ENTRA_TENANT_ID: MSA_TENANT })).entraState, 'invalid');
  const { srv, base } = await listen(createApp({ cfg: loadConfig(missing), content, root, log: quiet }));
  try {
    assert.equal((await fetch(base + '/auth/start')).status, 404);
    assert.equal((await (await fetch(base + '/health')).json()).ok, true);
  } finally { srv.close(); }
});

test('ART/164: العلمان معًا مسموحان، ولا يرفض الإعداد ولا الإقلاع (كان both_providers)', async () => {
  assert.doesNotThrow(() => loadConfig({ MUWAHID_ENABLED: 'true', ENTRA_ENABLED: 'true' }));
  const out = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['server.mjs'], {
      cwd: root,
      env: { PATH: process.env.PATH, HOME: process.env.HOME || '/tmp', NODE_ENV: 'test', PORT: '0', MUWAHID_ENABLED: 'true', ENTRA_ENABLED: 'true' }
    });
    let buf = '';
    const timer = setTimeout(() => { const alive = child.exitCode === null; child.kill('SIGKILL'); resolve({ alive, buf }); }, 2500);
    child.stdout.on('data', (d) => { buf += d; });
    child.stderr.on('data', (d) => { buf += d; });
    child.on('exit', () => { clearTimeout(timer); resolve({ alive: false, buf }); });
  });
  assert.equal(out.alive, true, 'الخادم يبقى حيًا');
  assert.doesNotMatch(out.buf, /both_providers/);
});

test('دورة دخول إنترَا: جلسة موظف ومعرفة كاملة وفحص الجلسة وخروج', async () => {
  const t = await boot();
  try {
    const h = await (await fetch(t.base + '/health')).json();
    assert.equal(h.ok, true);
    assert.equal(h.entra, 'on');
    assert.equal(h.ai, 'postponed');
    assert.equal((await fetch(t.base + '/api/chat', { method: 'POST' })).status, 404);
    assert.deepEqual(await t.me(), { authenticated: false, muwahidEnabled: false, entraEnabled: true, capabilities: { manageTemplates: false } });

    const cb = await t.login();
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/');
    const issued = cb.headers.getSetCookie();
    const sessHeader = issued.find((c) => c.startsWith('art_session='));
    assert.match(sessHeader, /^art_session=[A-Za-z0-9_-]{43,}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=3600$/);
    const sess = sessHeader.split(';')[0];
    const me = await t.me(sess);
    assert.equal(me.authenticated, true);
    assert.equal(me.entraEnabled, true);
    assert.equal(me.muwahidEnabled, false);
    assert.equal(me.user.email, 'media.staff@example.invalid');
    assert.equal(me.user.role, 'media');
    assert.equal(me.capabilities.manageTemplates, true);
    assert.deepEqual(me.user.departments, ['sec-media']);
    assert.ok((await t.kb(sess)).includes(MARKER));
    assert.ok(!(await t.kb()).includes(MARKER));
    assert.equal((await fetch(t.base + '/api/chat', { method: 'POST', headers: { cookie: sess } })).status, 404);

    const again = t.calls.n;
    const replay = await t.callback(t.next.state);
    assert.equal(replay.headers.get('location'), '/auth/start?e=1');
    assert.equal(t.calls.n, again);

    const row = [...t.store.sessions.values()].find((s) => !s.revoked);
    row.accessExpiresAt = 0;
    assert.equal((await t.me(sess)).authenticated, false);
    assert.ok(!(await t.kb(sess)).includes(MARKER));

    const cb2 = await t.login(() => { t.next.email = 'stranger@example.invalid'; t.next.oid = 'dddddddd-eeee-4fff-8aaa-000000000002'; });
    // حساب غير مسجل: جلسة عامة وطلب انضمام، بلا أقسام
    assert.equal(cb2.headers.get('location'), '/');
    assert.equal(t.store.requests.length, 1);
    assert.equal(t.store.requests[0].email, 'stranger@example.invalid');
    assert.equal(t.store.requests[0].scopeId, 'sec-hr');
    const stranger = cb2.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
    assert.deepEqual((await t.me(stranger)).user.departments, []);
    assert.equal(t.store.pending.length, 0);

    const cb3 = await t.login();
    const sess3 = cb3.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
    t.store.staff[0].isActive = false;
    assert.equal((await t.me(sess3)).authenticated, false);
    assert.ok(!(await t.kb(sess3)).includes(MARKER));
    t.store.staff[0].isActive = true;

    const cb4 = await t.login();
    const sess4 = cb4.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
    assert.equal((await fetch(t.base + '/auth/logout', { method: 'POST', headers: { cookie: sess4, origin: 'https://evil.example' } })).status, 403);
    assert.equal((await t.me(sess4)).authenticated, true);
    const out = await fetch(t.base + '/auth/logout', { method: 'POST', headers: { cookie: sess4, 'x-requested-with': 'zad' } });
    assert.equal(out.status, 200);
    const body = await out.json();
    const loc = new URL(body.endSessionUrl);
    assert.equal(loc.origin, 'https://login.microsoftonline.com');
    assert.equal(loc.pathname, `/${TENANT}/oauth2/v2.0/logout`);
    assert.equal(loc.searchParams.get('post_logout_redirect_uri'), ORIGIN + '/');
    assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await t.me(sess4)).authenticated, false);
  } finally { await t.close(); }
});

test('مستأجر خاطئ أو حساب شخصي أو توقيع غير مفتاح المستأجر يُرفض', async () => {
  const t = await boot();
  try {
    for (const [name, mutate] of [
      ['tid', () => { t.next.tid = OTHER_TID; }],
      ['iss', () => { t.next.iss = `https://login.microsoftonline.com/${OTHER_TID}/v2.0`; }],
      ['live.com', () => { t.next.idp = 'live.com'; }],
      ['ضيف', () => { t.next.idp = `https://sts.windows.net/${OTHER_TID}/`; }],
      ['acct', () => { t.next.acct = 1; }],
      ['توقيع', () => { t.next.key = other.privateKey; }]
    ]) {
      const before = t.store.sessions.size;
      const cb = await t.login(mutate);
      assert.equal(cb.status, 303, name);
      assert.equal(cb.headers.get('location'), '/auth/start?e=1', name);
      assert.ok(!cb.headers.getSetCookie().some((c) => c.startsWith('art_session=')), name);
      assert.equal(t.store.sessions.size, before, name);
    }
  } finally { await t.close(); }
});

test('nonce خاطئ أو state مجهول يُرفض', async () => {
  const t = await boot();
  try {
    const cb = await t.login(() => { t.next.nonce = randomToken(); });
    assert.equal(cb.headers.get('location'), '/auth/start?e=1');
    assert.ok(!cb.headers.getSetCookie().some((c) => c.startsWith('art_session=')));

    const n = t.calls.n;
    t.resetNext();
    const bad = await t.callback(randomToken());
    assert.equal(bad.headers.get('location'), '/auth/start?e=1');
    assert.equal(t.calls.n, n);
  } finally { await t.close(); }
});

test('جمهور خاطئ أو خوارزمية none أو توقيع غير RS256 يُرفض', async () => {
  const t = await boot();
  try {
    for (const [name, mutate] of [
      ['جمهور نصي', () => { t.next.aud = 'dddddddd-eeee-4fff-8aaa-111111111111'; }],
      ['جمهور مصفوفة بلا تطبيقنا', () => { t.next.aud = ['dddddddd-eeee-4fff-8aaa-111111111111']; t.next.azp = CLIENT; }],
      ['جمهور مصفوفة بلا azp', () => { t.next.aud = [CLIENT]; }],
      ['جمهور مصفوفة وazp غريب', () => { t.next.aud = [CLIENT, 'dddddddd-eeee-4fff-8aaa-111111111111']; t.next.azp = 'dddddddd-eeee-4fff-8aaa-111111111111'; }],
      ['alg none', () => { t.next.alg = 'none'; }],
      ['alg none بتوقيع', () => { t.next.alg = 'none'; t.next.noneSig = true; }],
      ['HS256', () => { t.next.alg = 'HS256'; }],
      ['بلا توقيع', () => { t.next.alg = 'missing'; }]
    ]) {
      const before = t.store.sessions.size;
      const cb = await t.login(mutate);
      assert.equal(cb.headers.get('location'), '/auth/start?e=1', name);
      assert.ok(!cb.headers.getSetCookie().some((c) => c.startsWith('art_session=')), name);
      assert.equal(t.store.sessions.size, before, name);
    }
    const ok = await t.login(() => { t.next.aud = [CLIENT]; t.next.azp = CLIENT; });
    assert.equal(ok.headers.get('location'), '/');
    assert.ok(ok.headers.getSetCookie().some((c) => c.startsWith('art_session=')));
  } finally { await t.close(); }
});

test('المطابقة من اسم المستخدم الأساسي ثم oid والمستأجر، بلا ادعاء البريد', async () => {
  const t = await boot();
  try {
    const attack = await t.login(() => {
      t.next.email = 'outsider@example.invalid';
      t.next.mailClaim = 'media.staff@example.invalid';
      t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000003';
    });
    // ادعاء البريد لا يُقرأ: جلسة عامة وطلب باسم المستخدم الحقيقي، بلا صلاحيات موظف الإعلام
    assert.equal(attack.headers.get('location'), '/');
    assert.equal(t.store.requests[0].email, 'outsider@example.invalid');
    const outsider = attack.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
    assert.deepEqual((await t.me(outsider)).user.departments, []);
    assert.equal((await t.me(outsider)).user.role, 'staff');

    const first = await t.login();
    assert.equal(first.headers.get('location'), '/');
    t.pick.department = 'dept-comm';
    t.pick.section = 'sec-pr';
    const rebound = await t.login(() => {
      t.next.email = 'renamed@example.invalid';
      t.next.mailClaim = 'someone-else@example.invalid';
    });
    assert.equal(rebound.headers.get('location'), '/');
    const meRebound = await t.me(rebound.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0]);
    assert.equal(meRebound.user.email, 'media.staff@example.invalid');
    assert.equal(meRebound.user.role, 'media');
    assert.deepEqual(meRebound.user.departments, ['sec-media']);
  } finally { await t.close(); }
});

test('الاستدعاء بلا كوكي الحالة لا يفتح جلسة ولا يستهلك المحاولة', async () => {
  const t = await boot();
  try {
    t.resetNext();
    const state = await t.begin();
    const bare = await t.callback(state, 'auth-code-1', { cookie: null });
    assert.equal(bare.headers.get('location'), '/auth/start?e=1');
    assert.equal(t.calls.n, 0);
    const ok = await t.callback(state);
    assert.equal(ok.headers.get('location'), '/');
  } finally { await t.close(); }
});

test('استهلاك state مرة واحدة في PostgreSQL', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate(pool, quiet);
    const store = createStore(pool);
    const state = randomToken();
    const hash = sha256Hex(state);
    await store.insertAttempt({ stateHash: hash, nonceHash: sha256Hex(randomToken()), verifierSeal: 'seal-test', expiresAt: Date.now() + 60_000 });
    const first = await store.claimAttempt(hash, Date.now());
    const second = await store.claimAttempt(hash, Date.now());
    assert.equal(first && first.verifierSeal, 'seal-test');
    assert.equal(second, null);
    assert.equal((await pool.query('SELECT count(*)::int n FROM art_auth_attempts')).rows[0].n, 0);
  } finally { await pool.end(); }
});

test('قسم مجهول أو قسم لا يتبع الإدارة يُرفض ولا تُسجَّل محاولة', async () => {
  const t = await boot();
  try {
    const s = await fetch(t.base + '/auth/start');
    const html = await s.text();
    const cookie = s.headers.get('set-cookie').split(';')[0];
    const csrf = /name="csrf" value="([^"]+)"/.exec(html)[1];
    const post = (department, section) => fetch(t.base + '/auth/start', {
      method: 'POST', redirect: 'manual',
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      body: `csrf=${encodeURIComponent(csrf)}&department=${encodeURIComponent(department)}&section=${encodeURIComponent(section)}`
    });
    assert.equal((await post('dept-nope', 'sec-hr')).headers.get('location'), '/auth/start?e=1');
    assert.equal(t.store.attempts.size, 0);
    assert.equal((await post('dept-performance', 'sec-media')).headers.get('location'), '/auth/start?e=1');
    assert.equal(t.store.attempts.size, 0);
    const ok = await post('dept-performance', 'sec-hr');
    assert.match(ok.headers.get('location'), /^https:\/\/login\.microsoftonline\.com\//);
    assert.equal(t.store.attempts.size, 1);
    assert.equal([...t.store.attempts.values()][0].scopeId, 'sec-hr');
  } finally { await t.close(); }
});

test('العبث بالقسم بعد التحويل يُرفض ويبقى نطاق المحاولة', async () => {
  const t = await boot();
  try {
    t.store.staff.push({ id: 'cccccccc-dddd-4eee-8fff-000000000009', email: 'hr.only@example.invalid', name: 'موارد', role: 'staff', departments: ['sec-hr'], isActive: true });
    t.resetNext();
    t.next.email = 'hr.only@example.invalid';
    t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000009';
    const state = await t.begin();
    const n = t.calls.n;
    const bad = await t.callback(state, 'auth-code-1', { extra: 'department=sec-media&section=sec-media' });
    assert.equal(bad.headers.get('location'), '/auth/start?e=1');
    assert.equal(t.calls.n, n);
    const ok = await t.callback(state);
    assert.equal(ok.headers.get('location'), '/');
    const me = await t.me(ok.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0]);
    assert.equal(me.user.role, 'staff');
    assert.equal(me.capabilities.manageTemplates, false);
    assert.deepEqual(me.user.departments, ['sec-hr']);
  } finally { await t.close(); }
});

test('الدخول يطابق قسم الدليل، وبلا صف جلسة عامة وطلب انضمام، ودور media فقط يرى الكل', async () => {
  const kb = {
    version: 't',
    entries: [
      { id: 'g', scope: 'general', answer: 'عام-ظاهر', enabled: true },
      { id: 'hr', scope: 'sec-hr', answer: 'أداة-موارد-9f3a', enabled: true },
      { id: 'media', scope: 'sec-media', answer: 'أداة-إعلام-9f3a', enabled: true }
    ],
    departmentTemplates: {
      'sec-hr': { templates: [{ title: 'نموذج موارد', answer: 'نموذج-موارد-9f3a' }] },
      'sec-media': { templates: [{ title: 'نموذج إعلام', answer: 'نموذج-إعلام-9f3a' }] }
    },
    operationalPlan: { summary: 'خطة-سرية-9f3a' },
    letterTemplates: { items: ['خطاب-سري-9f3a'] }
  };
  const t = await boot({ kb });
  const cookieOf = (r) => r.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
  const noSession = (r) => !r.headers.getSetCookie().some((c) => c.startsWith('art_session='));
  try {
    assert.ok(!(await t.kb()).includes('أداة-موارد-9f3a'));
    t.store.staff.push(
      { id: 'cccccccc-dddd-4eee-8fff-000000000011', email: 'hr.staff@example.invalid', name: 'موظف موارد', role: 'staff', departments: ['sec-hr'], isActive: true },
      { id: 'cccccccc-dddd-4eee-8fff-000000000013', email: 'community@example.invalid', name: 'موظف المجتمعية', role: 'staff', departments: ['sec-community'], isActive: true },
      { id: 'cccccccc-dddd-4eee-8fff-000000000012', email: 'media2@example.invalid', name: 'إعلام', role: 'staff', departments: ['sec-media'], isActive: true }
    );

    // غير مسجل: جلسة عامة بلا قسم، وطلب انضمام بالقسم الذي اختاره
    t.pick.department = 'dept-performance'; t.pick.section = 'sec-hr';
    const guest = await t.login(() => { t.next.email = 'guest.hr@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-00000000000a'; });
    assert.equal(guest.headers.get('location'), '/');
    const guestCookie = cookieOf(guest);
    assert.deepEqual((await t.me(guestCookie)).user.departments, []);
    const gb = await t.kb(guestCookie);
    assert.ok(gb.includes('عام-ظاهر') && !gb.includes('أداة-موارد-9f3a') && !gb.includes('نموذج-موارد-9f3a'));
    assert.equal(t.store.requests[0].scopeId, 'sec-hr');

    // مسجل في المجتمعية واختار الموارد البشرية: مرفوض
    const wrong = await t.login(() => { t.next.email = 'community@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000013'; });
    assert.equal(wrong.headers.get('location'), '/auth/start?e=dept');
    assert.ok(noSession(wrong));
    // ورسالة واضحة في شاشة الدخول
    const page = await (await fetch(t.base + '/auth/start?e=dept')).text();
    assert.ok(page.includes('القسم الذي اخترته لا يطابق قسمك'));

    // المجتمعية نفسه حين يختار قسمه الصحيح: يدخل ويرى قسمه فقط
    t.pick.department = 'dept-solidarity'; t.pick.section = 'sec-community';
    const right = await t.login(() => { t.next.email = 'community@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000013'; });
    assert.equal(right.headers.get('location'), '/');
    const rb = await t.kb(cookieOf(right));
    assert.ok(rb.includes('عام-ظاهر') && !rb.includes('أداة-موارد-9f3a') && !rb.includes('نموذج-موارد-9f3a'));

    // غير مسجل واختار الإعلام: تبقى الجلسة عامة، ويُحدَّث طلبه، ولا يأخذ صلاحية الإعلام
    t.pick.department = 'dept-comm'; t.pick.section = 'sec-media';
    const fake = await t.login(() => { t.next.email = 'guest.hr@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-00000000000a'; });
    assert.equal(fake.headers.get('location'), '/');
    assert.equal(t.store.requests.filter((r) => !r.closed).length, 1);
    assert.equal(t.store.requests[0].scopeId, 'sec-media');
    assert.deepEqual((await t.me(cookieOf(fake))).user.departments, []);
    const fb = await t.kb(cookieOf(fake));
    assert.ok(fb.includes('عام-ظاهر') && !fb.includes('أداة-إعلام-9f3a') && !fb.includes('خطة-سرية-9f3a'));

    // موظف الموارد المسجل حين يختار الإعلام: مرفوض
    const hrAsMedia = await t.login(() => { t.next.email = 'hr.staff@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000011'; });
    assert.equal(hrAsMedia.headers.get('location'), '/auth/start?e=dept');

    // موظف الموارد المسجل حين يختار الموارد: يدخل ويرى قوالب قسمه فقط
    t.pick.department = 'dept-performance'; t.pick.section = 'sec-hr';
    const hr = await t.login(() => { t.next.email = 'hr.staff@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000011'; });
    assert.equal(hr.headers.get('location'), '/');
    const hs = cookieOf(hr);
    assert.deepEqual((await t.me(hs)).user.departments, ['sec-hr']);
    const hb = await t.kb(hs);
    assert.ok(hb.includes('أداة-موارد-9f3a') && hb.includes('نموذج-موارد-9f3a') && !hb.includes('أداة-إعلام-9f3a') && !hb.includes('خطة-سرية-9f3a'));
    assert.equal((await fetch(t.base + '/api/chat', { method: 'POST', headers: { cookie: hs } })).status, 404);

    // عضو قسم الإعلام بدور staff لا يدخل من قسم آخر ولا يرى المعرفة الكاملة
    const mdWrong = await t.login(() => { t.next.email = 'media2@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000012'; });
    assert.equal(mdWrong.headers.get('location'), '/auth/start?e=dept');
    t.pick.department = 'dept-comm'; t.pick.section = 'sec-media';
    const md = await t.login(() => { t.next.email = 'media2@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-000000000012'; });
    assert.equal(md.headers.get('location'), '/');
    const mb = await t.kb(cookieOf(md));
    assert.ok(mb.includes('أداة-إعلام-9f3a') && !mb.includes('أداة-موارد-9f3a') && !mb.includes('خطة-سرية-9f3a'));

    // دور media في الدليل يدخل من أي قسم ويرى المعرفة الكاملة
    t.pick.department = 'dept-performance'; t.pick.section = 'sec-hr';
    const boss = await t.login();
    assert.equal(boss.headers.get('location'), '/');
    assert.equal((await t.me(cookieOf(boss))).user.role, 'media');
    const bb = await t.kb(cookieOf(boss));
    assert.ok(bb.includes('أداة-موارد-9f3a') && bb.includes('خطة-سرية-9f3a'));
  } finally { await t.close(); }
});

test('صف art_staff الموقوف مع قسم مختار يُرفض بلا جلسة', async () => {
  const t = await boot();
  try {
    const scoped = () => [...t.store.sessions.values()].filter((s) => s.staffId == null).length;
    t.store.staff[0].isActive = false;
    t.pick.department = 'dept-performance';
    t.pick.section = 'sec-hr';
    const byUpn = await t.login(() => { t.next.oid = 'aaaaaaaa-bbbb-4ccc-8ddd-0000000000aa'; });
    assert.equal(byUpn.status, 303);
    assert.equal(byUpn.headers.get('location'), '/auth/start?e=1');
    assert.ok(!byUpn.headers.getSetCookie().some((c) => c.startsWith('art_session=')));
    assert.equal(t.store.sessions.size, 0);
    assert.equal(scoped(), 0);
    assert.equal(t.store.pending.length, 0);
    assert.equal((await t.me()).authenticated, false);

    t.store.staff[0].isActive = true;
    const linked = await t.login();
    assert.equal(linked.headers.get('location'), '/');
    assert.equal(t.store.sessions.size, 1);
    t.store.staff[0].isActive = false;
    t.pick.department = 'dept-comm';
    t.pick.section = 'sec-pr';
    const byOid = await t.login(() => { t.next.email = 'renamed@example.invalid'; });
    assert.equal(byOid.status, 303);
    assert.equal(byOid.headers.get('location'), '/auth/start?e=1');
    assert.ok(!byOid.headers.getSetCookie().some((c) => c.startsWith('art_session=')));
    assert.equal(t.store.sessions.size, 1);
    assert.equal(scoped(), 0);
    assert.equal(t.store.pending.length, 0);
    assert.equal((await t.me()).authenticated, false);
  } finally { await t.close(); }
});

test('رمز منتهٍ يُرفض بلا جلسة', async () => {
  const t = await boot();
  try {
    const cb = await t.login(() => { t.next.iat = NOW_SEC - 4000; t.next.exp = NOW_SEC - 1000; });
    assert.equal(cb.status, 303);
    assert.equal(cb.headers.get('location'), '/auth/start?e=1');
    assert.ok(!cb.headers.getSetCookie().some((c) => c.startsWith('art_session=')));
    assert.equal(t.store.sessions.size, 0);
    assert.equal((await t.me()).authenticated, false);
  } finally { await t.close(); }
});

test('إدارة الموظفين: لمدير المنصة فقط، واعتماد طلب الانضمام يفتح القسم، والإضافة والتعديل والحذف والتصدير', async () => {
  const t = await boot();
  const cookieOf = (r) => r.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
  const ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
  t.store.staff.push({ id: ADMIN_ID, email: 'boss@example.invalid', name: 'مدير المنصة', role: 'admin', departments: '*', isActive: true });
  const api = (sess, p, { method = 'GET', body, origin = ORIGIN, xrw = 'zad' } = {}) => {
    const headers = { cookie: sess };
    if (origin) headers.origin = origin;
    if (xrw) headers['x-requested-with'] = xrw;
    if (body !== undefined) headers['content-type'] = 'application/json';
    return fetch(t.base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
  try {
    // زائر بلا جلسة
    assert.equal((await fetch(t.base + '/api/admin/staff')).status, 401);
    // موظف الإعلام يرى كل الأقسام لكنه لا يدير الموظفين
    const media = cookieOf(await t.login());
    assert.equal((await api(media, '/api/admin/staff')).status, 403);

    // موظف غير مسجل يدخل ويختار الموارد البشرية: طلب انضمام
    t.pick.department = 'dept-performance'; t.pick.section = 'sec-hr';
    const newbie = () => t.login(() => { t.next.email = 'New.Hire@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-0000000000f1'; });
    assert.equal((await newbie()).headers.get('location'), '/');
    assert.deepEqual((await t.me(cookieOf(await newbie()))).user.departments, []);

    t.pick.department = 'dept-comm'; t.pick.section = 'sec-media';
    const admin = cookieOf(await t.login(() => { t.next.email = 'boss@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-0000000000a1'; }));
    const list = await (await api(admin, '/api/admin/staff')).json();
    assert.equal(list.me, ADMIN_ID);
    assert.equal(list.requests.length, 1);
    const reqId = list.requests[0].id;
    assert.equal(list.requests[0].email, 'new.hire@example.invalid');
    assert.equal(list.requests[0].scopeName, 'قسم الموارد البشرية');

    // التعديلات تشترط نفس الأصل وترويسة zad
    assert.equal((await api(admin, `/api/admin/requests/${reqId}/approve`, { method: 'POST', body: {}, xrw: null })).status, 403);
    assert.equal((await api(admin, `/api/admin/requests/${reqId}/approve`, { method: 'POST', body: {}, origin: 'https://evil.example' })).status, 403);
    // غير المدير لا يعتمد
    assert.equal((await api(media, `/api/admin/requests/${reqId}/approve`, { method: 'POST', body: {} })).status, 403);

    // الاعتماد بالقسم المختار نفسه
    const ok = await api(admin, `/api/admin/requests/${reqId}/approve`, { method: 'POST', body: {} });
    assert.equal(ok.status, 200);
    const hired = t.store.staff.find((s) => s.email === 'new.hire@example.invalid');
    assert.deepEqual(hired.departments, ['sec-hr']);
    assert.equal(hired.role, 'staff');
    // يدخل الآن باختيار الموارد البشرية
    t.pick.department = 'dept-performance'; t.pick.section = 'sec-hr';
    const nh = await newbie();
    assert.equal(nh.headers.get('location'), '/');
    assert.deepEqual((await t.me(cookieOf(nh))).user.departments, ['sec-hr']);
    assert.equal((await api(admin, `/api/admin/requests/${reqId}/approve`, { method: 'POST', body: {} })).status, 404);

    // رفض طلب
    t.pick.department = 'dept-solidarity'; t.pick.section = 'sec-community';
    await t.login(() => { t.next.email = 'someone@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-0000000000f2'; });
    const r2 = (await (await api(admin, '/api/admin/staff')).json()).requests[0];
    assert.equal((await api(admin, `/api/admin/requests/${r2.id}/reject`, { method: 'POST', body: {} })).status, 200);
    assert.equal((await (await api(admin, '/api/admin/staff')).json()).requests.length, 0);
    assert.ok(t.store.audit.some((e) => e.action === 'request.reject' && e.target === r2.id));
    assert.equal((await api(media, '/api/admin/audit')).status, 403);
    const audit = await (await api(admin, '/api/admin/audit')).json();
    assert.ok(audit.events.some((e) => e.action === 'request.reject' && e.target === r2.id));

    // إضافة يدوية وتحقق
    assert.equal((await api(admin, '/api/admin/staff', { method: 'POST', body: { email: 'not-an-email', name: 'x', departments: ['sec-hr'] } })).status, 400);
    assert.equal((await api(admin, '/api/admin/staff', { method: 'POST', body: { email: 'a@example.invalid', name: 'x', departments: ['sec-nope'] } })).status, 400);
    const add = await api(admin, '/api/admin/staff', { method: 'POST', body: { email: ' Fin.Staff@Example.Invalid ', name: 'موظف المالية', departments: ['dept-finance'] } });
    assert.equal(add.status, 200);
    const finId = (await add.json()).id;
    assert.equal((await api(admin, '/api/admin/staff', { method: 'POST', body: { email: 'fin.staff@example.invalid', name: 'مكرر', departments: ['dept-finance'] } })).status, 409);

    // تعديل: نقل إلى قسم آخر وتغيير البريد
    const upd = await api(admin, `/api/admin/staff/${finId}`, { method: 'POST', body: { email: 'fin2@example.invalid', departments: ['sec-it'] } });
    assert.equal(upd.status, 200);
    const fin = t.store.staff.find((s) => s.id === finId);
    assert.equal(fin.email, 'fin2@example.invalid');
    assert.deepEqual(fin.departments, ['sec-it']);
    assert.equal(fin.name, 'موظف المالية');

    // لا يسحب المدير صلاحيته من نفسه ولا يحذف نفسه
    assert.equal((await api(admin, `/api/admin/staff/${ADMIN_ID}`, { method: 'POST', body: { role: 'staff', departments: ['sec-hr'] } })).status, 409);
    assert.equal((await api(admin, `/api/admin/staff/${ADMIN_ID}`, { method: 'POST', body: { isActive: false } })).status, 409);
    assert.equal((await api(admin, `/api/admin/staff/${ADMIN_ID}/delete`, { method: 'POST', body: {} })).status, 409);

    // تصدير إكسل (CSV) مع تحييد الصيغ
    await api(admin, '/api/admin/staff', { method: 'POST', body: { email: 'f@example.invalid', name: '=HYPERLINK("x")', departments: ['sec-pr'] } });
    const csv = await api(admin, '/api/admin/staff.csv');
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    const text = await csv.text();
    assert.ok(text.includes('fin2@example.invalid') && text.includes('القسم التقني'));
    assert.ok(text.includes(`"'=HYPERLINK(""x"")"`));
    assert.equal((await api(media, '/api/admin/staff.csv')).status, 403);

    // إيقاف الموظف يبقيه في الدليل ويسجّل التدقيق
    assert.equal((await api(admin, `/api/admin/staff/${finId}/delete`, { method: 'POST', body: {} })).status, 200);
    const stopped = t.store.staff.find((s) => s.id === finId);
    assert.equal(stopped.isActive, false);
    assert.ok(t.store.audit.some((e) => e.action === 'staff.deactivate' && e.target === finId));
    assert.ok(t.store.audit.some((e) => e.action === 'staff.departments' && e.target === finId));
  } finally { await t.close(); }
});

test('صلاحيات الظهور: يقرؤها الجميع ويعدّلها مدير المنصة فقط، مع التحقق من القوالب والأقسام', async () => {
  const t = await boot();
  const cookieOf = (r) => r.headers.getSetCookie().find((c) => c.startsWith('art_session=')).split(';')[0];
  t.store.staff.push({ id: 'aaaaaaaa-0000-4000-8000-000000000002', email: 'boss2@example.invalid', name: 'مدير', role: 'admin', departments: '*', isActive: true });
  const post = (sess, body, xrw = 'zad') => fetch(t.base + '/api/admin/visibility', {
    method: 'POST', headers: { cookie: sess, origin: ORIGIN, 'content-type': 'application/json', ...(xrw ? { 'x-requested-with': xrw } : {}) }, body: JSON.stringify(body)
  });
  try {
    assert.deepEqual(await (await fetch(t.base + '/api/visibility')).json(), { visibility: {} });
    const media = cookieOf(await t.login());
    assert.equal((await post(media, { visibility: { cert: '*' } })).status, 403);
    t.pick.department = 'dept-comm'; t.pick.section = 'sec-media';
    const admin = cookieOf(await t.login(() => { t.next.email = 'boss2@example.invalid'; t.next.oid = 'eeeeeeee-ffff-4aaa-8bbb-0000000000a2'; }));
    assert.equal((await post(admin, { visibility: { cert: '*' } }, null)).status, 403);
    assert.equal((await post(admin, { visibility: { 'not-a-tool': '*' } })).status, 400);
    assert.equal((await post(admin, { visibility: { cert: ['sec-nope'] } })).status, 400);
    assert.equal((await post(admin, { visibility: { cert: 'everyone' } })).status, 400);
    const ok = await post(admin, { visibility: { cert: ['sec-hr', 'sec-care', 'sec-hr'], counter: '*' } });
    assert.equal(ok.status, 200);
    assert.deepEqual(await (await fetch(t.base + '/api/visibility')).json(), { visibility: { cert: ['sec-hr', 'sec-care'], counter: '*' } });
    // إرجاع قالب إلى الافتراضي = حذفه من القائمة
    assert.equal((await post(admin, { visibility: { counter: '*' } })).status, 200);
    assert.deepEqual((await (await fetch(t.base + '/api/visibility')).json()).visibility, { counter: '*' });
  } finally { await t.close(); }
});
