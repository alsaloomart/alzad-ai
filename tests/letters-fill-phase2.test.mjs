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

test('الواجهة: لا تفرض firstLineIndent=360 افتراضياً', () => {
  const block = html.slice(html.indexOf('const ZadLetters'), html.indexOf('window.ZadLetters=ZadLetters'));
  assert.match(block, /firstLineIndent=0/);
  assert.doesNotMatch(block, /firstLineIndent=360/);
  assert.match(block, /if\(firstLineIndent>0\) o\.firstLineIndent=firstLineIndent/);
});

test('تنسيق الجوال: لا max-height:none على معاينة الخطابات في zad-stick-stack', () => {
  assert.doesNotMatch(
    html,
    /\.zad-stick-stack #ltrWrap>\.zad-stick-preview\.ltr-stage :is\(img,canvas,svg\)\{max-height:none!important\}/
  );
  assert.match(html, /@media \(max-width:719px\)\{#v-dept \.ltr-stage\{max-height:none;overflow:visible\}/);
  assert.match(html, /\.ltr-stage img\{max-height:34vh;width:auto\}/);
});

test('تصحيح thanks-event و sukr و visit-workshop في المخرجات', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync: readBin } = await import('node:fs');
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

  const thanks = LETTERS['thanks-event'];
  const teText = textOf(thanks, readValues(thanks, { addressee: 'جهة' }));
  assert.match(teText, /إخوانكم/);
  assert.doesNotMatch(teText, /أخوانكم/);
  assert.doesNotMatch(teText, /أن\s{2}أنقل/);

  const sukr = LETTERS.sukr;
  const sukrText = textOf(sukr, readValues(sukr, { org: 'جمعية', person: 'محمد' }));
  assert.match(sukrText, /إخوانكم/);
  assert.doesNotMatch(sukrText, /أخوانكم/);

  const vw = LETTERS['visit-workshop'];
  const vwText = textOf(vw, readValues(vw, { addressee: 'ورشة' }));
  assert.match(vwText, /عن تميزكم في البرامج التنموية والرعوية فإننا/);
  assert.match(vwText, /هذا العمل/);
  assert.doesNotMatch(vwText, /هذه العمل/);
});