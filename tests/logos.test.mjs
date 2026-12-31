/** ART/161-هـ: مكتبة الشعارات — التعقيم، والصيغ، والحد، والألوان لكل شعار، والظهور، والصلاحية، والترحيل 010 الإضافي. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  handleLogos, sanitizeSvg, recolorSvg, sniffLogo, prepareUpload, renderLogo, loadDuoMask, cleanColors, cleanGradient, cleanHex,
  MAX_LOGO, MAX_COLORS, LOGO_DEFAULT_VISIBILITY, ZAD_LOGO_COLORS, ZAD_LOGO_GRADIENT,
  MAX_SVG_TEXT, MAX_SVG_STYLE, MAX_SVG_LT, MAX_ATTR_VALUE, MAX_PATH_ATTR
} from '../server/logos.mjs';
import { VIS_TOOLS } from '../server/admin.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="80" fill="#000"/><circle cx="150" cy="50" r="40" fill="#000"/></svg>';
const png = (bg, shape) => sharp({ create: { width: 200, height: 120, channels: 4, background: bg } })
  .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120">${shape}</svg>`) }]);
const pixel = async (buf, x, y) => { const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true }); const i = (y * info.width + x) * info.channels; return [...data.subarray(i, i + info.channels)]; };
const near = (a, b, tol = 6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

test('تعقيم SVG صارم: لا سكربت ولا أحداث ولا روابط خارجية ولا كيانات', () => {
  const evil = `<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" onload="alert(1)">
<script>alert(1)</script><foreignObject><div onclick="x()">x</div></foreignObject>
<a href="javascript:alert(1)"><rect x="0" y="0" width="100" height="100" style="fill:#000;behavior:url(x.htc)" onmouseover="x()"/></a>
<image href="https://evil.example/x.png" width="10" height="10"/><use xlink:href="https://evil.example/s.svg#x"/><use href="#c"/>
<animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onload" to="x"/>
<path d="M0 0h10v10z" fill="url(https://evil.example/#g)" filter="url(#f)"/>
<style>@import url(https://evil.example/x.css); .a{fill:red}</style>
<circle id="c" cx="150" cy="50" r="40" fill="#e6b022"/></svg>`;
  const { svg, width, height } = sanitizeSvg(Buffer.from(evil));
  assert.equal(width, 200); assert.equal(height, 100);
  assert.doesNotMatch(svg.replace(' xmlns="http://www.w3.org/2000/svg"', ''), /script|foreignObject|onload|onclick|onmouseover|javascript|behavior|https?:|<image|<animate|<set|@import|DOCTYPE|<a[\s>]/i);
  assert.match(svg, /<use href="#c"\/>/);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /viewBox="0 0 200 100"/);
  for (const bad of [
    '<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
    '<svg viewBox="0 0 1 1"><!ENTITY x "y"><rect width="1" height="1"/></svg>',
    '<html><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg></html>',
    '<svg viewBox="0 0 1 1"><script>x</script></svg>',
    '<svg viewBox="0 0 1 1"><rect width="1" height="1"></svg>',
    '<svg><rect width="1" height="1"/></svg>'
  ]) assert.throws(() => sanitizeSvg(bad), (e) => e.code === 'bad_svg', bad);
  const css = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>.cls-1{fill:#951a41;}</style><rect class="cls-1" width="10" height="10"/></svg>').svg;
  assert.match(css, /<style>\.cls-1\{fill:#951a41\}<\/style>/, 'أنماط إليستريتور البسيطة تبقى');
});

test('تعقيم SVG لا يتجمّد على مدخلات تضخّم التعبير النمطي، ويُرفض ما فاق سقف النص أو <style>', async () => {
  assert.equal(MAX_SVG_TEXT, 1024 * 1024, 'سقف نص SVG: 1MB');
  assert.equal(MAX_SVG_STYLE, 50 * 1024, 'سقف <style>: 50KB');
  assert.equal(MAX_SVG_LT, 25000);
  const budgetMs = 200;
  const timed = (fn) => { const t0 = performance.now(); let err = null; try { fn(); } catch (e) { err = e; } return { ms: performance.now() - t0, err }; };
  const wrap = (inner) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' + inner + '<rect width="10" height="10"/></svg>';

  /* حمولة المراجع: تكرار <!DOCTYPE بلا > — كانت تستغرق ~41 ث عند 720KB */
  const doctype720 = wrap('<rect width="1" height="1"/>') + '<!DOCTYPE'.repeat(Math.ceil((720 * 1024) / 9));
  const d = timed(() => sanitizeSvg(doctype720));
  assert.ok(d.ms < budgetMs, `DOCTYPE 720KB استغرق ${d.ms.toFixed(1)}ms`);
  assert.equal(d.err && d.err.code, 'bad_svg');

  /* حمولة المراجع: <style> بلا أقواس — كانت تستغرق ~15 ث عند 100KB وتُقبل */
  const style100 = wrap('<style>' + 'A'.repeat(100 * 1024) + '</style>');
  const s100 = timed(() => sanitizeSvg(style100));
  assert.ok(s100.ms < budgetMs, `style 100KB استغرق ${s100.ms.toFixed(1)}ms`);
  assert.equal(s100.err && s100.err.code, 'bad_svg');
  assert.equal((await prepareUpload(Buffer.from(style100), 'image/svg+xml')).error, 'bad_svg');

  /* عند سقف <style> تمامًا، بلا أقواس: يثبت أن تحليل CSS خطّي لا أن السقف وحده يمنع التجمد */
  const styleAtCap = wrap('<style>' + 'A'.repeat(MAX_SVG_STYLE) + '</style>');
  const sc = timed(() => sanitizeSvg(styleAtCap));
  assert.ok(sc.ms < budgetMs, `style عند السقف استغرق ${sc.ms.toFixed(1)}ms`);

  /* نص SVG أكبر من 1MB يُرفض قبل التحليل */
  const huge = wrap('<!--' + 'x'.repeat(MAX_SVG_TEXT) + '-->');
  assert.ok(huge.length > MAX_SVG_TEXT);
  const h = timed(() => sanitizeSvg(huge));
  assert.ok(h.ms < budgetMs, `نص أكبر من السقف استغرق ${h.ms.toFixed(1)}ms`);
  assert.equal(h.err && h.err.code, 'too_large');
  const up = await prepareUpload(Buffer.from(huge), 'image/svg+xml');
  assert.equal(up.error, 'too_large');
  assert.equal(up.status, 413);

  /* <style> أكبر من 50KB ببايت واحد يُرفض */
  const styleOver = wrap('<style>' + 'A'.repeat(MAX_SVG_STYLE + 1) + '</style>');
  const so = timed(() => sanitizeSvg(styleOver));
  assert.ok(so.ms < budgetMs, `style فوق السقف استغرق ${so.ms.toFixed(1)}ms`);
  assert.equal(so.err && so.err.code, 'bad_svg');
  const up2 = await prepareUpload(Buffer.from(styleOver), 'image/svg+xml');
  assert.equal(up2.error, 'bad_svg');
  assert.equal(up2.status, 400);

  assert.equal(MAX_ATTR_VALUE, 8 * 1024, 'سقف الخاصية العادية: 8KB');
  assert.equal(MAX_PATH_ATTR, 200 * 1024, 'سقف مسار d: 200KB');

  /* url(#id) الداخلي يبقى مقبولًا بعد استبدال المسح الخطّي */
  const okUrl = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#000"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)" style="stroke:url(#g)"/></svg>');
  assert.match(okUrl.svg, /fill="url\(#g\)"/);
  assert.match(okUrl.svg, /stroke:url\(#g\)/);

  /* حمولة المراجعة: fill="url(" × 50,000 (200KB، سقف الخاصية القديم). تُتخطى الآن بسقف 8KB */
  const fill200 = wrap('<rect width="10" height="10" fill="' + 'url('.repeat(50000) + '"/>');
  const f = timed(() => sanitizeSvg(fill200));
  assert.ok(f.ms < budgetMs, `fill url( 200KB استغرق ${f.ms.toFixed(1)}ms`);
  assert.equal(f.err, null);
  assert.doesNotMatch(f.err ? '' : sanitizeSvg(fill200).svg, /fill="url\(/);

  /* نفس الحمولة على d عند سقف المسار 200KB: تصل إلى safeValue وتُمسح خطّيًا */
  const dBomb = 'url('.repeat(MAX_PATH_ATTR / 4);
  const d200 = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="' + dBomb + '"/></svg>';
  assert.equal(dBomb.length, MAX_PATH_ATTR);
  const dp = timed(() => sanitizeSvg(d200));
  assert.ok(dp.ms < budgetMs, `d url( 200KB استغرق ${dp.ms.toFixed(1)}ms`);
  assert.equal(dp.err, null);
  assert.doesNotMatch(sanitizeSvg(d200).svg, /d="url\(/);

  /* <style> عند السقف 50KB مليء بـ url( بلا إغلاق — كانت ~540ms */
  const styleUrl = wrap('<style>' + 'url('.repeat(Math.floor(MAX_SVG_STYLE / 4)) + '</style>');
  const su = timed(() => sanitizeSvg(styleUrl));
  assert.ok(su.ms < budgetMs, `style url( عند السقف استغرق ${su.ms.toFixed(1)}ms`);
  assert.equal(su.err, null);
});

test('فحص النوع بالرأس: SVG وPNG وJPG فقط، ولا PDF', async () => {
  assert.equal(sniffLogo(Buffer.from(SVG)), 'image/svg+xml');
  assert.equal(sniffLogo(await png('#fff', '').png().toBuffer()), 'image/png');
  assert.equal(sniffLogo(await png('#fff', '').jpeg().toBuffer()), 'image/jpeg');
  assert.equal(sniffLogo(Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj')), null);
  assert.equal(sniffLogo(await png('#fff', '').webp().toBuffer()), null);
  assert.equal(sniffLogo(Buffer.from('<html><body>x</body></html>')), null);
  assert.equal((await prepareUpload(Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj'), 'application/pdf')).error, 'bad_type');
  assert.equal((await prepareUpload(Buffer.from(SVG), 'text/html')).error, 'bad_type', 'النوع المعلن يُفحص أيضًا');
  assert.equal(MAX_LOGO, 10 * 1024 * 1024);
});

test('ألوان كل شعار: #RRGGBB فقط، وحتى 16 لونًا، والتدرج 2–8 توقفات', () => {
  assert.equal(cleanHex('#951a41'), '#951A41');
  for (const bad of ['951A41', '#951A4', '#951A411', '#GGGGGG', 'red', '#fff', 'rgb(1,2,3)', '', null, 5]) assert.equal(cleanHex(bad), null, String(bad));
  assert.deepEqual(cleanColors(['#951a41', '#951A41', '#ffffff']), ['#951A41', '#FFFFFF']);
  assert.equal(cleanColors([]), null);
  assert.equal(cleanColors(['#951A41', 'red']), null);
  assert.equal(cleanColors(Array.from({ length: MAX_COLORS + 1 }, (_, i) => '#0000' + i.toString(16).padStart(2, '0'))), null);
  assert.equal(cleanColors(Array.from({ length: MAX_COLORS }, (_, i) => '#0000' + i.toString(16).padStart(2, '0'))).length, 16);
  assert.deepEqual(cleanGradient([{ color: '#c3663c', pos: 100 }, { color: '#951a41', pos: 45 }]), [{ color: '#951A41', pos: 45 }, { color: '#C3663C', pos: 100 }]);
  assert.equal(cleanGradient([{ color: '#951A41', pos: 0 }]), null, 'توقف واحد');
  assert.equal(cleanGradient(Array.from({ length: 9 }, (_, i) => ({ color: '#951A41', pos: i * 10 }))), null, '9 توقفات');
  assert.equal(cleanGradient([{ color: '#951A41', pos: -1 }, { color: '#C3663C', pos: 100 }]), null);
  assert.equal(cleanGradient([{ color: '#951A41', pos: 10.5 }, { color: '#C3663C', pos: 100 }]), null);
  assert.equal(cleanGradient([{ color: '#95', pos: 0 }, { color: '#C3663C', pos: 100 }]), null);
  assert.deepEqual(ZAD_LOGO_COLORS, ['#951A41', '#E6B022', '#928888', '#4B4B4B', '#6D6B6C', '#383838', '#FFFFFF']);
  assert.deepEqual(ZAD_LOGO_GRADIENT, [{ color: '#951A41', pos: 45 }, { color: '#C3663C', pos: 100 }]);
  assert.equal(LOGO_DEFAULT_VISIBILITY, '*');
});

test('SVG يُلوَّن بلون واحد أو بالتدرج، والقناع لا يُمس', () => {
  const masked = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><mask id="m"><rect width="100" height="50" fill="#fff"/></mask><g mask="url(#m)"><path d="M0 0h50v50z" fill="#123456" stroke="#654321"/></g></svg>';
  const solid = recolorSvg(masked, { color: '#E6B022' });
  assert.match(solid, /<path[^>]*fill="#E6B022"[^>]*stroke="#E6B022"/);
  assert.match(solid, /<mask id="m"><rect[^>]*fill="#fff"/);
  assert.doesNotMatch(solid, /#123456|#654321/);
  const grad = recolorSvg(masked, { gradient: ZAD_LOGO_GRADIENT });
  assert.match(grad, /<linearGradient id="(zadLogoPaint[0-9a-f]{6})" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0"><stop offset="45%" stop-color="#951A41"\/><stop offset="100%" stop-color="#C3663C"\/>/);
  assert.match(grad, /<path[^>]*fill="url\(#zadLogoPaint[0-9a-f]{6}\)"/);
});

test('التحميل بالصيغ الثلاث من SVG: لون الشعار، وJPG على خلفية مصمتة', async () => {
  const master = { mime: 'image/svg+xml', content: Buffer.from(sanitizeSvg(SVG).svg) };
  const p = await renderLogo(master, { format: 'png', paint: { color: '#951A41' }, size: 400 });
  assert.equal(p.mime, 'image/png');
  assert.ok(near(await pixel(p.body, 100, 100), [0x95, 0x1a, 0x41, 255]));
  assert.equal((await pixel(p.body, 100, 5))[3], 0, 'خارج الرسم شفاف');
  const j = await renderLogo(master, { format: 'jpg', paint: { color: '#951A41' }, size: 400 });
  assert.equal(j.mime, 'image/jpeg'); assert.equal(sniffLogo(j.body), 'image/jpeg');
  assert.ok(near(await pixel(j.body, 100, 5), [255, 255, 255]), 'JPG على أبيض');
  const jw = await renderLogo(master, { format: 'jpg', paint: { color: '#FFFFFF' }, size: 400 });
  assert.ok(near(await pixel(jw.body, 100, 5), [0x38, 0x38, 0x38]), 'الأبيض على خلفية داكنة');
  const g = await renderLogo(master, { format: 'png', paint: { gradient: ZAD_LOGO_GRADIENT }, size: 400 });
  const left = await pixel(g.body, 30, 100), right = await pixel(g.body, 365, 100);
  assert.ok(near(left, [0x95, 0x1a, 0x41, 255], 8), 'بداية التدرج عنابي');
  assert.ok(right[0] > 0xb0 && right[1] > 0x50, 'نهاية التدرج نحاسي');
  const s = await renderLogo(master, { format: 'svg', paint: { color: '#383838' } });
  assert.equal(s.mime, 'image/svg+xml'); assert.match(s.body.toString(), /fill="#383838"/);
});

test('PNG بقناع الشفافية، وJPG بقناع الإضاءة، والتنبيه للصور ومتعدد الألوان', async () => {
  const tp = await png({ r: 0, g: 0, b: 0, alpha: 0 }, '<circle cx="100" cy="60" r="50" fill="#222"/>').png().toBuffer();
  const up = await prepareUpload(tp, 'image/png');
  assert.equal(up.analysis.mode, 'alpha'); assert.deepEqual(up.analysis.warnings, []);
  const r = await renderLogo({ ...up }, { format: 'png', paint: { color: '#E6B022' } });
  assert.ok(near(await pixel(r.body, 100, 60), [0xe6, 0xb0, 0x22, 255]));
  assert.equal((await pixel(r.body, 2, 2))[3], 0);

  const jpg = await png('#ffffff', '<rect x="40" y="30" width="120" height="60" fill="#E6B022"/>').jpeg({ quality: 95 }).toBuffer();
  const uj = await prepareUpload(jpg, 'image/jpeg');
  assert.equal(uj.mime, 'image/jpeg'); assert.equal(uj.analysis.mode, 'luminance'); assert.deepEqual(uj.analysis.warnings, ['jpg']);
  const rj = await renderLogo({ ...uj }, { format: 'jpg', paint: { color: '#951A41' } });
  assert.ok(near(await pixel(rj.body, 100, 60), [0x95, 0x1a, 0x41], 12), 'الرسم الفاتح على الأبيض يُلوَّن أيضًا');
  assert.ok(near(await pixel(rj.body, 5, 5), [255, 255, 255], 4));
  const rp = await renderLogo({ ...uj }, { format: 'png', paint: { color: '#951A41' } });
  assert.equal((await pixel(rp.body, 5, 5))[3], 0, 'PNG من JPG بلا خلفية');
  const rs = await renderLogo({ ...uj }, { format: 'svg', paint: { gradient: ZAD_LOGO_GRADIENT } });
  assert.match(rs.body.toString(), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*><image width="200" height="120" href="data:image\/png;base64,/);

  const multi = await png('#ffffff', '<rect x="10" y="20" width="80" height="80" fill="#951A41"/><rect x="110" y="20" width="80" height="80" fill="#1A7A3A"/>').jpeg().toBuffer();
  assert.deepEqual((await prepareUpload(multi, 'image/jpeg')).analysis.warnings, ['jpg', 'multicolor'], 'يُقبل مع تنبيه');
  const multiSvg = await prepareUpload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="10" fill="#951A41"/><rect x="5" width="5" height="10" fill="#1A7A3A"/></svg>'), 'image/svg+xml');
  assert.deepEqual(multiSvg.analysis.warnings, ['multicolor']);
});

function mem() {
  const logos = [], versions = [];
  let seq = 0;
  const view = (l) => { const v = versions.find((x) => x.id === l.versionId) || {}; return { ...l, mime: v.mime, byteSize: v.byteSize, width: v.width, height: v.height, analysis: v.analysis }; };
  return {
    logos, versions,
    async listLogoRows() { return logos.map(view); },
    async getLogoRow(id) { const l = logos.find((x) => x.id === id); return l ? view(l) : null; },
    async getLogoFile(v) { const x = versions.find((y) => y.id === v); return x ? { mime: x.mime, content: x.content, analysis: x.analysis } : null; },
    async createLogo({ id, title, visibility, colors, gradient, mime, byteSize, width, height, analysis, content }) {
      const versionId = ++seq; versions.push({ id: versionId, logoId: id, mime, byteSize, width, height, analysis, content });
      logos.push({ id, title, visibility, colors, gradient, versionId, archivedAt: null }); return { ok: true, id, versionId };
    },
    async addLogoVersion({ logoId, mime, byteSize, width, height, analysis, content }) {
      const l = logos.find((x) => x.id === logoId && !x.archivedAt); if (!l) return { ok: false, error: 'not_found' };
      const versionId = ++seq; versions.push({ id: versionId, logoId, mime, byteSize, width, height, analysis, content }); l.versionId = versionId; return { ok: true, id: logoId, versionId };
    },
    async updateLogo({ id, title, visibility, colors, gradient }) { const l = logos.find((x) => x.id === id && !x.archivedAt); if (!l) return { ok: false, error: 'not_found' }; Object.assign(l, { title, visibility, colors, gradient }); return { ok: true, id }; },
    async archiveLogo(id) { const l = logos.find((x) => x.id === id && !x.archivedAt); if (!l) return { ok: false, error: 'not_found' }; l.archivedAt = 1; return { ok: true, archived: true }; }
  };
}
async function call(store, p, method, extra = {}) {
  let out;
  await handleLogos(p, method, {
    store, staff: extra.staff || null, sameOrigin: extra.sameOrigin !== false, contentType: extra.type ?? 'image/svg+xml',
    query: extra.query || new URLSearchParams(), header: (n) => (extra.headers || {})[n] || '',
    readRaw: async (max) => { if (extra.raw && extra.raw.length > max) throw new Error('body_too_large'); return extra.raw; },
    readJson: async () => extra.json || {},
    json: (status, obj) => { out = { status, obj }; },
    send: (status, body, type, headers) => { out = { status, body, type, headers }; }
  });
  return out;
}
const media = { id: '11111111-2222-4333-8444-555555555555', email: 'media@example.invalid', role: 'media', isActive: true, departments: ['sec-hr'] };
const hr = { role: 'staff', isActive: true, departments: ['sec-hr'] };
const pr = { role: 'staff', isActive: true, departments: ['sec-pr'] };

test('كل شعار سجل مستقل، والرفع للمحرّر فقط، والحد 10MB لكل صيغة، والظهور الافتراضي للجميع', async () => {
  const s = mem();
  const q = (t) => new URLSearchParams({ title: t });
  assert.equal((await call(s, '/api/logos', 'GET')).status, 401);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: hr, raw: Buffer.from(SVG), query: q('أ') })).status, 403);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from(SVG), query: q('أ'), sameOrigin: false })).status, 403);
  const a = await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from(SVG), query: q('برنامج أ') });
  const b = await call(s, '/api/logos', 'POST', { staff: media, raw: await png('#fff', '<circle cx="100" cy="60" r="40" fill="#000"/>').jpeg().toBuffer(), type: 'image/jpeg', query: q('مشروع ب') });
  assert.equal(a.status, 200); assert.equal(b.status, 200); assert.notEqual(a.obj.id, b.obj.id);
  assert.match(a.obj.id, /^lg-[0-9a-f]{16}$/);
  assert.deepEqual(b.obj.warnings, ['jpg']);
  assert.equal(s.logos.length, 2, 'سجلان مستقلان لا ملف مجمّع');
  for (const l of s.logos) { assert.equal(l.visibility, '*'); assert.deepEqual(l.colors, ZAD_LOGO_COLORS); assert.deepEqual(l.gradient, ZAD_LOGO_GRADIENT); }
  const hrList = await call(s, '/api/logos', 'GET', { staff: hr });
  assert.equal(hrList.obj.logos.length, 2, 'الافتراضي كل الإدارات والموظفين');
  assert.equal(hrList.obj.canEdit, false, 'موظف غير الإعلام يرى المكتبة بلا رفع أو تعديل');
  assert.equal((await call(s, '/api/logos/' + a.obj.id + '/file', 'GET', { staff: hr })).status, 200, 'موظف الموارد البشرية يحمّل ملف الشعار');
  assert.equal((await call(s, '/api/logos/' + a.obj.id + '/render', 'GET', { staff: hr, query: new URLSearchParams({ format: 'png', color: '951A41' }) })).status, 200, 'موظف الموارد البشرية يحمّل الشعار باللون');
  assert.equal((await call(s, '/api/logos/' + a.obj.id, 'POST', { staff: hr, json: { title: 'تعديل' } })).status, 403);
  assert.equal((await call(s, '/api/logos/' + a.obj.id + '/archive', 'POST', { staff: hr })).status, 403);

  const pad = (buf, n) => Buffer.concat([buf, Buffer.alloc(n - buf.length, 0)]);
  const svgPadded = Buffer.concat([Buffer.from(SVG), Buffer.alloc(MAX_LOGO - Buffer.byteLength(SVG), 0x20)]);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: svgPadded, query: q('svg كبير') })).status, 413, 'نص SVG فوق سقف 1MB يُرفض');
  const jpgBase = await png('#fff', '').jpeg().toBuffer();
  const jpgEdge = pad(jpgBase, MAX_LOGO);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.concat([jpgEdge, Buffer.from([1])]), type: 'image/jpeg', query: q('jpg كبير') })).status, 413);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: jpgEdge, type: 'image/jpeg', query: q('على الحد') })).status, 200, '10MB بالضبط مقبول لـ JPG');
  const bigPng = Buffer.concat([await png('#fff', '').png().toBuffer(), Buffer.alloc(MAX_LOGO)]);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: bigPng, type: 'image/png', query: q('png كبير') })).status, 413);
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from('%PDF-1.4'), type: 'application/pdf', query: q('pdf') })).obj.error, 'bad_type');
  assert.equal((await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from('<svg viewBox="0 0 1 1"><script>x</script></svg>'), query: q('خبيث') })).obj.error, 'bad_svg');
  const stored = s.versions.find((v) => v.logoId === a.obj.id).content.toString();
  assert.doesNotMatch(stored, /<script/);
});

