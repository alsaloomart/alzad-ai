/**
 * خادم الزاد/آرت: يقدّم الواجهة الثابتة وقاعدة المعرفة (عامة/كاملة حسب الجلسة) ودخول الموظفين.
 * موحّد مؤجّل ويبقى معطّلًا. عند تفعيل إنترَا فقط يُستخدم حساب العمل في مايكروسوفت.
 * طبقة الذكاء الاصطناعي (chat-worker.js) مؤجلة: لا يوجد مسار /api/chat ولا يُقدَّم ملف الوسيط.
 */
import { createReadStream, statSync, realpathSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as M from './muwahid.mjs';
import { createButton } from './muwahid-button.mjs';
import { jwkThumbprint, publicJwkFromPem } from './muwahid-enroll.mjs';
import * as E from './entra.mjs';
import * as L from './local-admin.mjs';
import { compressAll } from './kb.mjs';
import { handleAdmin, readVisibility } from './admin.mjs';
import { handleTemplates, canManageArtwork } from './templates.mjs';
import { handleThameenJob, canAccessThameenJob, isThameenJobAsset } from './thameen-job.mjs';
import { handleAudio } from './audio.mjs';
import { handleLogos } from './logos.mjs';
import { hasMediaGrant } from './authz.mjs';
import { departmentsForForm, scopeKnowledge } from './departments.mjs';
import { handleLetters, readLetterAsset } from './letters.mjs';
import { ensureBulkJanitor, handleLettersBulk } from './letters-bulk.mjs';

const TYPES = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.zip': 'application/zip', '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.md': 'text/markdown; charset=utf-8'
};

export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://portal.alzaad.org.sa https://login.microsoftonline.com"
].join('; ');

export function createLogger(level = 'info', out = process.stdout) {
  const order = { debug: 10, info: 20, warn: 30, error: 40 };
  const min = order[level] || 20;
  const write = (lvl, event, fields) => {
    if ((order[lvl] || 20) < min) return;
    out.write(JSON.stringify({ ts: new Date().toISOString(), level: lvl, event, ...(fields || {}) }) + '\n');
  };
  return { debug: (e, f) => write('debug', e, f), info: (e, f) => write('info', e, f), warn: (e, f) => write('warn', e, f), error: (e, f) => write('error', e, f) };
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i < 1) return;
    const k = p.slice(0, i).trim();
    if (!(k in out)) out[k] = p.slice(i + 1).trim();
  });
  return out;
}

function cookie(name, value, { maxAge, secure }) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}; Max-Age=${maxAge}`;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function entraStartPage(token, err) {
  const tree = JSON.stringify(departmentsForForm()).replace(/</g, '\\u003c');
  return page('دخول الموظفين', `<h1>دخول الموظفين</h1>
<p>اختر الإدارة والقسم، ثم ادخل بحساب العمل في جمعية الزاد عبر مايكروسوفت.</p>${err}
<form method="post" action="/auth/start">
<input type="hidden" name="csrf" value="${esc(token)}">
<label>الإدارة<select name="department" id="zDept" required></select></label>
<label>القسم<select name="section" id="zSec"></select></label>
<button type="submit">الدخول بحساب العمل في الزاد</button>
</form>
<a class="btn alt" href="/">متابعة كزائر</a>
<script>
const tree = ${tree};
const d = document.getElementById('zDept'), s = document.getElementById('zSec');
d.innerHTML = '<option value="">اختر الإدارة</option>' + tree.map(function (x) { return '<option value="' + x.id + '">' + x.name + '</option>'; }).join('');
function sync() {
  const node = tree.find(function (x) { return x.id === d.value; });
  const kids = node && node.children || [];
  s.hidden = !kids.length;
  s.required = !!kids.length;
  s.innerHTML = kids.length ? '<option value="">اختر القسم</option>' + kids.map(function (c) { return '<option value="' + c.id + '">' + c.name + '</option>'; }).join('') : '';
}
d.addEventListener('change', sync);
sync();
</script>`);
}

function page(title, bodyHtml, head = '') {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — جمعية الزاد</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#941A41;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,sans-serif;color:#222}
main{background:#fff;border-radius:22px;padding:32px 28px;max-width:420px;width:calc(100% - 48px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25)}
img{width:120px;margin-bottom:12px}h1{font-size:20px;color:#941A41;margin:0 0 10px}p{color:#555;line-height:1.7}
button,a.btn{display:block;width:100%;box-sizing:border-box;margin-top:14px;padding:13px;border:0;border-radius:14px;background:linear-gradient(270deg,#951A41 45%,#C3663C 100%);color:#fff;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
a.alt{background:#f3f1f2;color:#941A41}.err{color:#b00020}</style>${head}</head><body><main>
<img src="/assets/logo/logo-official.svg" alt="جمعية الزاد">${bodyHtml}</main></body></html>`;
}

