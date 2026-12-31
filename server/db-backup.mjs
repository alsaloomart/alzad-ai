/**
 * نسخ احتياطي قبل الترحيل. زمن pg_dump يتبع حجم القاعدة. المكان O(1) عدا ملف النسخة.
 * بلا ART_BACKUP_DIR: لا عمل (تحذير في الإنتاج فقط). عند الضبط: الفشل يمنع الترحيل.
 * الاتصال عبر متغيرات البيئة فقط. لا تُسجَّل الأسرار ولا سلسلة الاتصال.
 */
import { spawn } from 'node:child_process';
import { createGzip, gunzipSync } from 'node:zlib';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, unlink, stat, access } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export const BACKUP_NAME_RE = /^art-pre-migrate-\d{8}T\d{6}Z(?:-\d+)?\.sql\.gz$/;
export const DEFAULT_KEEP = 10;

export class BackupError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'BackupError';
    this.code = 'backup_failed';
    this.reason = code;
  }
}

export function backupKeep(env = process.env) {
  const n = Number(env.ART_BACKUP_KEEP || DEFAULT_KEEP);
  if (!Number.isInteger(n) || n < 1) return DEFAULT_KEEP;
  return Math.min(n, 50);
}

export function parseDatabaseUrl(databaseUrl) {
  let u;
  try { u = new URL(databaseUrl); } catch { throw new BackupError('bad_database_url', 'تعذّر قراءة إعداد الاتصال دون تسجيله'); }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') {
    throw new BackupError('bad_database_url', 'بروتوكول القاعدة غير مدعوم للنسخ');
  }
  const db = decodeURIComponent((u.pathname || '').replace(/^\//, ''));
  if (!u.hostname || !db) throw new BackupError('bad_database_url', 'إعداد الاتصال ناقص');
  return {
    host: u.hostname,
    port: u.port || '5432',
    user: decodeURIComponent(u.username || ''),
    password: decodeURIComponent(u.password || ''),
    database: db,
    sslmode: u.searchParams.get('sslmode') || ''
  };
}

/** بيئة pg_dump بلا وضع السر على سطر الأوامر. */
export function pgDumpEnv(databaseUrl, env = process.env) {
  const p = parseDatabaseUrl(databaseUrl);
  const out = { ...env };
  out.PGHOST = p.host;
  out.PGPORT = String(p.port);
  out.PGUSER = p.user;
  out.PGPASSWORD = p.password;
  out.PGDATABASE = p.database;
  const ssl = p.sslmode || (env.DATABASE_SSL === 'require' ? 'require' : '');
  if (ssl) out.PGSSLMODE = ssl;
  delete out.DATABASE_URL;
  return out;
}

export function clientMajorFromVersion(text) {
  const m = String(text || '').match(/(\d+)\.\d+/);
  return m ? Number(m[1]) : 0;
}

export function serverMajorFromNum(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n < 10000) return 0;
  return Math.floor(n / 10000);
}

export function pgDumpCandidates(serverMajor) {
  const list = [];
  if (serverMajor > 0) list.push(`/usr/libexec/postgresql${serverMajor}/pg_dump`);
  for (let v = 19; v >= 14; v -= 1) {
    const p = `/usr/libexec/postgresql${v}/pg_dump`;
    if (!list.includes(p)) list.push(p);
  }
  list.push('pg_dump');
  return list;
}

function stampName(now = new Date(), seq = 0) {
  const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return seq ? `art-pre-migrate-${iso}-${seq}.sql.gz` : `art-pre-migrate-${iso}.sql.gz`;
}

async function existsExec(file) {
  try {
    await access(file, fsConstants.X_OK);
    return true;
  } catch {
    return file === 'pg_dump';
  }
}

function runCapture(bin, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { err += c; });
    child.on('error', (e) => reject(e));
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

export async function resolvePgDump(serverMajor, env = process.env) {
  for (const bin of pgDumpCandidates(serverMajor)) {
    if (bin !== 'pg_dump' && !(await existsExec(bin))) continue;
    try {
      const r = await runCapture(bin, ['--version'], env);
      if (r.code !== 0) continue;
      const major = clientMajorFromVersion(r.out || r.err);
      if (!major) continue;
      return { bin, major };
    } catch {
      continue;
    }
  }
  throw new BackupError('pg_dump_missing', 'أداة النسخ غير موجودة في الصورة');
}

