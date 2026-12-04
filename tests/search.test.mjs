import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES, NEGATIVE, buildList, judge } from './search-cases.mjs';

import { loadZadSearch } from './helpers/load-search.mjs';
const ZadSearch = loadZadSearch();
const kb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url), 'utf8'));
const list = buildList(kb, ZadSearch);

test('30 أسئلة واقعية: المدخل الصحيح ضمن أعلى النتائج', () => {
  const failed = [];
  for (const [q, expected, opts] of CASES) {
    const hits = ZadSearch.rank(list, q);
    if (!judge(hits, expected, opts)) failed.push(q + ' => ' + hits.slice(0, 3).map((h) => h.e.id + '(' + h.s + ')').join(', '));
  }
  assert.equal(CASES.length, 30);
  assert.deepEqual(failed, []);
});

test('أسئلة خارج المعرفة لا تطابق', () => {
  for (const q of NEGATIVE) assert.equal(ZadSearch.rank(list, q).length, 0, q);
});

test('التطبيع العربي', () => {
  assert.equal(ZadSearch.normAr('ما هي جمعيةُ الزاد؟'), 'ما هي جمعيه الزاد');
  assert.equal(ZadSearch.phraseNorm('ما هي جمعيةُ الزاد؟'), 'ماهي جمعيه الزاد');
  assert.equal(ZadSearch.normAr('رقم ٢٢٧٢'), 'رقم 2272');
  assert.ok(ZadSearch._variants('ومقرها').has('مقر'));
  assert.ok(ZadSearch._variants('بالجمعية'.replace('ة', 'ه')).has('جمعيه'));
});
