import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const src = html.slice(html.indexOf('const ZadOpacity=(()=>{'), html.indexOf('window.ZadOpacity=ZadOpacity;'));

/* T-41: شفافية لكل عنصر — أيقونة «الشفافية» يسار الرأس، صف واحد مفتوح، 0–100 بخطوة 5، رقم بأرقام غربية، نقر مزدوج/إعادة = 100٪ */
test('ZadOpacity: الأيقونة والصف والإعادة', () => {
  assert.ok(src.length > 2000);
  assert.match(src, /aria-label','الشفافية'/);
  assert.match(src, /width="20" height="20"/);
  assert.match(src, /type="range" class="zop-r" min="0" max="100" step="5" value="100"/);
  assert.match(src, /inputmode="numeric"/);
  assert.match(src, /\\u0660-\\u0669/, 'تحويل الأرقام العربية إلى غربية');
  assert.match(src, /let openRow=null/, 'صف واحد مفتوح فقط');
  assert.match(src, /dblclick/);
  assert.match(src, /zfx-nudge-re/, 'زر «إعـادة» يعيد 100٪');
  assert.match(src, /row\.hidden=true/);
  assert.match(html, /\.zop-btn,\.zfx-nudge button\.zop-btn[^{]*\{[^}]*min-width:44px;height:44px!important/);
  assert.match(html, /\.zop-btn\.is-on[^{]*\{color:#951A41!important\}/);
  assert.match(html, /color:#928888!important/);
  assert.match(html, /#383838 0 var\(--zop,100%\),#E5E5E5/, 'تعبئة فحمية ومسار رمادي فاتح بلا ذهبي');
});

test('كل قالب يربط الشفافية بعناصره ويطبقها في الرسم', () => {
  const need = [
    ["ZadOpacity.bindText(OP,id,k)", 4],
    ["ZadOpacity.bindText(OP,'wbTitle','title')", 1],
    ["ZadOpacity.bindText(OP,'wdPill','pill')", 1],
    ["'plogo'", 2], ["'pill',{label:'شريط اسم المعزّى'}", 1], ["'pill',{label:'شريط الاسم'}", 1],
    ["'photobg'", 3], ["'card',{label:'البطاقة'}", 1], ["'photo',{label:'الصورة'}", 1],
    ["'frame',{label:'إطار الصورة'}", 1], ["'frame',{label:'الإطار'}", 1], ["'bg',{label:'الخلفية'}", 2], ["'logo',{label:'الشعار'}", 1],
  ];
  for (const [s, n] of need) assert.ok(html.split(s).length - 1 >= n, `${s} ×${n}`);
  assert.equal(html.split('ZadOpacity.store(').length - 1, 8, 'مخزن لكل قالب (8: منها مصنع قالبي ترحيب موظف)');
});
