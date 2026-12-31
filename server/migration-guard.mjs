/**
 * فحص ثابت لملفات الترحيل الجديدة. O(n) حيث n حجم نصوص الترحيل.
 * الترحيلات 001–020 مطبّقة سلفًا ومستثناة. الجديد الذي يمس جداول القوالب إدراج فقط مع تجاهل التعارض.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const APPLIED_MIGRATION_ALLOWLIST = Object.freeze([
  '001_init.sql',
  '002_kb.sql',
  '003_session_scope.sql',
  '004_staff_admin.sql',
  '005_settings.sql',
  '006_audit_events.sql',
  '007_templates.sql',
  '008_template_publish.sql',
  '009_audio.sql',
  '010_logos.sql',
  '011_identity_links_per_issuer.sql',
  '012_wa_dp_template.sql',
  '013_monthly_template.sql',
  '015_cert_reset_artwork.sql',
  '016_new_staff_templates.sql',
  '016_template_version_archive.sql',
  '017_art_local_admins.sql',
  '018_art_local_admins_display_name.sql',
  '019_thameen_job_template.sql',
  '020_thameen_job_drafts.sql'
]);

export const MIGRATION_GUARD_MSG =
  'ترحيل جديد يمس art_templates أو art_template_versions بأمر غير مسموح. الترحيلات من 001 إلى 020 مستثناة لأنها مطبّقة. المسموح فقط INSERT مع ON CONFLICT DO NOTHING دون حذف أو تعديل أو أرشفة صفوف الشهادة القائمة. أزل الأمر الخطر، أو أضف إصدارًا جديدًا دون مس الصفوف السابقة، ثم أعد الاختبار.';

const ALLOWED = new Set(APPLIED_MIGRATION_ALLOWLIST);
const TOUCH_RE = /\bart_template_versions\b|\bart_templates\b/i;
const DANGER_RE = /\b(DELETE|UPDATE|TRUNCATE|DROP|ALTER)\b/i;

export function stripSqlComments(sql) {
  return String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

function statementsOf(sql) {
  return stripSqlComments(sql)
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function inspectMigrationSql(filename, sql) {
  if (ALLOWED.has(filename)) return null;
  const body = stripSqlComments(sql);
  if (!TOUCH_RE.test(body)) return null;
  if (DANGER_RE.test(body)) {
    return { file: filename, reason: 'danger_verb' };
  }
  const stmts = statementsOf(sql);
  for (const stmt of stmts) {
    if (!TOUCH_RE.test(stmt)) continue;
    if (!/^\s*INSERT\b/i.test(stmt)) return { file: filename, reason: 'not_insert_only' };
    if (!/\bON\s+CONFLICT\b[\s\S]*\bDO\s+NOTHING\b/i.test(stmt)) {
      return { file: filename, reason: 'missing_on_conflict_do_nothing' };
    }
  }
  return null;
}

export async function assertNewMigrationsSafe(dir) {
  const files = (await readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  const problems = [];
  for (const f of files) {
    const sql = await readFile(path.join(dir, f), 'utf8');
    const bad = inspectMigrationSql(f, sql);
    if (bad) problems.push(bad);
  }
  if (problems.length) {
    const names = problems.map((p) => p.file).join(', ');
    const err = new Error(MIGRATION_GUARD_MSG + ' — ' + names);
    err.code = 'migration_guard_failed';
    err.problems = problems;
    throw err;
  }
  return { checked: files.length };
}
