/**
 * إصلاحات خطابات السكرتير: حقول بعد تعديل المتن، مسافات nbsp، ونص w:vanish المخفي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LETTERS, readValues, labelFills, replacementPairs } from '../server/letters-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const HIDDEN_TAMEED = 'ميلر أمير المنطقة من المواطنة/ اجةود بنت مصلح العرماني';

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

function fieldShown(fid, val) {
  return fid === 'count' ? `(${val})` : String(val ?? '');
}

function syncBodyField(body, fid, oldRaw, newRaw) {
  const oldD = fieldShown(fid, oldRaw);
  const newD = fieldShown(fid, newRaw);
  if (oldD === newD) return body;
  if (oldD && body.includes(oldD)) return body.split(oldD).join(newD);
  if (oldRaw !== newRaw && oldRaw && body.includes(oldRaw)) return body.split(oldRaw).join(newRaw);
  return body;
}

test('بعد تعديل المتن: تغيير الحقل يظهر في docx عند مزامنة النص المرسل', () => {
  const letter = LETTERS.tameed;
  const seed = { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' };
  const v1 = readValues(letter, seed);
  const base = runFill({ ...fillJob(letter, v1), formats: ['text'], emitText: true });
  let body = base.text + '\nسطر يدوي';
  const v2 = readValues(letter, { ...seed, vendor: 'مطبعة السكرتير' });
  const staleBody = body;
  body = syncBodyField(body, 'vendor', v1.vendor, v2.vendor);
  assert.notEqual(body, staleBody);
  const made = runFill(fillJob(letter, v2, { body }));
  const plain = docxXml(readFileSync(made.docx)).replace(/<[^>]+>/g, '');
  assert.match(plain, /مطبعة السكرتير/);
  assert.equal(plain.includes('السلمان للطباعة'), false);
  assert.match(plain, /سطر يدوي/);
});

test('بعد تعديل المتن: body بلا مزامنة يبقي القيمة القديمة (انحدار)', () => {
  const letter = LETTERS.tameed;
  const seed = { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' };
  const v1 = readValues(letter, seed);
  const base = runFill({ ...fillJob(letter, v1), formats: ['text'], emitText: true });
  const body = base.text;
  const v2 = readValues(letter, { ...seed, vendor: 'مطبعة السكرتير' });
  const made = runFill(fillJob(letter, v2, { body }));
  const plain = docxXml(readFileSync(made.docx)).replace(/<[^>]+>/g, '');
  assert.match(plain, /السلمان للطباعة/);
});

test('استخراج النص للمحرّر يتخطى w:vanish في القوالب الأربعة', () => {
  for (const id of ['tameed', 'apology', 'sukr', 'quote']) {
    const letter = LETTERS[id];
    const seed = Object.fromEntries(letter.fields.map((f) => [f.id, f.prefill || 'اختبار']));
    const values = readValues(letter, seed);
    const made = runFill({ ...fillJob(letter, values), formats: ['text'], emitText: true });
    assert.equal(typeof made.text, 'string', id);
    assert.equal(made.text.includes(HIDDEN_TAMEED), false, id);
    assert.match(made.text, /السلام عليكم/, id);
  }
});

test('المخرجات تستبدل \\u00a0 بمسافة عادية في w:t', () => {
  const letter = LETTERS.apology;
  const values = readValues(letter, Object.fromEntries(letter.fields.map((f) => [f.id, f.prefill || 'x'])));
  const made = runFill(fillJob(letter, values));
  const xml = docxXml(readFileSync(made.docx));
  const nbspRuns = (xml.match(/\u00a0/g) || []).length;
  assert.equal(nbspRuns, 0);
  const rawNbspInWt = (xml.match(/<w:t[^>]*>[^<]*\u00a0/g) || []).length;
  assert.equal(rawNbspInWt, 0);
});