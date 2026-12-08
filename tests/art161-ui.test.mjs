/** ART/161: قلم القوالب المرفوعة، النافذة العائمة، إدارة الموظفين، والظهور من نافذة القلم. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleTemplates, BUILTINS } from '../server/templates.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extract(name) {
  const start = html.indexOf('const ' + name + '=');
  assert.ok(start >= 0, name);
  const open = html.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < html.length; i++) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') { depth -= 1; if (depth === 0) return html.slice(start, i + 2); }
  }
  throw new Error('unclosed ' + name);
}
const { cardsHtml, penHtml, builtinPens } = new Function(extract('tplEsc') + extract('tplPenKind') + extract('tplPenHtml') + extract('tplCardsHtml') + extract('tplBuiltinPensHtml') + '; return { cardsHtml: tplCardsHtml, penHtml: tplPenHtml, builtinPens: tplBuiltinPensHtml };')();

const rows = [
  { id: 'cert', kind: 'builtin', title: 'شهادة شكر وتقدير', visibility: ['sec-hr'] },
  { id: 'logo', kind: 'builtin', title: 'الشعار والسوشل ميديا', visibility: '*' },
  { id: 'up-0123456789abcdef', kind: 'upload', title: 'غلاف <رمضان>', hasFile: true, status: 'draft', visibility: '*' },
  { id: 'up-fedcba9876543210', kind: 'upload', title: 'مؤرشف', hasFile: true, archivedAt: 1, visibility: '*' }
];

test('القلم لا يظهر في الرأس ولا في القائمة الجانبية', () => {
  assert.doesNotMatch(html, /id="tplPencil"/);
  assert.doesNotMatch(html, /paintPens/);
  assert.doesNotMatch(html, /insertAdjacentElement\('afterend', b\)/);
});

test('غير المحرّر لا يرى قلمًا على بطاقات القوالب', () => {
  const out = cardsHtml(rows, false);
  assert.match(out, /up-0123456789abcdef/);
  assert.doesNotMatch(out, /tpl-pen/);
});

test('شبكة القوالب المرفوعة: قلم صورة لكل قالب مرفوع فقط، بلا مؤرشف ولا مدمج في هذه الشبكة', () => {
  const out = cardsHtml(rows, true);
  assert.equal((out.match(/class="tpl-pen"/g) || []).length, 1);
  assert.match(out, /data-tpl="up-0123456789abcdef"/);
  assert.match(out, /تحديث صورة القالب: غلاف &lt;رمضان&gt;/);
  assert.doesNotMatch(out, /data-tpl="cert"|data-tpl="logo"|up-fedcba9876543210/);
  assert.match(out, /مسودة/);
});

test('المحرّر يرى قلم ظهور فقط على القوالب المدمجة، وغير المحرّر لا يرى أي قلم', () => {
  assert.equal(builtinPens(rows, false), '');
  const out = builtinPens(rows, true);
  assert.equal((out.match(/class="tpl-pen"/g) || []).length, 2);
  assert.match(out, /data-tpl="cert"[^>]*data-kind="builtin"/);
  assert.match(out, /data-tpl="logo"[^>]*data-kind="builtin"/);
  assert.match(out, /تعديل ظهور القالب: شهادة شكر وتقدير/);
  assert.doesNotMatch(out, /تحديث صورة القالب/);
  assert.doesNotMatch(out, /up-0123456789abcdef|up-fedcba9876543210/);
  const upload = penHtml(rows[2]);
  assert.match(upload, /تحديث صورة القالب/);
  assert.doesNotMatch(upload, /تعديل ظهور القالب/);
});

test('القلم في زاوية البطاقة أعلى اليمين', () => {
  assert.match(html, /\.tpl-pen(,\.aud-pen)?\{position:absolute;top:10px;right:10px;/);
  assert.match(html, /\.tplx\{position:relative;/);
  assert.match(html, /\.tplstage\{position:relative;/);
  assert.match(html, /\.dept-jump\{\s*position:relative;/);
  assert.match(html, /\.view\.tpl-page\{position:relative\}/);
});

test('النافذة العائمة في الوسط بزر إغلاق واضح، وبلا زر استرجاع وبلا «إضافة حقل»', () => {
  assert.match(html, /\.tplbox\{[^}]*align-items:center/);
  assert.match(html, /<div class="tplhead"><h3 id="tplTitle">القالب<\/h3><button type="button" class="tplclose" id="tplClose" aria-label="إغلاق"/);
  assert.doesNotMatch(html, /استرجاع/);
  assert.doesNotMatch(html, /\/rollback/);
  assert.doesNotMatch(html, /tplAddField|إضافة حقل/);
  assert.match(html, /id="tplVers"/, 'قائمة الإصدارات باقية للعرض');
  assert.match(html, /e\.key === 'Escape'/);
});

test('نافذة القلم: المدمج للعنوان والظهور فقط، والمرفوع للصورة والظهور، ولا تُرسل الحقول', () => {
  const mod = html.slice(html.indexOf('window.ZadTemplates = (() => {'), html.indexOf('window.ZadAuth=ZadAuth;'));
  assert.doesNotMatch(mod, /fields: readFields|fields:/);
  assert.match(mod, /JSON\.stringify\(\{ title, visibility \}\)/);
  assert.match(mod, /paintPagePen/);
  assert.match(mod, /paintJumpPens/);
  assert.match(mod, /isBuiltin \? \(art \? 'حدّد الظهور حسب القسم/);
  assert.match(mod, /tplBuiltinUp'\)\.hidden = !\(art \|\| up\)/, 'قسم الملف (حذف/رفع/أرشفة) للمدمج ذي الصورة والمرفوع');
  assert.match(mod, /tplArchive'\)\.hidden = isNew \|\| d\.kind !== 'upload'/);
  assert.doesNotMatch(mod, /row\.kind !== 'upload'\)\) return/);
  assert.match(html, /toLocaleDateString\('ar-SA-u-ca-gregory'\)/);
});

test('إدارة الموظفين: بطاقة القائمة بكشيدة ورأس لوحة القيادة', () => {
  assert.match(html, /<div class="mgrp mstaff-card" id="staffAdminMenu" hidden><a href="#staff-admin" data-v="staff-admin" class="mstaff"/);
  assert.match(html, /<span>إدارة المـ+وظـ+فـ+يـ+ن<\/span>/);
  assert.match(html, /\.mgrp\.mstaff-card\{/);
  assert.match(html, /id="v-staff-admin" hidden>\s*<header class="dash-head sadm-dhead">\s*<div class="dash-head-t">\s*<span class="dash-mark"/);
  assert.match(html, /id="sadmExport"/);
});

async function call(store, p, method, extra = {}) {
  let out;
  await handleTemplates(p, method, {
    store, staff: extra.staff || null, sameOrigin: true, contentType: extra.type || '', query: extra.query || new URLSearchParams(),
    header: () => '', readRaw: async () => extra.raw, readJson: async () => extra.json || {},
    json: (status, obj) => { out = { status, obj }; }, send: (status, body, type) => { out = { status, body, type }; }
  });
  return out;
}

function store() {
  const templates = BUILTINS.map((t, i) => ({ id: t.id, kind: 'builtin', title: t.title, visibility: t.visibility, versionId: i + 1, archivedAt: null, hasFile: false, status: 'published', fields: [] }));
  templates.push({ id: 'up-0123456789abcdef', kind: 'upload', title: 'غلاف', visibility: '*', versionId: 99, archivedAt: null, hasFile: true, status: 'published', fields: [{ label: 'نص', x: 1, y: 1, size: 18 }] });
  const versions = [];
  return {
    templates, versions,
    async ensureBuiltinTemplates() {}, async listTemplateRows() { return templates.map((t) => ({ ...t })); },
    async getTemplateRow(id) { const t = templates.find((x) => x.id === id); return t ? { ...t } : null; },
    async listTemplateVersions() { return []; },
    async addTemplateVersion(v) { const t = templates.find((x) => x.id === v.templateId); versions.push(v); Object.assign(t, { title: v.title, visibility: v.visibility }); if (v.fields !== undefined) t.fields = v.fields; return { ok: true, id: t.id, versionId: 100 + versions.length }; },
    async getSetting() { return {}; }, async setSetting() {}
  };
}
const media = { id: '11111111-2222-4333-8444-555555555555', email: 'm@example.invalid', role: 'media', isActive: true, departments: ['sec-media'] };
const hr = { role: 'staff', isActive: true, departments: ['sec-hr'] };
const it = { role: 'staff', isActive: true, departments: ['sec-it'] };

test('الظهور حسب القسم من نافذة القلم يُصفّي القوالب، والشعار يبقى للجميع', async () => {
  const s = store();
  const id = 'up-0123456789abcdef';
  assert.equal((await call(s, '/api/templates/' + id, 'POST', { staff: hr, json: { title: 'غلاف', visibility: ['sec-hr'] } })).status, 403);
  const r = await call(s, '/api/templates/' + id, 'POST', { staff: media, json: { title: 'غلاف', visibility: ['sec-it'] } });
  assert.equal(r.status, 200);
  assert.deepEqual(s.templates.find((t) => t.id === id).fields, [{ label: 'نص', x: 1, y: 1, size: 18 }], 'الحقول المحفوظة باقية');
  const seen = async (staff) => (await call(s, '/api/templates', 'GET', { staff })).obj.templates.map((t) => t.id);
  assert.ok(!(await seen(hr)).includes(id));
  assert.ok((await seen(it)).includes(id));
  assert.ok(!(await seen(null)).includes(id));
  assert.equal((await call(s, `/api/templates/${id}/file`, 'GET', { staff: hr })).status, 404);
  for (const who of [null, hr, it]) assert.ok((await seen(who)).includes('logo'));
  assert.equal(BUILTINS.find((b) => b.id === 'logo').visibility, '*');
  await call(s, '/api/templates/' + id, 'POST', { staff: media, json: { title: 'غلاف', visibility: '*' } });
  assert.ok((await seen(hr)).includes(id));
});

/* ART/161-و: قلم القالب المرفوع يعرض تحديث الصورة مع الظهور، والمدمج ظهور فقط مع طريق صريح لرفع قالب جديد */
function runFill(d) {
  const start = html.indexOf('  const fill = (d) => {');
  assert.ok(start > 0);
  const open = html.indexOf('{', start);
  let depth = 0, end = -1;
  for (let i = open; i < html.length; i++) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  const src = html.slice(start, end).replace('const fill =', 'fillFn =');
  const els = {};
  const $ = (id) => (els[id] ||= { id, hidden: undefined, value: '', textContent: '', innerHTML: '', checked: false, removeAttribute() {}, querySelectorAll() { return []; }, set src(v) { this._s = v; } });
  const esc = (s) => String(s ?? '');
  const depts = () => [];
  const f = new Function('$', 'esc', 'depts', 'let current;let fillFn;' + src + ';return fillFn;')($, esc, depts);
  f(d);
  return els;
}

