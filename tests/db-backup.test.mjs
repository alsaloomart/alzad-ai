/** نسخ ما قبل الترحيل: بلا مسار لا عمل، والفشل مغلق، والحذف يقتصر على ملفات السكربت. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  BACKUP_NAME_RE, BackupError, backupBeforeMigrate, backupKeep, parseDatabaseUrl,
  pgDumpEnv, pruneOwnBackups, serverMajorFromNum, clientMajorFromVersion, verifyGzipDump
} from '../server/db-backup.mjs';

test('تحليل الاتصال لا يضع السر في المخرجات العامة', () => {
  const p = parseDatabaseUrl('postgresql://art:s3cret@db:5432/artprod?sslmode=require');
  assert.equal(p.host, 'db');
  assert.equal(p.database, 'artprod');
  assert.equal(p.sslmode, 'require');
  const env = pgDumpEnv('postgresql://art:s3cret@db:5432/artprod', { DATABASE_SSL: 'require', PATH: '/bin' });
  assert.equal(env.PGPASSWORD, 's3cret');
  assert.equal(env.PGHOST, 'db');
  assert.equal(env.DATABASE_URL, undefined);
});

test('إصدار الخادم والعميل من الرقم والنص', () => {
  assert.equal(serverMajorFromNum('160004'), 16);
  assert.equal(serverMajorFromNum('170002'), 17);
  assert.equal(clientMajorFromVersion('pg_dump (PostgreSQL) 16.4'), 16);
  assert.equal(backupKeep({}), 10);
  assert.equal(backupKeep({ ART_BACKUP_KEEP: '3' }), 3);
});

test('بلا ART_BACKUP_DIR لا نسخ، وفي الإنتاج يُحذَّر', async () => {
  const warns = [];
  const log = { warn: (e) => warns.push(e), info() {}, error() {} };
  const r = await backupBeforeMigrate({ query: async () => ({ rows: [] }) }, log, { NODE_ENV: 'production' });
  assert.equal(r.skipped, true);
  assert.deepEqual(warns, ['db_backup_skipped_no_dir']);
  const r2 = await backupBeforeMigrate({ query: async () => ({ rows: [] }) }, log, { NODE_ENV: 'test' });
  assert.equal(r2.skipped, true);
  assert.equal(warns.length, 1);
});

test('التحقق يرفض gzip تالفًا أو بلا ترويسة النسخ', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-bak-'));
  const bad = path.join(dir, 'bad.sql.gz');
  writeFileSync(bad, Buffer.from('not-gzip'));
  await assert.rejects(() => verifyGzipDump(bad));
  const emptyish = path.join(dir, 'x.sql.gz');
  writeFileSync(emptyish, gzipSync(Buffer.from('hello')));
  await assert.rejects(() => verifyGzipDump(emptyish), (e) => e instanceof BackupError && e.reason === 'backup_corrupt');
  const good = path.join(dir, 'g.sql.gz');
  writeFileSync(good, gzipSync(Buffer.from('-- PostgreSQL database dump\nSELECT 1;\n')));
  await verifyGzipDump(good);
});

test('الاحتفاظ يحذف الأقدم من ملفات السكربت فقط', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-keep-'));
  writeFileSync(path.join(dir, 'keep-me.txt'), 'x');
  writeFileSync(path.join(dir, 'art-pre-migrate-20260101T000000Z.sql.gz'), 'a');
  writeFileSync(path.join(dir, 'art-pre-migrate-20260102T000000Z.sql.gz'), 'b');
  writeFileSync(path.join(dir, 'art-pre-migrate-20260103T000000Z.sql.gz'), 'c');
  const removed = await pruneOwnBackups(dir, 2);
  assert.deepEqual(removed, ['art-pre-migrate-20260101T000000Z.sql.gz']);
  const left = readdirSync(dir).sort();
  assert.deepEqual(left, [
    'art-pre-migrate-20260102T000000Z.sql.gz',
    'art-pre-migrate-20260103T000000Z.sql.gz',
    'keep-me.txt'
  ]);
  assert.equal(BACKUP_NAME_RE.test('art-pre-migrate-20260101T000000Z.sql.gz'), true);
  assert.equal(BACKUP_NAME_RE.test('other.sql.gz'), false);
  assert.equal(readFileSync(path.join(dir, 'keep-me.txt'), 'utf8'), 'x');
});

test('مجلد يطابق نمط الاسم لا يُحذف ولا يُسقط التقليم', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-keep-dir-'));
  mkdirSync(path.join(dir, 'art-pre-migrate-20260101T000000Z.sql.gz'));
  writeFileSync(path.join(dir, 'art-pre-migrate-20260102T000000Z.sql.gz'), 'b');
  writeFileSync(path.join(dir, 'art-pre-migrate-20260103T000000Z.sql.gz'), 'c');
  writeFileSync(path.join(dir, 'art-pre-migrate-20260104T000000Z.sql.gz'), 'd');
  const removed = await pruneOwnBackups(dir, 2);
  assert.deepEqual(removed, ['art-pre-migrate-20260102T000000Z.sql.gz']);
  const left = readdirSync(dir).sort();
  assert.deepEqual(left, [
    'art-pre-migrate-20260101T000000Z.sql.gz',
    'art-pre-migrate-20260103T000000Z.sql.gz',
    'art-pre-migrate-20260104T000000Z.sql.gz'
  ]);
});

test('مسار النسخ إن كان ملفًا يفشل مغلقًا برمز backup_failed', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-bak-file-'));
  const asFile = path.join(dir, 'not-a-dir');
  writeFileSync(asFile, 'x');
  await assert.rejects(
    () => backupBeforeMigrate(
      { query: async () => ({ rows: [{ n: '160000' }] }) },
      null,
      { ART_BACKUP_DIR: asFile, DATABASE_URL: 'postgresql://art:x@127.0.0.1:5432/art' }
    ),
    (e) => e instanceof BackupError && e.code === 'backup_failed'
  );
});

test('عند ضبط المسار بلا DATABASE_URL يُرفض النسخ', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-nourl-'));
  await assert.rejects(
    () => backupBeforeMigrate({ query: async () => ({ rows: [{ n: '160000' }] }) }, null, { ART_BACKUP_DIR: dir }),
    (e) => e instanceof BackupError && e.code === 'backup_failed'
  );
});
