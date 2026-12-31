/**
 * حارس صفوف تصميم الشهادة في القاعدة أثناء الترحيل والإقلاع فقط.
 * اللقطة والمقارنة O(v) زمنًا ومكانًا حيث v عدد إصدارات cert (عادة اثنا عشر).
 * إضافة إصدار جديد مسموحة. مسارات الواجهة اليدوية بلا هذا الحارس.
 */
import { BUILTINS } from './templates.mjs';

export const CERT_GUARD_MSG =
  'حارس الشهادة: ترحيل أو إقلاع غيّر أو حذف أو أرشف تصميم شهادة قائمًا أو حرّك الإصدار المعتمد. أُلغي التطبيق. / Cert guard: a migration or startup changed, deleted, or archived an existing certificate design, or moved the current version. Rolled back.';

export class CertGuardError extends Error {
  constructor(reason) {
    super(CERT_GUARD_MSG + (reason ? ' — ' + reason : ''));
    this.name = 'CertGuardError';
    this.code = 'cert_guard_failed';
    this.reason = reason || 'cert_changed';
  }
}

function jsonNorm(v) {
  if (v == null) return null;
  if (typeof v === 'string') {
    try { return JSON.stringify(JSON.parse(v)); } catch { return v; }
  }
  return JSON.stringify(v);
}

function tsNorm(v) {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

async function tableExists(q, name) {
  const r = await q.query('SELECT to_regclass($1) AS t', ['public.' + name]);
  return !!(r.rows[0] && r.rows[0].t);
}

async function columnsOf(q, table) {
  const r = await q.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  return new Set(r.rows.map((x) => x.column_name));
}

/**
 * لقطة صف cert وإصداراته. O(v).
 * إن لم توجد الجداول تُعاد لقطة فارغة (تثبيت جديد).
 */
export async function snapshotCert(q) {
  const empty = { tables: false, template: null, versions: [] };
  if (!(await tableExists(q, 'art_templates')) || !(await tableExists(q, 'art_template_versions'))) {
    return empty;
  }
  const tcols = await columnsOf(q, 'art_templates');
  const vcols = await columnsOf(q, 'art_template_versions');
  const tsel = [
    'id',
    'current_version_id',
    tcols.has('status') ? 'status' : 'NULL::text AS status',
    tcols.has('archived_at') ? 'archived_at' : 'NULL::timestamptz AS archived_at'
  ].join(', ');
  const t = await q.query(`SELECT ${tsel} FROM art_templates WHERE id = 'cert'`);
  const vsel = [
    'id',
    'encode(sha256(content), \'hex\') AS sha256',
    'md5(content) AS md5',
    'mime',
    'byte_size',
    'title',
    vcols.has('fields') ? 'fields' : 'NULL::jsonb AS fields',
    'visibility',
    vcols.has('archived_at') ? 'archived_at' : 'NULL::timestamptz AS archived_at'
  ].join(', ');
  const v = await q.query(
    `SELECT ${vsel} FROM art_template_versions WHERE template_id = 'cert' ORDER BY id`
  );
  const template = t.rowCount
    ? {
        current_version_id: t.rows[0].current_version_id == null ? null : Number(t.rows[0].current_version_id),
        status: tcols.has('status') ? (t.rows[0].status == null ? null : String(t.rows[0].status)) : undefined,
        archived_at: tcols.has('archived_at') ? tsNorm(t.rows[0].archived_at) : undefined
      }
    : null;
  const versions = v.rows.map((row) => ({
    id: Number(row.id),
    sha256: row.sha256 == null ? null : String(row.sha256),
    md5: row.md5 == null ? null : String(row.md5),
    mime: row.mime == null ? null : String(row.mime),
    byte_size: row.byte_size == null ? null : Number(row.byte_size),
    title: row.title == null ? null : String(row.title),
    fields: vcols.has('fields') ? jsonNorm(row.fields) : undefined,
    visibility: jsonNorm(row.visibility),
    archived_at: vcols.has('archived_at') ? tsNorm(row.archived_at) : undefined
  }));
  return { tables: true, template, versions };
}

function fieldChanged(before, after, key) {
  if (before[key] === undefined || after[key] === undefined) return false;
  return before[key] !== after[key];
}

/**
 * يقارن اللقطتين. الإضافة مسموحة. O(v).
 * يعيد سببًا نصيًا أو null إن سَلِم.
 */
export function compareCertSnapshots(before, after) {
  if (!before || !before.tables) return null;
  if (before.template && !after.template) return 'cert_template_deleted';
  if (before.template && after.template) {
    if (before.template.current_version_id !== after.template.current_version_id) {
      return 'cert_current_version_id_changed';
    }
    if (fieldChanged(before.template, after.template, 'status')) return 'cert_status_changed';
    if (fieldChanged(before.template, after.template, 'archived_at')) return 'cert_archived';
  }
  const afterById = new Map((after.versions || []).map((v) => [v.id, v]));
  for (const prev of before.versions || []) {
    const next = afterById.get(prev.id);
    if (!next) return 'cert_version_deleted:' + prev.id;
    if (prev.sha256 !== next.sha256 || prev.md5 !== next.md5) return 'cert_content_changed:' + prev.id;
    if (prev.mime !== next.mime) return 'cert_mime_changed:' + prev.id;
    if (prev.byte_size !== next.byte_size) return 'cert_byte_size_changed:' + prev.id;
    if (prev.title !== next.title) return 'cert_title_changed:' + prev.id;
    if (fieldChanged(prev, next, 'fields')) return 'cert_fields_changed:' + prev.id;
    if (prev.visibility !== next.visibility) return 'cert_visibility_changed:' + prev.id;
    if (fieldChanged(prev, next, 'archived_at')) return 'cert_version_archived:' + prev.id;
  }
  return null;
}

export function assertCertPreserved(before, after) {
  const reason = compareCertSnapshots(before, after);
  if (reason) throw new CertGuardError(reason);
}

export function migrationCannotRunInTransaction(sql) {
  const s = String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  return /\bCONCURRENTLY\b/i.test(s) || /\bVACUUM\b/i.test(s);
}

async function ensureBuiltinOn(client, rows) {
  for (const t of rows) {
    await client.query(
      `INSERT INTO art_templates (id, kind, title, visibility) VALUES ($1, 'builtin', $2, $3::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [t.id, t.title, JSON.stringify(t.visibility)]
    );
  }
  await client.query(
    `INSERT INTO art_template_versions (template_id, title, visibility)
     SELECT t.id, t.title, t.visibility FROM art_templates t WHERE t.current_version_id IS NULL`
  );
  await client.query(
    `UPDATE art_templates t SET current_version_id = v.id
     FROM art_template_versions v
     WHERE t.current_version_id IS NULL AND v.template_id = t.id
       AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id)`
  );
}

/**
 * إقلاع فقط: يبذر القوالب المدمجة داخل معاملة ويقارن لقطة cert.
 * مسار طلبات الإدارة يبقى على ensureBuiltinTemplates بلا حارس. O(b+v).
 */
export async function guardedEnsureBuiltinTemplates(pool, log) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const before = await snapshotCert(client);
    await ensureBuiltinOn(client, BUILTINS);
    const after = await snapshotCert(client);
    const reason = compareCertSnapshots(before, after);
    if (reason) {
      await client.query('ROLLBACK');
      log?.error('cert_guard_failed', { reason, path: 'startup_ensure' });
      throw new CertGuardError(reason);
    }
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch {}
    throw e;
  } finally {
    client.release();
  }
}
