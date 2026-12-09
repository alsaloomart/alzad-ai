/** واجهة أرشفة التصاميم السابقة: قائمة بارتفاع ثابت، تحديد متعدد، بلا حذف نهائي. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const mod = html.slice(html.indexOf('window.ZadTemplates = (() => {'), html.indexOf('window.ZadAuth=ZadAuth;'));

test('CSS: قائمة التصاميم بحد ارتفاع وتمرير داخلي، وبطاقة ثابتة عند وجود قائمة', () => {
  const vers = html.match(/\.tplvers\{[^}]+\}/g).join(';');
  assert.match(vers, /max-height:\s*min\(280px,34vh\)/);
  assert.match(vers, /overflow-y:\s*auto/);
  assert.match(html, /\.tplcard\.tpl-has-vers\{[^}]*height:\s*min\(640px/);
});

test('واجهة: تحديد متعدد، أرشفة، قسم المؤرشفة، بلا مسار حذف نهائي', () => {
  assert.match(html, /id="tplVersSelBtn"/);
  assert.match(html, /id="tplVersArchBtn"/);
  assert.match(html, /id="tplArchVersWrap"/);
  assert.match(mod, /\/versions\/archive/);
  assert.match(mod, /\/versions\/restore/);
  assert.doesNotMatch(html, /\/artwork\/delete/);
  assert.doesNotMatch(html, /deleteTemplateDesign/);
});

test('لا ترحيل 015 ولا ملف حذف نهائي في المستودع', () => {
  const migDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');
  const names = readdirSync(migDir);
  assert.ok(names.includes('016_template_version_archive.sql'));
  assert.ok(!names.some((n) => n.startsWith('015_')));
});