/** «الزاد في شهر»: النواة (التواريخ، التوزيع، الاستقلالية، السجل، JSON)، والظهور لقسم الإعلام فقط، وربط الواجهة. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { handleTemplates, BUILTINS, templateVisible } from '../server/templates.mjs';
import { VIS_TOOLS } from '../server/admin.mjs';

vm.runInThisContext(readFileSync(new URL('../assets/monthly/monthly-core.js', import.meta.url), 'utf8'));
const C = globalThis.ZadMonthlyCore;
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const editor = readFileSync(new URL('../assets/monthly/monthly-editor.js', import.meta.url), 'utf8');
const render = readFileSync(new URL('../assets/monthly/monthly-render.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../assets/monthly/monthly-editor.css', import.meta.url), 'utf8');
const NOW = new Date('2026-12-08T12:00:00Z');
const doc0 = () => C.defaultDoc({ now: NOW });
const news = (d) => d.design.elements.filter((e) => e.kind === 'news');
const flowOverlap = (d) => { const f = d.design.elements.filter((e) => e.flow && !e.hidden); for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (C.inter(f[i], f[j])) return [f[i].name, f[j].name]; return null; };

test('التاريخ: أم القرى، شهر واحد ونطاق، والسطر الآخر يتحدث تلقائيًا', () => {
  const d = doc0();
  assert.deepEqual(d.dates.h1, { m: 6, y: 1448 });
  assert.deepEqual(d.dates.g1, { m: 11, y: 2026 });
  assert.equal(C.dateLines(d.dates)[0], 'جمادى الآخرة 1448 هـ  ·  نوفمبر – ديسمبر 2026 م');
  const r = C.syncDates({ ...d.dates, mode: 'range', primary: 'h', h1: { m: 5, y: 1448 }, h2: { m: 6, y: 1448 } });
  assert.match(C.dateLines(r)[0], /^جمادى الأولى – جمادى الآخرة 1448 هـ/);
  const g = C.syncDates({ ...d.dates, mode: 'single', primary: 'g', g1: { m: 1, y: 2027 } });
  assert.deepEqual([g.h1, g.h2], [{ m: 7, y: 1448 }, { m: 8, y: 1448 }]);
  assert.deepEqual(C.dateLines({ ...g, sep: 'nl' }).length, 2);
  assert.equal(C.dateLines({ ...g, show: 'h' })[0], 'رجب – شعبان 1448 هـ');
  const cross = C.syncDates({ ...d.dates, mode: 'range', primary: 'h', h1: { m: 12, y: 1447 }, h2: { m: 1, y: 1448 } });
  assert.match(C.dateLines({ ...cross, show: 'h' })[0], /ذو الحجة 1447 – محرم 1448 هـ/);
  const man = { ...d.dates, manual: true, hText: 'نص يدوي', gText: 'آخر' };
  assert.equal(C.dateLines({ ...man, sep: 'bar' })[0], 'نص يدوي  |  آخر');
  /* السنة العابرة: الشهر الهجري 1 من 1448 يبدأ في يونيو 2026 */
  assert.equal(C.hijriStart(1, 1448).toISOString().slice(0, 7), '2026-06');
});

test('القالب الافتراضي: هيدر، خبر رئيسي، أخبار، شريط، شراكات، إحصائيات، تذييل — بلا تداخل والمسافات نسب من العرض', () => {
  const d = doc0();
  const kinds = d.design.elements.map((e) => e.kind);
  assert.equal(kinds[0], 'header'); assert.equal(kinds.at(-1), 'footer');
  for (const k of ['news', 'band', 'partner', 'stat']) assert.ok(kinds.includes(k), k);
  assert.equal(flowOverlap(d), null);
  assert.equal(d.page.margin.t, Math.round(1080 * C.RATIOS.margin));
  assert.equal(d.page.gap, Math.round(1080 * C.RATIOS.gap));
  const ft = d.design.elements.at(-1);
  assert.equal(ft.y + ft.h + d.page.margin.b, d.page.h, 'التذييل ملتصق بالأسفل');
  /* كل الأخبار نصوص تجريبية معلّمة، ولا حقائق مخترعة */
  news(d).forEach((e) => assert.match(d.content[e.id].title, /نص تجريبي/));
  /* فصل المحتوى عن التصميم */
  d.design.elements.forEach((e) => { assert.ok(d.content[e.id]); assert.equal(e.title, undefined); });
});

