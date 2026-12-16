/** واجهة أرشفة إصدارات التصميم: تحديد متعدد، قائمة مؤرشفة، مع بقاء الحذف اليدوي. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, readFileSync as rf } from 'node:fs';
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

test('واجهة: تحديد متعدد، أرشفة، قسم المؤرشفة، والحذف اليدوي للملف', () => {
  assert.match(html, /id="tplVersSelBtn"/);
  assert.match(html, /id="tplVersArchBtn"/);
  assert.match(html, /id="tplArchVersWrap"/);
  assert.match(mod, /\/versions\/archive/);
  assert.match(mod, /\/versions\/restore/);
  assert.match(html, /\/artwork\/delete/);
  assert.match(html, /id="tplArtDelete"/);
});

test('ترحيل 015 معطّل وترحيل أرشفة الإصدارات 016 موجود', () => {
  const migDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');
  const names = readdirSync(migDir);
  assert.ok(names.includes('016_template_version_archive.sql'));
  assert.ok(names.includes('015_cert_reset_artwork.sql'));
  const body = rf(path.join(migDir, '015_cert_reset_artwork.sql'), 'utf8');
  assert.doesNotMatch(body, /UPDATE art_template_versions SET content = NULL/i);
});