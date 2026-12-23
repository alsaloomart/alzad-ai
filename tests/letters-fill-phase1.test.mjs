/**
 * ART/240 — اختبارات إصلاح خطابات السكرتير (تعبئة docx، المحضر، التظليل، المسافة البادئة، التصدير مع تنبيه).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';
import { sha256Hex } from '../server/muwahid.mjs';
import {
  LETTERS, offeredLetters, missingFields, readValues, labelFills, replacementPairs
} from '../server/letters-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const DOCX_CHECK = path.join(root, 'tests', 'letters_fill_docx_check.py');

function analyzeDocx(xml, spec) {
  const run = spawnSync('python3', [DOCX_CHECK], {
    input: JSON.stringify({ xml, ...spec }),
    encoding: 'utf8'
  });
  assert.equal(run.status, 0, run.stderr || run.stdout || spec.mode);
}

function runFill(job) {
  const run = spawnSync('python3', [FILL], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  return JSON.parse(run.stdout);
}

function docxXml(buf) {
  const dir = mkdtempSync(path.join(tmpdir(), 'zad-lfill-'));
  const file = path.join(dir, 't.docx');
  writeFileSync(file, buf);
  return execFileSync('unzip', ['-p', file, 'word/document.xml']).toString('utf8');
}

function fillJob(letter, values, extra = {}) {
  return {
    root,
    letterId: letter.id,
    source: path.posix.join('letters/library', letter.file),
    paragraphs: letter.paragraphs || null,
    replacements: replacementPairs(letter, values),
    labelFills: labelFills(letter, values),
    letterheadDoc: 'letters/letterhead.docx',
    donor: 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
    formats: ['docx'],
    outDir: mkdtempSync(path.join(tmpdir(), 'zad-letter-out-')),
    firstLineIndent: 360,
    lineSpacing: 130,
    ...extra
  };
}

test('تعديل نص الخطاب: XML سليم + المهند بولد في الفقرات ذاتية الإغلاق', () => {
  const ids = ['annual', 'apology', 'quote', 'course'];
  const needle = 'نص التعديل المؤكد';
  const body = `فقرة أولى ${needle}\nفقرة ثانية ${needle}`;
  for (const id of ids) {
    const letter = LETTERS[id];
    const values = readValues(letter, Object.fromEntries(letter.fields.map((f) => [f.id, f.prefill || 'اختبار'])));
    const made = runFill(fillJob(letter, values, { body }));
    const xml = docxXml(readFileSync(made.docx));
    assert.equal(xml.includes('</w:r>>'), false, id);
    analyzeDocx(xml, { mode: 'body_edit', needle });
    assert.match(xml, /AL-Mohanad Bold/, id);
    assert.match(xml, /w:line="312"/, id);
  }
});

test('الجمعية العمومية: إزالة علامات المسودة الصفراء والاحتفاظ بحقل الرابط', () => {
  const letter = LETTERS.assembly;
  const link = letter.fields[0].prefill;
  const values = readValues(letter, { link });
  const madeDefault = runFill(fillJob(letter, values));
  const textDefault = runFill({ ...fillJob(letter, values), formats: ['text'], emitText: true }).text;
  assert.doesNotMatch(textDefault, /الصفحة الثانية:/);
  assert.doesNotMatch(textDefault, /الصفحة الثالثة:/);
  const xmlDefault = docxXml(readFileSync(madeDefault.docx));
  assert.doesNotMatch(xmlDefault, /الصفحة الثانية:/);
  assert.doesNotMatch(xmlDefault, /الصفحة الثالثة:/);
  assert.match(textDefault, /\[رابط نموذج طلب العضوية الإلكتروني\]/);
  const body = textDefault.slice(0, 400) + '\nسطر معدّل للجمعية العمومية';
  const madeEdit = runFill(fillJob(letter, values, { body }));
  const xmlEdit = docxXml(readFileSync(madeEdit.docx));
  analyzeDocx(xmlEdit, { mode: 'body_edit', needle: 'سطر معدّل للجمعية العمومية' });
});

test('دعوة زيارة: لا مسافة بادئة للمخاطب ونعم لمتن «نأمل أن يكون»', () => {
  const letter = LETTERS.visit;
  const dots = '.'.repeat(31);
  const values = readValues(letter, { addressee: 'بلدية بريدة' });
  const made = runFill(fillJob(letter, values));
  const xml = docxXml(readFileSync(made.docx));
  analyzeDocx(xml, { mode: 'visit_indent' });
});

test('المسافة البادئة للفقرة: متن فقط دون تحية أو فراغ أو توقيع', () => {
  const letter = LETTERS.annual;
  const values = readValues(letter, { year: '2025' });
  const made = runFill(fillJob(letter, values));
  const xml = docxXml(readFileSync(made.docx));
  analyzeDocx(xml, { mode: 'indent_rules' });
  const course = LETTERS.course;
  const cvals = readValues(course, Object.fromEntries(course.fields.map((f) => [f.id, f.prefill || 'x'])));
  const cmade = runFill(fillJob(course, cvals));
  const cxml = docxXml(readFileSync(cmade.docx));
  assert.match(cxml, /المدير التنفيذي/);
  const sigPara = cxml.split('</w:p>').find((p) => p.includes('المدير التنفيذي'));
  assert.ok(sigPara);
  assert.equal(/w:firstLine="/.test(sigPara), false, 'signature must not be indented');
});

test('محضر الإتصال المؤسسي وكل الخطابات المعروضة تُعبَّأ دون label_not_blank', () => {
  for (const letter of offeredLetters()) {
    const seed = Object.fromEntries(letter.fields.map((f) => [f.id, f.prefill || 'قيمة']));
    const values = readValues(letter, seed);
    const made = runFill(fillJob(letter, values));
    const xml = docxXml(readFileSync(made.docx));
    assert.equal(xml.length > 200, true, letter.id);
  }
});

test('يزال تظليل الخلفية الأبيض FFFFFF من document.xml', () => {
  const letter = LETTERS.annual;
  const values = readValues(letter, { year: '2025' });
  const made = runFill(fillJob(letter, values));
  const xml = docxXml(readFileSync(made.docx));
  assert.equal(/w:fill="FFFFFF"/i.test(xml), false);
});

test('fill_blank_after يضع قيمة المحضر بعد عنوان الحقل المتتالي', () => {
  const letter = LETTERS.minutes;
  const values = readValues(letter, {
    meeting: 'اجتماع تجريبي',
    when: '1/1/2026',
    day: 'الأحد',
    time: '10:00',
    place: 'الرياض',
    number: '7'
  });
  const made = runFill(fillJob(letter, values));
  const xml = docxXml(readFileSync(made.docx));
  const tbl = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  const rows = [...tbl.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((m) => m[0]);
  assert.ok(rows.length >= 2);
  const valueRow = rows[1];
  assert.match(valueRow, /الرياض/);
  assert.match(valueRow, /10:00/);
  assert.doesNotMatch(rows[0], /10:00/);
});

test('الخادم يسمح بتصدير PDF مع حقول ناقصة ويرجع ترويسة تنبيه', async () => {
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
  const cookie = 'art_session=' + token;
  try {
    const visit = LETTERS.visit;
    const miss = missingFields(visit, readValues(visit, {}));
    assert.ok(miss.length);
    const r = await fetch(base + '/api/letters/visit/docx', {
      method: 'POST',
      headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ values: {} })
    });
    assert.equal(r.status, 200);
    const warnHdr = r.headers.get('X-Zad-Missing-Fields');
    assert.ok(warnHdr);
    const warn = JSON.parse(decodeURIComponent(warnHdr));
    assert.deepEqual(warn.missing, miss);
    assert.match(warn.message, /فارغة/);
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.subarray(0, 2).toString(), 'PK');
  } finally {
    srv.close();
  }
});