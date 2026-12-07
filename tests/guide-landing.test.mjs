import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* T-47: الرابط الرئيسي يفتح دليل الهوية (#guide-hub) لكل المستخدمين بعد تسجيل الدخول بدل المحادثة. */
test('الصفحة الافتراضية بعد الدخول: دليل الهوية لكل الأدوار', () => {
  const start = html.indexOf('  const homeSection = (sess) => {');
  const fn = html.slice(start, html.indexOf('  };', start));
  assert.match(fn, /return 'guide-hub';/);
  /* دليل الهوية أولًا، والسلوك السابق احتياط فقط إن حُجب */
  assert.ok(fn.indexOf("return 'guide-hub'") < fn.indexOf("return 'chat'"));
  /* الروابط الصريحة مثل #chat تبقى كما هي: route لا يغيّر hash موجودًا ومعروفًا */
  assert.match(html, /if\(!v\|\|v==='home'\|\|v==='top'\|\|!views\[v\]\)\{const dest='#'\+\(\(window\.ZadAuth&&ZadAuth\.homeSection\)\?ZadAuth\.homeSection\(\):'guide-hub'\)/);
});