test('الألوان والتدرج والظهور من قلم كل شعار، والتحميل من قائمته فقط', async () => {
  const s = mem();
  const a = (await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from(SVG), query: new URLSearchParams({ title: 'أ' }) })).obj.id;
  const b = (await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from(SVG), query: new URLSearchParams({ title: 'ب' }) })).obj.id;
  const upd = (id, json, staff = media) => call(s, '/api/logos/' + id, 'POST', { staff, json });
  assert.equal((await upd(a, { colors: ['#123456', '#ABCDEF'] }, hr)).status, 403);
  assert.equal((await upd(a, { colors: ['#123456', 'blue'] })).obj.error, 'bad_colors');
  assert.equal((await upd(a, { colors: Array(17).fill(0).map((_, i) => '#1000' + String(i).padStart(2, '0')) })).obj.error, 'bad_colors');
  assert.equal((await upd(a, { gradient: [{ color: '#123456', pos: 0 }] })).obj.error, 'bad_gradient');
  const ok = await upd(a, { colors: ['#123456', '#abcdef'], gradient: [{ color: '#000000', pos: 0 }, { color: '#FF0000', pos: 50 }, { color: '#FFFFFF', pos: 100 }], visibility: ['sec-pr'] });
  assert.equal(ok.status, 200);
  assert.deepEqual(s.logos.find((l) => l.id === a).colors, ['#123456', '#ABCDEF']);
  assert.deepEqual(s.logos.find((l) => l.id === b).colors, ZAD_LOGO_COLORS, 'ألوان كل شعار مستقلة');
  const r = (id, qs, staff = pr) => call(s, '/api/logos/' + id + '/render', 'GET', { staff, query: new URLSearchParams(qs) });
  const got = await r(a, { color: '123456', format: 'png', size: '128' });
  assert.equal(got.status, 200); assert.equal(got.type, 'image/png');
  assert.equal(got.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal((await r(a, { color: '951A41', format: 'png' })).obj.error, 'bad_color', 'لون الزاد ليس في قائمة هذا الشعار بعد تعديلها');
  assert.equal((await r(b, { color: '951A41', format: 'jpg' })).type, 'image/jpeg');
  assert.equal((await r(a, { gradient: '1', format: 'svg' })).type, 'image/svg+xml');
  assert.equal((await r(a, { color: '123456', format: 'pdf' })).obj.error, 'bad_format', 'لا PDF');
  assert.equal((await r(a, { color: '123456', format: 'png', size: '9999' })).obj.error, 'bad_size');
  const dl = await r(a, { color: '123456', format: 'svg', download: '1' });
  assert.match(dl.headers['Content-Disposition'], /^attachment; filename="logo-123456\.svg"/);
  assert.match(dl.headers['Content-Security-Policy'], /sandbox/);
  assert.equal((await r(a, { format: 'png' }, hr)).status, 404, 'الشعار ظاهر لقسم العلاقات فقط');
  assert.equal((await call(s, '/api/logos', 'GET', { staff: hr })).obj.logos.length, 1);
  const reset = await upd(a, { resetColors: true });
  assert.deepEqual(reset.obj.colors, ZAD_LOGO_COLORS); assert.deepEqual(reset.obj.gradient, ZAD_LOGO_GRADIENT);
  assert.equal((await call(s, '/api/logos/' + a + '/archive', 'POST', { staff: media })).status, 200);
  assert.equal((await call(s, '/api/logos/' + a + '/render', 'GET', { staff: media, query: new URLSearchParams({ format: 'png' }) })).status, 404);
  assert.ok(s.versions.some((v) => v.logoId === a), 'الأرشفة لا تحذف البايتات');
});

