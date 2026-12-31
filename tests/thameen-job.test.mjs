/** قالب إعلان وظيفي: البنود، التنسيق، التجاوز، البرومبت، التصدير المنطقي، والصلاحيات. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import vm from 'node:vm';
import { BUILTINS, templateVisible } from '../server/templates.mjs';
import { VIS_TOOLS } from '../server/admin.mjs';
import { canAccessThameenJob, handleThameenJob, isThameenJobAsset, normalizeAssetRel } from '../server/thameen-job.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadConfig } from '../server/config.mjs';
import { loadContent } from '../server/kb.mjs';
import { sha256Hex } from '../server/muwahid.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
vm.runInThisContext(readFileSync(new URL('../assets/thameen-job/thameen-job-core.js', import.meta.url), 'utf8'));
vm.runInThisContext(readFileSync(new URL('../assets/thameen-job/qrcode-generator.js', import.meta.url), 'utf8'));
vm.runInThisContext(readFileSync(new URL('../assets/thameen-job/thameen-job-render.js', import.meta.url), 'utf8'));
const R = globalThis.ZadThameenJobRender;
const C = globalThis.ZadThameenJobCore;
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const editor = readFileSync(new URL('../assets/thameen-job/thameen-job-editor.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../assets/thameen-job/thameen-job-editor.css', import.meta.url), 'utf8');

const hr = { role: 'staff', isActive: true, departments: ['sec-hr'] };
const thameen = { role: 'staff', isActive: true, departments: ['dept-thameen'] };
  const finance = { role: 'staff', isActive: true, departments: ['dept-finance'] };
const pmo = { role: 'staff', isActive: true, departments: ['sec-pmo'] };
const performance = { role: 'staff', isActive: true, departments: ['dept-performance'] };
const media = { role: 'media', isActive: true, departments: ['sec-media'] };
const admin = { role: 'admin', isActive: true, departments: '*' };

test('القالب مسجل لإدارة ثمين والتبويبات التسعة بترتيب فهد', () => {
  const b = BUILTINS.find((t) => t.id === 'thameen-job');
  assert.equal(b.title, 'قالب إعلان وظيفي');
  assert.deepEqual(b.visibility, ['sec-hr', 'dept-thameen']);
  assert.ok(VIS_TOOLS.includes('thameen-job'));
  assert.deepEqual(C.TABS.map((t) => t.label), ['المحتوى', 'الشروط', 'المميزات', 'التايبوغرافي', 'الألوان', 'التباعد والهوامش', 'الأبعاد والمواضع', 'البريد الإلكتروني والباركود', 'الإظهار والإخفاء']);
  assert.match(html, /id="v-thameen-job"/);
  assert.match(html, /الإعلانات الوظيفية/);
  assert.match(html, /'dept-thameen':\s+\{ type:'dept', name:'إدارة ثمين', kit:'thameen' \}/);
  assert.equal(C.W, 1440);
  assert.equal(C.H, 2560);
  const d = C.defaultState();
  assert.equal(d.jobTitle, 'سائق');
  assert.equal(d.email, 'HR.ALZAAD@ORG.SA');
  assert.deepEqual(d.conditions.map((x) => x.text), ['سعودي الجنسية', 'يحمل رخصة سارية', 'متفرغ', 'لديه القدرة على تحمل السفر']);
  assert.deepEqual(d.benefits.map((x) => x.text), ['راتب شهري 3000 ريال', 'التسجيل في التأمينات الاجتماعية', 'توفير سكن داخل مقر العمل للعزاب']);
  assert.equal(d.styles.job.font, 'TJ Alexandria');
  assert.ok(C.FONTS.length >= 4);
  assert.equal(d.sections.conditions.itemGap, d.sections.benefits.itemGap);
  assert.equal(d.styles.job.weight, 500);
  assert.equal(d.conditions[0].style.weight, 600);
  assert.equal(d.conditions[0].style.size, 31);
  assert.equal(d.conditions[0].style.leading, 1.48);
  assert.equal(d.sections.conditions.itemGap, 53);
  assert.ok(C.fitGap(4, 100, 3, 40) <= 4);
  assert.ok(C.fitGap(70, 400, 4, 200) <= 70);
  assert.equal(d.styles.condHead.size, 46);
  assert.equal(d.sections.conditions.bullets.size, 22);
  assert.equal(d.styles.email.weight, 400);
});

test('إضافة عدد كبير من الشروط والمميزات والإخفاء والحذف والتكرار وإعادة الترتيب', () => {
  const s = C.defaultState();
  for (let i = 0; i < 12; i++) C.addItem(s, 'conditions', 'شرط إضافي ' + (i + 1));
  for (let i = 0; i < 10; i++) C.addItem(s, 'benefits', 'ميزة إضافية ' + (i + 1));
  assert.equal(s.conditions.length, 16);
  assert.equal(s.benefits.length, 13);
  const first = s.conditions[0];
  C.toggleItem(s, first.id);
  assert.equal(first.hidden, true);
  assert.equal(first.text, 'سعودي الجنسية');
  assert.ok(!C.visibleItems(s.conditions).some((x) => x.id === first.id));
  const copy = C.duplicateItem(s, s.benefits[0].id);
  assert.equal(copy.text, s.benefits[0].text);
  assert.notEqual(copy.id, s.benefits[0].id);
  assert.equal(s.benefits.length, 14);
  const removed = C.removeItem(s, s.conditions[2].id);
  assert.equal(removed.item.text, 'متفرغ');
  assert.equal(s.conditions.length, 15);
  assert.equal(C.moveItem(s, 'conditions', 0, 3), true);
  assert.equal(s.conditions[3].id, first.id);
  s.showConditions = false;
  const boxes = C.layoutBoxes(s);
  assert.ok(boxes.benefits.w > 620, 'إخفاء الشروط يوسّع صندوق المميزات');
});

test('التنسيق مستقل لكل بند، والتطبيق على كل بنود القسم لا يغيّر القسم الآخر', () => {
  const s = C.defaultState();
  const a = s.conditions[0], b = s.conditions[1], c = s.benefits[0];
  C.applyStyle(s, a.id, { size: 28, color: '#951A41', tracking: 0 }, false);
  assert.equal(a.style.size, 28);
  assert.equal(a.style.color, '#1E2859');
  assert.equal(b.style.size, 31);
  C.applyStyle(s, a.id, { weight: 500, align: 'center' }, true);
  assert.equal(b.style.weight, 500);
  assert.equal(c.style.weight, 600);
  s.sections.conditions.itemGap = 12;
  assert.equal(s.sections.benefits.itemGap, 53);
  s.boxes.conditions.auto = false;
  s.boxes.conditions.h = 520;
  s.boxes.benefits.auto = true;
  const laid = C.layoutBoxes(s);
  assert.equal(laid.conditions.w, 620);
  assert.equal(laid.conditions.h, 520);
  assert.equal(laid.benefits.w, 620);
  assert.equal(C.emailOk('HR.ALZAAD@ORG.SA'), true);
  assert.equal(C.emailOk('not-an-email'), false);
});

test('تنبيه التجاوز لا يحذف النص، والبرومبت يتضمن الظاهر فقط والعناصر الثابتة', () => {
  const s = C.defaultState();
  s.conditions[1].hidden = true;
  s.jobTitle = 'مدير معرض ثمين للعمليات الميدانية الطويلة';
  assert.equal(C.fitGap(4, 100, 3, 10), 4);
  assert.ok(C.fitGap(53, 400, 4, 200) >= 8);
  assert.ok(C.fitGap(53, 400, 4, 200) <= 53);
  for (let i = 0; i < 16; i++) C.addItem(s, 'conditions', 'شرط إضافي طويل يحتاج إلى سطرين عند العرض داخل الصندوق رقم ' + (i + 1));
  const grown = C.layoutBoxes(s);
  assert.ok(grown.conditions.y + grown.conditions.h <= C.FOOTER_TOP - 8);
  assert.ok(C.overflow(s).includes('الشروط'));
  assert.equal(s.conditions[1].text, 'يحمل رخصة سارية');
  const p = C.buildPrompt(s);
  assert.match(p, /مدير معرض ثمين/);
  assert.match(p, /سعودي الجنسية/);
  assert.doesNotMatch(p, /يحمل رخصة سارية/);
  assert.match(p, /راتب شهري 3000 ريال/);
  assert.match(p, /HR.ALZAAD@ORG.SA/);
  assert.match(p, /شعار ثمين/);
  assert.match(p, /لا تضف أي عناصر/);
  assert.match(p, /التصميم المرجعي/);
  assert.match(p, /المحاذاة العمودية/);
  assert.match(p, /الخط Alexandria/);
  assert.doesNotMatch(p, /TJ Alexandria/);
  assert.match(p, /لون النقاط/);
  assert.match(p, /المسمى الوظيفي: الموضع/);
  assert.match(p, /تباعد الشروط/);
  s.showEmail = false;
  s.showConditions = false;
  const hidden = C.buildPrompt(s);
  assert.doesNotMatch(hidden, /الشروط الظاهرة فقط/);
  assert.doesNotMatch(hidden, /سعودي الجنسية/);
  assert.equal(C.nearestWeight('TJ Tajawal', 600), 500);
  assert.equal(C.nearestWeight('TJ Cairo', 600), 600);
  const styled = C.defaultState();
  styled.selected = 'conditions';
  C.applyStyle(styled, 'conditions', { size: 26, color: '#951A41' }, false);
  assert.equal(styled.conditions[0].style.size, 26);
  assert.equal(styled.conditions[3].style.color, '#1E2859');
  styled.styles.job.color = '#951A41';
  styled.styles.job.colorGrad = { ang: 20, span: 40 };
  styled.conditions[0].style.color = '#000000';
  C.normalizeFonts(styled);
  assert.equal(styled.styles.job.color, '#FFFFFF');
  assert.equal(styled.styles.job.colorGrad, null);
  assert.equal(styled.conditions[0].style.color, '#1E2859');
  assert.equal(styled.benefits[0].style.size, 31);
  assert.equal(C.styleTarget(styled, 'qr'), null);
  styled.boxes.job.x = -40;
  styled.boxes.job.w = 2000;
  C.clampStateBoxes(styled);
  assert.equal(styled.boxes.job.x, 0);
  assert.ok(styled.boxes.job.w <= 1440);
  assert.equal(normalizeAssetRel('thameen-job/./base.png'), 'thameen-job/base.png');
  assert.equal(isThameenJobAsset('thameen-job/foo/../base.png'), true);
  assert.equal(isThameenJobAsset('monthly/base.png'), false);
  assert.match(editor, /pointerdown/);
  assert.match(css, /#tjCv\{[^}]*touch-action:pan-y/);
  assert.match(css, /--tj-zoom-w/);
  assert.match(css, /--tj-vp-max/);
  assert.match(editor, /if \(mode\) ev\.preventDefault\(\)/);
  assert.match(editor, /window\.innerWidth !== lastWidth/);
  assert.match(css, /max-width:390px/);
  assert.match(editor, /class="cewrap"/);
  assert.match(editor, /class="cestage"/);
  assert.match(editor, /class="cectl"/);
  assert.match(editor, /ZadStickyPreview\.apply/);
  assert.doesNotMatch(editor, /لون النص/);
  assert.match(editor, /function colorPanel\(\) \{[\s\S]*?function activeBox/);
  assert.doesNotMatch(editor.slice(editor.indexOf('function colorPanel'), editor.indexOf('function activeBox')), /tjApply/);
  assert.match(editor, /لا يوجد لون قابل للتعديل لهذا العنصر/);
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(editor, /rows="1"/);
  assert.match(css, /#tjJob\{resize:none/);
  assert.match(editor, /setAttribute\('dir', 'rtl'\)/);
  assert.doesNotMatch(css, /#zchatFab/);
  assert.doesNotMatch(editor, /window\.addEventListener\('mouseup'/);
  assert.match(editor, /queueSave/);
  assert.doesNotMatch(css, /tj-drawer/);
  const canvas = {
    font: '',
    direction: 'rtl',
    textAlign: 'right',
    textBaseline: 'middle',
    globalAlpha: 1,
    fillStyle: '#000',
    measureText(text) { return { width: String(text || '').length * 16 }; },
    save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, fill() {}, stroke() {},
    fillRect() {}, drawImage() {}, clearRect() {}, arc() {}, moveTo() {}, lineTo() {}, arcTo() {}, rect() {},
    fillText() {}
  };
  const state = C.defaultState();
  const boxes = R.laidOut(state, canvas);
  const hit = R.hitTest(state, boxes.conditions.x + 40, boxes.conditions.y + 80, canvas);
  assert.ok(hit === 'conditions' || C.findItem(state, hit));
  const hitB = R.hitTest(state, boxes.benefits.x + 40, boxes.benefits.y + 80, canvas);
  assert.ok(hitB === 'benefits' || C.findItem(state, hitB));
  const grownState = C.defaultState();
  const before = R.laidOut(grownState, canvas).conditions.h;
  C.addItem(grownState, 'conditions', 'شرط إضافي أول');
  C.addItem(grownState, 'conditions', 'شرط إضافي ثان');
  const after = R.laidOut(grownState, canvas).conditions.h;
  assert.ok(after > before, 'الصندوق التلقائي يكبر مع بندين إضافيين');
  assert.equal(grownState.boxes.conditions.auto, true);
});

test('الصلاحيات: الموارد البشرية وثمين والمدير مسموحون، وغيرهم والإعلام والزائر ممنوعون', async () => {
  assert.equal(canAccessThameenJob(hr), true);
  assert.equal(canAccessThameenJob(thameen), true);
  assert.equal(canAccessThameenJob(admin), true);
  assert.equal(canAccessThameenJob({ role: 'staff', isActive: true, departments: '*' }), false);
  assert.equal(canAccessThameenJob({ role: 'staff', isActive: true, departments: '*' }, ['dept-finance']), false);
  assert.equal(canAccessThameenJob(finance), false);
  assert.equal(canAccessThameenJob(pmo), false);
  assert.equal(canAccessThameenJob(performance), false);
  assert.equal(canAccessThameenJob(media), false);
  assert.equal(canAccessThameenJob(null), false);
  const tpl = { id: 'thameen-job', visibility: ['sec-hr', 'dept-thameen'], status: 'published' };
  assert.equal(templateVisible(tpl, hr), true);
  assert.equal(templateVisible(tpl, finance), false);
  assert.equal(templateVisible(tpl, media), false);
  assert.equal(templateVisible(tpl, null), false);

  const call = async (staff, p = '/api/thameen-job') => {
    let out;
    await handleThameenJob(p, 'GET', {
      staff, root,
      json: (status, obj) => { out = { status, obj }; },
      send: (status, body) => { out = { status, body }; }
    });
    return out;
  };
  assert.equal((await call(null)).status, 401);
  assert.equal((await call(finance)).status, 403);
  assert.equal((await call(pmo)).status, 403);
  assert.equal((await call(performance)).status, 403);
  assert.equal((await call(media)).status, 403);
  assert.equal((await call(hr)).status, 200);
  assert.equal((await call(thameen)).status, 200);
  assert.equal((await call(admin)).status, 200);
  const art = await call(hr, '/api/thameen-job/artwork');
  assert.equal(art.status, 200);
  assert.equal(art.body.readUInt32BE(16), 1440);
  assert.equal(art.body.readUInt32BE(20), 2560);
  assert.equal((await call(finance, '/api/thameen-job/artwork')).status, 403);

  assert.match(html, /if \(v === 'thameen-job'\)/);
  assert.match(html, /sec-hr/);
  assert.match(html, /dept-thameen/);
  assert.doesNotMatch(html.slice(html.indexOf("if (v === 'thameen-job')"), html.indexOf("if (v === 'thameen-job')") + 520), /d === '\*'/);
  const gate = html.slice(html.indexOf("if (v === 'thameen-job')"), html.indexOf("if (v === 'thameen-job')") + 420);
  assert.equal(gate.includes('dept-performance'), false);
  assert.match(editor, /هذا القالب متاح للموارد البشرية ومدير ثمين ومدير النظام فقط/);
});

test('الباركود المولّد يُفك إلى الرابط المدخل، والتصدير بلا أدوات المحرر', async () => {
  const qrcode = globalThis.qrcode;
  assert.equal(typeof qrcode, 'function');
  const link = 'https://alzaad.org.sa/jobs/driver';
  const q = qrcode(0, 'M');
  q.addData(link);
  q.make();
  const n = q.getModuleCount();
  const scale = 8, quiet = 4;
  assert.match(readFileSync(new URL('../assets/thameen-job/thameen-job-render.js', import.meta.url), 'utf8'), /const quiet = 4/);
  const size = (n + quiet * 2) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const mx = Math.floor(x / scale) - quiet, my = Math.floor(y / scale) - quiet;
    const dark = mx >= 0 && my >= 0 && mx < n && my < n && q.isDark(my, mx);
    const i = (y * size + x) * 4;
    const v = dark ? 0 : 255;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = v;
    pixels[i + 3] = 255;
  }
  const sandbox = { module: { exports: {} }, exports: {} };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(readFileSync(new URL('./vendor/jsQR.js', import.meta.url), 'utf8'), sandbox);
  const jsQR = sandbox.module.exports;
  const decoded = jsQR(pixels, size, size);
  assert.ok(decoded, 'تعذّر فك الباركود');
  assert.equal(decoded.data, link);
  assert.match(editor, /format: \[1440, 2560\]/);
  assert.match(editor, /vendor\/jspdf\.umd\.min\.js/);
  assert.doesNotMatch(editor, /cdnjs\.cloudflare\.com/);
  assert.equal(C.draftKey('hr@example.com'), 'zad-thameen-job-draft:hr@example.com');
  assert.match(editor, /C\.draftKey/);
  const s = C.defaultState();
  s.jobTitle = 'محاسب';
  s.email = 'jobs@example.com';
  C.resetElement(s, 'job');
  assert.equal(s.jobTitle, 'محاسب');
  C.resetElement(s, 'email');
  assert.equal(s.email, 'jobs@example.com');
  assert.match(editor, /width = C.W/);
  assert.ok(!/A\+|A−/.test(editor));
  assert.ok(!/border-(right|left|inline-start):\s*\d+px solid #951A41/.test(css));
  const base = readFileSync(new URL('../assets/thameen-job/base.png', import.meta.url));
  assert.equal(base.readUInt32BE(16), 1440);
  assert.equal(base.readUInt32BE(20), 2560);
});

function draftStore() {
  const drafts = new Map();
  return {
    drafts,
    async getSetting() { return null; },
    async getThameenJobDraft(email) { return drafts.has(email) ? drafts.get(email) : null; },
    async setThameenJobDraft(email, data) { drafts.set(email, JSON.parse(JSON.stringify(data))); }
  };
}

async function callDraft(staff, method, store, extra = {}) {
  let out;
  const query = extra.query || new URLSearchParams();
  const headers = extra.headers || {};
  await handleThameenJob('/api/thameen-job/draft', method, {
    staff, root, store, sameOrigin: extra.sameOrigin !== false,
    query,
    header: (name) => headers[String(name || '').toLowerCase()] || headers[name] || '',
    readJson: async () => extra.body || {},
    json: (status, obj) => { out = { status, obj }; },
    send: (status, body) => { out = { status, body }; }
  });
  return out;
}

test('ملكية المسودة: القراءة والكتابة ببريد الجلسة فقط حتى مع بريد آخر في الطلب', async () => {
  const store = draftStore();
  const staffA = { role: 'staff', isActive: true, departments: ['sec-hr'], email: 'hr.a@example.com' };
  const staffB = { role: 'staff', isActive: true, departments: ['dept-thameen'], email: 'th.b@example.com' };
  const draftA = { jobTitle: 'مسودة أ', conditions: [{ text: 'أ' }] };
  const draftB = { jobTitle: 'مسودة ب', conditions: [{ text: 'ب' }] };
  await store.setThameenJobDraft('hr.a@example.com', draftA);
  await store.setThameenJobDraft('th.b@example.com', draftB);

  const spoof = {
    query: new URLSearchParams({ email: 'th.b@example.com' }),
    headers: { 'x-email': 'th.b@example.com', 'x-staff-email': 'th.b@example.com' },
    body: { email: 'th.b@example.com', draft: { jobTitle: 'محاولة', conditions: [] } }
  };
  const gotA = await callDraft(staffA, 'GET', store, spoof);
  assert.equal(gotA.status, 200);
  assert.deepEqual(gotA.obj.draft, draftA);
  const gotB = await callDraft(staffB, 'GET', store, {
    query: new URLSearchParams({ email: 'hr.a@example.com' }),
    headers: { 'x-email': 'hr.a@example.com' },
    body: { email: 'hr.a@example.com' }
  });
  assert.equal(gotB.status, 200);
  assert.deepEqual(gotB.obj.draft, draftB);

  const saved = { jobTitle: 'حفظ أ', conditions: [{ text: 'شرط أ' }] };
  const putA = await callDraft(staffA, 'PUT', store, {
    query: new URLSearchParams({ email: 'th.b@example.com' }),
    headers: { 'x-email': 'th.b@example.com' },
    body: { email: 'th.b@example.com', draft: saved }
  });
  assert.equal(putA.status, 200);
  assert.deepEqual(await store.getThameenJobDraft('hr.a@example.com'), saved);
  assert.deepEqual(await store.getThameenJobDraft('th.b@example.com'), draftB);
});

test('المسودة ترفض غير المخوّلين بـ 403 على القراءة والحفظ', async () => {
  const store = draftStore();
  await store.setThameenJobDraft('fin@example.com', { jobTitle: 'سري', conditions: [] });
  const denied = [
    { role: 'staff', isActive: true, departments: ['dept-finance'], email: 'fin@example.com' },
    { role: 'staff', isActive: true, departments: ['sec-pmo'], email: 'pmo@example.com' },
    { role: 'media', isActive: true, departments: ['sec-media'], email: 'media@example.com' },
    { role: 'staff', isActive: true, departments: '*', email: 'star@example.com' }
  ];
  for (const staff of denied) {
    assert.equal((await callDraft(staff, 'GET', store)).status, 403);
    assert.equal((await callDraft(staff, 'PUT', store, { body: { draft: { jobTitle: 'x', conditions: [] } } })).status, 403);
  }
  assert.equal((await callDraft(null, 'GET', store)).status, 401);
  assert.equal(store.drafts.has('fin@example.com'), true);
  assert.equal((await store.getThameenJobDraft('fin@example.com')).jobTitle, 'سري');
});

test('حدود المسودة: 2001 حرفًا وصورة كبيرة مسموحة تُحفظان، والتجاوز يُرفض', async () => {
  const store = draftStore();
  const staffA = { role: 'staff', isActive: true, departments: ['sec-hr'], email: 'hr.a@example.com' };
  const ok = await callDraft(staffA, 'PUT', store, { body: { draft: { jobTitle: 'سائق', conditions: [{ text: 'سعودي الجنسية' }] } } });
  assert.equal(ok.status, 200);
  const longField = await callDraft(staffA, 'PUT', store, { body: { draft: { jobTitle: 'س'.repeat(2001), conditions: [] } } });
  assert.equal(longField.status, 200);
  assert.equal((await store.getThameenJobDraft('hr.a@example.com')).jobTitle.length, 2001);
  const image = 'data:image/png;base64,' + 'A'.repeat(950000);
  const withImage = await callDraft(staffA, 'PUT', store, { body: { draft: { jobTitle: 'سائق', conditions: [], qr: { image } } } });
  assert.equal(withImage.status, 200);
  assert.equal((await store.getThameenJobDraft('hr.a@example.com')).qr.image.length, image.length);
  const tooLong = await callDraft(staffA, 'PUT', store, { body: { draft: { jobTitle: 'س'.repeat(10001), conditions: [] } } });
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.obj.error, 'draft_too_large');
  const bulky = { jobTitle: 'سائق', conditions: [], qr: { image: 'data:image/png;base64,' + 'B'.repeat(2 * 1024 * 1024) } };
  const tooBig = await callDraft(staffA, 'PUT', store, { body: { draft: bulky } });
  assert.equal(tooBig.status, 400);
  assert.equal(tooBig.obj.error, 'draft_too_large');
  assert.equal((await store.getThameenJobDraft('hr.a@example.com')).qr.image.length, image.length);
});

test('المسار الحقيقي عبر التطبيق يعزل مسودة كل موظف ويرفض غير المخوّل', async () => {
  const tokenA = 'A'.repeat(43);
  const tokenB = 'B'.repeat(43);
  const tokenF = 'F'.repeat(43);
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const people = {
    a: { id: 'hra', email: 'hr.a@example.com', name: 'موارد أ', role: 'staff', departments: ['sec-hr'], isActive: true },
    b: { id: 'thb', email: 'th.b@example.com', name: 'ثمين ب', role: 'staff', departments: ['dept-thameen'], isActive: true },
    f: { id: 'fin', email: 'fin@example.com', name: 'مالية', role: 'staff', departments: ['dept-finance'], isActive: true }
  };
  const tokens = { [sha256Hex(tokenA)]: people.a, [sha256Hex(tokenB)]: people.b, [sha256Hex(tokenF)]: people.f };
  const drafts = new Map();
  const store = {
    async findSession(hash, now) {
      const staff = tokens[hash];
      if (!staff) return null;
      return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
    },
    async findStaff(id) { return Object.values(people).find((s) => s.id === id) || null; },
    async getSetting() { return null; },
    async getThameenJobDraft(email) { return drafts.has(email) ? drafts.get(email) : null; },
    async setThameenJobDraft(email, data) { drafts.set(email, JSON.parse(JSON.stringify(data))); }
  };
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  const app = createApp({ cfg, content: loadContent(root), store, root, log: createLogger('error', { write() {} }) });
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const hdr = (token, extra = {}) => ({
    cookie: 'art_session=' + token,
    'x-requested-with': 'zad',
    'sec-fetch-site': 'same-origin',
    Accept: 'application/json',
    ...extra
  });
  try {
    const putA = await fetch(base + '/api/thameen-job/draft', {
      method: 'PUT', headers: hdr(tokenA, { 'content-type': 'application/json' }),
      body: JSON.stringify({ email: people.b.email, draft: { jobTitle: 'من أ', conditions: [{ text: 'أ' }] } })
    });
    assert.equal(putA.status, 200);
    const putB = await fetch(base + '/api/thameen-job/draft', {
      method: 'PUT', headers: hdr(tokenB, { 'content-type': 'application/json' }),
      body: JSON.stringify({ email: people.a.email, draft: { jobTitle: 'من ب', conditions: [{ text: 'ب' }] } })
    });
    assert.equal(putB.status, 200);
    assert.equal(drafts.get(people.a.email).jobTitle, 'من أ');
    assert.equal(drafts.get(people.b.email).jobTitle, 'من ب');

    const getA = await fetch(base + '/api/thameen-job/draft?email=' + encodeURIComponent(people.b.email), {
      headers: hdr(tokenA, { 'x-email': people.b.email, 'x-staff-email': people.b.email })
    });
    assert.equal(getA.status, 200);
    assert.equal((await getA.json()).draft.jobTitle, 'من أ');

    const denyGet = await fetch(base + '/api/thameen-job/draft?email=' + encodeURIComponent(people.a.email), {
      headers: hdr(tokenF, { 'x-email': people.a.email })
    });
    assert.equal(denyGet.status, 403);
    const denyPut = await fetch(base + '/api/thameen-job/draft', {
      method: 'PUT', headers: hdr(tokenF, { 'content-type': 'application/json' }),
      body: JSON.stringify({ email: people.a.email, draft: { jobTitle: 'اختراق', conditions: [] } })
    });
    assert.equal(denyPut.status, 403);
    assert.equal(drafts.get(people.a.email).jobTitle, 'من أ');
  } finally {
    srv.close();
  }
});

test('المسودة التالفة تُطبَّع إلى حالة افتراضية بلا رمي', () => {
  const broken = [
    null,
    'نص',
    12,
    [],
    { conditions: 'تالف', styles: null, boxes: 1, sections: 'x' },
    { conditions: [{ text: 9, style: null }], styles: { job: null }, boxes: { job: 'bad' } },
    { jobTitle: 3, email: {}, qr: 'bad', conditions: [null, { text: 'بند' }] }
  ];
  for (const raw of broken) {
    const state = C.normalizeDraft(raw);
    assert.equal(typeof state.jobTitle, 'string');
    assert.ok(Array.isArray(state.conditions));
    assert.ok(state.styles && state.styles.job && state.styles.job.font);
    assert.ok(state.boxes && state.boxes.job);
    assert.ok(state.sections && state.sections.conditions);
    assert.doesNotThrow(() => C.layoutBoxes(state));
    assert.doesNotThrow(() => C.buildPrompt(state));
    assert.doesNotThrow(() => C.overflow(state));
  }
  const kept = C.normalizeDraft({ jobTitle: 'محاسب', conditions: [{ id: 'c1', text: 'شرط محفوظ', hidden: false }] });
  assert.equal(kept.jobTitle, 'محاسب');
  assert.equal(kept.conditions[0].text, 'شرط محفوظ');
  assert.equal(kept.conditions[0].style.size, 31);
  assert.match(editor, /C\.normalizeDraft/);
});

test('تحميل المسودة يحفظ كل الحقول بما فيها التدرج والصورة', () => {
  const state = C.defaultState();
  state.jobTitle = 'محاسب ميداني';
  state.email = 'jobs@example.com';
  state.showQr = true;
  state.qr = { mode: 'image', link: '', image: 'data:image/png;base64,QUJD', name: 'qr.png' };
  state.boxes.job.fillGrad = { ang: 20, span: 40 };
  state.boxes.conditions.fillGrad = { ang: 90, span: 58 };
  state.boxes.benefits.fillGrad = null;
  state.sections.conditions.bullets.colorGrad = { ang: 15, span: 50 };
  state.sections.benefits.bullets.colorGrad = { ang: 200, span: 30 };
  state.styles.job.colorGrad = { ang: 10, span: 40 };
  state.conditions[0].style.colorGrad = { ang: 5, span: 20 };
  state.gaps.boxes = 28;
  state.selected = 'conditions';
  state.applyAll = true;
  const saved = C.clone(state);
  const loaded = C.normalizeDraft(saved);
  assert.deepEqual(loaded, saved);
  const again = C.normalizeDraft(C.clone(loaded));
  assert.deepEqual(again, saved);
});

test('فشل الحفظ التلقائي يظهر رسالة عربية ولا يُبتلع بصمت', () => {
  const saveFn = editor.slice(editor.indexOf('function saveDraft'), editor.indexOf('async function loadDraft'));
  assert.match(saveFn, /note\('تعذّر حفظ المسودة على الخادم.'\)/);
  assert.doesNotMatch(saveFn, /else if \(explicit && r\.status !== 503/);
  assert.doesNotMatch(saveFn, /if \(explicit && !staticHost\(\)\) note\('تعذّر حفظ المسودة على الخادم.'\)/);
  assert.match(saveFn, /else if \(serverOk \|\| !serverTried\) \{\s*note\(''\);/);
});

test('المسار الحقيقي يرفض جسم المسودة الأكبر من حد الطلب', async () => {
  const tokenA = 'A'.repeat(43);
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const staff = { id: 'hra', email: 'hr.a@example.com', name: 'موارد أ', role: 'staff', departments: ['sec-hr'], isActive: true };
  const store = {
    async findSession(hash, now) {
      if (hash !== sha256Hex(tokenA)) return null;
      return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
    },
    async findStaff(id) { return id === staff.id ? staff : null; },
    async getSetting() { return null; },
    async getThameenJobDraft() { return null; },
    async setThameenJobDraft() { throw new Error('should_not_write'); }
  };
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  const app = createApp({ cfg, content: loadContent(root), store, root, log: createLogger('error', { write() {} }) });
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const huge = JSON.stringify({ draft: { jobTitle: 'سائق', conditions: [], pad: 'x'.repeat(2 * 1024 * 1024) } });
    const r = await fetch(base + '/api/thameen-job/draft', {
      method: 'PUT',
      headers: {
        cookie: 'art_session=' + tokenA,
        'x-requested-with': 'zad',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json'
      },
      body: huge
    });
    assert.ok(r.status === 400 || r.status === 413);
  } finally {
    srv.close();
  }
});

const DB = process.env.TEST_DATABASE_URL;
const skipDb = !DB && 'TEST_DATABASE_URL غير مضبوط';

test('PostgreSQL: قراءة المسودة وكتابتها معزولتان ببريد المالك', { skip: skipDb }, async () => {
  const admin = createPool({ databaseUrl: DB });
  const schema = 'thameen_job_draft_test';
  let pool;
  try {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(DB);
    url.searchParams.set('options', `-csearch_path=${schema}`);
    pool = createPool({ databaseUrl: url.toString() });
    await migrate(pool, createLogger('error', { write() {} }));
    const applied = await pool.query('SELECT version FROM art_schema_migrations WHERE version = $1', ['020_thameen_job_drafts.sql']);
    assert.equal(applied.rowCount, 1);
    const store = createStore(pool);
    const emailA = 'hr.a@example.com';
    const emailB = 'th.b@example.com';
    await store.setThameenJobDraft(emailA, { jobTitle: 'مسودة أ', owner: 'a' });
    await store.setThameenJobDraft(emailB, { jobTitle: 'مسودة ب', owner: 'b' });
    assert.deepEqual(await store.getThameenJobDraft(emailA), { jobTitle: 'مسودة أ', owner: 'a' });
    assert.deepEqual(await store.getThameenJobDraft(emailB), { jobTitle: 'مسودة ب', owner: 'b' });
    await store.setThameenJobDraft(emailA, { jobTitle: 'تحديث أ', owner: 'a2' });
    assert.deepEqual(await store.getThameenJobDraft(emailA), { jobTitle: 'تحديث أ', owner: 'a2' });
    assert.deepEqual(await store.getThameenJobDraft(emailB), { jobTitle: 'مسودة ب', owner: 'b' });
    const rows = await pool.query('SELECT email, data FROM art_thameen_job_drafts ORDER BY email');
    assert.equal(rows.rowCount, 2);
    assert.equal(rows.rows[0].email, emailA);
    assert.equal(rows.rows[1].email, emailB);
    assert.equal((await store.getThameenJobDraft('other@example.com')), null);
  } finally {
    if (pool) await pool.end();
    try { await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); } catch {}
    await admin.end();
  }
});