test('نافذة قلم القالب المرفوع: قسم الملف (حذف ملف/رفع ملف جديد/أرشفة) ظاهر مع الحفظ والأرشفة، والنشر والمسودة مخفيان', () => {
  const e = runFill({ id: 'up-0123456789abcdef', kind: 'upload', title: 'غلاف', hasFile: true, status: 'draft', visibility: '*', versions: [] });
  assert.equal(e.tplNewLabel.hidden, true, 'زر «تعديل» القديم حل محله قسم الملف');
  assert.equal(e.tplBuiltinUp.hidden, false, 'قسم الملف ظاهر كما في القوالب المدمجة');
  assert.equal(e.tplUploadLabel.hidden, true);
  assert.equal(e.tplSave.hidden, false);
  assert.equal(e.tplPublish.hidden, true);
  assert.equal(e.tplDraft.hidden, true);
  assert.equal(e.tplArchive.hidden, false);
  assert.equal(e.tplNameWrap.hidden, false, 'العنوان قابل للتعديل مع حفظ');
});

test('نافذة قلم القالب المدمج (T-44): تحديث التصميم في مكانه للقوالب ذات الصورة، ولا قالب «محدّث» جديد', () => {
  globalThis.ZadArtwork = { supports: (id) => ['cert', 'condo', 'welcome-back', 'newborn'].includes(id) };
  try {
    const e = runFill({ id: 'cert', kind: 'builtin', title: 'شهادة شكر وتقدير', visibility: '*', versions: [] });
    assert.equal(e.tplNewLabel.hidden, true, 'لا مسار رفع القالب المرفوع');
    assert.equal(e.tplPublish.hidden, true);
    assert.equal(e.tplArchive.hidden, true);
    assert.equal(e.tplSave.hidden, false);
    assert.equal(e.tplBuiltinUp.hidden, false, 'قسم «تصميم القالب» ظاهر');
    assert.match(e.tplStatus.textContent, /في مكانه/);
    const w = runFill({ id: 'wa-dp', kind: 'builtin', title: 'صورة واتساب', visibility: '*', versions: [] });
    assert.equal(w.tplBuiltinUp.hidden, true, 'القالب المرسوم بالكود بلا تبديل صورة');
    assert.match(w.tplStatus.textContent, /مرسوم بالكود/);
  } finally { delete globalThis.ZadArtwork; }
  assert.doesNotMatch(html, /id="tplBuiltinUpBtn"/, 'زر «رفع قالب جديد بصورة محدّثة» أزيل');
  assert.doesNotMatch(html, /\(محدّث\)/);
  assert.match(html, /id="tplArtFile"/);
  assert.match(html, /id="tplArtRevert"/);
  assert.match(html, /\/artwork\/revert/);
  assert.match(html, /هل أنت متأكد من رفع الملف الجديد؟/);
  assert.match(html, /id="tplArtDelete"[^>]*>حذف ملف</);
  assert.match(html, /id="tplArtKeep"/);
  assert.match(html, /أرشفة الملف السابق/);
  assert.match(html, />رفع ملف جديد</);
  assert.match(html, /\/artwork\/delete/);
});