test('الخيار التشكيلي: جسم الحرف عنابي والنقط والتشكيل رصاصي، والتحميل بالصيغ الثلاث', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const samples = [
    ['lg-5243278dd825974a', 'suqya-alzad.png', 445, 195],
    ['lg-6e1c7c7f6381518d', 'iftar-sanawi.png', 603, 204],
    ['lg-020dc019097aea7e', 'zakat-alfitr.png', 272, 212],
    ['lg-9c8cfb408e67bac9', 'it3am-altaam.png', 232, 810],
    ['lg-66c066fd4047b9b9', 'bayt-alarus.png', 768, 488],
    ['lg-3e58fec38f756759', 'kafala-shahriya.png', 460, 614],
    ['lg-5fb4de1d3e881a31', 'farhat-yateem.png', 656, 670]
  ];
  for (const [id, file, mx, my] of samples) {
    const content = readFileSync(path.join(root, 'assets/logos/library', file));
    const mask = await loadDuoMask(id);
    const master = { mime: 'image/png', content, analysis: { mode: 'alpha', bg: [255, 255, 255], dmax: 255 } };
    const pngOut = await renderLogo(master, { format: 'png', paint: { duo: true, mask } });
    const mark = await pixel(pngOut.body, mx, my);
    assert.ok(near(mark, [0x92, 0x88, 0x88, mark[3]], 10), file + ' العلامة رصاصية');
    assert.ok(mark[3] > 200, file + ' العلامة ظاهرة');
    const jpg = await renderLogo(master, { format: 'jpg', paint: { duo: true, mask } });
    assert.equal(jpg.mime, 'image/jpeg');
    const svg = await renderLogo(master, { format: 'svg', paint: { duo: true, mask } });
    assert.equal(svg.mime, 'image/svg+xml');
    assert.match(svg.body.toString(), /data:image\/png;base64,/);
  }
  const suqya = readFileSync(path.join(root, 'assets/logos/library/suqya-alzad.png'));
  const body = await pixel((await renderLogo(
    { mime: 'image/png', content: suqya, analysis: { mode: 'alpha', bg: [255, 255, 255], dmax: 255 } },
    { format: 'png', paint: { duo: true, mask: await loadDuoMask('lg-5243278dd825974a') } }
  )).body, 334, 286);
  assert.ok(near(body, [0x95, 0x1a, 0x41, body[3]], 10), 'جسم الحرف عنابي');

  const s = mem();
  const content = readFileSync(path.join(root, 'assets/logos/library/suqya-alzad.png'));
  await s.createLogo({
    id: 'lg-5243278dd825974a', title: 'سقيا الزاد', visibility: '*', colors: [...ZAD_LOGO_COLORS], gradient: ZAD_LOGO_GRADIENT.map((g) => ({ ...g })),
    mime: 'image/png', byteSize: content.length, width: 1594, height: 632, analysis: { mode: 'alpha', bg: [255, 255, 255], dmax: 255 }, content
  });
  const ok = await call(s, '/api/logos/lg-5243278dd825974a/render', 'GET', { staff: hr, query: new URLSearchParams({ format: 'png', duo: '1' }) });
  assert.equal(ok.status, 200); assert.equal(ok.type, 'image/png');
  const other = (await call(s, '/api/logos', 'POST', { staff: media, raw: Buffer.from(SVG), query: new URLSearchParams({ title: 'بلا خيار' }) })).obj.id;
  assert.equal((await call(s, '/api/logos/' + other + '/render', 'GET', { staff: hr, query: new URLSearchParams({ format: 'png', duo: '1' }) })).obj.error, 'bad_color');
});

