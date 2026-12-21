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

function extractEmbeddedCss() {
  const chunks = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(html))) chunks.push(m[1]);
  return chunks.join('\n');
}

function parseCssBlocks(css, inheritedMedia = null) {
  const out = [];
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < stripped.length) {
    while (i < stripped.length && /\s/.test(stripped[i])) i += 1;
    if (i >= stripped.length) break;
    if (stripped.startsWith('@media', i)) {
      const mq = stripped.slice(i, stripped.indexOf('{', i)).replace('@media', '').trim();
      const innerStart = stripped.indexOf('{', i) + 1;
      let depth = 1;
      let j = innerStart;
      while (j < stripped.length && depth > 0) {
        if (stripped[j] === '{') depth += 1;
        else if (stripped[j] === '}') depth -= 1;
        j += 1;
      }
      out.push(...parseCssBlocks(stripped.slice(innerStart, j - 1), mq));
      i = j;
      continue;
    }
    if (stripped[i] === '}') {
      i += 1;
      continue;
    }
    const brace = stripped.indexOf('{', i);
    if (brace < 0) break;
    const selectors = stripped.slice(i, brace).trim();
    const end = stripped.indexOf('}', brace);
    if (end < 0) break;
    out.push({ selectors, body: stripped.slice(brace + 1, end), media: inheritedMedia });
    i = end + 1;
  }
  return out;
}

function mediaActive(query, widthPx) {
  if (!query) return true;
  return query.split(',').some((clause) => {
    const c = clause.trim();
    const maxM = c.match(/\(max-width\s*:\s*(\d+(?:\.\d+)?)px\)/);
    const minM = c.match(/\(min-width\s*:\s*(\d+(?:\.\d+)?)px\)/);
    if (maxM && widthPx > parseFloat(maxM[1], 10)) return false;
    if (minM && widthPx < parseFloat(minM[1], 10)) return false;
    return c.length > 0;
  });
}

function selectorSpecificity(sel) {
  let a = 0;
  let b = 0;
  let c = 0;
  const norm = sel.replace(/:is\(([^)]*)\)/g, '$1');
  for (const token of norm.split(/[\s>+~]+/).filter(Boolean)) {
    a += (token.match(/#/g) || []).length;
    b += (token.match(/\./g) || []).length;
    const pseudo = (token.match(/:/g) || []).length;
    b += pseudo;
    const tag = token.split(/[#.:[]/)[0];
    if (tag && /^[a-zA-Z]/.test(tag)) c += 1;
  }
  return [a, b, c];
}

function cmpSpec(x, y) {
  for (let i = 0; i < 3; i += 1) {
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return 0;
}

/** يطابق img داخل #v-dept … #ltrWrap.zad-stick-stack … .ltr-stage (معاينة الخطاب اللاصقة). */
function matchesLtrStickyPreviewImg(selector) {
  return selector.split(',').some((raw) => {
    const s = raw.trim().replace(/\s+/g, ' ');
    const hasImg = /\bimg\s*$/.test(s) || /:is\([^)]*\bimg\b/.test(s);
    if (!hasImg) return false;
    if (/#v-dept[^#]*\.ltr-stage\s+img$/.test(s)) return true;
    if (/^\.ltr-stage\s+img$/.test(s)) return true;
  if (/\.zad-stick-stack[\s\S]*#ltrWrap[\s\S]*img$/.test(s)) return true;
    if (/\.zad-stick-stack[\s\S]*\.zad-stick-preview[\s\S]*:is\(/.test(s) && s.includes('img')) return true;
    return false;
  });
}

function cascadeForLtrPreviewImg(widthPx) {
  const rules = parseCssBlocks(extractEmbeddedCss());
  const winners = {};
  const violations = [];
  for (const rule of rules) {
    if (!mediaActive(rule.media, widthPx)) continue;
    const decls = parseRuleDecls(rule.body);
    for (const sel of rule.selectors.split(',')) {
      const trimmed = sel.trim();
      if (!matchesLtrStickyPreviewImg(trimmed)) continue;
      if (decls['max-height']?.includes('none') && decls['max-height'].includes('!important')) {
        violations.push(`${trimmed} { max-height: ${decls['max-height']} }`);
      }
      for (const prop of ['max-height', 'width']) {
        if (!decls[prop]) continue;
        const important = /\!important\s*$/.test(decls[prop]);
        const value = decls[prop].replace(/\s*!important\s*$/, '').trim();
        const cand = { value, important, spec: selectorSpecificity(trimmed), sel: trimmed };
        const cur = winners[prop];
        if (!cur) {
          winners[prop] = cand;
          continue;
        }
        if (cand.important !== cur.important) {
          if (cand.important) winners[prop] = cand;
          continue;
        }
        if (cmpSpec(cand.spec, cur.spec) >= 0) winners[prop] = cand;
      }
    }
  }
  return { winners, violations };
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

test('تنسيق الجوال: max-height المحسوب لمعاينة الخطاب عند 390px', () => {
  const { winners, violations } = cascadeForLtrPreviewImg(390);
  assert.deepEqual(violations, [], `!important max-height:none overrides: ${violations.join('; ')}`);
  assert.equal(winners['max-height']?.value, '34vh', JSON.stringify(winners['max-height']));
  assert.equal(winners.width?.value, 'auto', JSON.stringify(winners.width));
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