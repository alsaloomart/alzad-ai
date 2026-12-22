/** ART/161-ز2: نقر وسط أزرار الحفظ في الشريط لا يفتح منتقي الملف (تغطية مدخل الملف المخفي). */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('مدخل الملف في تسمية .stup مقصوص على التسمية ولا يوسّعه .tplcard input', () => {
  const stupAt = html.indexOf('.stup{position:relative');
  const stup = html.slice(stupAt, html.indexOf('}', stupAt) + 1);
  assert.ok(stupAt >= 0, 'position:relative على .stup');
  assert.match(stup, /overflow:\s*(hidden|clip)/, 'overflow على .stup');
  const hidden = html.match(/\.tplcard \.stup input\{([^}]+)\}/);
  assert.ok(hidden, 'قاعدة .tplcard .stup input ناقصة');
  assert.match(hidden[1], /width:\s*1px/);
  assert.match(hidden[1], /height:\s*1px/);
  const cardInputAt = html.indexOf('.tplcard input,.tplcard select{');
  const clipAt = html.indexOf('.tplcard .stup input{');
  assert.ok(cardInputAt >= 0 && clipAt > cardInputAt, 'قاعدة القص يجب أن تأتي بعد width:100%');
});

function findChrome() {
  const cands = [process.env.CHROME_BIN, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
  const dirs = (process.env.PATH || '').split(path.delimiter);
  for (const c of cands) {
    if (path.isAbsolute(c)) { if (fs.existsSync(c)) return c; continue; }
    for (const d of dirs) { const f = path.join(d, c); if (fs.existsSync(f)) return f; }
  }
  return null;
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
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    } else if (m.method) listeners.forEach((l) => l(m));
  };
  return {
    send: (method, params = {}) => new Promise((res, rej) => {
      const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
    }),
    on: (fn) => listeners.push(fn),
    close: () => ws.close()
  };
}

const UP = { id: 'up-aaaaaaaaaaaaaaaa', kind: 'upload', title: 'غلاف تجربة', hasFile: true, status: 'published', visibility: '*', versionId: 1 };
const CERT = { id: 'cert', kind: 'builtin', title: 'شهادة شكر وتقدير', hasFile: false, status: 'published', visibility: ['sec-hr'] };
const LOGO = {
  id: 'lg-aaaaaaaaaaaaaaaa', title: 'شعار تجربة', hasFile: true, visibility: '*',
  colors: ['#951A41', '#E6B022'], gradient: [{ color: '#951A41', pos: 0 }, { color: '#E6B022', pos: 100 }], warnings: []
};
const AUD = { id: 'au-aaaaaaaaaaaaaaaa', title: 'نغمة تجربة', hasFile: true, visibility: '*', byteSize: 2048 };

const ME = {
  authenticated: true, entraEnabled: true, muwahidEnabled: false,
  user: { email: 'td@alzaad.org.sa', name: 'td', role: 'admin', departments: '*' },
  capabilities: { manageTemplates: true }
};

function startStub() {
  const posts = [];
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const p = u.pathname;
    const json = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (p === '/api/auth/me') return json(200, ME);
    if (p === '/api/visibility') return json(200, { visibility: {} });
    if (p === '/api/templates' && req.method === 'GET') return json(200, { templates: [CERT, UP], canEdit: true });
    if (p === '/api/templates/' + UP.id && req.method === 'GET') return json(200, { ...UP, versions: [{ id: 1, title: UP.title, createdAt: '2026-12-07T00:00:00Z', byteSize: 2048 }] });
    if (p === '/api/templates/' + CERT.id && req.method === 'GET') return json(200, { ...CERT, versions: [] });
    if (p === '/api/logos' && req.method === 'GET') return json(200, { logos: [LOGO], canEdit: true, maxBytes: 10 * 1024 * 1024 });
    if (p === '/api/audio' && req.method === 'GET') return json(200, { audio: [AUD], canEdit: true, maxBytes: 10 * 1024 * 1024 });
    if (req.method === 'POST' && (p === '/api/templates/' + UP.id || p === '/api/templates/' + UP.id + '/publish' || p === '/api/logos/' + LOGO.id || p === '/api/audio/' + AUD.id)) {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => { posts.push({ path: p, body }); json(200, { ok: true, id: p.split('/').pop() }); });
      return;
    }
    if (p.startsWith('/api/')) return json(404, { error: 'not_found' });
    let file = p === '/' ? '/index.html' : p;
    const fp = path.normalize(path.join(root, file));
    if (!fp.startsWith(root) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, posts, port: srv.address().port })));
}

const chrome = findChrome();
const skip = chrome ? false : 'Chrome غير متوفر';

const CASES = [
  { name: 'قلم القالب المرفوع', hash: '#templates-hub', open: '#tplHubCards .tpl-pen', save: '#tplSave', post: '/api/templates/' + UP.id + '/publish', file: '#tplNewFile' },
  { name: 'تعديل شعار', hash: '#logos', open: '.zlb-pen', save: '#zlbSave', post: '/api/logos/' + LOGO.id, file: '#zlbFile' },
  { name: 'تعديل ملف صوتي', hash: '#audio', open: '.aud-pen', save: '#audSave', post: '/api/audio/' + AUD.id, file: '#audFile' }
];

