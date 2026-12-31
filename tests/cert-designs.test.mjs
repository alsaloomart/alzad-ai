/** حارس التصاميم الاثني عشر: الحذف أو إعادة التسمية أو تغيّر المحتوى يُسقط البناء. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CERT_DESIGNS, DESIGN_GUARD_MSG, designFiles } from './cert-designs.catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/cert-designs.sha256.json'), 'utf8'));

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function sliceOf(start, end) {
  const i = html.indexOf(start);
  assert.ok(i >= 0, DESIGN_GUARD_MSG + ' — اختفى مقطع: ' + start);
  const j = html.indexOf(end, i + start.length);
  assert.ok(j > i, DESIGN_GUARD_MSG + ' — اختفى ختام المقطع: ' + end);
  return html.slice(i, j);
}

test('الحارس يعرف التصاميم الاثني عشر ولا يزيد ولا ينقص', () => {
  assert.equal(CERT_DESIGNS.length, 12);
  assert.equal(manifest.designs.length, 12);
  assert.deepEqual(manifest.designs.map((d) => d.id), CERT_DESIGNS.map((d) => d.id));
});

test('قفل حجم شهادة الشكر 96/104 ما زال قائمًا (ART/180)', () => {
  assert.match(html, /CERT_INTRO_FZ=96,CERT_NAME_FZ=104/, DESIGN_GUARD_MSG);
  assert.match(html, /id==='ceIntro'\?CERT_INTRO_FZ:id==='ceName'\?CERT_NAME_FZ/, DESIGN_GUARD_MSG);
});

test('كل تصميم موجود وبصمته مطابقة للبيان المعتمد', () => {
  for (const spec of CERT_DESIGNS) {
    const row = manifest.designs.find((d) => d.id === spec.id);
    assert.ok(row, DESIGN_GUARD_MSG + ' — ' + spec.id);
    assert.equal(row.title, spec.title, DESIGN_GUARD_MSG);
    const files = designFiles(spec);
    assert.deepEqual(Object.keys(row.files).sort(), [...files].sort(), DESIGN_GUARD_MSG + ' — قائمة ملفات ' + spec.id);
    for (const file of files) {
      const fp = path.join(root, file);
      assert.equal(existsSync(fp), true, DESIGN_GUARD_MSG + ' — حُذف أو أُعيدت تسمية ' + file);
      const got = sha256(readFileSync(fp));
      assert.equal(got, row.files[file], DESIGN_GUARD_MSG + ' — تغيّر ' + file);
    }
    for (const [start, end] of spec.slices) {
      const key = start + ' … ' + end;
      const got = sha256(sliceOf(start, end));
      assert.equal(got, row.slices[key], DESIGN_GUARD_MSG + ' — تغيّر مقطع ' + spec.id);
    }
  }
});
