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
const cardsHtml = new Function(extract('tplEsc') + extract('tplPenHtml') + extract('tplCardsHtml') + '; return tplCardsHtml;')();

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

test('المحرّر يرى قلمًا واحدًا لكل قالب مرفوع فقط، لا للتصاميم المدمجة ولا للمؤرشف', () => {
  const out = cardsHtml(rows, true);
  assert.equal((out.match(/class="tpl-pen"/g) || []).length, 1);
  assert.match(out, /data-tpl="up-0123456789abcdef"/);
  assert.doesNotMatch(out, /data-tpl="cert"|data-tpl="logo"|up-fedcba9876543210/);
  assert.match(out, /غلاف &lt;رمضان&gt;/);
  assert.match(out, /مسودة/);
});

test('القلم في زاوية البطاقة أعلى اليمين', () => {
  assert.match(html, /\.tpl-pen(,\.aud-pen)?\{position:absolute;top:10px;right:10px;/);
  assert.match(html, /\.tplx\{position:relative;/);
  assert.match(html, /\.tplstage\{position:relative;/);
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

test('نافذة القلم لتحديث الصورة والظهور فقط ولا ترسل الحقول', () => {
  const mod = html.slice(html.indexOf('window.ZadTemplates = (() => {'), html.indexOf('window.ZadAuth=ZadAuth;'));
  assert.doesNotMatch(mod, /fields: readFields|fields:/);
  assert.match(mod, /JSON\.stringify\(\{ title: current\.title, visibility \}\)/);
  assert.match(mod, /row\.kind !== 'upload'/);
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