test('واجهة المكتبة: أداة في أدوات الهوية والإعلام، وقلم لكل شعار، وتحرير الألوان والتدرج', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(VIS_TOOLS.includes('logos'));
  assert.match(html, /<a href="#logos" data-v="logos">[\s\S]{0,700}<span>مكتبة الشعارات<\/span><\/a><a href="#icons" data-v="icons">/, 'مكتبة الشعارات مباشرة فوق أيقونات الزاد في قائمة دليل الهوية');
  assert.doesNotMatch(html, /id="mediaMenu"[\s\S]{0,4000}data-v="logos"/, 'ليست محصورة في قائمة قسم الإعلام');
  assert.match(html, /\['#logos','logos','مكتبة الشعارات'\],\n        \['#icons','icons','أيقونات الزاد'\]/, 'بطاقة مكتبة الشعارات مباشرة فوق أيقونات الزاد في دليل الهوية');
  assert.match(html, /\['#logos','مكتبة الشعارات'\],\n    \['#icons','أيقونات الزاد'\]/, 'في أدوات قسم الإعلام مكتبة الشعارات مباشرة فوق أيقونات الزاد');
  assert.match(html, /\['logos', 'مكتبة الشعارات'\], \['icons', 'أيقونات الزاد'\]/, 'في صلاحيات الظهور مكتبة الشعارات مباشرة فوق أيقونات الزاد');
  assert.match(html, /t\.id === 'icons' \? '<a class="reg-link" href="#logos" data-v="logos"><span>مكتبة الشعارات<\/span><\/a>'/, 'في قائمة قوالب التصميم مكتبة الشعارات مباشرة فوق أيقونات الزاد');
  assert.match(html, /sharedSections: \[[^\]]*'logos'\]/, 'الأداة لكل موظف افتراضيًا');
  assert.match(html, /publicSections: \[[^\]]*'guide-hub'/, 'دليل الهوية ظاهر');
  assert.doesNotMatch(html, /publicSections: \[[^\]]*'logos'/, 'المكتبة للموظفين بعد الدخول لا للزائر');
  assert.match(html, /id="zlbFile" accept="image\/svg\+xml,image\/png,image\/jpeg,\.svg,\.png,\.jpg,\.jpeg"/);
  assert.doesNotMatch(html.slice(html.indexOf('id="v-logos"'), html.indexOf('id="v-logos"') + 6000), /pdf/i);
  /* T-39: منتقي اللون الحر وكود Hex أُزيلا من نافذة الشعار؛ التلوين من بطاقة الشعار بخمسة ألوان الزاد */
  assert.doesNotMatch(html, /id="zlbReset"|id="zlbAddColor"|id="zlbAddStop"|id="zlbColorWrap"/);
  assert.match(html, /كل الإدارات والموظفين/);
  const start = html.indexOf('const LG_MAX_COLORS=');
  const end = html.indexOf('window.ZadLogos = (() => {');
  const esc = html.slice(html.indexOf('const tplEsc='), html.indexOf('const tplPenHtml='));
  const f = new Function(esc + html.slice(start, end) + '; return { lgCardsHtml, lgFileOk, lgColorsOk, lgStopsOk, lgRenderUrl, lgWarnText, lgPaletteKind, lgSwatches, LG_ZAD_COLORS, LG_ZAD_GRADIENT };')();
  assert.deepEqual(f.LG_ZAD_COLORS, ZAD_LOGO_COLORS);
  assert.deepEqual(f.LG_ZAD_GRADIENT, ZAD_LOGO_GRADIENT);
  const rows = [{ id: 'lg-0123456789abcdef', title: 'برنامج', colors: ['#951A41', '#FFFFFF'], gradient: ZAD_LOGO_GRADIENT, warnings: ['jpg', 'multicolor'], versionId: 3 }];
  assert.doesNotMatch(f.lgCardsHtml(rows, false), /zlb-pen/);
  const h = f.lgCardsHtml(rows, true);
  assert.equal((h.match(/class="aud-pen zlb-pen"/g) || []).length, 1);
  assert.deepEqual([...h.matchAll(/data-paint="([^"]*)"/g)].map((m) => m[1]), ['', 'grad', '#951A41', '#E6B022', '#928888', '#FFFFFF'], 'الأصل ثم ألوان الزاد الخمسة');
  const growth = { id: 'lg-aaaaaaaaaaaaaaaa', title: 'إسناد ونمو', colors: ['#21AC9F', '#4593A4', '#FFFFFF'], gradient: [{ color: '#21AC9F', pos: 0 }, { color: '#4593A4', pos: 100 }] };
  assert.equal(f.lgPaletteKind(growth), 'growth');
  assert.deepEqual(f.lgSwatches(growth).map((s) => s.key), ['', 'grad', '#21AC9F', '#4593A4', '#FFFFFF']);
  const thameen = { id: 'lg-bbbbbbbbbbbbbbbb', title: 'ثمين THAMEEN', colors: ['#F8981C', '#5F8671', '#B71F25', '#1E2859', '#7C87A1', '#FFFFFF'], gradient: ZAD_LOGO_GRADIENT };
  assert.equal(f.lgPaletteKind(thameen), 'thameen');
  assert.deepEqual(f.lgSwatches(thameen).map((s) => s.key), ['', '#F8981C', '#5F8671', '#B71F25', '#1E2859', '#7C87A1', '#FFFFFF']);
  assert.match(f.lgCardsHtml([thameen], false), /بألوانه/);
  assert.match(f.lgCardsHtml([thameen], false), /data-paint="#F8981C"/);
  assert.match(f.lgCardsHtml([thameen], false), /برتقالي ثمين/);
  assert.match(h, /<canvas class="zlb-cv"/, 'المعاينة تُلوَّن في المتصفح بقناع الشفافية');
  assert.match(h, /<option value="svg"[^>]*>SVG<\/option><option value="png" selected>PNG<\/option><option value="jpg">JPG<\/option><\/select>/);
  assert.match(h, /قد لا تبدو إعادة التلوين صحيحة/);
  assert.equal(f.lgRenderUrl('lg-0123456789abcdef', '#951A41', 'jpg', { download: true }), '/api/logos/lg-0123456789abcdef/render?format=jpg&color=951A41&download=1');
  assert.equal(f.lgRenderUrl('lg-0123456789abcdef', 'gradient', 'svg'), '/api/logos/lg-0123456789abcdef/render?format=svg&gradient=1');
  const suqya = { id: 'lg-5243278dd825974a', title: 'سقيا الزاد', colors: ZAD_LOGO_COLORS, gradient: ZAD_LOGO_GRADIENT };
  assert.deepEqual(f.lgSwatches(suqya).map((s) => s.key), ['', 'grad', '#951A41', '#E6B022', '#928888', '#FFFFFF', 'duo']);
  assert.match(f.lgCardsHtml([suqya], false), /عنابي ورصاصي/);
  assert.equal(f.lgRenderUrl(suqya.id, 'duo', 'png', { download: true }), '/api/logos/' + suqya.id + '/render?format=png&duo=1&download=1');
  assert.equal(f.lgSwatches(rows[0]).some((s) => s.key === 'duo'), false, 'الخيار التشكيلي لسبعة شعارات خطية فقط');
  for (const id of ['lg-9c8cfb408e67bac9', 'lg-66c066fd4047b9b9', 'lg-3e58fec38f756759', 'lg-5fb4de1d3e881a31']) {
    assert.equal(f.lgSwatches({ id, title: 'خط', colors: ZAD_LOGO_COLORS, gradient: ZAD_LOGO_GRADIENT }).some((s) => s.key === 'duo'), true, id);
  }
  assert.equal(f.lgFileOk({ name: 'a.pdf', type: 'application/pdf', size: 10 }, MAX_LOGO), 'الملف يجب أن يكون SVG أو PNG أو JPG');
  assert.equal(f.lgFileOk({ name: 'a.svg', type: 'image/svg+xml', size: MAX_LOGO + 1 }, MAX_LOGO), 'الحد 10MB');
  assert.equal(f.lgFileOk({ name: 'a.jpg', type: 'image/jpeg', size: MAX_LOGO }, MAX_LOGO), '');
  assert.equal(f.lgColorsOk(['#951A41', '#95']), null);
  assert.equal(f.lgColorsOk(Array(17).fill('#951A41').map((c, i) => '#0000' + String(i).padStart(2, '0'))), null);
  assert.equal(f.lgStopsOk([{ color: '#951A41', pos: 0 }]), null);
  assert.equal(f.lgWarnText([]), '');
});

