/** سكربت أول مدير: التدقيق بمعاملات منفصلة، ونسخ JSON، وتكرار التشغيل بأمان. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool, migrate } from '../server/db.mjs';

const script = fileURLToPath(new URL('../scripts/assign-first-admin.mjs', import.meta.url));
const email = 'bootstrap.admin@example.invalid';

function runScript(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('exit', (code) => resolve({ code, out, err }));
  });
}

test('assign-first-admin يعيّن مديرًا ويسجّل bootstrap ويتكرر بأمان', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  const backupDir = await mkdtemp(path.join(tmpdir(), 'art-staff-bak-'));
  try {
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await migrate(pool);

    const env = {
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      ADMIN_EMAIL: email,
      ADMIN_NAME: 'مدير الاختبار',
      BACKUP_DIR: backupDir
    };
    const first = await runScript(env);
    assert.equal(first.code, 0, first.err || first.out);
    assert.match(first.out + first.err, /تم تعيين المدير/);
    assert.match(first.out + first.err, /pg_dump غير متوفر|نسخة SQL/);

    const row = await pool.query('SELECT id, email, role, departments, is_active FROM art_staff WHERE email = $1', [email]);
    assert.equal(row.rowCount, 1);
    assert.equal(row.rows[0].role, 'admin');
    assert.equal(row.rows[0].departments, '*');
    assert.equal(row.rows[0].is_active, true);
    const staffId = row.rows[0].id;

    const audits = await pool.query(
      `SELECT actor_id, action, target, detail FROM art_audit_events WHERE action = 'staff.bootstrap_admin' AND target = $1 ORDER BY id`,
      [String(staffId)]);
    assert.ok(audits.rowCount >= 1);
    assert.equal(audits.rows[0].actor_id, staffId);
    assert.deepEqual(audits.rows[0].detail, { role: 'admin', departments: '*' });

    const names = await readdir(backupDir);
    assert.ok(names.some((n) => n.endsWith('.json')));
    const jsonBody = await readFile(path.join(backupDir, names.find((n) => n.endsWith('.json'))), 'utf8');
    assert.ok(JSON.parse(jsonBody).length >= 0);

    const second = await runScript(env);
    assert.equal(second.code, 0, second.err || second.out);
    const row2 = await pool.query('SELECT id, role, departments FROM art_staff WHERE email = $1', [email]);
    assert.equal(row2.rows[0].id, staffId);
    assert.equal(row2.rows[0].role, 'admin');
    assert.equal(row2.rows[0].departments, '*');
  } finally {
    await pool.end();
  }
});