export async function pruneOwnBackups(dir, keep) {
  const names = (await readdir(dir)).filter((n) => BACKUP_NAME_RE.test(n)).sort();
  const files = [];
  for (const name of names) {
    try {
      const st = await stat(path.join(dir, name));
      if (st.isFile()) files.push(name);
    } catch {
      /* مسار غير قابل للقراءة يُتخطى حتى لا يُسقط الخادم بعد نسخة ناجحة */
    }
  }
  const extra = files.length - keep;
  if (extra <= 0) return [];
  const removed = [];
  for (const name of files.slice(0, extra)) {
    await unlink(path.join(dir, name));
    removed.push(name);
  }
  return removed;
}

async function gzipDump(bin, dest, env) {
  const child = spawn(bin, ['--format=plain', '--no-owner', '--no-acl'], {
    env, stdio: ['ignore', 'pipe', 'pipe']
  });
  let err = '';
  child.stderr.on('data', (c) => { err += c; });
  const closed = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
  await pipeline(child.stdout, createGzip(), createWriteStream(dest, { mode: 0o600 }));
  const code = await closed;
  if (code !== 0) {
    try { await unlink(dest); } catch {}
    throw new BackupError('pg_dump_failed', 'فشل نسخ القاعدة');
  }
  return err;
}

export async function verifyGzipDump(file) {
  const st = await stat(file);
  if (!st.size) throw new BackupError('backup_empty', 'ملف النسخة فارغ');
  const { readFile } = await import('node:fs/promises');
  const raw = gunzipSync(await readFile(file));
  const head = raw.subarray(0, 80).toString('utf8');
  if (!head.includes('PostgreSQL database dump')) {
    throw new BackupError('backup_corrupt', 'محتوى النسخة غير صالح');
  }
}

/**
 * قبل الترحيل: إن ضُبط ART_BACKUP_DIR تُؤخذ نسخة وتُضغط وتُتحقق، وإلا يُرفض الترحيل.
 * O(حجم القاعدة) زمنًا.
 */
export async function backupBeforeMigrate(pool, log, env = process.env) {
  const dir = String(env.ART_BACKUP_DIR || '').trim();
  if (!dir) {
    if (env.NODE_ENV === 'production') {
      log?.warn('db_backup_skipped_no_dir', { hint: 'ART_BACKUP_DIR unset' });
    }
    return { skipped: true };
  }
  try {
    const databaseUrl = env.DATABASE_URL || '';
    if (!databaseUrl) throw new BackupError('database_url_missing', 'لا يمكن النسخ بلا إعداد اتصال');

    let serverMajor = 0;
    try {
      const r = await pool.query("SELECT current_setting('server_version_num') AS n");
      serverMajor = serverMajorFromNum(r.rows[0] && r.rows[0].n);
    } catch (e) {
      if (e instanceof BackupError) throw e;
      throw new BackupError('server_version_unreadable', 'تعذّر قراءة إصدار خادم القاعدة');
    }
    if (!serverMajor) throw new BackupError('server_version_unreadable', 'إصدار خادم القاعدة غير مفهوم');

    const dumpEnv = pgDumpEnv(databaseUrl, env);
    const client = await resolvePgDump(serverMajor, dumpEnv);
    if (client.major < serverMajor) {
      log?.error('db_backup_client_older', { clientMajor: client.major, serverMajor });
      throw new BackupError('pg_dump_older_than_server', 'عميل النسخ أقدم من خادم القاعدة');
    }
    if (client.major !== serverMajor) {
      log?.warn('db_backup_client_mismatch', { clientMajor: client.major, serverMajor });
    }

    await mkdir(dir, { recursive: true });
    let dest = path.join(dir, stampName());
    for (let seq = 1; seq < 20; seq += 1) {
      try {
        await stat(dest);
        dest = path.join(dir, stampName(new Date(), seq));
      } catch {
        break;
      }
    }

    log?.info('db_backup_started', { file: path.basename(dest), serverMajor, clientMajor: client.major });
    try {
      await gzipDump(client.bin, dest, dumpEnv);
      await verifyGzipDump(dest);
    } catch (e) {
      try { await unlink(dest); } catch {}
      if (e instanceof BackupError) throw e;
      throw new BackupError('backup_io', 'تعذّر حفظ النسخة الاحتياطية');
    }

    const keep = backupKeep(env);
    const removed = await pruneOwnBackups(dir, keep);
    log?.info('db_backup_ok', { file: path.basename(dest), keep, pruned: removed.length });
    return { skipped: false, file: dest, serverMajor, clientMajor: client.major };
  } catch (e) {
    if (e instanceof BackupError) {
      log?.error('db_backup_failed', { reason: e.reason });
      throw e;
    }
    log?.error('db_backup_failed', { reason: 'io' });
    throw new BackupError('backup_io', 'تعذّر حفظ النسخة الاحتياطية');
  }
}
