import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const plain = (t) => t.replace(/\u0640/g, '');

test('أزرار الإصدار الجماعي الثانوية الثلاثة: نمط موحّد رصاصي + أيقونة خطية + كشيدة + aria-label بلا كشيدة', () => {
  const i = html.indexOf('<div class="bkside">');
  const blk = html.slice(i, html.indexOf('</div>', html.indexOf('id="bkClear"', i)));
  for (const [plainLabel, shown] of [['ارفع ملف إكسل', 'ارفـع ملـف إكسـل'], ['تحميل نموذج إكسل', 'تحميـل نموذج إكسـل'], ['مسح القائمة', 'مسـح القائمـة']]) {
    assert.ok(blk.includes(`aria-label="${plainLabel}"`), plainLabel);
    assert.ok(blk.includes(`<span>${shown}</span>`), shown);
    assert.equal(plain(shown), plainLabel);
  }
  assert.equal((blk.match(/zad-bulk-btn/g) || []).length, 3);
  assert.equal((blk.match(/<svg class="zbi"/g) || []).length, 4, 'أيقونة لكل زر بما فيها اعتمد');
  assert.match(html, /\.bkside \.zad-bulk-btn\{[\s\S]*?background:#928888;[\s\S]*?color:#fff;[\s\S]*?font-weight:400;[\s\S]*?min-height:48px|background:#928888/);
  assert.match(html, /\.bkside \.zad-bulk-btn:hover[^{]*\{background:#7f7777/);
});

test('قلم عنوان صفحة القالب ملاصق لنهاية نص العنوان (ليس space-between)', () => {
  const m = html.match(/\.tpl-ptitle\{([\s\S]*?)\}/);
  assert.ok(m);
  assert.doesNotMatch(m[1], /space-between/);
  assert.match(html, /\.tpl-ptitle > \.tpl-page-pen\{[\s\S]*?margin-inline-start:8px/);
  assert.match(html, /\.tpl-ptitle > \.tpl-ptitle-t\{display:inline/);
});