test('عدد متغير: 3 و8 و12 خبرًا تتوزع بلا فراغات ولا تداخل، والارتفاع التلقائي يتمدد ويتقلص', () => {
  const heights = {};
  for (const n of [3, 8, 12]) {
    const d = doc0();
    let sub = news(d).filter((e) => !e.main);
    while (sub.length > n - 1) { C.removeEls(d, [sub.at(-1).id]); sub = news(d).filter((e) => !e.main); }
    while (sub.length < n - 1) { C.addCard(d, 'news'); sub = news(d).filter((e) => !e.main); }
    C.tidy(d);
    assert.equal(news(d).length, n);
    assert.equal(flowOverlap(d), null, 'n=' + n);
    /* كل صف يملأ عرض المحتوى بالضبط (بلا فراغ) */
    const box = C.contentBox(d);
    const rows = {}; sub.forEach((e) => { (rows[e.y] = rows[e.y] || []).push(e); });
    Object.values(rows).forEach((r) => { const left = Math.min(...r.map((e) => e.x)), right = Math.max(...r.map((e) => e.x + e.w)); assert.equal(left, box.x); assert.equal(right, box.x + box.w); });
    heights[n] = d.page.h;
  }
  assert.ok(heights[3] < heights[8] && heights[8] < heights[12], JSON.stringify(heights));
  assert.deepEqual(C.partition(4, 3), [2, 2]); assert.deepEqual(C.partition(7, 3), [3, 2, 2]); assert.deepEqual(C.partition(11, 3), [3, 3, 3, 2]);
  /* الإحصائيات والشراكات تقبل أي عدد */
  const d = doc0(); for (let i = 0; i < 5; i++) C.addCard(d, 'stat'); for (let i = 0; i < 4; i++) C.addCard(d, 'partner');
  C.tidy(d); assert.equal(flowOverlap(d), null);
});

test('الاستقلالية: تعديل البطاقة A لا يغير بيانات البطاقة B', () => {
  const d = doc0(); const [, a, b] = news(d);
  const before = JSON.stringify([b, d.content[b.id]]);
  C.setStyle(d, a.id, 'bg', C.col('burg')); C.setStyle(d, a.id, 'text.title.size', 80); C.setStyle(d, a.id, 'radius.tl', 4);
  C.setStyle(d, a.id, 'grad.ang', 120); C.setStyle(d, a.id, 'pad.t', 50); C.setContent(d, a.id, 'title', 'خبر A');
  C.resizeEl(d, a.id, { x: a.x, y: a.y, w: a.w - 50, h: a.h - 40 }, 'lb');
  assert.equal(JSON.stringify([b, d.content[b.id]]), before);
  assert.notEqual(a.style.text, b.style.text, 'أنماط مستقلة غير مشتركة بالمرجع');
});

test('الوضع الشبكي: تغيير حجم A لا يحرك B، ولا يسمح بالتداخل', () => {
  const d = doc0(); const sub = news(d).filter((e) => !e.main); const a = sub[0], b = sub[1];
  const others = d.design.elements.filter((e) => e !== a).map((e) => [e.id, e.x, e.y, e.w, e.h]);
  C.resizeEl(d, a.id, { x: a.x, y: a.y, w: a.w, h: a.h - 80 }, 'b');
  assert.deepEqual(d.design.elements.filter((e) => e !== a && e.kind !== 'footer').map((e) => [e.id, e.x, e.y, e.w, e.h]), others.filter((o) => d.design.elements.find((e) => e.id === o[0]).kind !== 'footer'));
  /* التمدد نحو الجار يتوقف عند حافته */
  const r = C.resizeEl(d, a.id, { x: a.x - 400, y: a.y, w: a.w + 400, h: a.h }, 'l');
  assert.ok(!C.inter(r, b), 'لا تداخل مع B'); assert.equal(b.x, others.find((o) => o[0] === b.id)[1]);
  /* الوضع الحر يسمح بأي حجم */
  d.page.mode = 'free'; const r2 = C.resizeEl(d, a.id, { x: a.x - 400, y: a.y, w: a.w + 400, h: a.h }, 'l'); assert.ok(C.inter(r2, b));
});

