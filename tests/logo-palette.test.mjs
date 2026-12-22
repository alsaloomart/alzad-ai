import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
/* نقرأ الثوابت من نص الخادم مباشرة حتى لا يحتاج الاختبار sharp */
const srv = readFileSync(new URL('../server/logos.mjs', import.meta.url), 'utf8');
const ZAD_LOGO_COLORS = JSON.parse(srv.match(/ZAD_LOGO_COLORS = Object\.freeze\((\[[^\]]*\])\)/)[1].replace(/'/g, '"'));
const ZAD_LOGO_GRADIENT = [{ color: '#951A41', pos: 45 }, { color: '#C3663C', pos: 100 }];
assert.match(srv, /ZAD_LOGO_GRADIENT = Object\.freeze\(\[Object\.freeze\(\{ color: '#951A41', pos: 45 \}\), Object\.freeze\(\{ color: '#C3663C', pos: 100 \}\)\]\)/);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (name) => { const i = html.indexOf('const ' + name + '='); assert.ok(i > 0, name); const j = html.indexOf('\n', html.indexOf('};', i)); return html.slice(i, j); };
const ctx = {};
vm.createContext(ctx);
vm.runInContext(['LG_DEF_COLORS', 'LG_DEF_GRAD', 'LG_NAMES', 'lgPalette'].map((n) => n === 'lgPalette' ? grab(n) : html.slice(html.indexOf('const ' + n + '='), html.indexOf(';\n', html.indexOf('const ' + n + '=')) + 1)).join('\n') + '\nthis.lgPalette=lgPalette;this.LG_DEF_COLORS=LG_DEF_COLORS;', ctx);
const keys = (a) => JSON.parse(JSON.stringify(ctx.lgPalette(a).map((x) => x[0])));

test('ألوان الشعار الافتراضية في الواجهة تطابق الخادم', () => {
  assert.deepEqual([...ctx.LG_DEF_COLORS], [...ZAD_LOGO_COLORS]);
});

test('الشعار بألوان الزاد الافتراضية: الخمسة كما كانت', () => {
  assert.deepEqual(keys({ colors: [...ZAD_LOGO_COLORS], gradient: ZAD_LOGO_GRADIENT }), ['grad', '#951A41', '#E6B022', '#928888', '#FFFFFF']);
  assert.deepEqual(keys({}), ['grad', '#951A41', '#E6B022', '#928888', '#FFFFFF']);
});

test('ألوان خاصة بالشعار تظهر بترتيبها، والمتدرج فقط مع تدرّج الهوية', () => {
  assert.deepEqual(keys({ colors: ['#951A41', '#928888', '#FFFFFF', '#000000'], gradient: ZAD_LOGO_GRADIENT }), ['grad', '#951A41', '#928888', '#FFFFFF', '#000000']);
  assert.deepEqual(keys({ colors: ['#21AC9F', '#4593A4', '#FFFFFF'], gradient: [{ color: '#21AC9F', pos: 0 }, { color: '#4593A4', pos: 100 }] }), ['#21AC9F', '#4593A4', '#FFFFFF']);
  const th = ctx.lgPalette({ colors: ['#5F8671', '#F8981C', '#B71F25', '#1E2859', '#7C87A1'], gradient: [{ color: '#1E2859', pos: 0 }, { color: '#5F8671', pos: 100 }] });
  assert.deepEqual(JSON.parse(JSON.stringify(th.map((x) => x[2]))), ['أخضر ثمين', 'برتقالي ثمين', 'أحمر ثمين', 'كحلي ثمين', 'رمادي ثمين']);
});

test('بطاقات المكتبة تحفظ ترتيب لوحة الشعار ولا تضيف ألوان الزاد الخمسة', () => {
  assert.match(html, /ZadColorFX\.upgrade\(group, \{ attr: 'data-paint', keep: true,/);
  assert.match(html, /const want=o\.keep\?old\.map\(/);
});
