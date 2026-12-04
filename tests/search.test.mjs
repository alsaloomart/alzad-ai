import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES, NEGATIVE, STAFF_ONLY_QUERIES, buildList, judge } from './search-cases.mjs';
import { loadZadSearch } from './helpers/load-search.mjs';
import { publicKnowledge } from '../server/kb.mjs';

const ZadSearch = loadZadSearch();
/* ما في المستودع (الصفحة الثابتة) = المعرفة العامة فقط، وهو ما يراه الزائر */
const pubKb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url), 'utf8'));
const visitorList = buildList(pubKb, ZadSearch);
/* القاعدة الكاملة للموظفين خارج المستودع: تُمرَّر بمتغير TEST_FULL_KB */
const FULL = process.env.TEST_FULL_KB;

test('الزائر: 21 سؤالاً عاماً تنجح، والتسعة الخاصة بالموظفين لا تُرجع محتوى الموظفين', () => {
  assert.equal(CASES.length, 30);
  const failed = [];
  let ok = 0;
  for (const [q, expected, opts] of CASES) {
    const hits = ZadSearch.rank(visitorList, q);
    if (STAFF_ONLY_QUERIES.has(q)) {
      const ids = hits.slice(0, 3).map((h) => h.e.id);
      assert.ok(!ids.some((id) => expected.some((x) => (opts && opts.prefix ? id.startsWith(x) : id === x))), 'تسرّب محتوى موظفين للزائر: ' + q);
    } else if (judge(hits, expected, opts)) ok++;
    else failed.push(q + ' => ' + hits.slice(0, 3).map((h) => h.e.id + '(' + h.s + ')').join(', '));
  }
  assert.deepEqual(failed, []);
  assert.equal(ok, 30 - STAFF_ONLY_QUERIES.size);
});

test('الزائر: لا مدخل غير عام ولا خطة ولا قوالب في قائمة البحث', () => {
  assert.ok(visitorList.every((e) => (e.scope || 'general') === 'general' && !String(e.id).startsWith('plan-')));
});

test('الموظف: 30/30 على القاعدة الكاملة', { skip: !FULL && 'TEST_FULL_KB غير مضبوط' }, () => {
  const list = buildList(JSON.parse(readFileSync(FULL, 'utf8')), ZadSearch);
  const failed = [];
  for (const [q, expected, opts] of CASES) {
    const hits = ZadSearch.rank(list, q);
    if (!judge(hits, expected, opts)) failed.push(q + ' => ' + hits.slice(0, 3).map((h) => h.e.id + '(' + h.s + ')').join(', '));
  }
  assert.deepEqual(failed, []);
});

test('الزائر على القاعدة الكاملة المرشَّحة: لا تسرّب (اتساق الخادم والواجهة)', { skip: !FULL && 'TEST_FULL_KB غير مضبوط' }, () => {
  const full = JSON.parse(readFileSync(FULL, 'utf8'));
  const list = buildList(publicKnowledge(full), ZadSearch);
  const staffIds = new Set(buildList(full, ZadSearch).map((e) => e.id).filter((id) => !list.some((e) => e.id === id)));
  assert.ok(staffIds.size > 0);
  for (const [q] of CASES) assert.ok(!ZadSearch.rank(list, q).some((h) => staffIds.has(h.e.id)), q);
});

test('أسئلة خارج المعرفة لا تطابق', () => {
  for (const q of NEGATIVE) assert.equal(ZadSearch.rank(visitorList, q).length, 0, q);
});

test('التطبيع العربي', () => {
  assert.equal(ZadSearch.normAr('ما هي جمعيةُ الزاد؟'), 'ما هي جمعيه الزاد');
  assert.equal(ZadSearch.phraseNorm('ما هي جمعيةُ الزاد؟'), 'ماهي جمعيه الزاد');
  assert.equal(ZadSearch.normAr('رقم ٢٢٧٢'), 'رقم 2272');
  assert.ok(ZadSearch._variants('ومقرها').has('مقر'));
  assert.ok(ZadSearch._variants('بالجمعية'.replace('ة', 'ه')).has('جمعيه'));
});