test('الإضافة والحذف والتكرار والترتيب والتجميع', () => {
  const d = doc0(); const n0 = news(d).length;
  const e = C.addCard(d, 'news'); assert.equal(news(d).length, n0 + 1); assert.equal(flowOverlap(d), null);
  assert.ok(d.design.elements.indexOf(e) < d.design.elements.findIndex((q) => q.kind === 'band'));
  const [dup] = C.duplicate(d, [e.id]); assert.notEqual(dup.id, e.id); assert.deepEqual(d.content[dup.id], d.content[e.id]); assert.notEqual(d.content[dup.id], d.content[e.id]);
  C.removeEls(d, [dup.id]); assert.equal(d.content[dup.id], undefined);
  const hd = d.design.elements[0]; C.removeEls(d, [hd.id]); assert.equal(d.design.elements[0].kind, 'header', 'الهيدر لا يُحذف');
  const i = d.design.elements.indexOf(e); C.zorder(d, [e.id], 1); assert.equal(d.design.elements.indexOf(e), i + 1);
  C.moveTo(d, e.id, 1); assert.equal(d.design.elements[1], e);
  const g = C.group(d, [e.id, news(d)[0].id]); assert.ok(g); assert.equal(news(d)[0].group, g); C.ungroup(d, [e.id]); assert.equal(e.group, '');
  const l = C.addCard(d, 'logo'); assert.equal(l.flow, false);
  C.align(d, [l.id], 'hcenter'); assert.equal(l.x, Math.round((d.page.w - l.w) / 2));
});

test('الالتقاط الذكي وتغيير المقاس واستعادة المسافات والقالب الأصلي (يبقى المحتوى)', () => {
  const d = doc0(); const a = news(d)[1];
  const s = C.snap(d, { x: d.page.margin.l + 5, y: a.y, w: 100, h: 100 }, [a.id], 8, 'move'); assert.equal(s.r.x, d.page.margin.l); assert.ok(s.guides.length);
  C.setSize(d, 'story'); assert.equal(d.page.w, 1080); C.setSize(d, 'a4'); assert.equal(d.page.w, 1240);
  assert.equal(d.page.margin.t, Math.round(Math.round(1080 * C.RATIOS.margin) * 1240 / 1080)); assert.equal(flowOverlap(d), null);
  d.page.margin = { t: 5, r: 5, b: 5, l: 5, link: true }; C.restoreSpacing(d); assert.equal(d.page.margin.t, Math.round(1240 * C.RATIOS.margin));
  C.setContent(d, a.id, 'title', 'محتوى يبقى'); a.style.bg = C.col('gold');
  const f = C.restoreDesign(d); assert.equal(f.content[a.id].title, 'محتوى يبقى'); assert.equal(C.byId(f, a.id).style.bg.k, C.baseStyle('news', f.page.w).bg.k);
  d.page.autoH = false; C.setSize(d, 'square'); assert.equal(d.page.h, 1080);
});

test('السجل: تراجع وإعادة', () => {
  const d0 = doc0(); const h = C.History(3); let d = d0;
  h.push(d); const t0 = JSON.stringify(d); d.page.gap = 99;
  const u = h.undo(d); assert.equal(JSON.stringify(u), t0); const r = h.redo(u); assert.equal(r.page.gap, 99);
  for (let i = 0; i < 6; i++) h.push(d); let n = 0; while (h.undo(d)) n++; assert.equal(n, 3, 'حد السجل');
});

test('JSON: تصدير واستيراد مطابق، ورفض الملفات غير الصالحة، وتقرير الشهر التالي', () => {
  const d = doc0(); const j = C.exportJSON(d, { 'b:x': 'data:image/png;base64,AA==' });
  const r = C.importJSON(j); assert.ok(r); assert.deepEqual(r.doc, JSON.parse(JSON.stringify(d))); assert.equal(r.assets['b:x'], 'data:image/png;base64,AA==');
  assert.equal(C.importJSON('{"v":2}'), null); assert.equal(C.importJSON('not json'), null);
  const n = C.nextMonthDoc(d); assert.notEqual(n.id, d.id); assert.deepEqual(n.dates.h1, { m: 7, y: 1448 }); assert.equal(n.content[news(n)[0].id].title, d.content[news(d)[0].id].title);
  assert.equal(C.monthKey(d.dates), '2026-11');
  assert.equal(C.validHex('#1f2120'), '#1F2120'); assert.equal(C.validHex('abc'), '#AABBCC'); assert.equal(C.validHex('#12'), null);
});