test('بطاقة الزاد في شهر وحدها فيها حقل تاريخ قابل للتعديل', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const start = html.indexOf('const LG_MAX_COLORS=');
  const end = html.indexOf('window.ZadLogos = (() => {');
  const esc = html.slice(html.indexOf('const tplEsc='), html.indexOf('const tplPenHtml='));
  const f = new Function(esc + html.slice(start, end) + '; return { lgCardsHtml, LG_MONTH_ID, LG_MONTH_DATE, LG_MONTH_NAT, lgIsMonthLogo, lgMonthDateOf };')();
  assert.equal(f.LG_MONTH_ID, 'lg-17afe6d225e1c7d5');
  assert.equal(f.LG_MONTH_DATE, '21 / 5 / 1447 هـ  -  20 / 6 / 1448 هـ | نوفمبر 2026 م');
  assert.equal(f.LG_MONTH_NAT.weight, 700);
  assert.equal(f.LG_MONTH_NAT.size, 85);
  assert.equal(f.LG_MONTH_NAT.maskY, 470);
  const month = { id: f.LG_MONTH_ID, title: 'الزاد في شهر', colors: ZAD_LOGO_COLORS, gradient: ZAD_LOGO_GRADIENT };
  const other = { id: 'lg-0123456789abcdef', title: 'برنامج', colors: ZAD_LOGO_COLORS, gradient: ZAD_LOGO_GRADIENT };
  const monthHtml = f.lgCardsHtml([month], false);
  const otherHtml = f.lgCardsHtml([other], false);
  assert.match(monthHtml, /data-lgdate="lg-17afe6d225e1c7d5"/);
  assert.match(monthHtml, /21 \/ 5 \/ 1447 هـ  -  20 \/ 6 \/ 1448 هـ \| نوفمبر 2026 م/);
  assert.match(monthHtml, /التاريخ/);
  assert.match(monthHtml, /<rect x="3.5" y="5.5" width="17" height="15"/);
  assert.doesNotMatch(otherHtml, /data-lgdate=/);
  assert.equal(f.lgIsMonthLogo(month), true);
  assert.equal(f.lgIsMonthLogo(other), false);
  assert.equal(f.lgMonthDateOf({}), f.LG_MONTH_DATE);
  assert.equal(f.lgMonthDateOf({ dateText: 'رمضان 1448 هـ' }), 'رمضان 1448 هـ');
  assert.equal(f.lgMonthDateOf({ dateText: '' }), '');
  const custom = f.lgCardsHtml([month], false, { [f.LG_MONTH_ID]: { dateText: 'رمضان 1448 هـ' } });
  assert.match(custom, /value="رمضان 1448 هـ"/);
  const tint = html.slice(html.indexOf('const LgTint=(()=>{'), html.indexOf('window.ZadLogos = (() => {'));
  assert.match(tint, /maskMonthDate/);
  assert.match(tint, /drawMonthDate/);
  assert.match(tint, /monthDate/);
  assert.match(tint, /ItfHuwiyaArabic-Bold\.ttf/);
  assert.match(html, /id !== LG_MONTH_ID\) return/);
  assert.match(html, /\.zlb-date-lab\{[^}]*background:#F2F2F2/);
  assert.doesNotMatch(html.slice(html.indexOf('.zlb-date{'), html.indexOf('.zlb-date{') + 500), /#951A41|#941A41|rgba\(149,\s*26,\s*65/);
});

