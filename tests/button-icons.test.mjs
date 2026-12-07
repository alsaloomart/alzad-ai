import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* قاعدة فهد: كل زر في المنصة له أيقونة خطية مطابقة بنمط ZadTitleIcons (18px، خط 1.75، أطراف دائرية، currentColor) */
const src = html.slice(html.indexOf('const ZadBtnIcons=(()=>{'), html.indexOf('window.ZadBtnIcons=ZadBtnIcons;'));

test('ZadBtnIcons موجود بنمط أيقونات العناوين ويراقب الأزرار الجديدة', () => {
  assert.ok(src.length > 2000);
  assert.match(src, /width="18" height="18" fill="none" stroke="currentColor" stroke-width="1\.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"/);
  assert.match(src, /new MutationObserver/);
  assert.match(src, /dataset\.zbi/, 'يحفظ مفتاح الأيقونة ليعيدها بعد تغيير النص');
  assert.match(html, /\.zbi-on\{display:inline-flex;align-items:center;justify-content:center;gap:7px\}/);
});

test('كل زر نصي ثابت في الصفحة يجد أيقونة مطابقة (بلا زر دون أيقونة)', () => {
  const I = new Function(src.slice(src.indexOf('const I={'), src.indexOf('/* القاعدة')) + 'return I;')();
  const R = new Function(src.slice(src.indexOf('const R=['), src.indexOf('const norm=')) + 'return R;')();
  const keyOf = (t) => { t = t.replace(/\u0640/g, '').replace(/\s+/g, ' ').trim(); for (const [re, k] of R) if (re.test(t)) return k; return null; };
  for (const [, k] of R) assert.ok(I[k], `أيقونة ${k} غير معرّفة`);
  const re = /<(button|a|span)\b[^>]*class="[^"]*\b(btn|sadm-btn)\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g;
  const miss = []; let m, n = 0;
  while ((m = re.exec(html))) {
    const inner = m[3];
    if (/<svg/.test(inner) || /\$\{/.test(inner)) continue;
    const t = inner.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').trim();
    if (!t || t.length < 2 || /^[−+×←→↑↓✓\-\s]+$/.test(t)) continue;
    n++;
    if (!keyOf(t)) miss.push(t.slice(0, 40));
  }
  assert.ok(n > 40, `عدد الأزرار المفحوصة ${n}`);
  assert.deepEqual(miss, [], 'أزرار بلا أيقونة');
});
