/**
 * يُشغَّل بعد النشر لتعيين أول مدير. البريد لا يُكتب في المستودع: يُمرَّر في ADMIN_EMAIL.
 * قبل التعديل تُكتب نسخة من art_staff. الزمن O(n) لنسخ الدليل ثم O(1) للتعيين.
 *
 *   ADMIN_EMAIL='...' DATABASE_URL='...' node scripts/assign-first-admin.mjs
 *   ADMIN_NAME اختياري. BACKUP_DIR اختياري (الافتراضي مجلد backups بجانب التشغيل).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import pg from 'pg';

const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
if (!EMAIL_RE.test(email)) {
  console.error('حدّد بريد المدير في ADMIN_EMAIL. لا يُحفظ البريد داخل المستودع.');
  process.exit(1);
}
const name = String(process.env.ADMIN_NAME || 'مدير النظام').trim().replace(/\s+/g, ' ');
if (!name || name.length > 120) {
  console.error('ADMIN_NAME غير صالح.');
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL غير مضبوط.');
  process.exit(1);
}

const dir = process.env.BACKUP_DIR || path.join(process.cwd(), 'backups');
await mkdir(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const jsonPath = path.join(dir, `art_staff-${stamp}.json`);

const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();
try {
  const snap = await client.query('SELECT id, email, name, role, departments, is_active, created_at, updated_at FROM art_staff ORDER BY email');
  await writeFile(jsonPath, JSON.stringify(snap.rows, null, 2) + '\n');
  const dumpPath = path.join(dir, `art_staff-${stamp}.sql`);
  await new Promise((resolve) => {
    const child = spawn('pg_dump', ['--data-only', '--table=art_staff', '--file', dumpPath, databaseUrl], { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('exit', (code) => resolve(code === 0));
  });
  await client.query('BEGIN');
  const r = await client.query(
    `INSERT INTO art_staff (email, name, role, departments)
     VALUES ($1, $2, 'admin', '"*"'::jsonb)
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name, role = 'admin', departments = '"*"'::jsonb, is_active = true, updated_at = now()
     RETURNING id`,
    [email, name]);
  await client.query(
    `INSERT INTO art_audit_events (actor_id, actor_email, action, target, detail)
     VALUES ($1, $2, 'staff.bootstrap_admin', $1::text, $3::jsonb)`,
    [r.rows[0].id, email, JSON.stringify({ role: 'admin', departments: '*' })]);
  await client.query('COMMIT');
  console.log('تم تعيين المدير. النسخة: ' + jsonPath);
} catch (e) {
  try { await client.query('ROLLBACK'); } catch {}
  console.error('تعذّر التعيين. النسخة إن كُتبت تبقى في ' + dir);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