function rateLimiter(max, windowMs) {
  const buckets = new Map();
  return (key, now) => {
    let b = buckets.get(key);
    if (!b || now - b.start > windowMs) { b = { start: now, n: 0 }; buckets.set(key, b); }
    b.n += 1;
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
    return b.n <= max;
  };
}

async function readChunks(req, max) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new Error('body_too_large'); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function readBody(req, max) { return (await readChunks(req, max)).toString('utf8'); }
async function readRaw(req, max) { return readChunks(req, max); }

export function createApp({ cfg, content, fullKb, store, pool, live, fetchImpl = fetch, log = createLogger(cfg.logLevel), root, now = () => Date.now(), dbStatus }) {
  const secure = cfg.cookieSecure;
  const SESSION = secure ? '__Host-art_session' : 'art_session';
  const CSRF = secure ? '__Host-art_csrf' : 'art_csrf';
  const STATE = secure ? '__Host-art_state' : 'art_state';
  const getStore = () => (live ? live.store : store);
  const getFullKb = () => (live ? live.fullKb : fullKb);
  const getMuwahid = () => (cfg.muwahid && getStore() ? cfg.muwahid : null);
  const getEntra = () => (cfg.entra && getStore() ? cfg.entra : null);
  const healthAuth = (configured, stateKey) => {
    const st = cfg[stateKey];
    if (st === 'off' || st === 'invalid') return st;
    if (!configured) return st || 'off';
    return getStore() ? 'on' : 'db_unavailable';
  };
  /* زر موحّد الرسمي: إن تعذّر تحميل الحزمة يبقى زر نصي عادي، فلا يتعطل الدخول بسبب المظهر. */
  let button = null;
  let muwahidAdminInfo = null;
  const ensureMuwahidUi = () => {
    const muwahid = getMuwahid();
    if (!muwahid) return null;
    if (!button) { try { button = createButton(root); } catch { log.warn('muwahid_button_kit_unavailable'); } }
    if (!muwahidAdminInfo) {
      let thumbprint = null;
      try { thumbprint = jwkThumbprint(publicJwkFromPem(muwahid.privateKeyPem, muwahid.kid)); } catch { /* تبقى null */ }
      muwahidAdminInfo = { issuer: muwahid.issuer, trustEmail: muwahid.trustEmail !== false, kid: muwahid.kid, thumbprint, redirectUri: muwahid.redirectUri, startUrl: muwahid.startUrl };
    }
    return muwahid;
  };
  const authLimit = rateLimiter(30, 10 * 60_000);
  const localAuthLimit = rateLimiter(30, 10 * 60_000);
  const admissionCache = new Map();
  const assetsRoot = realpathSync(path.join(root, 'assets'));
  const version = (() => { try { return JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version; } catch { return '0'; } })();

  const clientIp = (req) => {
    if (cfg.trustProxy) {
      const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (xff.length) return xff[xff.length - 1];
    }
    return req.socket.remoteAddress || 'unknown';
  };

  const baseHeaders = (res) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  };

  const send = (res, status, body, type, extra) => {
    res.statusCode = status;
    if (type) res.setHeader('Content-Type', type);
    if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
    res.end(body);
  };
  const pipe = (res, status, stream, type, extra) => {
    res.statusCode = status;
    if (type) res.setHeader('Content-Type', type);
    if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
    stream.on('error', () => {
      if (!res.headersSent) send(res, 500, JSON.stringify({ error: 'stream_failed' }), 'application/json; charset=utf-8');
      else res.destroy();
    });
    stream.pipe(res);
  };

  ensureBulkJanitor(log);
  const json = (res, status, obj, extra) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store', ...(extra || {}) });
  const html = (res, status, body, extra) => send(res, status, body, 'text/html; charset=utf-8', { 'Cache-Control': 'no-store', ...(extra || {}) });

  const sendCompressed = (req, res, variants, type, cacheControl, vary) => {
    const ae = String(req.headers['accept-encoding'] || '');
    let body = variants.raw, enc = null;
    if (/\bbr\b/.test(ae)) { body = variants.br; enc = 'br'; } else if (/\bgzip\b/.test(ae)) { body = variants.gzip; enc = 'gzip'; }
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('Vary', vary ? 'Accept-Encoding, ' + vary : 'Accept-Encoding');
    if (enc) res.setHeader('Content-Encoding', enc);
    res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
  };

  /* الموظف الحالي: الجلسة وحالة الموظف من القاعدة في كل طلب. موحّد يضيف فحص سماح مؤقت 15 ث (وفوريًا مع fresh). إنترَا يفحص القاعدة في كل طلب. */
  const currentStaff = async (req, { fresh = false } = {}) => {
    const raw = parseCookies(req.headers.cookie)[SESSION];
    if (!raw) return null;
    const st = getStore();
    if (!st) return null;
    const muwahid = getMuwahid();
    const entra = getEntra();
    let row = null;
    try { row = await st.findSession(M.sha256Hex(raw), now()); } catch { return null; }
    if (!row) return null;
    const localStaff = await L.authorizeLocalSession({ store: st, nowMs: now() }, row);
    if (localStaff) return localStaff;
    const viaMuwahid = () => M.authorizeLiveSession({ config: muwahid, store: st, fetchImpl, nowMs: now(), admissionCache }, raw, { fresh });
    const viaEntra = () => E.authorizeLiveSession({ config: entra, store: st, nowMs: now() }, raw);
    if (entra && muwahid) {
      return row.issuer === muwahid.issuer ? viaMuwahid() : viaEntra();
    }
    if (entra) return viaEntra();
    if (!muwahid) return null;
    return viaMuwahid();
  };

  const serveAsset = (req, res, urlPath) => {
    let rel;
    try { rel = decodeURIComponent(urlPath.slice('/assets/'.length)); } catch { return json(res, 400, { error: 'bad_path' }); }
    if (!rel || rel.includes('\0')) return json(res, 404, { error: 'not_found' });
    let file;
    try { file = realpathSync(path.join(assetsRoot, rel)); } catch { return json(res, 404, { error: 'not_found' }); }
    if (!file.startsWith(assetsRoot + path.sep)) return json(res, 404, { error: 'not_found' });
    let st; try { st = statSync(file); } catch { return json(res, 404, { error: 'not_found' }); }
    if (!st.isFile()) return json(res, 404, { error: 'not_found' });
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
      let end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${st.size}`); return res.end(); }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`);
      res.setHeader('Content-Length', end - start + 1);
      if (req.method === 'HEAD') return res.end();
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.statusCode = 200;
    res.setHeader('Content-Length', st.size);
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  };

  const expectedOrigin = () => {
    const entra = getEntra();
    const muwahid = getMuwahid();
    return (entra ? entra.appOrigin : muwahid ? muwahid.appOrigin : cfg.publicOrigin) || '';
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;
    const method = req.method || 'GET';
    baseHeaders(res);

    if (p === '/health' && (method === 'GET' || method === 'HEAD')) {
      const db = dbStatus ? await dbStatus() : 'off';
      return json(res, 200, {
        ok: true, service: 'alzad-art', version, db,
        muwahid: healthAuth(cfg.muwahid, 'muwahidState'),
        entra: healthAuth(cfg.entra, 'entraState'),
        ai: 'postponed'
      });
    }

    if ((p === '/' || p === '/index.html') && (method === 'GET' || method === 'HEAD')) {
      return sendCompressed(req, res, content.index, 'text/html; charset=utf-8', 'no-cache');
    }

    if (p === '/knowledge-base.json' && (method === 'GET' || method === 'HEAD')) {
      const staff = await currentStaff(req, { fresh: true });
      const kbFn = getFullKb();
      const full = staff && kbFn ? await kbFn() : null;
      let variants = content.kbPublic;
      if (full) {
        const scoped = scopeKnowledge(JSON.parse(full.raw.toString('utf8')), staff);
        variants = compressAll(Buffer.from(JSON.stringify(scoped)));
      }
      return sendCompressed(req, res, variants, 'application/json; charset=utf-8', 'private, no-store', 'Cookie');
    }

    if (p.startsWith('/assets/') && (method === 'GET' || method === 'HEAD')) {
      let rel = '';
      try { rel = decodeURIComponent(p.slice('/assets/'.length)); } catch { rel = ''; }
      rel = rel.replace(/\\/g, '/');
      if (isThameenJobAsset(rel)) {
        const staff = await currentStaff(req, { fresh: true });
        const vis = await readVisibility(getStore());
        const visibility = Object.prototype.hasOwnProperty.call(vis, 'thameen-job') ? vis['thameen-job'] : undefined;
        if (!canAccessThameenJob(staff, visibility)) return json(res, staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' });
      }
      return serveAsset(req, res, p);
    }
    if (p.startsWith('/letter-assets/') && (method === 'GET' || method === 'HEAD')) {
      const name = p.slice('/letter-assets/'.length);
      if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) return json(res, 404, { error: 'not_found' });
      let asset = null;
      try { asset = readLetterAsset(root, name); } catch { asset = null; }
      if (!asset) return json(res, 404, { error: 'not_found' });
      res.statusCode = 200;
      res.setHeader('Content-Type', asset.type);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Length', asset.body.length);
      if (method === 'HEAD') return res.end();
      return res.end(asset.body);
    }
    if (p.startsWith('/muwahid-button/') && (method === 'GET' || method === 'HEAD')) {
      const m = /^\/muwahid-button\/([a-f0-9]{64})\.css$/.exec(p);
      const muwahid = ensureMuwahidUi();
      const css = muwahid && button && m ? button.cssFor(m[1]) : null;
      if (!css) return json(res, 404, { error: 'not_found' });
      return send(res, 200, method === 'HEAD' ? '' : css, 'text/css; charset=utf-8', { 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    }
    if (p === '/favicon.ico') { res.statusCode = 204; res.setHeader('Cache-Control', 'public, max-age=86400'); return res.end(); }

    if (p === '/api/auth/me' && method === 'GET') {
      const staff = await currentStaff(req);
      const muwahid = ensureMuwahidUi();
      const entra = getEntra();
      const body = { authenticated: !!staff, muwahidEnabled: !!muwahid };
      if (entra) body.entraEnabled = true;
      if (muwahid && button) body.muwahidButtonCss = button.cssHref();
      if (staff) body.user = { email: staff.email, name: staff.name, role: staff.role, departments: staff.departments };
      body.capabilities = { manageTemplates: hasMediaGrant(staff) };
      if (canManageArtwork(staff)) body.capabilities.manageArtwork = true;
      return json(res, 200, body);
    }

    /* صلاحيات ظهور القوالب والأدوات: عامة للقراءة (لا أسرار فيها)، والتعديل لمدير المنصة فقط */
    if (p === '/api/visibility' && method === 'GET') {
      return json(res, 200, { visibility: await readVisibility(getStore()) });
    }

    if (p === '/api/thameen-job' || p.startsWith('/api/thameen-job/')) {
      const staff = await currentStaff(req, { fresh: true });
      const origin = req.headers.origin || '';
      const sameOrigin = ((origin && origin === expectedOrigin()) || req.headers['sec-fetch-site'] === 'same-origin')
        && req.headers['x-requested-with'] === 'zad';
      await handleThameenJob(p, method, {
        staff, root, store: getStore(), sameOrigin,
        readJson: async () => { const raw = await readBody(req, 2 * 1024 * 1024); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    if (p === '/api/templates' || p.startsWith('/api/templates/')) {
      const staff = await currentStaff(req, { fresh: true });
      const origin = req.headers.origin || '';
      const sameOrigin = ((origin && origin === expectedOrigin()) || req.headers['sec-fetch-site'] === 'same-origin')
        && req.headers['x-requested-with'] === 'zad';
      await handleTemplates(p, method, {
        store: getStore(), staff, sameOrigin,
        contentType: req.headers['content-type'] || '',
        query: url.searchParams,
        header: (name) => { const v = req.headers[name]; return Array.isArray(v) ? v[0] : (v || ''); },
        readRaw: (max) => readRaw(req, max),
        readJson: async () => { const raw = await readBody(req, 65536); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    /* ART/161-هـ: مكتبة الشعارات — للموظف فقط وحسب ظهور كل شعار، وكل التحميلات من ألوان الشعار نفسه */
    if (p === '/api/logos' || p.startsWith('/api/logos/')) {
      const staff = await currentStaff(req, { fresh: true });
      const origin = req.headers.origin || '';
      const sameOrigin = ((origin && origin === expectedOrigin()) || req.headers['sec-fetch-site'] === 'same-origin')
        && req.headers['x-requested-with'] === 'zad';
      await handleLogos(p, method, {
        store: getStore(), staff, sameOrigin,
        contentType: req.headers['content-type'] || '',
        query: url.searchParams,
        header: (name) => { const v = req.headers[name]; return Array.isArray(v) ? v[0] : (v || ''); },
        readRaw: (max) => readRaw(req, max),
        readJson: async () => { const raw = await readBody(req, 16384); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    /* ART/161: صوتيات الهوية MP3 — للموظف فقط وحسب ظهور كل ملف */
    if (p === '/api/audio' || p.startsWith('/api/audio/')) {
      const staff = await currentStaff(req, { fresh: true });
      const origin = req.headers.origin || '';
      const sameOrigin = ((origin && origin === expectedOrigin()) || req.headers['sec-fetch-site'] === 'same-origin')
        && req.headers['x-requested-with'] === 'zad';
      await handleAudio(p, method, {
        store: getStore(), staff, sameOrigin,
        contentType: req.headers['content-type'] || '',
        query: url.searchParams,
        header: (name) => { const v = req.headers[name]; return Array.isArray(v) ? v[0] : (v || ''); },
        readRaw: (max) => readRaw(req, max),
        readJson: async () => { const raw = await readBody(req, 16384); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    if (p.startsWith('/api/admin/')) {
      const staff = await currentStaff(req, { fresh: true });
      const origin = req.headers.origin || '';
      const sameOrigin = ((origin && origin === expectedOrigin()) || req.headers['sec-fetch-site'] === 'same-origin')
        && req.headers['x-requested-with'] === 'zad';
      await handleAdmin(p, method, {
        store: getStore(), staff, sameOrigin, query: url.searchParams, muwahid: muwahidAdminInfo,
        readJson: async () => { const raw = await readBody(req, 16384); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    if (p === '/auth/local' || p === '/auth/local/password') {
      const st = getStore();
      if (!st) return html(res, 503, page('غير متاح', '<h1>قاعدة البيانات غير متاحة</h1>'));
      if (!localAuthLimit(clientIp(req), now())) {
        return html(res, 429, page('محاولات كثيرة', '<h1>محاولات كثيرة</h1><p>حاول بعد قليل.</p>'));
      }
      const secure = cfg.cookieSecure;
      const sealSecret = cfg.sessionSecret;
      if (!sealSecret || sealSecret.length < 32) return html(res, 503, page('غير مفعّل', '<h1>إعداد الجلسة ناقص</h1>'));
      const origin = req.headers.origin || '';
      const site = req.headers['sec-fetch-site'] || null;
      const appOrigin = cfg.publicOrigin || expectedOrigin() || `http://127.0.0.1:${cfg.port}`;
      const sameOriginPost = (origin && origin === appOrigin) || site === 'same-origin';
      if (p === '/auth/local' && method === 'GET') {
        const form = await L.issueLoginForm({ store: st, nowMs: now() });
        return html(res, 200, L.localLoginPage({ csrf: form.token }), { 'Set-Cookie': cookie(CSRF, form.token, { maxAge: form.maxAgeSec, secure }) });
      }
      if (p === '/auth/local' && method === 'POST') {
        let body = '';
        try { body = await readBody(req, 4096); } catch { return html(res, 413, page('خطأ', '<h1>طلب غير صالح</h1>')); }
        const form = new URLSearchParams(body);
        const csrfOk = await L.verifyLoginCsrf(
          { store: st, nowMs: now() },
          {
            origin: origin || null, secFetchSite: site,
            csrfCookie: parseCookies(req.headers.cookie)[CSRF] || null, csrfForm: form.get('csrf'), appOrigin
          }
        );
        if (!csrfOk) {
          return html(res, 403, L.localLoginPage({ csrf: '', err: L.GENERIC_ERR }));
        }
        const r = await L.completeLocalLogin(
          { store: st, sealSecret, nowMs: now() },
          { username: form.get('username'), password: form.get('password') }
        );
        if (r.outcome === 'session') {
          log.info('auth_local_success');
          return send(res, 303, '', null, {
            Location: r.location, 'Cache-Control': 'no-store',
            'Set-Cookie': cookie(SESSION, r.sessionToken, { maxAge: r.maxAgeSec, secure })
          });
        }
        log.warn('auth_local_denied');
        const form2 = await L.issueLoginForm({ store: st, nowMs: now() });
        return html(res, 200, L.localLoginPage({ csrf: form2.token, err: r.message }), { 'Set-Cookie': cookie(CSRF, form2.token, { maxAge: form2.maxAgeSec, secure }) });
      }
      if (p === '/auth/local/password' && method === 'GET') {
        const staff = await currentStaff(req);
        if (!staff || !staff.isLocalAdmin) return html(res, 403, page('مرفوض', '<h1>غير مصرح</h1>'));
        const form = await L.issueLoginForm({ store: st, nowMs: now() });
        return html(res, 200, L.localPasswordPage({ csrf: form.token }), { 'Set-Cookie': cookie(CSRF, form.token, { maxAge: form.maxAgeSec, secure }) });
      }
      if (p === '/auth/local/password' && method === 'POST') {
        if (!sameOriginPost && req.headers['x-requested-with'] !== 'zad') return html(res, 403, page('مرفوض', '<h1>غير مصرح</h1>'));
        const staff = await currentStaff(req);
        if (!staff || !staff.isLocalAdmin) return html(res, 403, page('مرفوض', '<h1>غير مصرح</h1>'));
        let body = '';
        try { body = await readBody(req, 4096); } catch { return html(res, 413, page('خطأ', '<h1>طلب غير صالح</h1>')); }
        const form = new URLSearchParams(body);
        const csrfOk = await L.verifyLoginCsrf(
          { store: st, nowMs: now() },
          {
            origin: origin || null, secFetchSite: site,
            csrfCookie: parseCookies(req.headers.cookie)[CSRF] || null, csrfForm: form.get('csrf'), appOrigin
          }
        );
        if (!csrfOk) return html(res, 403, page('مرفوض', '<h1>غير مصرح</h1>'));
        const sessRaw = parseCookies(req.headers.cookie)[SESSION];
        const keepTokenHash = sessRaw ? M.sha256Hex(sessRaw) : null;
        const ch = await L.changeLocalPassword(
          { store: st, nowMs: now() },
          staff,
          { current: form.get('current'), next: form.get('next'), keepTokenHash }
        );
        const form2 = await L.issueLoginForm({ store: st, nowMs: now() });
        if (!ch.ok) {
          const err = ch.error === 'weak' ? 'كلمة المرور الجديدة قصيرة.' : L.GENERIC_ERR;
          return html(res, 200, L.localPasswordPage({ csrf: form2.token, err }), { 'Set-Cookie': cookie(CSRF, form2.token, { maxAge: form2.maxAgeSec, secure }) });
        }
        return html(res, 200, L.localPasswordPage({ csrf: form2.token, ok: true }), { 'Set-Cookie': cookie(CSRF, form2.token, { maxAge: form2.maxAgeSec, secure }) });
      }
      return json(res, 404, { error: 'not_found' });
    }

    if (p.startsWith('/auth/')) {
      if (!authLimit(clientIp(req), now())) return html(res, 429, page('محاولات كثيرة', '<h1>محاولات كثيرة</h1><p>حاول بعد قليل.</p>'));

      const st = getStore();
      const muwahid = ensureMuwahidUi();
      const entra = getEntra();

      if (p === '/auth/logout' && method === 'POST') {
        const origin = req.headers.origin || '';
        const site = req.headers['sec-fetch-site'];
        const originCheck = cfg.publicOrigin || expectedOrigin() || `http://127.0.0.1:${cfg.port}`;
        const sameOrigin = (origin && origin === originCheck) || site === 'same-origin';
        if (!sameOrigin && req.headers['x-requested-with'] !== 'zad') return json(res, 403, { error: 'forbidden' });
        const raw = parseCookies(req.headers.cookie)[SESSION];
        let row = null;
        if (raw && st && muwahid) { try { row = await st.findSession(M.sha256Hex(raw), now()); } catch {} }
        if (raw && st) { try { await st.revokeSession(M.sha256Hex(raw), now()); } catch {} admissionCache.delete(M.sha256Hex(raw)); }
        log.info('auth_logout');
        const done = { ok: true };
        /* خروج مايكروسوفت لجلسات إنترَا فقط. جلسة موحّد تنتهي محليًا. */
        if (entra && !(muwahid && row && row.issuer === muwahid.issuer)) done.endSessionUrl = E.endSessionUrl(entra);
        return json(res, 200, done, { 'Set-Cookie': cookie(SESSION, '', { maxAge: 0, secure }) });
      }

      if (!muwahid && !entra) {
        return html(res, 404, page('غير مفعّل', '<h1>دخول الموظفين غير مفعّل بعد</h1><p>سيُفعَّل الدخول بحساب العمل في الزاد بعد اعتماد الإعداد. يمكنك التصفح كزائر.</p><a class="btn alt" href="/">العودة إلى المنصة</a>'));
      }

      if (p === '/auth/switch' && method === 'POST') {
        const origin = req.headers.origin || '';
        const site = req.headers['sec-fetch-site'];
        const sameOrigin = (origin && origin === expectedOrigin()) || site === 'same-origin';
        if (!sameOrigin && req.headers['x-requested-with'] !== 'zad') return json(res, 403, { error: 'forbidden' });
        const raw = parseCookies(req.headers.cookie)[SESSION];
        if (raw && st) { try { await st.revokeSession(M.sha256Hex(raw), now()); } catch {} admissionCache.delete(M.sha256Hex(raw)); }
        log.info('auth_switch');
        return json(res, 200, { ok: true }, { 'Set-Cookie': cookie(SESSION, '', { maxAge: 0, secure }) });
      }

      if (p === '/auth/pending' && method === 'GET') {
        return html(res, 200, page('طلب انضمام', '<h1>تم استلام طلبك</h1><p>حسابك موثّق، وطلب انضمامك إلى القسم الذي اخترته وصل إلى مدير المنصة لاعتماده. بعد الاعتماد ادخل مرة أخرى وتظهر لك أدوات قسمك.</p><a class="btn alt" href="/">متابعة كزائر</a>'));
      }

      if (muwahid && p.startsWith('/auth/muwahid/')) {
        const clearCsrf = cookie(CSRF, '', { maxAge: 0, secure });
        const NOTICE = {
          '1': 'تعذّر إكمال الدخول. حاول مرة أخرى.',
          inactive: 'حسابك في المنصة موقوف. تواصل مع مدير المنصة.',
          conflict: 'هذا الحساب في المنصة مرتبط بهوية موحّد أخرى. تواصل مع مدير المنصة.'
        };
        if (p === M.START_PATH && method === 'GET') {
          const form = await M.issueLoginForm({ config: muwahid, store: st, nowMs: now() });
          const e = url.searchParams.get('e');
          const err = e && NOTICE[e] ? `<p class="err">${NOTICE[e]}</p>` : '';
          const btn = button ? button.buttonHtml() : '<button type="submit">الدخول باستخدام موحّد</button>';
          const head = button ? `<link rel="stylesheet" href="${button.cssHref()}">` : '';
          return html(res, 200, page('دخول الموظفين', `<h1>دخول الموظفين</h1><p>ادخل بحساب العمل في جمعية الزاد عبر بوابة موحّد.</p>${err}
<form method="post" action="${M.START_PATH}"><input type="hidden" name="csrf" value="${esc(form.token)}">${btn}</form>
<a class="btn alt" href="/">متابعة كزائر</a>`, head), { 'Set-Cookie': cookie(CSRF, form.token, { maxAge: form.maxAgeSec, secure }) });
        }
        if (p === M.START_PATH && method === 'POST') {
          let body = '';
          try { body = await readBody(req, 4096); } catch { return html(res, 413, page('خطأ', '<h1>طلب غير صالح</h1>')); }
          const form = new URLSearchParams(body);
          const r = await M.beginAuthorization({ config: muwahid, store: st, nowMs: now() }, {
            origin: req.headers.origin || null,
            secFetchSite: req.headers['sec-fetch-site'] || null,
            csrfCookie: parseCookies(req.headers.cookie)[CSRF] || null,
            csrfForm: form.get('csrf')
          });
          if (r.outcome !== 'redirect') {
            log.warn('auth_start_denied', { reason: r.reason, provider: 'muwahid' });
            return send(res, 303, '', null, { Location: M.START_PATH + '?e=1', 'Set-Cookie': clearCsrf });
          }
          log.info('auth_start', { provider: 'muwahid' });
          return send(res, 303, '', null, { Location: r.location, 'Cache-Control': 'no-store', 'Set-Cookie': clearCsrf });
        }
        /* بدء مباشر من بطاقة التطبيق في بوابة موحّد: تنقّل GET فقط (ترويسات Sec-Fetch)، والمحاولة مرتبطة بـstate وPKCE ولا تفعل شيئًا بذاتها. */
        if (p === '/auth/muwahid/direct' && method === 'GET') {
          const r = await M.beginDirectAuthorization({ config: muwahid, store: st, nowMs: now() }, {
            secFetchMode: req.headers['sec-fetch-mode'] || null, secFetchDest: req.headers['sec-fetch-dest'] || null
          });
          if (r.outcome !== 'redirect') { log.warn('auth_start_denied', { reason: r.reason, provider: 'muwahid', direct: true }); return json(res, 400, { error: 'bad_request' }); }
          log.info('auth_start', { provider: 'muwahid', direct: true });
          return send(res, 303, '', null, { Location: r.location, 'Cache-Control': 'no-store' });
        }
        if (p === '/auth/muwahid/callback' && method === 'GET') {
          const r = await M.completeCallback({ config: muwahid, store: st, fetchImpl, nowMs: now(), log }, url.search);
          log.info('auth_callback', { outcome: r.outcome, provider: 'muwahid' });
          if (r.outcome === 'session') {
            return send(res, 303, '', null, { Location: r.location, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(SESSION, r.sessionToken, { maxAge: r.maxAgeSec, secure }) });
          }
          return send(res, 303, '', null, { Location: r.location, 'Cache-Control': 'no-store' });
        }
        if (p === M.PENDING_PATH && method === 'GET') {
          return html(res, 200, page('طلب وصول', '<h1>وصل طلبك إلى مدير المنصة</h1><p>تم التحقق من هويتك عبر موحّد، ولا يُفتح حسابك في المنصة قبل مراجعة المدير وقبوله. سيتواصل معك أو يُبلغك بعد ذلك.</p><a class="btn alt" href="/">متابعة كزائر</a>'));
        }
        return json(res, 404, { error: 'not_found' });
      }

      if (entra) {
        if (p === '/auth/start' && method === 'GET') {
          const form = await E.issueLoginForm({ config: entra, store: st, nowMs: now() });
          const ecode = url.searchParams.get('e');
          const err = ecode === 'dept'
            ? '<p class="err">القسم الذي اخترته لا يطابق قسمك المسجل في المنصة. اختر قسمك الصحيح، أو تواصل مع قسم الإعلام إذا كان تسجيلك يحتاج تصحيحًا.</p>'
            : ecode === '1' ? '<p class="err">تعذّر إكمال الدخول. حاول مرة أخرى.</p>' : '';
          return html(res, 200, entraStartPage(form.token, err), { 'Set-Cookie': cookie(CSRF, form.token, { maxAge: form.maxAgeSec, secure }) });
        }
        if (p === '/auth/start' && method === 'POST') {
          let body = '';
          try { body = await readBody(req, 4096); } catch { return html(res, 413, page('خطأ', '<h1>طلب غير صالح</h1>')); }
          const form = new URLSearchParams(body);
          const r = await E.beginAuthorization({ config: entra, store: st, nowMs: now() }, {
            origin: req.headers.origin || null,
            secFetchSite: req.headers['sec-fetch-site'] || null,
            csrfCookie: parseCookies(req.headers.cookie)[CSRF] || null,
            csrfForm: form.get('csrf'),
            department: form.get('department'),
            section: form.get('section')
          });
          if (r.outcome !== 'redirect') {
            log.warn('auth_start_denied', { reason: r.reason, provider: 'entra' });
            return send(res, 303, '', null, { Location: '/auth/start?e=1', 'Set-Cookie': cookie(CSRF, '', { maxAge: 0, secure }) });
          }
          log.info('auth_start', { provider: 'entra' });
          return send(res, 303, '', null, {
            Location: r.location, 'Cache-Control': 'no-store',
            'Set-Cookie': [cookie(CSRF, '', { maxAge: 0, secure }), cookie(STATE, r.state, { maxAge: r.maxAgeSec, secure })]
          });
        }
        if (p === '/auth/callback' && method === 'GET') {
          const r = await E.completeCallback({
            config: entra, store: st, fetchImpl, nowMs: now(), log,
            stateCookie: parseCookies(req.headers.cookie)[STATE] || null
          }, url.search);
          log.info('auth_callback', { outcome: r.outcome, provider: 'entra' });
          const clearState = cookie(STATE, '', { maxAge: 0, secure });
          if (r.outcome === 'session') {
            return send(res, 303, '', null, {
              Location: r.location, 'Cache-Control': 'no-store',
              'Set-Cookie': [cookie(SESSION, r.sessionToken, { maxAge: r.maxAgeSec, secure }), clearState]
            });
          }
          return send(res, 303, '', null, { Location: r.location, 'Cache-Control': 'no-store', 'Set-Cookie': clearState });
        }
        return json(res, 404, { error: 'not_found' });
      }

      /* موحّد وحده (بلا إنترَا): المسار القديم يحوّل إلى مسار موحّد الجديد. */
      if (p === '/auth/start' && method === 'GET') return send(res, 303, '', null, { Location: M.START_PATH, 'Cache-Control': 'no-store' });
      return json(res, 404, { error: 'not_found' });
    }

    /* مكتبة الخطابات الجاهزة: لموظفي قسم السكرتير ومن يرى كل الأقسام. الملفات من خادم المنصة. */
    if (p.startsWith('/api/letters/bulk') && (method === 'GET' || method === 'POST')) {
      if (req.headers['x-requested-with'] !== 'zad') return json(res, 403, { error: 'forbidden' });
      const staff = await currentStaff(req);
      await handleLettersBulk(p, method, {
        root, staff, log,
        readJson: async () => { const raw = await readBody(req, 10 * 1024 * 1024); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra),
        pipe: (status, stream, type, extra) => pipe(res, status, stream, type, extra)
      });
      return;
    }
    if ((p === '/api/letters' || p.startsWith('/api/letters/')) && (method === 'GET' || method === 'POST')) {
      if (req.headers['x-requested-with'] !== 'zad') return json(res, 403, { error: 'forbidden' });
      const staff = await currentStaff(req);
      await handleLetters(p, method, {
        root, staff,
        readJson: async () => { const raw = await readBody(req, 65536); return raw ? JSON.parse(raw) : {}; },
        json: (status, obj) => json(res, status, obj),
        send: (status, body, type, extra) => send(res, status, body, type, extra)
      });
      return;
    }

    /* كل ما سواه غير متاح، ومنه /api/chat وملف الوسيط chat-worker.js والوثائق */
    return json(res, 404, { error: 'not_found' });
  }

  return async function handler(req, res) {
    const started = now();
    res.on('finish', () => {
      const pth = (req.url || '').split('?')[0];
      if (pth === '/health') return;
      log.info('http', { method: req.method, path: pth.slice(0, 200), status: res.statusCode, ms: now() - started });
    });
    try {
      await handle(req, res);
    } catch (e) {
      log.error('http_error', { name: (e && e.name) || 'Error', code: (e && e.code) || undefined });
      if (!res.headersSent) json(res, 500, { error: 'internal_error' });
      else res.destroy();
    }
  };
}
