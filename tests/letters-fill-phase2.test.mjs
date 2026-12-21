/**
 * ART/243 — اختبارات المرحلة الثانية (واجهة + تعبئة).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(root, 'index.html');
const html = readFileSync(INDEX, 'utf8');
const lettersBlock = html.slice(html.indexOf('const ZadLetters'), html.indexOf('window.ZadLetters=ZadLetters'));

function extractOneLineConst(name) {
  const needle = `const ${name}=`;
  const start = lettersBlock.indexOf(needle);
  assert.ok(start >= 0, `missing ${name}`);
  const arrowAt = lettersBlock.indexOf('=>', start);
  const semiAt = lettersBlock.indexOf(';', start);
  if (arrowAt >= 0 && arrowAt < semiAt) {
    const brace = lettersBlock.indexOf('{', arrowAt);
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
  const end = semiAt + 1;
  return lettersBlock.slice(start, end);
}

function loadLettersPayloadFromIndex() {
  const bodyStart = lettersBlock.indexOf('let bodyText=');
  const bodyEnd = lettersBlock.indexOf(';', bodyStart) + 1;
  const src = `
${extractOneLineConst('WEIGHT_STEPS')}
let values={};
${lettersBlock.slice(bodyStart, bodyEnd)}
${extractOneLineConst('resetLayout')}
${extractOneLineConst('payload')}
return { payload, resetLayout, get firstLineIndent(){return firstLineIndent}, set firstLineIndent(v){firstLineIndent=v} };
`;
  return new Function(src)();
}

function parseLtrMobileMax719() {
  const marker = '@media (max-width:719px){#v-dept .ltr-stage';
  const at = html.indexOf(marker);
  assert.ok(at >= 0, 'mobile ltr media block');
  const innerStart = html.indexOf('{', at) + 1;
  let depth = 1;
  let i = innerStart;
  while (i < html.length && depth > 0) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') depth -= 1;
    i += 1;
  }
  const inner = html.slice(innerStart, i - 1);
  const rules = {};
  const re = /([^{]+)\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(inner))) {
    rules[m[1].trim()] = m[2].trim();
  }
  return rules;
}

function parseRuleDecls(decls) {
  const out = {};
  for (const part of decls.split(';')) {
    const piece = part.trim();
    if (!piece) continue;
    const colon = piece.indexOf(':');
    out[piece.slice(0, colon).trim()] = piece.slice(colon + 1).trim();
  }
  return out;
}

test('الواجهة: payload الافتراضي لا يرسل firstLineIndent والتجاوز الصريح يُرسل', () => {
  const mod = loadLettersPayloadFromIndex();
  mod.resetLayout();
  const o = mod.payload();
  assert.equal('firstLineIndent' in o, false);
  mod.firstLineIndent = 360;
  const o2 = mod.payload();
  assert.equal(o2.firstLineIndent, 360);
});

test('تنسيق الجوال: قواعد المعاينة الفعلية عند 719px', () => {
  const rules = parseLtrMobileMax719();
  const img = parseRuleDecls(rules['.ltr-stage img'] || '');
  assert.equal(img['max-height'], '34vh');
  assert.equal(img.width, 'auto');
  assert.doesNotMatch(
    html,
    /\.zad-stick-stack\s+#ltrWrap>\.zad-stick-preview\.ltr-stage\s+:is\(img,canvas,svg\)\{[^}]*max-height\s*:\s*none!important/i
  );
});

test('تصحيح thanks-event و sukr و visit-workshop في المخرجات', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { LETTERS, readValues, labelFills, replacementPairs } = await import('../server/letters-catalog.mjs');
  const FILL = path.join(root, 'server', 'letters_fill.py');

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
      formats: ['text'],
      emitText: true,
      outDir: mkdtempSync(path.join(tmpdir(), 'zad-ph2-')),
      ...extra
    };
  }

  function textOf(letter, values) {
    const run = spawnSync('python3', [FILL], {
      input: JSON.stringify(fillJob(letter, values)),
      encoding: 'utf8'
    });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    return JSON.parse(run.stdout).text;
  }

  function docxXml(letter, values) {
    const run = spawnSync('python3', [FILL], {
      input: JSON.stringify({ ...fillJob(letter, values), formats: ['docx'] }),
      encoding: 'utf8'
    });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    const docx = JSON.parse(run.stdout).docx;
    const inner = spawnSync('unzip', ['-p', docx, 'word/document.xml'], { encoding: 'utf8' });
    assert.equal(inner.status, 0);
    return inner.stdout;
  }

  const thanks = LETTERS['thanks-event'];
  const teText = textOf(thanks, readValues(thanks, { addressee: 'جهة' }));
  assert.match(teText, /إخوانكم/);
  assert.doesNotMatch(teText, /أخوانكم/);
  assert.doesNotMatch(teText, /أن\s{2}أنقل/);

  const sukr = LETTERS.sukr;
  const sukrVal = readValues(sukr, { org: 'جمعية', person: 'محمد' });
  const sukrText = textOf(sukr, sukrVal);
  assert.match(sukrText, /إخوانكم/);
  assert.doesNotMatch(sukrText, /أخوانكم/);
  const sukrLines = sukrText.split('\n');
  const addrIdx = sukrLines.findIndex((line) => line.includes('سعادة'));
  assert.ok(addrIdx >= 0);
  const emptyBefore = sukrLines.slice(0, addrIdx).filter((line) => !line.trim()).length;
  assert.ok(emptyBefore >= 2);

  const vw = LETTERS['visit-workshop'];
  const vwText = textOf(vw, readValues(vw, { addressee: 'ورشة' }));
  assert.match(vwText, /عن تميزكم في البرامج التنموية والرعوية فإننا/);
  assert.match(vwText, /هذا العمل/);
  assert.doesNotMatch(vwText, /هذه العمل/);
});