test('رفع قالب جديد: نموذج الرفع ظاهر مع زر الحفظ، بلا تعديل ولا طريق المدمج', () => {
  const e = runFill({ title: '', visibility: '*', kind: 'upload', versions: [] });
  assert.equal(e.tplUploadLabel.hidden, false);
  assert.equal(e.tplNewLabel.hidden, true);
  assert.equal(e.tplBuiltinUp.hidden, true);
  assert.equal(e.tplSave.hidden, false);
  assert.equal(e.tplPublish.hidden, true);
  assert.equal(e.tplDraft.hidden, true);
  assert.equal(e.tplArchive.hidden, true);
});

test('تأكيد الحفظ داخل الصفحة: نشر للمرفوع وحفظ ظهور للمدمج، بلا window.confirm', () => {
  const start = html.indexOf('window.ZadTemplates = (() => {');
  const end = html.indexOf('window.ZadAuth=ZadAuth;');
  const mod = html.slice(start, end);
  assert.match(html, /id="tplCfm"/);
  assert.match(html, /هل أنت متأكد من نشر هذا القالب؟/);
  assert.match(html, /هل أنت متأكد من حفظ ظهور هذا القالب؟/);
  assert.match(html, /نعم، انشر/);
  assert.match(html, /تم نشر القالب/);
  assert.match(mod, /showCfm\(/);
  assert.match(mod, /showOk\(/);
  assert.match(mod, /status: 'published'/);
  assert.doesNotMatch(mod, /confirm\('تأكيد تغيير الظهور/);
  assert.match(mod, /\$\('tplPublish'\)\.addEventListener\('click', \(\) => setStatus\('published'\)\)/);
  assert.match(mod, /\$\('tplDraft'\)\.addEventListener\('click', \(\) => setStatus\('draft'\)\)/);
  assert.match(html, /id="tplSave">حفظ</);
  assert.match(html, />تعديل</);
  assert.doesNotMatch(html, />حفظ الظهور</);
});
