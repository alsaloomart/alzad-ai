/**
 * تفويض مركزي: نطاق الصف فقط، وقسم الإعلام بلا منحة، وبذر المدير وسجل التدقيق.
 * اختبار القاعدة يعمل عند TEST_DATABASE_URL على قاعدة اختبار تُمسح.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authorize, hasMediaGrant, templateVisible } from '../server/authz.mjs';
import { scopesForStaff } from '../server/departments.mjs';
import { createPool, migrate } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quiet = createLogger('error', { write() {} });

test('نطاق المعرفة لا يقرأ اختيار الشاشة ويسقط قسم الإعلام بلا منحة', () => {
  assert.deepEqual([...scopesForStaff(null)], ['general']);
  assert.equal(scopesForStaff({ role: 'admin', departments: [], isActive: true }), '*');
  assert.equal(scopesForStaff({ role: 'media', departments: ['sec-hr'], isActive: true }), '*');
  const hr = scopesForStaff({ role: 'staff', departments: ['sec-hr'], isActive: true });
  assert.ok(hr.has('sec-hr') && hr.has('general') && !hr.has('sec-media'));
  const mediaDept = scopesForStaff({ role: 'staff', departments: ['sec-media', 'sec-hr'], isActive: true });
  assert.ok(mediaDept.has('sec-hr') && !mediaDept.has('sec-media'));
  const parent = scopesForStaff({ role: 'staff', departments: ['dept-comm'], isActive: true });
  assert.ok(parent.has('sec-pr') && parent.has('sec-fundraising') && !parent.has('sec-media'));
  assert.equal(hasMediaGrant({ role: 'staff', departments: ['sec-media'], isActive: true }), false);
  assert.equal(hasMediaGrant({ role: 'media', departments: [], isActive: true }), true);
  assert.equal(authorize(null, 'templates.manage').status, 401);
  assert.equal(authorize({ role: 'staff', isActive: true, departments: [] }, 'templates.manage').status, 403);
  assert.equal(authorize({ role: 'media', isActive: true, departments: [] }, 'templates.manage').allow, true);
  assert.equal(authorize({ role: 'admin', isActive: true, departments: '"*"' }, 'staff.admin').allow, true);
  assert.equal(authorize({ role: 'media', isActive: true }, 'staff.admin').status, 403);
  assert.equal(authorize({ role: 'staff', isActive: true }, 'nope').error, 'forbidden');
  assert.equal(templateVisible('all', new Set(['general'])), true);
  assert.equal(templateVisible(['sec-media'], scopesForStaff({ role: 'staff', departments: ['sec-media'], isActive: true })), false);
  assert.equal(templateVisible(['sec-media'], '*'), true);
  assert.equal(templateVisible(['sec-hr'], hr), true);
});

test('الواجهة تسقط قسم الإعلام قبل منح أبناء الإدارة', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const i = html.indexOf('const canDept = (id, sess) => {');
  const slice = html.slice(i, i + 280);
  assert.ok(slice.indexOf("if (id === 'sec-media') return false;") > slice.indexOf('if (hasFullAccess(sess)) return true;'));
});

test('الترحيل يبذر المدير وسجل التدقيق بشكل تراكمي', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate(pool, quiet);
    await migrate(pool, quiet);
    const admin = await pool.query(`SELECT role, departments, is_active FROM art_staff WHERE email = 'td@alzaad.org.sa'`);
    assert.equal(admin.rowCount, 1);
    assert.equal(admin.rows[0].role, 'admin');
    assert.equal(admin.rows[0].is_active, true);
    assert.equal(admin.rows[0].departments, '*');
    await pool.query(`UPDATE art_staff SET role = 'staff', departments = '[]'::jsonb, is_active = false WHERE email = 'td@alzaad.org.sa'`);
    await pool.query(`DELETE FROM art_schema_migrations WHERE version = '004_audit_and_admin.sql'`);
    await migrate(pool, quiet);
    const again = await pool.query(`SELECT role, departments, is_active, name FROM art_staff WHERE email = 'td@alzaad.org.sa'`);
    assert.equal(again.rows[0].role, 'admin');
    assert.equal(again.rows[0].departments, '*');
    assert.equal(again.rows[0].is_active, true);
    assert.equal(again.rows[0].name, 'مدير النظام');
    const n = await pool.query(`SELECT count(*)::int n FROM art_staff WHERE email = 'td@alzaad.org.sa'`);
    assert.equal(n.rows[0].n, 1);
    await pool.query(
      `INSERT INTO art_audit_events (actor_email, action, target, detail) VALUES ('td@alzaad.org.sa', 'session.created', 'baseline', '{"screenScopeGranted":false}')`
    );
    assert.equal((await pool.query('SELECT count(*)::int n FROM art_audit_events')).rows[0].n, 1);
  } finally { await pool.end(); }
});
