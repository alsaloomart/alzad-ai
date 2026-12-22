import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* قاعدة فهد لكل المنصة: كل منتقي ألوان (حاليًا ومستقبلًا) يعرض ألوان الزاد الخمسة بالترتيب:
   متدرج الزاد (بدوران 360°) ← عنابي الزاد ← أصفر الزاد ← رصاصي الزاد ← أبيض، والخيارات الخاصة (الرسمي/الأصلي/شفافة) قبلها. */
const FIVE = [['grad', 'متدرج الزاد'], ['burg', 'عنابي الزاد'], ['gold', 'أصفر الزاد'], ['gray', 'رصاصي الزاد'], ['white', 'أبيض']];

test('ZadColorFX: منتقي موحّد بخمسة ألوان الزاد ودوران التدرج', () => {
  const fx = html.slice(html.indexOf('const ZadColorFX=(()=>{'), html.indexOf('window.ZadColorFX=ZadColorFX;'));
  assert.ok(fx.length > 1000, 'ZadColorFX موجود');
  const m = /const FIVE=(\[\[.*?\]\]);/.exec(fx);
  assert.ok(m, 'قائمة الخمسة');
  assert.deepEqual(JSON.parse(m[1].replace(/'/g, '"')), FIVE);
  assert.match(fx, /HEX=\{burg:'#951A41',gold:'#E6B022',gray:'#928888',white:'#FFFFFF'\}/);
  assert.match(fx, /دوران التدرج/);
  assert.match(fx, /امتداد التدرج/);
  assert.match(fx, /nbgrad-rot/);
  /* لا وصول قبل التعريف: الاستدعاءات السابقة تُؤجَّل لطابور يُفرَّغ بعد التعريف */
  const def = html.indexOf('const ZadColorFX=(()=>{');
  const before = html.slice(0, def).split('\n').filter((l) => /^ZadColorFX\.upgrade\(/.test(l));
  assert.deepEqual(before, [], 'استدعاء ZadColorFX قبل تعريفه');
});

test('كل منتقي ألوان في المنصة يمر على المساعد الموحّد', () => {
  const ids = ['ceCI', 'ceCN', 'ceCB', 'coCT', 'wdLogo', 'wdTxtCol', 'cDots', 'thDots', 'ecBg', 'ecCol', 'qrCol', 'qrBg', 'lgmCol', 'lgmBg', 'lmoCol', 'lmoBg', 'lgCols', 'mlCols', 'soCol', 'soBand'];
  for (const id of ids) assert.ok(html.includes(`ZadColorFX.upgrade($('#${id}')`) || html.includes(`ZadColorFX.upgrade($i('${id}')`) || html.includes(`ZadColorFX.upgrade($('#'+gid)`), `المنتقي ${id} غير مربوط بـ ZadColorFX`);
  /* منتقيات الإطارات (ZadFrameFX) تعرض نفس الخمسة */
  const fr = html.slice(html.indexOf('const ZadFrameFX=(()=>{'), html.indexOf('window.ZadFrameFX'));
  assert.match(fr, /const PAL=\[\['#951A41','عنابي الزاد'\],\['#E6B022','أصفر الزاد'\],\['#928888','رصاصي الزاد'\],\['#FFFFFF','أبيض'\]\]/);
  assert.match(fr, /sw\('grad',GRAD_SW,'متدرج الزاد'\)/);
});

test('مكتبة الشعارات: منتقي الخمسة بدل منتقي اللون الحر وكود Hex، والتلوين بقناع الشفافية', () => {
  const box = html.slice(html.indexOf('<div class="tplbox" id="zlbBox"'), html.indexOf('<section class="view wrap" id="v-upload-tpl"'));
  assert.doesNotMatch(box, /type="color"/);
  assert.doesNotMatch(box, /zlb-hex/);
  const cards = html.slice(html.indexOf('const lgPaletteKind='), html.indexOf('const LgTint='));
  for (const [k, t] of FIVE) {
    const key = k === 'grad' ? 'grad' : { burg: '#951A41', gold: '#E6B022', gray: '#928888', white: '#FFFFFF' }[k];
    assert.ok(cards.includes(`['${key}',`), `بطاقة الشعار فيها ${t}`);
  }
  assert.match(cards, /label:kind==='thameen'\?'بألوانه':'الأصل'/);
  assert.match(cards, /#21AC9F/);
  assert.match(cards, /#4593A4/);
  const tint = html.slice(html.indexOf('const LgTint=(()=>{'), html.indexOf('window.ZadLogos = (() => {'));
  assert.match(tint, /source-in/);
  assert.match(tint, /ZadColorFX\.gradient\(/);
  assert.match(html, /ZadColorFX\.upgrade\(group, \{ attr: 'data-paint'/);
});
