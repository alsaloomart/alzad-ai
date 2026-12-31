/** حارس صفوف شهادة القاعدة: ترحيل سليم يمر، والطفرات تُرفض. يُتخطى بلا PostgreSQL. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate, createPool } from '../server/db.mjs';
import { CertGuardError, guardedEnsureBuiltinTemplates, snapshotCert } from '../server/cert-guard.mjs';
import {
  APPLIED_MIGRATION_ALLOWLIST, MIGRATION_GUARD_MSG, assertNewMigrationsSafe, inspectMigrationSql
} from '../server/migration-guard.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migDir = path.join(root, 'db', 'migrations');
const CERT_IDS = [25, 26, 28, 29, 32, 33, 35, 36, 39, 40, 42, 43];

const quiet = { info() {}, warn() {}, error() {} };

async function probeUrl() {
  const candidates = [
    process.env.TEST_DATABASE_URL,
    process.env.ART_GUARD_DATABASE_URL,
    'postgresql://ubuntu:ubuntu@127.0.0.1:5432/art_cert_guard'
  ].filter(Boolean);
  for (const url of candidates) {
    const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 1500 });
    try {
      await c.connect();
      await c.query('SELECT 1');
      await c.end();
      return url;
    } catch {
      try { await c.end(); } catch {}
    }
  }
  return null;
}

const dbUrl = await probeUrl();
const skipDb = !dbUrl && 'PostgreSQL غير متاح';

async function withFreshDb(fn) {
  const pool = createPool({ databaseUrl: dbUrl });
  try {
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await migrate(pool, quiet);
    await seedCertVersions(pool);
    await fn(pool);
  } finally {
    await pool.end();
  }
}

async function seedCertVersions(pool) {
  await pool.query(`SELECT setval(pg_get_serial_sequence('art_template_versions', 'id'), GREATEST(100, (SELECT COALESCE(max(id), 1) FROM art_template_versions)))`);
  for (const id of CERT_IDS) {
    const buf = Buffer.from('cert-design-' + id);
    await pool.query(
      `INSERT INTO art_template_versions (id, template_id, title, visibility, mime, byte_size, content, fields)
       VALUES ($1, 'cert', $2, '["sec-hr"]'::jsonb, 'image/jpeg', $3, $4, '[]'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [id, 'تصميم ' + id, buf.length, buf]
    );
  }
  await pool.query(`UPDATE art_templates SET current_version_id = 43, status = 'published' WHERE id = 'cert'`);
  await pool.query(`SELECT setval(pg_get_serial_sequence('art_template_versions', 'id'), (SELECT max(id) FROM art_template_versions))`);
}

function copyMigrations() {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-mig-'));
  cpSync(migDir, dir, { recursive: true });
  return dir;
}

test('الفحص الثابت يقبل الترحيلات الحالية ويرفض مس جداول القوالب في ملف جديد', async () => {
  const r = await assertNewMigrationsSafe(migDir);
  assert.ok(r.checked >= 20);
  assert.equal(APPLIED_MIGRATION_ALLOWLIST.includes('020_thameen_job_drafts.sql'), true);
  assert.equal(inspectMigrationSql('007_templates.sql', 'DELETE FROM art_template_versions'), null);
  const bad = inspectMigrationSql('021_wipe_cert.sql', 'DELETE FROM art_template_versions WHERE template_id = \'cert\';');
  assert.equal(bad.reason, 'danger_verb');
  const upd = inspectMigrationSql('021_touch.sql', 'UPDATE art_templates SET status = \'draft\' WHERE id = \'cert\';');
  assert.equal(upd.reason, 'danger_verb');
  const ok = inspectMigrationSql(
    '021_add.sql',
    `INSERT INTO art_templates (id, kind, title, visibility) VALUES ('x', 'builtin', 'س', '"*"'::jsonb) ON CONFLICT (id) DO NOTHING;`
  );
  assert.equal(ok, null);
  const noConflict = inspectMigrationSql(
    '021_insert.sql',
    `INSERT INTO art_templates (id, kind, title, visibility) VALUES ('x', 'builtin', 'س', '"*"'::jsonb);`
  );
  assert.equal(noConflict.reason, 'missing_on_conflict_do_nothing');

  const dir = mkdtempSync(path.join(tmpdir(), 'art-mig-bad-'));
  writeFileSync(path.join(dir, '021_bad.sql'), 'TRUNCATE art_template_versions;');
  await assert.rejects(() => assertNewMigrationsSafe(dir), (e) => {
    assert.match(e.message, /ترحيل جديد يمس/);
    assert.equal(e.message.includes(MIGRATION_GUARD_MSG.slice(0, 20)), true);
    return e.code === 'migration_guard_failed';
  });
});

test('ترحيل بلا ضرر يمر بعد بذر إصدارات الشهادة', { skip: skipDb }, async () => {
  await withFreshDb(async (pool) => {
    const dir = copyMigrations();
    writeFileSync(path.join(dir, '021_harmless.sql'), 'CREATE TABLE IF NOT EXISTS art_guard_probe (id integer);\n');
    await migrate(pool, quiet, { dir });
    const n = await pool.query(`SELECT count(*)::int AS n FROM art_template_versions WHERE template_id = 'cert' AND id = ANY($1::bigint[])`, [CERT_IDS]);
    assert.equal(n.rows[0].n, 12);
    const cur = await pool.query(`SELECT current_version_id FROM art_templates WHERE id = 'cert'`);
    assert.equal(Number(cur.rows[0].current_version_id), 43);
    const applied = await pool.query(`SELECT 1 FROM art_schema_migrations WHERE version = '021_harmless.sql'`);
    assert.equal(applied.rowCount, 1);
  });
});

test('إضافة إصدار شهادة جديد مسموحة', { skip: skipDb }, async () => {
  await withFreshDb(async (pool) => {
    const dir = copyMigrations();
    writeFileSync(
      path.join(dir, '021_add_cert_version.sql'),
      `INSERT INTO art_template_versions (template_id, title, visibility, mime, byte_size, content, fields)
       VALUES ('cert', 'تصميم إضافي', '["sec-hr"]'::jsonb, 'image/jpeg', 4, '\\x01020304', '[]'::jsonb);`
    );
    await migrate(pool, quiet, { dir });
    const n = await pool.query(`SELECT count(*)::int AS n FROM art_template_versions WHERE template_id = 'cert'`);
    assert.ok(n.rows[0].n >= 13);
  });
});

async function expectMutant(sql, reasonPart) {
  await withFreshDb(async (pool) => {
    const before = await snapshotCert(pool);
    const dir = copyMigrations();
    writeFileSync(path.join(dir, '021_mutant.sql'), sql);
    await assert.rejects(
      () => migrate(pool, quiet, { dir }),
      (e) => e instanceof CertGuardError && e.code === 'cert_guard_failed' && String(e.reason).includes(reasonPart)
    );
    const applied = await pool.query(`SELECT 1 FROM art_schema_migrations WHERE version = '021_mutant.sql'`);
    assert.equal(applied.rowCount, 0);
    const after = await snapshotCert(pool);
    assert.equal(after.versions.length, before.versions.length);
    assert.equal(after.template.current_version_id, before.template.current_version_id);
    const still = await pool.query(`SELECT content, archived_at FROM art_template_versions WHERE id = 25`);
    assert.equal(still.rowCount, 1);
    assert.ok(still.rows[0].content && still.rows[0].content.length);
    assert.equal(still.rows[0].archived_at, null);
  });
}

test('طفرة حذف إصدار شهادة تُرفض ويُلغى الترحيل', { skip: skipDb }, async () => {
  await expectMutant(`DELETE FROM art_template_versions WHERE id = 25;`, 'cert_version_deleted');
});

test('طفرة تصفير محتوى إصدار شهادة تُرفض ويُلغى الترحيل', { skip: skipDb }, async () => {
  await expectMutant(`UPDATE art_template_versions SET content = NULL, byte_size = NULL, mime = NULL WHERE id = 25;`, 'cert_content_changed');
});

test('طفرة أرشفة إصدار شهادة تُرفض ويُلغى الترحيل', { skip: skipDb }, async () => {
  await expectMutant(`UPDATE art_template_versions SET archived_at = now() WHERE id = 25;`, 'cert_version_archived');
});

test('طفرة تغيير الإصدار المعتمد للشهادة تُرفض ويُلغى الترحيل', { skip: skipDb }, async () => {
  await expectMutant(`UPDATE art_templates SET current_version_id = 25 WHERE id = 'cert';`, 'cert_current_version_id_changed');
});

test('بذر الإقلاع لا يحرّك إصدار الشهادة المعتمد', { skip: skipDb }, async () => {
  await withFreshDb(async (pool) => {
    await guardedEnsureBuiltinTemplates(pool, quiet);
    const cur = await pool.query(`SELECT current_version_id, status FROM art_templates WHERE id = 'cert'`);
    assert.equal(Number(cur.rows[0].current_version_id), 43);
    assert.equal(cur.rows[0].status, 'published');
  });
});

test('النسخ لا يُعاد إن لم تبق ترحيلات معلّقة', { skip: skipDb }, async () => {
  const bak = mkdtempSync(path.join(tmpdir(), 'art-bak-pending-'));
  const pool = createPool({ databaseUrl: dbUrl });
  try {
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    const env = {
      ART_BACKUP_DIR: bak,
      DATABASE_URL: dbUrl,
      PATH: process.env.PATH,
      ART_BACKUP_KEEP: '10'
    };
    await migrate(pool, quiet, { env });
    const first = readdirSync(bak).filter((n) => n.startsWith('art-pre-migrate-') && n.endsWith('.sql.gz'));
    assert.equal(first.length, 1);
    await migrate(pool, quiet, { env });
    await migrate(pool, quiet, { env });
    const second = readdirSync(bak).filter((n) => n.startsWith('art-pre-migrate-') && n.endsWith('.sql.gz'));
    assert.equal(second.length, 1);
  } finally {
    await pool.end();
  }
});
