/**
 * إصلاحات خطابات السكرتير: دمج المتن مع أساس الخادم، nbsp، w:vanish، flush.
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
const lettersBlock = html.slice(html.indexOf('const ZadLetters'), html.indexOf('window.ZadLetters=ZadLetters'));

function extractConstFn(name) {
  const needle = `const ${name}=`;
  const start = lettersBlock.indexOf(needle);
  assert.ok(start >= 0, `missing ${name} in index.html`);
  const arrow = lettersBlock.indexOf('=>', start);
  const brace = lettersBlock.indexOf('{', arrow);
  if (brace < 0 || brace > lettersBlock.indexOf(';', start)) {
    const end = lettersBlock.indexOf(';', start);
    return lettersBlock.slice(start, end + 1);
  }
  let depth = 0;
  for (let i = brace; i < lettersBlock.length; i++) {
    if (lettersBlock[i] === '{') depth += 1;
    else if (lettersBlock[i] === '}') {
      depth -= 1;
      if (depth === 0) return lettersBlock.slice(start, i + 1) + ';';
    }
  }
  throw new Error(`unclosed ${name}`);
}

function extractAsyncFn(name) {
  const needle = `async function ${name}`;
  const start = lettersBlock.indexOf(needle);
  assert.ok(start >= 0, `missing ${name}`);
  const brace = lettersBlock.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < lettersBlock.length; i++) {
    if (lettersBlock[i] === '{') depth += 1;
    else if (lettersBlock[i] === '}') {
      depth -= 1;
      if (depth === 0) return lettersBlock.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed async ${name}`);
}

function loadBodyMergeFromIndex() {
  const parts = ['splitBodyLines', 'lineDiffSpans', 'gapBeforeTail', 'applyLineFieldPatch', 'linesAlignMatch', 'lcsBaseMap', 'mergeBodyWithServerBaseline'].map(extractConstFn);
  return new Function(`${parts.join('')} return { splitBodyLines, lineDiffSpans, gapBeforeTail, applyLineFieldPatch, linesAlignMatch, lcsBaseMap, mergeBodyWithServerBaseline };`)();
}

function loadFlushSyncFromIndex() {
  const mergeParts = ['splitBodyLines', 'lineDiffSpans', 'gapBeforeTail', 'applyLineFieldPatch', 'linesAlignMatch', 'lcsBaseMap', 'mergeBodyWithServerBaseline'].map(extractConstFn);
  const syncSrc = extractAsyncFn('syncBodyFromServer');
  const flushSrc = extractAsyncFn('flushPendingBodySync');
  return new Function(
    'ctx',
    `${mergeParts.join('')}
let bodySyncTimer=ctx.bodySyncTimer||0, bodySyncInFlight=null, bodyMergeSeq=0, bodySyncDirtySeq=ctx.bodySyncDirtySeq||0;
let bodyEdited=true, bodyReady=true, bodyServerBaseline=ctx.bodyServerBaseline, bodyText=ctx.bodyText, values=ctx.values||{};
const letter=()=>ctx.letterObj;
const fetch=(...args)=>ctx.fetch(...args);
const document={getElementById:()=>null};
${syncSrc}
${flushSrc}
return { flushPendingBodySync, syncBodyFromServer, getBody:()=>bodyText, getDirty:()=>bodySyncDirtySeq };`
  );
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
  assert.match(html, /const lcsBaseMap=/);
  assert.equal(html.includes('function syncBodyField'), false);
  assert.equal(typeof mergeBodyWithServerBaseline, 'function');
});

test('(أ) حقل معبَّأ يتغير: يحدَّث السطر غير المحرَّر فقط في docx', () => {
  const letter = LETTERS.tameed;
  const seed = { vendor: 'السلمان للطباعة', when: '18/06/2025', qty: '1000', item: 'شنطة هدية' };
  const base = serverText(letter, readValues(letter, seed));
  const userBefore = `${base}\nسطر يدوي`;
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

test('تعديل سطر الحقل الفارغ ثم التعبئة يحافظ على التعديل ويُدخل المخاطب', () => {
  const letter = LETTERS.visit;
  const emptyVals = readValues(letter, { addressee: '' });
  const base = serverText(letter, emptyVals);
  const lines = base.split('\n');
  const idx = lines.findIndex((l) => l.includes('السادة/'));
  assert.ok(idx >= 0);
  lines[idx] = `${lines[idx].replace('السادة/', 'السادة:/')} `;
  const userEdited = lines.join('\n');
  const filled = serverText(letter, readValues(letter, { addressee: 'بلدية بريدة' }));
  const merged = mergeBodyWithServerBaseline(userEdited, base, filled);
  assert.match(merged, /بلدية بريدة/);
  assert.match(merged.split('\n')[idx], /السادة:\//);
});

test('إدراج سطر فوق سطر الحقل ثم تغيير المخاطب', () => {
  const letter = LETTERS.visit;
  const v1 = readValues(letter, { addressee: 'بلدية بريدة' });
  const base = serverText(letter, v1);
  const inserted = 'سطر مُدرَج أعلى سطر المخاطب';
  const user = `${inserted}\n${base}`;
  const v2 = serverText(letter, readValues(letter, { addressee: 'أمانة المنطقة' }));
  const merged = mergeBodyWithServerBaseline(user, base, v2);
  assert.match(merged, /أمانة المنطقة/);
  assert.equal(merged.includes('بلدية بريدة'), false);
  assert.match(merged.split('\n')[0], /سطر مُدرَج/);
});

test('flushPendingBodySync يستدعي fetch مرة واحدة ويحدّث body قبل payload', async () => {
  assert.match(html, /bodySyncDirtySeq/);
  assert.match(html, /async function syncBodyFromServer/);
  const create = loadFlushSyncFromIndex();
  let fetchCalls = 0;
  const ctx = {
    bodySyncTimer: setTimeout(() => {}, 60_000),
    bodySyncDirtySeq: 1,
    bodyServerBaseline: 'سطر أصل\n',
    bodyText: 'سطر أصل\n',
    values: { addressee: 'بلدية بريدة' },
    letterObj: { id: 'visit' },
    async fetch() {
      fetchCalls += 1;
      return {
        ok: true,
        json: async () => ({ text: 'سطر محدّث بلدية بريدة\n' })
      };
    }
  };
  const api = create(ctx);
  let bodyForPayload = 'قديم';
  await api.flushPendingBodySync();
  bodyForPayload = api.getBody();
  assert.equal(fetchCalls, 1);
  assert.match(bodyForPayload, /بلدية بريدة/);
  assert.notEqual(bodyForPayload, 'قديم');
});

test('تعبئة المخاطب مع تعديل لاحقة سلمهم تحافظ على المسافة قبل سلمهم', () => {
  const letter = LETTERS.visit;
  const empty = readValues(letter, { addressee: '' });
  const base = serverText(letter, empty);
  const lines = base.split('\n');
  const idx = lines.findIndex((l) => l.includes('السادة/'));
  assert.ok(idx >= 0);
  lines[idx] = 'السادة/  سلمهم الله المحترمين';
  const user = lines.join('\n');
  const normSpaces = (s) => s.replace(/\s+/g, ' ').trim();
  const filled = serverText(letter, readValues(letter, { addressee: 'بلدية بريدة' }));
  const afterFill = mergeBodyWithServerBaseline(user, base, filled);
  const row = afterFill.split('\n').find((l) => l.includes('السادة/'));
  assert.equal(normSpaces(row), 'السادة/ بلدية بريدة سلمهم الله المحترمين');
  const cleared = serverText(letter, readValues(letter, { addressee: '' }));
  const afterClear = mergeBodyWithServerBaseline(afterFill, filled, cleared);
  const refilled = serverText(letter, readValues(letter, { addressee: 'أمانة المنطقة' }));
  const afterRefill = mergeBodyWithServerBaseline(afterClear, cleared, refilled);
  const row2 = afterRefill.split('\n').find((l) => l.includes('السادة/'));
  assert.equal(normSpaces(row2), 'السادة/ أمانة المنطقة سلمهم الله المحترمين');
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