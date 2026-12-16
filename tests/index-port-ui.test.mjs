/** فحوص الواجهة بعد دمج main مع أرشفة التصاميم وقفل الشهادة فقط. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const mod = html.slice(html.indexOf('window.ZadTemplates = (() => {'), html.indexOf('window.ZadAuth=ZadAuth;'));

test('ZadLetters وقائمة السجل والخطابات', () => {
  assert.match(html, /const ZadLetters=\(\(\)=>/);
  assert.match(html, /window\.ZadLetters=ZadLetters;/);
  assert.match(html, /if\(k==='sec-secretary'&&window\.ZadLetters\)ZadLetters\.show\(\)/);
  assert.match(mod, /'new-staff','new-staff-v'/);
});

test('قالب مرفوع: paintArt وartCan و/file بلا keep وحذف يدوي', () => {
  assert.match(mod, /\(art \|\| up\) && typeof paintArt === 'function'\) paintArt\(d\)/);
  assert.match(mod, /d\.kind === 'upload' \? canEdit : canArt/);
  assert.match(mod, /upKind \|\| ZadArtwork\.fits/);
  assert.match(mod, /current\.kind === 'builtin' \|\| current\.kind === 'upload'\)/);
  assert.match(mod, /tplVersSelBtn/);
  assert.match(mod, /encodeURIComponent\(id\) \+ '\/file', \{ method: 'POST'/);
  assert.doesNotMatch(mod, /\?keep=1/);
  assert.match(html, /id="tplArtDelete"[^>]*>حذف ملف</);
});

test('قائمة التصاميم بلا + + في تاريخ الصف', () => {
  assert.doesNotMatch(mod, /\) \+ \+ '<small>'/);
});