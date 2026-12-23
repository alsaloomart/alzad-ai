/**
 * مكتبة الخطابات الجاهزة: الملفات الأصلية كما هي، وحقول كل خطاب من نصه،
 * ومنع الإصدار إذا نقص حقل، وملف وورد وPDF لموظفي قسم السكرتير.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';
import { sha256Hex } from '../server/muwahid.mjs';
import {
  FOLDERS, LETTERS, STORED_ONLY, offeredLetters, canUseLetters, findLetters, missingFields, readValues, replacementPairs, publicCatalog
} from '../server/letters-catalog.mjs';
import { renderLetter } from '../server/letters.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

function docxText(buf) {
  const dir = mkdtempSync(path.join(tmpdir(), 'zad-letter-'));
  const file = path.join(dir, 't.docx');
  writeFileSync(file, buf);
  const xml = execFileSync('unzip', ['-p', file, 'word/document.xml']);
  return xml.toString('utf8').replace(/<[^>]+>/g, '');
}

test('ملفات المكتبة والورق الرسمي محفوظة بايتًا بايت', () => {
  const sums = readFileSync(path.join(root, 'letters/SHA256SUMS'), 'utf8').trim().split('\n');
  assert.ok(sums.length >= 42);
  for (const line of sums) {
    const [hex, rel] = line.split(/  (.+)/);
    const buf = readFileSync(path.join(root, 'letters', rel));
    assert.equal(createHash('sha256').update(buf).digest('hex'), hex, rel);
  }
  assert.ok(STORED_ONLY.length >= 3);
  for (const item of STORED_ONLY) assert.ok(sums.some((l) => l.endsWith(item.path)));
});

test('اثنا عشر مجلدًا، والوارد غير معروض، والترقية نموذج واحد، والمكرر لا يُعرض', () => {
  assert.ok(FOLDERS.length > 12);
  assert.deepEqual(FOLDERS.slice(0, 12).map((f) => f.name), [
    'التقرير السنوي', 'العمومية', 'تهنئة ترقية', 'خطابات الشكر الواردة', 'دعوة زيارة',
    'شكر إهداء', 'شكر حضور', 'شكر دعم', 'شكر دعوة حفل', 'شكر شريك', 'طلب دعم', 'طلب قاعة أو مسرح'
  ]);
  assert.deepEqual(FOLDERS.find((f) => f.id === 'incoming').letters, []);
  assert.deepEqual(FOLDERS.find((f) => f.id === 'promotion').letters, ['promotion']);
  assert.equal(LETTERS.promotion.file.includes('مستند'), false);
  const support = FOLDERS.find((f) => f.id === 'thanks-support').letters;
  assert.deepEqual(support, ['support-appliances', 'support-baskets', 'support-chicken', 'support-report']);
  assert.equal(offeredLetters().length, 29);
  const pub = publicCatalog();
  assert.equal(pub.folders.length, 24);
  assert.equal(pub.folders.some((f) => f.name === 'خطابات الشكر الواردة'), false);
});

test('حقول كل خطاب من نصه، والمكتوب مسبقًا يعود كما هو إن بقي', () => {
  const seen = new Map();
  for (const letter of offeredLetters()) {
    assert.ok(letter.fields.length >= 1, letter.id);
    for (const field of letter.fields) {
      assert.equal(field.required, true, letter.id + ' ' + field.id);
      if (field.prefill) assert.equal(field.render(field.prefill), field.find, letter.id + ' ' + field.label);
      const key = letter.id + ':' + (field.find || field.afterLabel);
      assert.equal(seen.has(key), false);
      seen.set(key, letter.id);
    }
  }
  assert.notDeepEqual(LETTERS['support-appliances'].fields.map((f) => f.find), LETTERS['support-baskets'].fields.map((f) => f.find));
  assert.notDeepEqual(LETTERS['support-chicken'].fields.map((f) => f.find), LETTERS['support-baskets'].fields.map((f) => f.find));
  assert.equal(LETTERS['request-staff'].fields.some((f) => f.label === 'عدد الموظفين'), true);
  assert.equal(LETTERS['request-eid'].fields.some((f) => f.label === 'اسم المبادرة'), true);
  assert.equal(offeredLetters().some((l) => l.id === 'salafa'), true);
  assert.equal(offeredLetters().some((l) => l.file.endsWith('مستند.docx')), false);
});

test('النقص يسمي الحقول ويمنع الأزواج، والصلاحية لقسم السكرتير ولمن يرى كل الأقسام', () => {
  const letter = LETTERS.visit;
  assert.deepEqual(missingFields(letter, readValues(letter, {})), ['اسم الجهة أو المخاطب']);
  assert.deepEqual(missingFields(letter, readValues(letter, { addressee: '   ' })), ['اسم الجهة أو المخاطب']);
  assert.deepEqual(missingFields(letter, readValues(letter, { addressee: 'بلدية بريدة' })), []);
  const attend = LETTERS['thanks-attend'];
  assert.deepEqual(missingFields(attend, readValues(attend, { addressee: 'جهة' })), ['اسم الفعالية أو اللقاء', 'تاريخ الإقامة']);
  const sec = { role: 'staff', isActive: true, departments: ['sec-secretary'] };
  const mediaStaff = { role: 'staff', isActive: true, departments: ['sec-media'] };
  const fund = { role: 'staff', isActive: true, departments: ['sec-fundraising'] };
  assert.equal(canUseLetters(sec), true);
  assert.equal(canUseLetters({ role: 'admin', isActive: true, departments: [] }), true);
  assert.equal(canUseLetters({ role: 'media', isActive: true, departments: ['sec-media'] }), true);
  assert.equal(canUseLetters({ role: 'staff', isActive: true, departments: ['dept-comm'] }), true);
  assert.equal(canUseLetters(mediaStaff), false);
  assert.equal(canUseLetters(fund), false);
  assert.equal(canUseLetters({ role: 'staff', isActive: false, departments: ['sec-secretary'] }), false);
  assert.equal(canUseLetters(null), false);
});

test('التعبئة تبقي نص الخطاب وتستبدل موضعه فقط', async () => {
  const visit = LETTERS.visit;
  const values = readValues(visit, { addressee: 'مؤسسة الراجحي' });
  const { docx } = await renderLetter(root, visit, values, ['docx']);
  const text = docxText(docx);
  assert.match(text, /مؤسسة الراجحي/);
  assert.equal(text.includes('...............................'), false);
  assert.equal((text.match(/السلام عليكم ورحمة الله وبركاته وبعد/g) || []).length, 2);
  assert.match(text, /موسى بن عبد الله اليحيى/);
  const appliances = LETTERS['support-appliances'];
  const filled = readValues(appliances, { name: 'أبو سعد', program: 'برنامج الماء', qty: '12', kind: 'جهاز' });
  const out = docxText((await renderLetter(root, appliances, filled, ['docx'])).docx);
  assert.match(out, /أبو سعد/);
  assert.match(out, /برنامج الماء/);
  assert.equal(out.includes('شركة دواجن الوطنية'), false);
  assert.equal(out.includes('١٣٠٠'), false);
  assert.match(out, /موسى بن عبد الله اليحيى/);
  const asm = LETTERS.assembly;
  const asmText = docxText((await renderLetter(root, asm, readValues(asm, { link: asm.fields[0].prefill }), ['docx'])).docx);
  assert.match(asmText, /ىالجمعية العمومية/);
  assert.doesNotMatch(asmText, /الصفحة الثانية:/);
  assert.doesNotMatch(asmText, /الصفحة الثالثة:/);
  assert.match(asmText, /رابط نموذج طلب العضوية الإلكتروني/);
  const annual = docxText((await renderLetter(root, LETTERS.annual, readValues(LETTERS.annual, { year: '2025' }), ['docx'])).docx);
  assert.match(annual, /لعام 2025/);
  assert.match(annual, /2030/);
});

test('PDF يفتح عربيًا وعلى الورق الرسمي', { timeout: 120000 }, async () => {
  const visit = LETTERS.visit;
  const { pdf } = await renderLetter(root, visit, readValues(visit, { addressee: 'مؤسسة الراجحي' }), ['pdf']);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.length > 20000);
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'zad-pdf-')), 'letter.pdf');
  writeFileSync(file, pdf);
  const txt = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
  assert.match(txt, /الراجحي/);
  assert.match(txt, /موسى/);
  assert.match(txt, /وبعد/);
});

test('الواجهة فيها الاختيار والتنبيه وزرّا التحميل والمعاينة اللاصقة', () => {
  assert.match(html, /مكتبة الخطابات الجاهزة/);
  assert.match(html, /تحميل PDF/);
  assert.match(html, /تحميل ملف وورد/);
  assert.match(html, /تعذّر إصدار الخطاب\. الحقول المطلوبة الناقصة/);
  assert.match(html, /تحديث المعاينة/);
  assert.match(html, /المسافة البادئة للفقرة/);
  assert.match(html, /id="secLetters"/);
  assert.match(html, /cestage ltr-stage/);
  assert.match(html, /ZadStickyPreview\.apply/);
  assert.match(html, /if\(k==='sec-secretary'&&window\.ZadLetters\)ZadLetters\.show\(\)/);
  assert.match(html, /نص الخطاب/);
  assert.match(html, /توقيع المدير التنفيذي/);
  assert.match(html, /التباعد بين الأسطر/);
  assert.match(html, /سماكة الخط/);
  assert.match(html, /تحميل PDF/);
  assert.match(html, /تحميل ملف وورد/);
  assert.match(html, /ltr-hold/);
  assert.match(html, /role="alert"/);
});

test('الخادم يمنع الزائر ويمنح السكرتير الكتالوج ويمنع الملف الناقص', async () => {
  const token = 'L'.repeat(43);
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const staff = { id: 'sec1', email: 'sec@alzaad.org.sa', name: 'سكرتير', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const store = {
    async findSession(hash, now) {
      if (hash !== sha256Hex(token)) return null;
      return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
    },
    async findStaff(id) { return id === staff.id ? staff : null; }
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
  const call = (url, opt = {}) => fetch(base + url, opt);
  try {
    const bare = await call('/api/letters');
    assert.equal(bare.status, 403);
    const anon = await call('/api/letters', { headers: { 'x-requested-with': 'zad' } });
    assert.equal(anon.status, 401);
    const cookie = 'art_session=' + token;
    const ok = await call('/api/letters', { headers: { 'x-requested-with': 'zad', cookie } });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.title, 'مكتبة الخطابات الجاهزة');
    assert.equal(body.folders.some((f) => f.name === 'خطابات الشكر الواردة'), false);
    const bad = await call('/api/letters/visit/docx', {
      method: 'POST', headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ values: {} })
    });
    assert.equal(bad.status, 200);
    const warnRaw = bad.headers.get('X-Zad-Missing-Fields');
    assert.ok(warnRaw);
    const warn = JSON.parse(decodeURIComponent(warnRaw));
    assert.deepEqual(warn.missing, ['اسم الجهة أو المخاطب']);
  } finally {
    srv.close();
  }
});

test('المساعد يجد سلفة وتعميد ولا يخترع صيغة غائبة', () => {
  assert.deepEqual(findLetters('سلفة').map((l) => l.id), ['salafa']);
  assert.deepEqual(findLetters('تعميد').map((l) => l.id), ['tameed']);
  assert.deepEqual(findLetters('صيغة ليست موجودة'), []);
  assert.equal(findLetters('').length, 0);
});

test('سلفة وتعميد يبقيان الصياغة الأصلية وعلى صفحة A4', async () => {
  const salafa = LETTERS.salafa;
  const values = readValues(salafa, {
    addressee: salafa.fields.find((f) => f.id === 'addressee').prefill,
    amount: '70,000',
    amountWords: 'سبعون ألف ريال فقط لا غير',
    applicant: 'سعد بن محمد'
  });
  const { docx } = await renderLetter(root, salafa, values, ['docx']);
  const xml = execFileSync('unzip', ['-p', (() => { const f = path.join(mkdtempSync(path.join(tmpdir(), 'zad-a4-')), 'a.docx'); writeFileSync(f, docx); return f; })(), 'word/document.xml']).toString('utf8');
  const text = xml.replace(/<[^>]+>/g, '');
  assert.match(text, /سعد بن محمد/);
  assert.match(text, /آمـــل أن يصلكم/);
  assert.match(text, /سبعون ألف ريال فقط لا غير/);
  assert.match(xml, /w:w="11906"/);
  assert.match(xml, /w:h="16838"/);
  const tameed = LETTERS.tameed;
  const tvals = readValues(tameed, { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' });
  const txml = docxText((await renderLetter(root, tameed, tvals, ['docx'])).docx);
  assert.match(txml, /ميلر أمير المنطقة من المواطنة\/ اجةود بنت مصلح العرماني/);
  assert.match(txml, /وانتم تنعمون/);
  assert.equal(readFileSync(path.join(root, 'letters/library/نمذجة/مستند.docx')).length > 0, true);
  assert.equal(offeredLetters().some((l) => l.file === 'نمذجة/مستند.docx'), false);
});

test('نص السكرتير والتوقيع والتباعد يصدران في النسخة دون المساس بملف الأصل', async () => {
  const tameed = LETTERS.tameed;
  const before = createHash('sha256').update(readFileSync(path.join(root, 'letters/library', tameed.file))).digest('hex');
  const values = readValues(tameed, { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' });
  const composed = await renderLetter(root, tameed, values, ['text']);
  assert.match(composed.text, /السلمان للطباعة/);
  assert.match(composed.text, /المدير التنفيذي/);
  const edited = composed.text.replace('السلمان للطباعة', 'مطبعة السكرتير');
  const { docx } = await renderLetter(root, tameed, values, ['docx'], {
    body: edited, signature: { dx: 400, dy: 600 }, lineSpacing: 150
  });
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'zad-edit-')), 'a.docx');
  writeFileSync(file, docx);
  const xml = execFileSync('unzip', ['-p', file, 'word/document.xml']).toString('utf8');
  const text = xml.replace(/<[^>]+>/g, '');
  assert.match(text, /مطبعة السكرتير/);
  assert.equal(text.includes('السلمان للطباعة'), false);
  assert.match(text, /المدير التنفيذي/);
  assert.match(xml, /w:line="360"/);
  assert.match(xml, /w:x="400"/);
  const heavy = await renderLetter(root, tameed, values, ['docx'], { body: edited, fontWeight: 700 });
  const light = await renderLetter(root, tameed, values, ['docx'], { body: edited, fontWeight: 400 });
  const heavyXml = execFileSync('unzip', ['-p', (() => { const f = path.join(mkdtempSync(path.join(tmpdir(), 'zad-wt-')), 'a.docx'); writeFileSync(f, heavy.docx); return f; })(), 'word/document.xml']).toString('utf8');
  const lightXml = execFileSync('unzip', ['-p', (() => { const f = path.join(mkdtempSync(path.join(tmpdir(), 'zad-wt-')), 'a.docx'); writeFileSync(f, light.docx); return f; })(), 'word/document.xml']).toString('utf8');
  assert.match(heavyXml, /AL-Mohanad Bold/);
  assert.match(heavyXml, /<w:b\/>/);
  assert.match(lightXml, /w:cs="AL-Mohanad"/);
  assert.equal(lightXml.includes('w:cs="AL-Mohanad Bold"'), false);
  const extra = await renderLetter(root, tameed, values, ['docx'], { body: edited, fontWeight: 800 });
  const extraXml = execFileSync('unzip', ['-p', (() => { const f = path.join(mkdtempSync(path.join(tmpdir(), 'zad-wt-')), 'a.docx'); writeFileSync(f, extra.docx); return f; })(), 'word/document.xml']).toString('utf8');
  assert.match(extraXml, /AL-Mohanad Extra Bold/);
  assert.match(extraXml.replace(/<[^>]+>/g, ''), /مطبعة السكرتير/);
  const plainXml = execFileSync('unzip', ['-p', file, 'word/document.xml']).toString('utf8');
  assert.match(plainXml, /w:ascii="AL-Mohanad Bold"/);
  assert.match(heavyXml.replace(/<[^>]+>/g, ''), /مطبعة السكرتير/);
  assert.match(lightXml.replace(/<[^>]+>/g, ''), /مطبعة السكرتير/);
  assert.match(xml, /w:y="600"/);
  const after = createHash('sha256').update(readFileSync(path.join(root, 'letters/library', tameed.file))).digest('hex');
  assert.equal(after, before);
});

test('المعاينة تظهر على الورق الرسمي فور الاختيار، وبجانب كل خطاب أيقونة', () => {
  assert.match(html, /ltr-sheet/);
  assert.match(html, /\/letter-assets\/letterhead\.jpg/);
  assert.match(html, /الورق الرسمي لجمعية الزاد/);
  assert.match(html, /AL-Mohanad-Bold\.ttf/);
  assert.match(html, /unicode-range:U\+0030-0039/);
  assert.equal(html.includes('جارٍ تجهيز المعاينة'), false);
  assert.equal(html.includes('/preview'), false);
  assert.match(html, /drawSheet\(\)/);
  assert.equal(html.includes("replace(/\\u00A0/g,' ')"), true);
  assert.match(html, /unicode-range:U\+0000-009F,U\+00A1-10FFFF/);
  assert.match(html, /letterhead\.jpg/);
  assert.equal(html.includes("is-plain"), false);
  assert.equal(html.includes('بلا ورق رسمي'), false);
  assert.match(html, /zad-stick-stack \.ltr-sheet\{height:34vh;width:auto;max-width:100%;max-height:34vh/);
  assert.match(html, /ZadStickyPreview\.apply\(host\)/);
  const iconKey = (id) => (/^[A-Za-z_][\w]*$/.test(id) ? id + ":'<" : "'" + id + "':'<");
  const pub = publicCatalog();
  for (const folder of pub.folders) {
    assert.match(html, new RegExp(iconKey(folder.id)), folder.id);
    for (const letter of folder.letters) assert.match(html, new RegExp(iconKey(letter.id)), letter.id);
  }
});

test('ورق الخطاب وخط المهند يُقدَّمان دون جلسة، ونص المعاينة لا يمر بليبر أوفيس', async () => {
  const token = 'P'.repeat(43);
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const staff = { id: 'sec1', email: 'sec@alzaad.org.sa', name: 'سكرتير', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const store = {
    async findSession(hash, now) {
      if (hash !== sha256Hex(token)) return null;
      return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
    },
    async findStaff(id) { return id === staff.id ? staff : null; }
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
  const call = (url, opt = {}) => fetch(base + url, opt);
  try {
    const img = await call('/letter-assets/letterhead.jpg');
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    const jpeg = Buffer.from(await img.arrayBuffer());
    assert.equal(jpeg[0], 0xff);
    assert.equal(jpeg[1], 0xd8);
    assert.ok(jpeg.length > 20000);
    const font = await call('/letter-assets/AL-Mohanad-Bold.ttf');
    assert.equal(font.status, 200);
    assert.equal(font.headers.get('content-type'), 'font/ttf');
    const missing = await call('/letter-assets/../letters/letterhead.docx');
    assert.equal(missing.status, 404);
    const cookie = 'art_session=' + token;
    const started = Date.now();
    const text = await call('/api/letters/visit/text', {
      method: 'POST',
      headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ values: { addressee: '' } })
    });
    assert.equal(text.status, 200);
    const body = await text.json();
    assert.match(body.text, /جمعية الزاد/);
    assert.match(body.text, /موسى بن عبد الله اليحيى/);
    assert.ok(Date.now() - started < 4000, 'text preview stayed on the fast path');
  } finally {
    srv.close();
  }
});

test('ملف وورد الصادر يحمل صورة الورق الرسمي ولا يبقي مسافة لا فاصلة', async () => {
  const visit = LETTERS.visit;
  const values = readValues(visit, { addressee: 'بلدية بريدة' });
  const { docx } = await renderLetter(root, visit, values, ['docx']);
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'zad-lh-')), 'a.docx');
  writeFileSync(file, docx);
  const official = execFileSync('unzip', ['-p', path.join(root, 'letters/letterhead.docx'), 'word/media/image1.jpg']);
  const embedded = execFileSync('unzip', ['-p', file, 'word/media/image1.jpg']);
  assert.equal(createHash('sha256').update(embedded).digest('hex'), createHash('sha256').update(official).digest('hex'));
  const xml = execFileSync('unzip', ['-p', file, 'word/document.xml']).toString('utf8');
  assert.equal(xml.includes('\u00A0'), false);
  assert.match(xml, /بلدية بريدة/);
  const source = execFileSync('unzip', ['-p', path.join(root, 'letters/library', visit.file), 'word/document.xml']).toString('utf8');
  assert.equal(source.includes('\u00A0'), true);
});

test('أزواج الاستبدال لا تفرغ الحقل المكتوب', () => {
  const pairs = replacementPairs(LETTERS['request-hall'], readValues(LETTERS['request-hall'], {
    addressee: 'بلدية بريدة', place: 'مسرح', event: 'لقاء', title: 'عنوان', day: 'الأحد', date: '1/1/2026', start: '5:00م', end: '6:00م'
  }));
  assert.equal(pairs.some((p) => p[1].includes('مسرح')), true);
  assert.equal(pairs.some((p) => p[0] === 'قاعة'), true);
});