test('متصفح حقيقي: نقر وسط حفظ في نوافذ القلم والشعار والصوت يرسل الحفظ ولا يفتح منتقي الملف', { skip, timeout: 120_000 }, async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'art-footer-hit-'));
  const { srv, posts, port } = await startStub();
  const origin = `http://127.0.0.1:${port}`;
  const dbgPort = 20000 + Math.floor(Math.random() * 20000);
  let proc = null, cdp = null;
  try {
    proc = spawn(chrome, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-extensions',
      `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${path.join(userDir, 'profile')}`, 'about:blank'
    ], { stdio: 'ignore' });
    cdp = await cdpConnect(dbgPort);
    const choosers = [];
    cdp.on((m) => { if (m.method === 'Page.fileChooserOpened') choosers.push(m.params); });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const evaluate = async (expression) => {
      const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
      return r.result.value;
    };
    const waitFor = async (fn, ms = 15000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); }
      return null;
    };
    const clickCenter = async (sel, vw, vh) => {
      const box = await evaluate(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top }; })()`);
      assert.ok(box && box.w > 8 && box.h > 8, 'زر الحفظ غير ظاهر: ' + sel);
      const x = Math.min(vw - 2, Math.max(1, box.x));
      const y = Math.min(vh - 2, Math.max(1, box.y));
      const hit = await evaluate(`(() => { const n = document.elementFromPoint(${x}, ${y}); return n ? { id: n.id, tag: n.tagName, cls: n.className, type: n.type || '' } : null; })()`);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      return { box, hit, x, y };
    };

    for (const width of [1280, 360]) {
      const height = width <= 400 ? 720 : 900;
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      for (const c of CASES) {
        posts.length = 0;
        choosers.length = 0;
        await cdp.send('Page.navigate', { url: 'about:blank' });
        await waitFor(() => evaluate(`location.href === 'about:blank'`));
        await cdp.send('Page.navigate', { url: `${origin}/?t=${width}-${encodeURIComponent(c.name)}${c.hash}` });
        const ready = await waitFor(() => evaluate(`(() => {
          const gate = document.getElementById('authGate');
          const pen = document.querySelector(${JSON.stringify(c.open)});
          return !!(pen && gate && gate.hidden && location.hash === ${JSON.stringify(c.hash)});
        })()`), 20000);
        assert.ok(ready, `لم يظهر قلم الفتح بعد تسجيل الدخول (${c.name} عند ${width}px)`);
        await evaluate(`document.querySelector(${JSON.stringify(c.open)}).click()`);
        const saveReady = await waitFor(() => evaluate(`(() => { const b = document.querySelector(${JSON.stringify(c.save)}); const box = b && b.closest('.tplbox'); return !!(b && !b.hidden && box && !box.hidden && getComputedStyle(b).display !== 'none'); })()`));
        assert.ok(saveReady, `زر الحفظ لم يظهر (${c.name} عند ${width}px)`);
        await new Promise((r) => setTimeout(r, 250));
        const { box, hit } = await clickCenter(c.save, width, height);
        if (c.save === '#tplSave') {
          const cfmReady = await waitFor(() => evaluate(`(() => { const y = document.getElementById('tplCfmYes'); const d = document.getElementById('tplCfm'); return !!(y && d && !d.hidden && getComputedStyle(d).display !== 'none'); })()`));
          assert.ok(cfmReady, `لم يظهر تأكيد الحفظ في ${c.name} (${width}px)`);
          await clickCenter('#tplCfmYes', width, height);
        }
        const saved = await waitFor(() => posts.some((p) => p.path === c.post));
        const fileHits = choosers.length;
        assert.equal(fileHits, 0, `انفتح منتقي الملف عند نقر وسط ${c.save} في ${c.name} (${width}px). elementFromPoint=${JSON.stringify(hit)} حجم الزر=${Math.round(box.w)}×${Math.round(box.h)}`);
        assert.ok(saved, `لم يُرسل طلب الحفظ ${c.post} في ${c.name} (${width}px). elementFromPoint=${JSON.stringify(hit)} @${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.w)}×${Math.round(box.h)}`);
      }
    }
  } finally {
    if (cdp) cdp.close();
    if (proc) {
      proc.kill('SIGKILL');
      await new Promise((resolve) => { if (proc.exitCode != null) resolve(); else proc.once('exit', resolve); setTimeout(resolve, 2000); });
    }
    srv.closeAllConnections();
    srv.close();
    for (let i = 0; i < 8; i += 1) {
      try { fs.rmSync(userDir, { recursive: true, force: true }); break; }
      catch (e) { if (i === 7) throw e; await new Promise((r) => setTimeout(r, 150)); }
    }
  }
});
