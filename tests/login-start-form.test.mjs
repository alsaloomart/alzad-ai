/**
 * زر «الدخول بحساب العمل في الزاد»: يجب أن يرسل نموذجًا حقيقيًا إلى /auth/start ليتبع المتصفح تحويل 303 بنفسه.
 * (fetch مع redirect:'manual' يُخفي رأس Location في المتصفح، فكانت تظهر «تعذّر بدء الدخول» رغم نجاح الخادم.)
 * اختبار ثابت للشيفرة، واختبار متصفح حقيقي (Chrome headless عبر CDP) يُتخطى إن لم يوجد Chrome. لا شبكة خارجية ولا أسرار.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import https from 'node:https';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const TENANT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const CLIENT = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

/** مقطع معالج زر الدخول في الواجهة (من go.addEventListener حتى بداية زر التبديل). */
function loginHandlerSource() {
  const a = indexHtml.indexOf("const go = document.getElementById('authLogin');\n    if (go) go.addEventListener");
  const b = indexHtml.indexOf("const sw = document.getElementById('authSwitch');", a);
  assert.ok(a > 0 && b > a, 'تعذّر العثور على معالج زر الدخول');
  return indexHtml.slice(a, b);
}

test('الواجهة: زر الدخول لا يستخدم fetch مع redirect:manual ولا يشترط قراءة Location', () => {
  const src = loginHandlerSource();
  assert.ok(!/redirect\s*:\s*['"]manual['"]/.test(src), 'redirect:manual ما زال موجودًا');
  assert.ok(!/headers\.get\(['"]location['"]\)/i.test(src), 'ما زالت الواجهة تقرأ Location');
  assert.ok(!/p\.status\s*===\s*303/.test(src));
  assert.ok(!src.includes('أعد اختيار الإدارة والقسم'), 'رسالة الفشل المضلّلة ما زالت موجودة');
});

test('الواجهة: الزر يبني نموذج POST إلى startUrl بحقول csrf وdepartment وsection ويرسله', () => {
  const src = loginHandlerSource();
  assert.match(src, /document\.createElement\('form'\)/);
  assert.match(src, /form\.method\s*=\s*'post'/);
  assert.match(src, /form\.action\s*=\s*AUTH_CONFIG\.startUrl/);
  for (const name of ['csrf', 'department', 'section']) assert.ok(src.includes(`'${name}'`), 'الحقل ' + name);
  assert.match(src, /form\.submit\(\)/);
  /* التحقق المحلي يبقى برسالته، وفشل جلب الرمز برسالته القصيرة */
  assert.ok(src.includes("msg('اختر الإدارة والقسم من القائمة.')"));
  assert.ok(src.includes("msg('تعذّر بدء الدخول.')"));
  assert.match(indexHtml, /startUrl:\s*'\/auth\/start'/);
});

/* ---------- اختبار المتصفح الحقيقي ---------- */

function findChrome() {
  const cands = [process.env.CHROME_BIN, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
  const dirs = (process.env.PATH || '').split(path.delimiter);
  for (const c of cands) {
    if (path.isAbsolute(c)) { if (fs.existsSync(c)) return c; continue; }
    for (const d of dirs) { const f = path.join(d, c); if (fs.existsSync(f)) return f; }
  }
  return null;
}

function memoryStore() {
  const csrf = new Map(), attempts = new Map();
  return {
    attempts,
    async insertCsrf({ tokenHash, expiresAt }) { csrf.set(tokenHash, expiresAt); },
    async claimCsrf(h, now) { const exp = csrf.get(h); if (!exp || exp <= now) return false; csrf.delete(h); return true; },
    async insertAttempt(a) { attempts.set(a.stateHash, a); }
  };
}

async function cdpConnect(port) {
  let info = null;
  for (let i = 0; i < 100 && !info; i++) {
    try { info = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); }
    catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  assert.ok(info && info.webSocketDebuggerUrl, 'Chrome لم يبدأ');
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) listeners.forEach((l) => l(m));
  };
  return {
    send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }),
    on: (fn) => listeners.push(fn),
    close: () => ws.close()
  };
}

const chrome = findChrome();

const HOST = 'art.example.test';
const hasOpenssl = spawnSync('openssl', ['version'], { stdio: 'ignore' }).status === 0;
const skipReason = !chrome ? 'Chrome غير متوفر' : !hasOpenssl ? 'openssl غير متوفر' : false;

test('متصفح حقيقي: الزر ينتقل فعلًا إلى Location الصادر من 303، وبلا اختيار لا ينتقل', { skip: skipReason, timeout: 90_000 }, async () => {
  /* HTTPS محلي بشهادة موقّعة ذاتيًا + __Host- cookies كما في الإنتاج. Chrome يوجّه art.example.test إلى الخادم المحلي. */
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'art-chrome-'));
  const gen = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${HOST}`,
    '-addext', `subjectAltName=DNS:${HOST}`, '-keyout', path.join(userDir, 'k.pem'), '-out', path.join(userDir, 'c.pem')], { stdio: 'ignore' });
  assert.equal(gen.status, 0, 'تعذّر توليد شهادة الاختبار');
  const store = memoryStore();
  const posts = [];
  let handler = (_q, s) => { s.statusCode = 503; s.end(); };
  const srv = https.createServer({ key: fs.readFileSync(path.join(userDir, 'k.pem')), cert: fs.readFileSync(path.join(userDir, 'c.pem')) }, (q, s) => handler(q, s));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const origin = `https://${HOST}`;
  let proc = null, cdp = null;
  try {
    const cfg = loadConfig({
      NODE_ENV: 'test', COOKIE_SECURE: 'true', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
      ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: CLIENT, ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
      ENTRA_REDIRECT_URI: origin + '/auth/callback'
    });
    assert.equal(cfg.entraState, 'on');
    const app = createApp({ cfg, content: loadContent(root), store, root, log: createLogger('error', { write() {} }) });
    handler = (q, s) => {
      if (q.method === 'POST' && q.url === '/auth/start') posts.push({ origin: q.headers.origin, site: q.headers['sec-fetch-site'], mode: q.headers['sec-fetch-mode'], cookie: /(^|;\s*)__Host-art_csrf=/.test(q.headers.cookie || '') });
      return app(q, s);
    };

    const dbgPort = 20000 + Math.floor(Math.random() * 20000);
    proc = spawn(chrome, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-extensions',
      '--ignore-certificate-errors', `--host-resolver-rules=MAP ${HOST} 127.0.0.1:${port}`,
      `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${path.join(userDir, 'profile')}`, 'about:blank'
    ], { stdio: 'ignore' });
    cdp = await cdpConnect(dbgPort);
    const reached = [];
    cdp.on((m) => {
      if (m.method === 'Fetch.requestPaused') {
        const url = m.params.request.url;
        if (url.startsWith('https://login.microsoftonline.com/')) reached.push(url);
        /* لا نلمس الشبكة الخارجية: نرد على مايكروسوفت محليًا */
        const body = Buffer.from('<!doctype html><title>ms-stub</title>').toString('base64');
        cdp.send('Fetch.fulfillRequest', {
          requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body
        }).catch(() => {});
      }
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://login.microsoftonline.com/*', requestStage: 'Request' }] });
    const evaluate = async (expression) => {
      const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
      return r.result.value;
    };
    const waitFor = async (fn, ms = 20000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); }
      return null;
    };

    await cdp.send('Page.navigate', { url: origin + '/?pick=1' });
    const gateOpen = await waitFor(() => evaluate("(() => { const g = document.getElementById('authGate'); const s = document.getElementById('authDept'); return !!g && !g.hidden && !!s && s.options.length > 1; })()").catch(() => false));
    assert.ok(gateOpen, 'نافذة دخول الموظفين لم تظهر');

    /* 1) بلا اختيار: رسالة التحقق المحلي فقط، لا طلب إلى الخادم ولا انتقال */
    await evaluate("document.getElementById('authLogin').click()");
    const localMsg = await waitFor(() => evaluate("document.getElementById('authMsg').textContent").then((t) => t || null));
    assert.equal(localMsg, 'اختر الإدارة والقسم من القائمة.');
    assert.equal(posts.length, 0);
    assert.equal(reached.length, 0);

    /* 2) إدارة الشؤون الإدارية + القسم التقني: ينتقل المتصفح إلى Location الصادر من الـ303 */
    await evaluate(`(() => {
      const d = document.getElementById('authDept'); d.value = 'dept-admin'; d.dispatchEvent(new Event('change'));
      const s = document.getElementById('authSection'); s.value = 'sec-it'; s.dispatchEvent(new Event('change'));
      document.getElementById('authLogin').click();
    })()`);
    const url = await waitFor(() => reached[0] || null);
    assert.ok(url, 'المتصفح لم ينتقل إلى مايكروسوفت');
    const az = new URL(url);
    assert.equal(az.origin, 'https://login.microsoftonline.com');
    assert.equal(az.pathname, `/${TENANT}/oauth2/v2.0/authorize`);
    assert.equal(az.searchParams.get('client_id'), CLIENT);
    assert.equal(az.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(az.searchParams.get('client_secret'), null);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].origin, origin);
    assert.equal(posts[0].site, 'same-origin');
    assert.equal(posts[0].mode, 'navigate');
    assert.equal(posts[0].cookie, true);
    /* المحاولة سُجّلت بنطاق القسم المختار */
    assert.equal(store.attempts.size, 1);
    assert.equal([...store.attempts.values()][0].scopeId, 'sec-it');
  } finally {
    if (cdp) cdp.close();
    if (proc) proc.kill('SIGKILL');
    srv.closeAllConnections();
    srv.close();
    fs.rmSync(userDir, { recursive: true, force: true });
  }
});