/* ---------- الظهور: قسم الإعلام فقط ---------- */
async function call(store, p, staff) {
  let out;
  await handleTemplates(p, 'GET', { store, staff, sameOrigin: true, contentType: '', query: new URLSearchParams(), header: () => '', readRaw: async () => null, readJson: async () => ({}), json: (status, obj) => { out = { status, obj }; }, send: (status, body) => { out = { status, body }; } });
  return out;
}
function mem() {
  const rows = BUILTINS.map((t, i) => ({ id: t.id, kind: 'builtin', title: t.title, visibility: t.visibility, versionId: i + 1, archivedAt: null, hasFile: false, status: 'published', fields: [] }));
  return { async listTemplateRows() { return rows.map((t) => ({ ...t })); }, async ensureBuiltinTemplates() {}, async getTemplateRow(id) { const t = rows.find((x) => x.id === id); return t ? { ...t } : null; }, async listTemplateVersions() { return []; } };
}
test('الظهور: «الزاد في شهر» لموظفي قسم الإعلام فقط — لا يراه موظف قسم آخر ولا الزائر', async () => {
  const b = BUILTINS.find((t) => t.id === 'monthly');
  assert.deepEqual(b, { id: 'monthly', title: 'الزاد في شهر', visibility: ['sec-media'] });
  assert.ok(VIS_TOOLS.includes('monthly'));
  const store = mem();
  const ids = async (staff) => (await call(store, '/api/templates', staff)).obj.templates.map((t) => t.id);
  const mediaEmp = { role: 'staff', isActive: true, departments: ['sec-media'] };
  const hrEmp = { role: 'staff', isActive: true, departments: ['sec-hr'] };
  const prEmp = { role: 'staff', isActive: true, departments: ['sec-pr'] };
  assert.ok((await ids(mediaEmp)).includes('monthly'));
  assert.ok(!(await ids(null)).includes('monthly'), 'الزائر لا يراه');
  assert.ok(!(await ids(hrEmp)).includes('monthly'), 'الموارد البشرية لا تراه');
  assert.ok(!(await ids(prEmp)).includes('monthly'), 'العلاقات لا تراه');
  /* فتحه مباشرة: 404 لغير الإعلام */
  assert.equal((await call(store, '/api/templates/monthly', null)).status, 404);
  assert.equal((await call(store, '/api/templates/monthly', hrEmp)).status, 404);
  assert.equal((await call(store, '/api/templates/monthly', mediaEmp)).status, 200);
  /* بلا صلاحيات خاصة إضافية: القاعدة نفسها لبقية قوالب الإعلام (wa-dp) */
  for (const s of [null, mediaEmp, hrEmp, prEmp, { role: 'admin', isActive: true, departments: [] }]) {
    assert.equal(templateVisible({ ...b, status: 'published' }, s), templateVisible({ id: 'wa-dp', visibility: ['sec-media'], status: 'published' }, s));
  }
  /* الواجهة: أداة لقسم الإعلام فقط، ليست ضمن العام أو المشترك */
  assert.match(html, /mediaTools: \['endcard','qr','audio','wa-dp','monthly'\]/);
  const pub = /publicSections: \[([^\]]*)\]/.exec(html)[1], shared = /sharedSections: \[([^\]]*)\]/.exec(html)[1];
  assert.ok(!pub.includes("'monthly'") && !shared.includes("'monthly'"));
  assert.match(html, /'sec-media':\s+\{[^}]*tools: \[[^\]]*'monthly'\]/);
  assert.match(html, /REGISTRY_IDS = new Set\(\[[^\]]*'monthly'/, 'رابط القائمة يُخفى ما لم يُعده الخادم في قائمة القوالب المرئية');
  assert.match(readFileSync(new URL('../db/migrations/013_monthly_template.sql', import.meta.url), 'utf8'), /'monthly', 'builtin', 'الزاد في شهر', '\["sec-media"\]'/);
});

