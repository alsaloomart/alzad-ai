/** حراسة آخر مدير ونوع الصورة وظهور القالب. بلا شبكة ولا قاعدة. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksLastAdmin, hasMediaGrant } from '../server/authz.mjs';
import { sniffImage, templateVisible, BUILTINS } from '../server/templates.mjs';
import { staffSeesAll } from '../server/departments.mjs';

const admin = { id: 'a', role: 'admin', isActive: true, departments: '*' };
const other = { id: 'b', role: 'admin', isActive: true, departments: '*' };
const staff = { id: 's', role: 'staff', isActive: true, departments: ['sec-media'] };

test('لا يُسحب دور آخر مدير نشط ولا يُوقف', () => {
  assert.equal(blocksLastAdmin([admin], 'a', { role: 'staff', isActive: true }), true);
  assert.equal(blocksLastAdmin([admin], 'a', { role: 'admin', isActive: false }), true);
  assert.equal(blocksLastAdmin([admin, other], 'a', { role: 'staff', isActive: true }), false);
  assert.equal(blocksLastAdmin([admin], 'a', { role: 'admin', isActive: true, departments: ['sec-hr'] }), false);
  assert.equal(blocksLastAdmin([staff], 's', { role: 'staff', isActive: false }), false);
});

test('قسم الإعلام بلا دور media لا يفتح كل الأقسام', () => {
  assert.equal(staffSeesAll(staff), false);
  assert.equal(staffSeesAll({ role: 'media', isActive: true, departments: ['sec-hr'] }), true);
  assert.equal(hasMediaGrant(staff), false);
  assert.equal(hasMediaGrant({ role: 'media', isActive: true }), true);
});

test('التعرف على PNG وJPEG وWebP ورفض ما عداها وما زاد على 5MB', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(8)]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(9)]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
  assert.equal(sniffImage(png), 'image/png');
  assert.equal(sniffImage(jpg), 'image/jpeg');
  assert.equal(sniffImage(webp), 'image/webp');
  assert.equal(sniffImage(Buffer.from('GIF89a' + 'xxxxxxxx')), null);
  assert.equal(sniffImage(Buffer.alloc(5 * 1024 * 1024 + 1)), null);
});

test('القوالب الحالية تحتفظ بظهورها، والعداد للجميع، والضيف يرى العام فقط', () => {
  const counter = BUILTINS.find((t) => t.id === 'counter');
  const cert = BUILTINS.find((t) => t.id === 'cert');
  assert.equal(counter.visibility, '*');
  assert.deepEqual(cert.visibility, ['sec-hr']);
  const guest = { role: 'staff', isActive: true, departments: [] };
  assert.equal(templateVisible(counter, guest), true);
  assert.equal(templateVisible(cert, guest), false);
  assert.equal(templateVisible(cert, staff), false);
  assert.equal(templateVisible({ ...cert, visibility: ['sec-media'] }, staff), true);
  assert.equal(templateVisible({ ...cert, archivedAt: 1 }, { role: 'admin', isActive: true }), false);
});