test('ملاحظتا المراجعة: شريط الحفظ لا يغطي آخر عنصر، وزر المساعد لا يغطي آخر بطاقة على الجوال', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  /* ART/161-ز: الشريط خارج منطقة التمرير (.tplbody) فلا يغطي آخر عنصر ولا يحتاج scroll-padding */
  assert.match(html, /\.tplbody\{[^}]*overflow:\s*auto/);
  assert.match(html, /\.tplacts\{[^}]*flex:\s*none/);
  assert.doesNotMatch(html, /\.tplacts\{[^}]*position:\s*sticky/);
  assert.match(html, /@media \(max-width:720px\)\{main\.wrap\{padding-bottom:calc\(96px \+ env\(safe-area-inset-bottom,0px\)\)\}\}/);
});

test('الترحيل 010 إضافي فقط', () => {
  const sql = readFileSync(new URL('../db/migrations/010_logos.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bALTER\s+TABLE\b|\bUPDATE\s+art_/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS art_logos \(/);
  assert.match(sql, /byte_size <= 10485760/);
  assert.match(sql, /mime IN \('image\/svg\+xml', 'image\/png', 'image\/jpeg'\)/);
  assert.doesNotMatch(sql, /pdf/i);
});

const DB = process.env.TEST_DATABASE_URL;
const skip = !DB && 'TEST_DATABASE_URL غير مضبوط';
const migDir = new URL('../db/migrations/', import.meta.url);

test('الترحيل 010 على قاعدة عند 009 ببيانات قائمة، وتخزين الشعارات', { skip }, async () => {
  const pool = createPool({ databaseUrl: DB });
  const store = createStore(pool);
  try {
    await pool.query('DROP SCHEMA public CASCADE'); await pool.query('CREATE SCHEMA public');
    await pool.query('CREATE TABLE art_schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of readdirSync(migDir).filter((x) => /^00\d_.+\.sql$/.test(x)).sort()) {
      await pool.query(readFileSync(new URL(f, migDir), 'utf8'));
      await pool.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
    }
    const a = await store.createStaff({ email: 'a@example.invalid', name: 'أ', role: 'admin', departments: '*' }, null);
    const mp3 = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(100, 0x55)]);
    const actor = { id: a.id, email: 'a@example.invalid' };
    await store.createAudio({ id: 'au-0123456789abcdef', title: 'نغمة', visibility: ['sec-media'], mime: 'audio/mpeg', byteSize: mp3.length, content: mp3, actor });
    assert.equal((await pool.query("SELECT to_regclass('art_logos') AS t")).rows[0].t, null);
    await migrate(pool);
    const after = (await pool.query('SELECT version FROM art_schema_migrations ORDER BY version')).rows.map((r) => r.version);
    assert.ok(after.includes('010_logos.sql'), 'الترحيل 010 طُبّق');
    assert.equal((await store.getAudioRow('au-0123456789abcdef')).title, 'نغمة', 'الصوتيات باقية');
    await migrate(pool);

    const up = await prepareUpload(Buffer.from(SVG), 'image/svg+xml');
    const c = await store.createLogo({ id: 'lg-0123456789abcdef', title: 'برنامج', visibility: '*', colors: [...ZAD_LOGO_COLORS], gradient: [...ZAD_LOGO_GRADIENT], mime: up.mime, byteSize: up.content.length, width: up.width, height: up.height, analysis: up.analysis, content: up.content, actor });
    assert.equal(c.ok, true);
    const d = await store.createLogo({ id: 'lg-fedcba9876543210', title: 'مشروع', visibility: ['sec-pr'], colors: ['#123456'], gradient: [...ZAD_LOGO_GRADIENT], mime: up.mime, byteSize: up.content.length, width: up.width, height: up.height, analysis: up.analysis, content: up.content, actor });
    assert.equal((await store.listLogoRows()).length, 2, 'سجل لكل شعار');
    const row = await store.getLogoRow(c.id);
    assert.equal(row.visibility, '*'); assert.deepEqual(row.colors, ZAD_LOGO_COLORS); assert.equal(row.mime, 'image/svg+xml'); assert.equal(row.width, 200);
    assert.deepEqual((await store.getLogoRow(d.id)).colors, ['#123456']);
    assert.equal((await store.getLogoFile(row.versionId)).content.toString(), up.content.toString());
    const v2 = await store.addLogoVersion({ logoId: c.id, mime: 'image/png', byteSize: 4, width: 1, height: 1, analysis: { mode: 'alpha', warnings: [] }, content: Buffer.from([1, 2, 3, 4]), actor });
    assert.equal((await store.getLogoRow(c.id)).mime, 'image/png');
    assert.equal((await store.updateLogo({ id: c.id, title: 'برنامج ٢', visibility: ['sec-media'], colors: ['#000000'], gradient: [{ color: '#000000', pos: 0 }, { color: '#FFFFFF', pos: 100 }], actor })).ok, true);
    assert.deepEqual((await store.getLogoRow(c.id)).gradient, [{ color: '#000000', pos: 0 }, { color: '#FFFFFF', pos: 100 }]);
    assert.equal((await store.archiveLogo(c.id, actor)).archived, true);
    assert.equal((await store.addLogoVersion({ logoId: c.id, mime: 'image/png', byteSize: 4, content: Buffer.from([1, 2, 3, 4]), actor })).ok, false);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM art_logo_versions WHERE logo_id = $1', [c.id])).rows[0].n, 2);
    assert.ok(v2.versionId);
    const acts = (await pool.query('SELECT action FROM art_audit_events WHERE target = $1 ORDER BY id', [c.id])).rows.map((r) => r.action);
    assert.deepEqual(acts, ['logo.upload', 'logo.version', 'logo.update', 'logo.archive']);
    await assert.rejects(pool.query("INSERT INTO art_logo_versions (logo_id, mime, byte_size, content) VALUES ($1, 'image/png', 10485761, '\\x00')", [d.id]));
    await assert.rejects(pool.query("INSERT INTO art_logo_versions (logo_id, mime, byte_size, content) VALUES ($1, 'application/pdf', 4, '\\x00')", [d.id]));
    await assert.rejects(pool.query("UPDATE art_logos SET colors = $2::jsonb WHERE id = $1", [d.id, JSON.stringify(Array(17).fill('#000000'))]));
    await assert.rejects(pool.query("UPDATE art_logos SET gradient = '[{\"color\":\"#000000\",\"pos\":0}]'::jsonb WHERE id = $1", [d.id]));
    const def = await pool.query("INSERT INTO art_logos (id, title) VALUES ('lg-1111111111111111', 'افتراضي') RETURNING visibility, colors, gradient");
    assert.equal(def.rows[0].visibility, '*'); assert.deepEqual(def.rows[0].colors, ZAD_LOGO_COLORS); assert.deepEqual(def.rows[0].gradient, ZAD_LOGO_GRADIENT);
  } finally { await pool.end(); }
});
