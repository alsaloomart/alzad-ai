/**
 * إصلاحات خطابات السكرتير: دمج المتن مع أساس الخادم، nbsp، w:vanish.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LETTERS, readValues, labelFills, replacementPairs } from '../server/letters-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const INDEX = path.join(root, 'index.html');
const HIDDEN_TAMEED = 'ميلر أمير المنطقة من المواطنة/ اجةود بنت مصلح العرماني';
const html = readFileSync(INDEX, 'utf8');

function extractConstStmt(name) {
  const start = html.indexOf(`const ${name}=`);
  assert.ok(start >= 0, `missing ${name} in index.html`);
  const end = html.indexOf(';', start);
  assert.ok(end > start, `unterminated ${name}`);
  return html.slice(start, end + 1);
}

function extractMergeBlock() {
  const needle = 'const mergeBodyWithServerBaseline=';
  const start = html.indexOf(needle);
  assert.ok(start >= 0, 'mergeBodyWithServerBaseline missing');
  const open = html.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < html.length; i++) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(start, i + 1) + ';';
    }
  }
  throw new Error('unclosed mergeBodyWithServerBaseline');
}

function loadBodyMergeFromIndex() {
  const src = extractConstStmt('splitBodyLines') + extractMergeBlock();
  return new Function(`${src} return { splitBodyLines, mergeBodyWithServerBaseline };`)();
}

function runFill(job) {
  const run = spawnSync('python3', [FILL], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  return JSON.parse(run.stdout);
}

function docxXml(buf) {
  const dir = mkdtempSync(path.join(tmpdir(), 'zad-lfix-'));
  const file = path.join(dir, 't.docx');
  writeFileSync(file, buf);
  return spawnSync('unzip', ['-p', file, 'word/document.xml'], { encoding: 'utf8' }).stdout;
}

function fillJob(letter, values, extra = {}) {
  return {
    root,
    source: path.posix.join('letters/library', letter.file),
    paragraphs: letter.paragraphs || null,
    replacements: replacementPairs(letter, values),
    labelFills: labelFills(letter, values),
    letterheadDoc: 'letters/letterhead.docx',
    donor: 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
    formats: ['docx'],
    outDir: mkdtempSync(path.join(tmpdir(), 'zad-letter-out-')),
    firstLineIndent: 360,
    ...extra
  };
}

function serverText(letter, values) {
  return runFill({ ...fillJob(letter, values), formats: ['text'], emitText: true }).text;
}

function countNbspInDocx(letter, values) {
  const made = runFill(fillJob(letter, values));
  return (docxXml(readFileSync(made.docx)).match(/\u00a0/g) || []).length;
}

const { mergeBodyWithServerBaseline } = loadBodyMergeFromIndex();

test('كود الدمج مُحمَّل من index.html وليس نسخة مكررة', () => {
  assert.match(html, /const mergeBodyWithServerBaseline=/);
  assert.equal(html.includes('function syncBodyField'), false);
  assert.equal(typeof mergeBodyWithServerBaseline, 'function');
});

test('(أ) حقل معبَّأ يتغير: يحدَّث السطر غير المحرَّر فقط في docx', () => {
  const letter = LETTERS.tameed;
  const seed = { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' };
  const base = serverText(letter, readValues(letter, seed));
  const userBefore = base + '\nسطر يدوي';
  const user = mergeBodyWithServerBaseline(
    userBefore,
    base,
    serverText(letter, readValues(letter, { ...seed, vendor: 'مطبعة السكرتير' }))
  );
  assert.notEqual(user, userBefore, 'mutant: identity merge must fail');
  const made = runFill(fillJob(letter, readValues(letter, { ...seed, vendor: 'مطبعة السكرتير' }), { body: user }));
  const plain = docxXml(readFileSync(made.docx)).replace(/<[^>]+>/g, '');
  assert.match(plain, /مطبعة السكرتير/);
  assert.match(plain, /سطر يدوي/);
});

test('(ب) فارغ ثم تعبئة ومسح ثم إعادة تعبئة على دعوة زيارة', () => {
  const letter = LETTERS.visit;
  const empty = readValues(letter, { addressee: '' });
  const base = serverText(letter, empty);
  const manual = mergeBodyWithServerBaseline(base.replace('وبعد:', 'وبعد: ملاحظة داخلية'), base, base);
  assert.match(manual, /ملاحظة داخلية/);
  const filled = serverText(letter, readValues(letter, { addressee: 'بلدية بريدة' }));
  const afterFill = mergeBodyWithServerBaseline(manual, base, filled);
  assert.match(afterFill, /بلدية بريدة/);
  assert.match(afterFill, /ملاحظة داخلية/);
  const cleared = serverText(letter, readValues(letter, { addressee: '' }));
  const afterClear = mergeBodyWithServerBaseline(afterFill, filled, cleared);
  const refilled = serverText(letter, readValues(letter, { addressee: 'أمانة المنطقة' }));
  const afterRefill = mergeBodyWithServerBaseline(afterClear, cleared, refilled);
  assert.match(afterRefill, /أمانة المنطقة/);
  assert.match(afterRefill, /ملاحظة داخلية/);
});

test('(ج) نص يدوي يحوي عبارة الحقل لا يُستبدل عند تغيير الحقل', () => {
  const letter = LETTERS.visit;
  const v1 = readValues(letter, { addressee: 'جهة الاختبار' });
  const base = serverText(letter, v1);
  const user = `${base}\nملاحظة: جهة الاختبار`;
  const v2 = serverText(letter, readValues(letter, { addressee: 'بلدية القصيم' }));
  const merged = mergeBodyWithServerBaseline(user, base, v2);
  assert.match(merged, /بلدية القصيم/);
  const note = merged.split('\n').find((l) => l.includes('ملاحظة:'));
  assert.ok(note && note.includes('جهة الاختبار') && !note.includes('بلدية القصيم'));
});

test('استخراج النص للمحرّر يتخطى w:vanish في القوالب الأربعة', () => {
  for (const id of ['tameed', 'apology', 'sukr', 'quote']) {
    const letter = LETTERS[id];
    const seed = Object.fromEntries(letter.fields.map((f) => [f.id, f.prefill || 'اختبار']));
    const made = runFill({ ...fillJob(letter, readValues(letter, seed)), formats: ['text'], emitText: true });
    assert.equal(made.text.includes(HIDDEN_TAMEED), false, id);
    assert.match(made.text, /السلام عليكم/, id);
  }
});

test('سلفة: المخرج build_filled_files يزيل كل U+00a0 من docx (القالب فيه 27)', () => {
  const letter = LETTERS.salafa;
  const srcRun = spawnSync('unzip', ['-p', path.join(root, 'letters/library', letter.file), 'word/document.xml'], { encoding: 'utf8' });
  const srcNbsp = (srcRun.stdout.match(/\u00a0/g) || []).length;
  assert.ok(srcNbsp >= 20, `salafa source should have NBSPs, got ${srcNbsp}`);
  const values = readValues(letter, {
    addressee: 'مدير إدارة الموارد البشرية',
    amount: '70,000',
    amountWords: 'سبعون ألف ريال فقط لا غير',
    applicant: 'سعد بن محمد'
  });
  assert.equal(countNbspInDocx(letter, values), 0);
});