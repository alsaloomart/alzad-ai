import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* T-42: خلفية واحدة بيضاء بالشعار الملوّن بدل التسع العنابية، ومنتقيا لون الخلفية ولون الشعار والكليشة بألوان الزاد الخمسة */
test('أداة خلفيات الزاد: خلفية واحدة ومنتقيان بالخمسة', () => {
  assert.ok(!html.includes('id="gbGrid"'), 'شبكة الخلفيات التسع أُزيلت');
  assert.ok(!html.includes('id="gbAll"'), 'زر تحميل التسع أُزيل');
  assert.match(html, /<canvas id="gbCv"/);
  assert.match(html, /id="gbBg"[^>]*>.*data-c="white"[^>]*aria-checked="true"/, 'الخلفية البيضاء افتراضية');
  assert.match(html, /id="gbLogo"[^>]*>.*data-c="orig"[^>]*aria-checked="true"/, 'الشعار الملوّن الأصلي افتراضي');
  assert.match(html, /up\('#gbBg',GBS\.bg\);up\('#gbLogo',GBS\.logo\)/, 'المنتقيان عبر ZadColorFX');
  assert.match(html, /<span class="cpl">لون الخلفية<\/span>/);
  assert.match(html, /<span class="cpl">لون الشعار والكليشة<\/span>/);
  assert.match(html, /brandC:\(x,W,H,c\)=>rbBrandC\(x,W,H,c\)/);
});

test('منتقيات القوالب: تدرج الزاد الرسمي بدوران فقط بدل قائمة التدرجات التسع', () => {
  const fr = html.slice(html.indexOf('const ZadFrameFX=(()=>{'), html.indexOf('window.ZadFrameFX'));
  assert.ok(!fr.includes('تدرجات خلفيات الزاد'), 'قائمة التدرجات التسع أُزيلت');
  assert.ok(!fr.includes('ZAD_BG_GRADS'));
  assert.match(fr, /ZadColorFX\.gradient\(/);
  assert.match(fr, /const ANG0=270;/, 'الزاوية الافتراضية تطابق «لمسة يسار» السابقة');
  assert.match(fr, /دوران التدرج/);
});