test('الواجهة: ربط index.html بسيط، وقلم الهيدر بعد العنوان، والمعاينة الثابتة، والقواعد البصرية', () => {
  assert.match(html, /<section class="view wrap" id="v-monthly" hidden>\n  <h2>الزاد في شهر<\/h2>\n  <div id="moApp"><\/div>\n<\/section>/);
  assert.match(html, /<a href="#monthly" data-v="monthly" class="mtool"><svg class="mic"[^>]*><path d="[^"]+"\/><\/svg><span>الزاد في شهر<\/span><\/a>/);
  assert.match(html, /monthly:\$\('#v-monthly'\)/);
  assert.match(html, /<script src="assets\/monthly\/monthly-editor\.js" defer><\/script>/);
  assert.match(html, /href="assets\/monthly\/monthly-editor\.css"/);
  assert.match(editor, /h2\.insertAdjacentHTML\('beforeend', '<button type="button" class="mo-hpen"/, 'القلم يُلحق مباشرة بعد نص العنوان');
  assert.match(editor, /ZadStickyPreview\.apply/); assert.match(css, /\.mo-stage\{grid-column:2;grid-row:1;position:sticky/);
  assert.match(editor, /ZadPhotoFX\.segment/, 'البروز يعيد استخدام محرك فصل الخلفية في المنصة');
  assert.match(editor, /LgTint\.load/, 'مكتبة الشعارات نفس مصدر المنصة');
  assert.match(render, /ZadColorFX\.gradient/);
  /* المقاس: زر ناقص ورقم وزر زائد فقط، بلا A */
  assert.ok(!/A\+|A−|A-<|>A</.test(editor));
  /* شفافية العنصر 0–100 بخطوة 5 */
  assert.match(editor, /slider\('شفافية العنصر', 'opacity', 's:op', 0, 100, 5, '%'\)/);
  /* ألوان الشعار كما طلبها فهد: الأصل + متدرج + عنابي + رصاصي + أبيض (+ مخصص) */
  assert.match(editor, /keys: \['orig', 'grad', 'burg', 'gray', 'white'\]/);
  assert.match(editor, /لون مخصص/);
  /* لا حدود جانبية ملونة ولا وهج أصفر ولا إيموجي */
  assert.ok(!/border-(right|left|inline-start|inline-end):\s*\d+px solid #(951A41|E6B022)/i.test(css));
  assert.ok(!/box-shadow:[^;]*#E6B022/i.test(css));
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(editor + css));
  /* كل زر في شريط الأدوات بأيقونة */
  const tbs = [...editor.matchAll(/tb\('([a-z]+)', '([a-zA-Z]+)'/g)]; assert.ok(tbs.length >= 12); tbs.forEach((m) => assert.ok(m[2]));
});
test('التكرار ونسخ/لصق التنسيق: النسخة مطابقة عدا المعرّف والموضع، وتعديلها لا يغير الأصل، واللصق لا يغير النصوص', () => {
  const d = doc0(); const a = news(d)[1], b = news(d)[2];
  a.style.bg = C.col('burg'); a.style.radius.tl = 12;
  const [n] = C.duplicate(d, [a.id]);
  const strip = (e) => { const o = JSON.parse(JSON.stringify(e)); delete o.id; delete o.name; delete o.x; delete o.y; return o; };
  assert.deepEqual(strip(n), strip(a));
  assert.deepEqual(d.content[n.id], d.content[a.id]);
  assert.equal(d.design.elements.indexOf(n), d.design.elements.indexOf(a) + 1);
  const before = JSON.stringify([a, d.content[a.id]]);
  C.setStyle(d, n.id, 'bg', C.col('gold')); C.setContent(d, n.id, 'title', 'نسخة معدلة');
  assert.equal(JSON.stringify([a, d.content[a.id]]), before);
  assert.ok(C.copyStyle(d, a.id));
  const bt = JSON.stringify(d.content[b.id]);
  assert.equal(C.pasteStyle(d, [b.id]), 1);
  assert.equal(JSON.stringify(d.content[b.id]), bt);
  assert.deepEqual(b.style, a.style);
});
