import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* t761u: أداة حجم النص = − ثم الرقم في الوسط ثم + فقط، بلا حروف A+/A−/A */
test('لا حروف A في أزرار أدوات حجم النص', () => {
  const btns = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
  for (const t of btns) assert.ok(!/^A\s*[+−\-]?$/.test(t), `زر بحرف A: ${t}`);
});

test('أدوات الحجم القديمة: زر − ثم الرقم ثم زر + داخل zad-step باتجاه LTR', () => {
  const steps = [...html.matchAll(/<span class="zad-step" dir="ltr">([\s\S]*?)<\/span><\/div>/g)].map((m) => m[1]);
  assert.ok(steps.length >= 5, 'عدد أدوات الحجم ' + steps.length);
  for (const st of steps) {
    const minus = st.indexOf('−');
    const plus = st.lastIndexOf('>+<');
    const num = st.search(/<b\b/);
    assert.ok(minus > -1 && num > minus && plus > num, st.slice(0, 200));
  }
  const cfsz = html.match(/row\.innerHTML='<div class="cfsz"[\s\S]*?<\/div>'/);
  assert.ok(cfsz);
  const s = cfsz[0];
  const num = s.indexOf('<b id="ceFsV_');
  assert.ok(s.indexOf('−') < num && num < s.lastIndexOf('>+</button>'), s);
});
