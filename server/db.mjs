/**
 * طبقة PostgreSQL: ترحيل المخطط ومخزن الجلسات (موحّد أو إنترَا: المحاولات والربط).
 * كل الاستعلامات بمعاملات؛ لا تُسجَّل القيم.
 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { backupBeforeMigrate } from './db-backup.mjs';
import {
  snapshotCert, compareCertSnapshots, CertGuardError, migrationCannotRunInTransaction
} from './cert-guard.mjs';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');

export function createPool(cfg) {
  if (!cfg.databaseUrl) return null;
  const pool = new pg.Pool({
    connectionString: cfg.databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: cfg.databaseSsl ? { rejectUnauthorized: true } : undefined
  });
  pool.on('error', () => {});
  return pool;
}

export async function migrate(pool, log, opts = {}) {
  const dir = opts.dir || MIGRATIONS_DIR;
  const env = opts.env || process.env;
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727272)');
    await client.query(`CREATE TABLE IF NOT EXISTS art_schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Set((await client.query('SELECT version FROM art_schema_migrations')).rows.map((r) => r.version));
    const files = (await readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
    const pending = files.filter((f) => !done.has(f));
    if (pending.length) await backupBeforeMigrate(pool, log, env);
    let before = await snapshotCert(client);
    for (const f of pending) {
      const sql = await readFile(path.join(dir, f), 'utf8');
      const noTx = migrationCannotRunInTransaction(sql);
      if (noTx && before.tables && (before.template || (before.versions && before.versions.length))) {
        if (log) log.error('cert_guard_failed', { reason: 'non_transactional_migration', version: f });
        throw new CertGuardError('non_transactional_migration:' + f);
      }
      if (noTx) {
        await client.query(sql);
        const after = await snapshotCert(client);
        const reason = compareCertSnapshots(before, after);
        if (reason) {
          if (log) log.error('cert_guard_failed', { reason, version: f });
          throw new CertGuardError(reason);
        }
        await client.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
        before = after;
        if (log) log.info('db_migration_applied', { version: f });
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(sql);
        const after = await snapshotCert(client);
        const reason = compareCertSnapshots(before, after);
        if (reason) {
          await client.query('ROLLBACK');
          if (log) log.error('cert_guard_failed', { reason, version: f });
          throw new CertGuardError(reason);
        }
        await client.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
        await client.query('COMMIT');
        before = after;
        if (log) log.info('db_migration_applied', { version: f });
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      }
    }
  } finally {
    try { await client.query('SELECT pg_advisory_unlock(727272)'); } catch {}
    client.release();
  }
}

export async function ping(pool) {
  if (!pool) return 'off';
  try { await pool.query('SELECT 1'); return 'up'; } catch { return 'down'; }
}

const ms = (d) => (d instanceof Date ? d.getTime() : Number(d));

function templateRow(r) {
  if (!r) return null;
  return {
    id: r.id, kind: r.kind, title: r.title, visibility: r.visibility,
    versionId: r.current_version_id == null ? null : Number(r.current_version_id),
    archivedAt: r.archived_at ? ms(r.archived_at) : null,
    hasFile: !!r.has_file, status: r.status || 'published',
    fields: Array.isArray(r.fields) ? r.fields : [],
    width: r.width == null ? null : Number(r.width),
    height: r.height == null ? null : Number(r.height)
  };
}

/** يقفل صفوف المدراء النشطين بترتيب ثابت ثم يعدّ غير الهدف. O(a) حيث a عدد المدراء. */
async function countOtherActiveAdmins(client, id) {
  const r = await client.query(
    `SELECT id FROM art_staff WHERE role = 'admin' AND is_active ORDER BY id FOR UPDATE`);
  return r.rows.filter((row) => row.id !== id).length;
}

function staffRow(r) {
  if (!r) return null;
  return { id: r.id, email: r.email, name: r.name, role: r.role, departments: r.departments, isActive: r.is_active };
}

function sameJson(a, b) {
  const norm = (v) => {
    if (v === '*' || v === 'all' || v === 'admin') return '*';
    if (Array.isArray(v)) return [...v].map(String).sort();
    return v;
  };
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

function audioRow(r) {
  return {
    id: r.id, title: r.title, visibility: r.visibility, versionId: r.current_version_id == null ? null : Number(r.current_version_id),
    archivedAt: r.archived_at ? ms(r.archived_at) : null, updatedAt: r.updated_at ? ms(r.updated_at) : null, byteSize: r.byte_size == null ? null : Number(r.byte_size)
  };
}

function logoRow(r) {
  return {
    id: r.id, title: r.title, visibility: r.visibility, colors: r.colors, gradient: r.gradient,
    versionId: r.current_version_id == null ? null : Number(r.current_version_id),
    archivedAt: r.archived_at ? ms(r.archived_at) : null, updatedAt: r.updated_at ? ms(r.updated_at) : null,
    byteSize: r.byte_size == null ? null : Number(r.byte_size), mime: r.mime || null,
    width: r.width == null ? null : Number(r.width), height: r.height == null ? null : Number(r.height), analysis: r.analysis || {}
  };
}

async function writeAudit(q, actor, action, target, detail) {
  await q.query(
    `INSERT INTO art_audit_events (actor_id, actor_email, action, target, detail)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actor && actor.id ? actor.id : null, actor && actor.email ? actor.email : null, action, target || null, JSON.stringify(detail || {})]);
}

export function createStore(pool) {
  return {
    async insertCsrf({ tokenHash, expiresAt }) {
      await pool.query('INSERT INTO art_auth_csrf (token_hash, expires_at) VALUES ($1, to_timestamp($2 / 1000.0))', [tokenHash, expiresAt]);
    },
    async claimCsrf(tokenHash, now) {
      const r = await pool.query('DELETE FROM art_auth_csrf WHERE token_hash = $1 AND expires_at > to_timestamp($2 / 1000.0) RETURNING 1', [tokenHash, now]);
      return r.rowCount === 1;
    },
    async insertAttempt({ stateHash, nonceHash, verifierSeal, expiresAt, scopeId = null }) {
      await pool.query(
        'INSERT INTO art_auth_attempts (state_hash, nonce_hash, verifier_seal, expires_at, scope_id) VALUES ($1, $2, $3, to_timestamp($4 / 1000.0), $5)',
        [stateHash, nonceHash, verifierSeal, expiresAt, scopeId]);
    },
    async claimAttempt(stateHash, now) {
      const r = await pool.query(
        'DELETE FROM art_auth_attempts WHERE state_hash = $1 AND expires_at > to_timestamp($2 / 1000.0) RETURNING nonce_hash, verifier_seal, scope_id',
        [stateHash, now]);
      return r.rowCount === 1 ? { nonceHash: r.rows[0].nonce_hash, verifierSeal: r.rows[0].verifier_seal, scopeId: r.rows[0].scope_id } : null;
    },
    async findLink(issuer, subject) {
      const r = await pool.query('SELECT staff_id FROM art_identity_links WHERE issuer = $1 AND subject = $2', [issuer, subject]);
      return r.rowCount ? { staffId: r.rows[0].staff_id } : null;
    },
    async findStaff(id) {
      const r = await pool.query('SELECT id, email, name, role, departments, is_active FROM art_staff WHERE id = $1', [id]);
      return staffRow(r.rows[0]);
    },
    async matchStaffByEmail(email) {
      const r = await pool.query('SELECT id, is_active FROM art_staff WHERE email = $1 LIMIT 2', [email]);
      if (r.rowCount === 0) return { kind: 'none' };
      if (r.rowCount > 1) return { kind: 'ambiguous' };
      return r.rows[0].is_active ? { kind: 'active', staffId: r.rows[0].id } : { kind: 'inactive', staffId: r.rows[0].id };
    },
    async linkAndCreateSession({ issuer, subject, staffId, tokenHash, accessSeal, accessExpiresAt, expiresAt, via = 'link' }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const st = await client.query('SELECT is_active FROM art_staff WHERE id = $1 FOR UPDATE', [staffId]);
        if (!st.rowCount || !st.rows[0].is_active) { await client.query('ROLLBACK'); return 'staff_inactive'; }
        const bySub = await client.query('SELECT staff_id FROM art_identity_links WHERE issuer = $1 AND subject = $2', [issuer, subject]);
        if (bySub.rowCount && bySub.rows[0].staff_id !== staffId) { await client.query('ROLLBACK'); return 'subject_linked'; }
        if (!bySub.rowCount) {
          /* التفرد لكل مزوّد: موظف واحد لا يملك هويتين من المزوّد نفسه، ويجوز له هوية لكل مزوّد (إنترَا وموحّد). */
          const byStaff = await client.query('SELECT 1 FROM art_identity_links WHERE staff_id = $1 AND issuer = $2', [staffId, issuer]);
          if (byStaff.rowCount) { await client.query('ROLLBACK'); return 'staff_linked'; }
          await client.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [issuer, subject, staffId]);
          await writeAudit(client, null, 'identity.link', staffId, { issuer, via });
        }
        await client.query(
          `INSERT INTO art_sessions (token_hash, staff_id, issuer, subject, access_seal, access_expires_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0), to_timestamp($7 / 1000.0))`,
          [tokenHash, staffId, issuer, subject, accessSeal, accessExpiresAt, expiresAt]);
        /* دخول ناجح: أي طلب معلّق قديم لهذه الهوية يُغلق (لا يُحذف) كي لا يبقى «معلّقًا» وصاحبه يدخل. */
        await client.query(
          `UPDATE art_access_requests SET closed_at = now(), decision = 'APPROVED', staff_id = $3
           WHERE issuer = $1 AND subject = $2 AND closed_at IS NULL`, [issuer, subject, staffId]);
        await client.query('COMMIT');
        return 'ok';
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally {
        client.release();
      }
    },
    async createScopedSession({ issuer, subject, scopeId, guestEmail, guestName, tokenHash, accessSeal, accessExpiresAt, expiresAt }) {
      await pool.query(
        `INSERT INTO art_sessions (token_hash, staff_id, issuer, subject, access_seal, access_expires_at, expires_at, scope_id, guest_email, guest_name)
         VALUES ($1, NULL, $2, $3, $4, to_timestamp($5 / 1000.0), to_timestamp($6 / 1000.0), $7, $8, $9)`,
        [tokenHash, issuer, subject, accessSeal, accessExpiresAt, expiresAt, scopeId, guestEmail, guestName]);
      return 'ok';
    },
    async insertPending(issuer, subject, email) {
      await pool.query(
        `INSERT INTO art_access_requests (issuer, subject, email) VALUES ($1, $2, $3)
         ON CONFLICT (issuer, subject) WHERE closed_at IS NULL DO NOTHING`,
        [issuer, subject, email || null]);
    },
    /* طلب انضمام: حساب موثّق بلا صف في الدليل. طلب مفتوح واحد لكل هوية، ويُحدَّث بآخر اختيار. */
    async insertRequest({ issuer, subject, email, name, scopeId }) {
      await pool.query(
        `INSERT INTO art_access_requests (issuer, subject, email, name, scope_id) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (issuer, subject) WHERE closed_at IS NULL
         DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, scope_id = EXCLUDED.scope_id, updated_at = now()`,
        [issuer, subject, email || null, name || null, scopeId || null]);
    },
    async listRequests() {
      const r = await pool.query(
        `SELECT id, issuer, email, name, scope_id, created_at, updated_at FROM art_access_requests
         WHERE closed_at IS NULL ORDER BY updated_at DESC LIMIT 500`);
      return r.rows.map((x) => ({ id: x.id, issuer: x.issuer, email: x.email, name: x.name, scopeId: x.scope_id, createdAt: ms(x.created_at), updatedAt: ms(x.updated_at) }));
    },
    async listStaff() {
      const r = await pool.query('SELECT id, email, name, role, departments, is_active, updated_at FROM art_staff ORDER BY name LIMIT 5000');
      return r.rows.map((x) => ({ ...staffRow(x), updatedAt: ms(x.updated_at) }));
    },
    async appendAudit(event) { await writeAudit(pool, event.actor, event.action, event.target, event.detail); },
    async createStaff({ email, name, role, departments }, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query(
          `INSERT INTO art_staff (email, name, role, departments) VALUES ($1, $2, $3, $4::jsonb)
           ON CONFLICT (email) DO NOTHING RETURNING id`, [email, name, role, JSON.stringify(departments)]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'duplicate' }; }
        await writeAudit(client, actor, 'staff.create', r.rows[0].id, { role, departments });
        await client.query('COMMIT');
        return { ok: true, id: r.rows[0].id };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async updateStaff(id, { email, name, role, departments, isActive }, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const others = await countOtherActiveAdmins(client, id);
        const cur = await client.query('SELECT email, role, departments, is_active FROM art_staff WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const c0 = cur.rows[0];
        if (c0.role === 'admin' && c0.is_active && (role !== 'admin' || !isActive) && others === 0) {
          await client.query('ROLLBACK'); return { ok: false, error: 'last_admin' };
        }
        if (email !== c0.email) {
          const dup = await client.query('SELECT 1 FROM art_staff WHERE email = $1 AND id <> $2', [email, id]);
          if (dup.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'duplicate' }; }
          await client.query('DELETE FROM art_identity_links WHERE staff_id = $1', [id]);
        }
        await client.query(
          `UPDATE art_staff SET email = $2, name = $3, role = $4, departments = $5::jsonb, is_active = $6, updated_at = now() WHERE id = $1`,
          [id, email, name, role, JSON.stringify(departments), isActive]);
        if (email !== c0.email || role !== c0.role || isActive !== c0.is_active || !sameJson(departments, c0.departments)) {
          await client.query('UPDATE art_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL', [id]);
        }
        if (role !== c0.role) await writeAudit(client, actor, 'staff.role', id, { from: c0.role, to: role });
        if (!sameJson(departments, c0.departments)) await writeAudit(client, actor, 'staff.departments', id, { from: c0.departments, to: departments });
        if (isActive !== c0.is_active) await writeAudit(client, actor, isActive ? 'staff.activate' : 'staff.deactivate', id, { from: c0.is_active, to: isActive });
        await client.query('COMMIT');
        return { ok: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async deleteStaff(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const others = await countOtherActiveAdmins(client, id);
        const cur = await client.query('SELECT role, is_active FROM art_staff WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const c0 = cur.rows[0];
        if (c0.role === 'admin' && c0.is_active && others === 0) {
          await client.query('ROLLBACK'); return { ok: false, error: 'last_admin' };
        }
        if (c0.is_active) {
          await client.query('UPDATE art_staff SET is_active = false, updated_at = now() WHERE id = $1', [id]);
          await client.query('UPDATE art_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL', [id]);
          await writeAudit(client, actor, 'staff.deactivate', id, { via: 'archive' });
        }
        await client.query('COMMIT');
        return { ok: true, archived: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async approveRequest(id, { name, role, departments }, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const q = await client.query('SELECT issuer, subject, email FROM art_access_requests WHERE id = $1 AND closed_at IS NULL FOR UPDATE', [id]);
        if (!q.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const { issuer, subject, email } = q.rows[0];
        if (!email) { await client.query('ROLLBACK'); return { ok: false, error: 'no_email' }; }
        const linked = await client.query('SELECT staff_id FROM art_identity_links WHERE issuer = $1 AND subject = $2', [issuer, subject]);
        if (linked.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'already_linked' }; }
        const ins = await client.query(
          `INSERT INTO art_staff (email, name, role, departments) VALUES ($1, $2, $3, $4::jsonb)
           ON CONFLICT (email) DO NOTHING RETURNING id`, [email, name, role, JSON.stringify(departments)]);
        if (!ins.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'duplicate' }; }
        const staffId = ins.rows[0].id;
        await client.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [issuer, subject, staffId]);
        await client.query(`UPDATE art_access_requests SET closed_at = now(), decision = 'APPROVED', staff_id = $2 WHERE id = $1`, [id, staffId]);
        await writeAudit(client, actor, 'staff.create', staffId, { role, departments, via: 'approve' });
        await client.query('COMMIT');
        return { ok: true, id: staffId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /* روابط هوية مزوّد واحد، مع آخر دخول (من الجلسات). المعرّف الخارجي لا يُعاد كاملًا. */
    async listIdentityLinks(issuer) {
      const r = await pool.query(
        `SELECT l.staff_id, l.created_at, s.name, s.email, s.is_active, left(md5(l.subject), 8) AS sub_short,
                (SELECT max(x.created_at) FROM art_sessions x WHERE x.issuer = l.issuer AND x.subject = l.subject) AS last_login
         FROM art_identity_links l JOIN art_staff s ON s.id = l.staff_id
         WHERE l.issuer = $1 ORDER BY l.created_at DESC LIMIT 1000`, [issuer]);
      return r.rows.map((x) => ({ staffId: x.staff_id, name: x.name, email: x.email, isActive: x.is_active, linkedAt: ms(x.created_at),
        lastLoginAt: x.last_login ? ms(x.last_login) : null, ref: x.sub_short }));
    },
    /* ربط طلب معلّق بموظف موجود (بدل إنشاء موظف جديد). لا يتجاوز حارس الهوية الواحدة لكل مزوّد. */
    async linkRequestToStaff(id, staffId, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const q = await client.query('SELECT issuer, subject FROM art_access_requests WHERE id = $1 AND closed_at IS NULL FOR UPDATE', [id]);
        if (!q.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const { issuer, subject } = q.rows[0];
        const st = await client.query('SELECT is_active FROM art_staff WHERE id = $1 FOR UPDATE', [staffId]);
        if (!st.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        if (!st.rows[0].is_active) { await client.query('ROLLBACK'); return { ok: false, error: 'inactive' }; }
        const bySub = await client.query('SELECT staff_id FROM art_identity_links WHERE issuer = $1 AND subject = $2', [issuer, subject]);
        if (bySub.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'already_linked' }; }
        const byStaff = await client.query('SELECT 1 FROM art_identity_links WHERE staff_id = $1 AND issuer = $2', [staffId, issuer]);
        if (byStaff.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'staff_linked' }; }
        await client.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [issuer, subject, staffId]);
        await client.query(`UPDATE art_access_requests SET closed_at = now(), decision = 'APPROVED', staff_id = $2 WHERE id = $1`, [id, staffId]);
        await writeAudit(client, actor, 'identity.link', staffId, { issuer, via: 'approve_link' });
        await client.query('COMMIT');
        return { ok: true, id: staffId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /* فك ربط هوية مزوّد واحد: يحذف الرابط ويُلغي جلسات ذلك المزوّد لهذا الموظف. الموظف وبقية روابطه تبقى. */
    async unlinkIdentity(staffId, issuer, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const del = await client.query('DELETE FROM art_identity_links WHERE staff_id = $1 AND issuer = $2', [staffId, issuer]);
        if (!del.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await client.query('UPDATE art_sessions SET revoked_at = now() WHERE staff_id = $1 AND issuer = $2 AND revoked_at IS NULL', [staffId, issuer]);
        await writeAudit(client, actor, 'identity.unlink', staffId, { issuer });
        await client.query('COMMIT');
        return { ok: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async rejectRequest(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const q = await client.query('SELECT email FROM art_access_requests WHERE id = $1 AND closed_at IS NULL FOR UPDATE', [id]);
        if (!q.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await client.query(`UPDATE art_access_requests SET closed_at = now(), decision = 'REJECTED' WHERE id = $1`, [id]);
        await writeAudit(client, actor, 'request.reject', id, { email: q.rows[0].email });
        await client.query('COMMIT');
        return { ok: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async listAudit(limit = 100) {
      const n = Math.min(200, Math.max(1, Number(limit) || 100));
      const r = await pool.query(
        `SELECT id, actor_email, action, target, detail, created_at FROM art_audit_events ORDER BY id DESC LIMIT $1`, [n]);
      return r.rows.map((x) => ({
        id: Number(x.id), actorEmail: x.actor_email, action: x.action, target: x.target, detail: x.detail, createdAt: ms(x.created_at)
      }));
    },
    async getSetting(key) {
      const r = await pool.query('SELECT data FROM art_settings WHERE key = $1', [key]);
      return r.rowCount ? r.rows[0].data : null;
    },
    async setSetting(key, data) {
      await pool.query(
        `INSERT INTO art_settings (key, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [key, JSON.stringify(data)]);
    },
    async getThameenJobDraft(email) {
      const r = await pool.query('SELECT data FROM art_thameen_job_drafts WHERE email = $1', [email]);
      return r.rowCount ? r.rows[0].data : null;
    },
    async setThameenJobDraft(email, data) {
      await pool.query(
        `INSERT INTO art_thameen_job_drafts (email, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (email) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [email, JSON.stringify(data)]);
    },
    async ensureBuiltinTemplates(rows) {
      for (const t of rows) {
        await pool.query(
          `INSERT INTO art_templates (id, kind, title, visibility) VALUES ($1, 'builtin', $2, $3::jsonb)
           ON CONFLICT (id) DO NOTHING`, [t.id, t.title, JSON.stringify(t.visibility)]);
      }
      await pool.query(
        `INSERT INTO art_template_versions (template_id, title, visibility)
         SELECT t.id, t.title, t.visibility FROM art_templates t WHERE t.current_version_id IS NULL`);
      await pool.query(
        `UPDATE art_templates t SET current_version_id = v.id
         FROM art_template_versions v
         WHERE t.current_version_id IS NULL AND v.template_id = t.id
           AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id)`);
    },
    async listTemplateRows() {
      const r = await pool.query(
        `SELECT t.id, t.kind, t.title, t.visibility, t.status, t.current_version_id, t.archived_at,
                (v.content IS NOT NULL) AS has_file, v.fields, v.width, v.height
         FROM art_templates t
         LEFT JOIN art_template_versions v ON v.id = t.current_version_id
         ORDER BY t.title LIMIT 500`);
      return r.rows.map(templateRow);
    },
    async getTemplateRow(id) {
      const r = await pool.query(
        `SELECT t.id, t.kind, t.title, t.visibility, t.status, t.current_version_id, t.archived_at,
                (v.content IS NOT NULL) AS has_file, v.fields, v.width, v.height
         FROM art_templates t
         LEFT JOIN art_template_versions v ON v.id = t.current_version_id
         WHERE t.id = $1`, [id]);
      return templateRow(r.rows[0]);
    },
    mapVersRows(rows, templateId) {
      return rows.map((x) => ({
        id: Number(x.id), title: x.title, visibility: x.visibility, byteSize: x.byte_size, createdAt: ms(x.created_at),
        hasFile: !!x.has_file, width: x.width == null ? null : Number(x.width), height: x.height == null ? null : Number(x.height),
        current: !!x.is_current
      }));
    },
    /** قائمة تصاميم القالب: أحدث إصدار لكل تصميم مختلف (حسب بصمة الصورة)، و«التصميم الأصلي» بلا صورة صف واحد.
     *  current يعلّم التصميم المعتمد الآن. المؤرشف في archivedVersions. الزمن O(v) والمكان O(k) حيث k حد القائمة. */
    async listTemplateVersions(id) {
      const curH = `(SELECT coalesce(md5(v.content), '') FROM art_templates t
                      JOIN art_template_versions v ON v.id = t.current_version_id WHERE t.id = $1)`;
      const base = `WITH d AS (
           SELECT DISTINCT ON (coalesce(md5(content), '')) id, title, visibility, byte_size, created_at, width, height,
                  (content IS NOT NULL) AS has_file, coalesce(md5(content), '') AS h
           FROM art_template_versions WHERE template_id = $1 AND archived_at IS NULL
           ORDER BY coalesce(md5(content), ''), id DESC)
         SELECT d.*, (d.h = ${curH}) AS is_current FROM d ORDER BY d.id DESC LIMIT 100`;
      const arch = `WITH d AS (
           SELECT DISTINCT ON (coalesce(md5(content), '')) id, title, visibility, byte_size, created_at, width, height,
                  (content IS NOT NULL) AS has_file, coalesce(md5(content), '') AS h
           FROM art_template_versions WHERE template_id = $1 AND archived_at IS NOT NULL
           ORDER BY coalesce(md5(content), ''), id DESC)
         SELECT d.*, false AS is_current FROM d ORDER BY d.id DESC LIMIT 100`;
      const [r, a] = await Promise.all([
        pool.query(base, [id]),
        pool.query(arch, [id])
      ]);
      return { versions: this.mapVersRows(r.rows, id), archivedVersions: this.mapVersRows(a.rows, id) };
    },
    /** صورة إصدار بعينه من القالب نفسه (للمعاينة في قائمة التصاميم). O(1). */
    async getTemplateVersionFile(templateId, versionId) {
      const r = await pool.query('SELECT mime, content FROM art_template_versions WHERE id = $1 AND template_id = $2 AND content IS NOT NULL', [versionId, templateId]);
      return r.rowCount ? { mime: r.rows[0].mime, content: r.rows[0].content } : null;
    },
    /** اعتماد تصميم سابق: يشير القالب لإصدار قائم دون إنشاء صف جديد، ويبقى العنوان والظهور كما هما. O(1). */
    async activateTemplateVersion(id, versionId, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at, current_version_id FROM art_templates WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const v = await client.query(
          `SELECT id, coalesce(md5(content), '') AS h FROM art_template_versions WHERE id = $1 AND template_id = $2`,
          [versionId, id]);
        if (!v.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        if (v.rows[0].h) {
          const arch = await client.query(
            `SELECT 1 FROM art_template_versions WHERE template_id = $1 AND coalesce(md5(content), '') = $2 AND archived_at IS NOT NULL LIMIT 1`,
            [id, v.rows[0].h]);
          if (arch.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'archived' }; }
        }
        const from = cur.rows[0].current_version_id == null ? null : Number(cur.rows[0].current_version_id);
        await client.query('UPDATE art_templates SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, versionId]);
        await writeAudit(client, actor, 'template.activate', id, { from, versionId });
        await client.query('COMMIT');
        return { ok: true, id, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /** أرشفة تصاميم سابقة (علم archived_at لكل صف بنفس بصمة md5)، دون مس البايتات ولا المؤشر. الزمن O(n+v). */
    async archiveTemplateVersions(id, versionIds, actor = null) {
      if (!Array.isArray(versionIds) || !versionIds.length) return { ok: false, error: 'bad_body' };
      if (versionIds.length > 50) return { ok: false, error: 'too_many' };
      const ids = [...new Set(versionIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
      if (!ids.length) return { ok: false, error: 'bad_body' };
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query(
          `SELECT t.archived_at, coalesce(md5(cv.content), '') AS cur_h
           FROM art_templates t
           LEFT JOIN art_template_versions cv ON cv.id = t.current_version_id
           WHERE t.id = $1 FOR UPDATE OF t`, [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const curH = cur.rows[0].cur_h || '';
        const skipped = [];
        const hashes = new Set();
        for (const vid of ids) {
          const v = await client.query(
            `SELECT template_id, (content IS NOT NULL) AS has_file, coalesce(md5(content), '') AS h, archived_at
             FROM art_template_versions WHERE id = $1`, [vid]);
          if (!v.rowCount || v.rows[0].template_id !== id) { skipped.push({ id: vid, reason: 'not_found' }); continue; }
          if (!v.rows[0].has_file) { skipped.push({ id: vid, reason: 'no_file' }); continue; }
          if (v.rows[0].h && v.rows[0].h === curH) { skipped.push({ id: vid, reason: 'current' }); continue; }
          if (v.rows[0].archived_at) { skipped.push({ id: vid, reason: 'archived' }); continue; }
          hashes.add(v.rows[0].h);
        }
        if (!hashes.size) {
          await client.query('COMMIT');
          return { ok: true, archived: 0, skipped };
        }
        await client.query(
          `UPDATE art_template_versions SET archived_at = now()
           WHERE template_id = $1 AND archived_at IS NULL AND content IS NOT NULL
             AND coalesce(md5(content), '') = ANY($2::text[])`,
          [id, [...hashes]]);
        await writeAudit(client, actor, 'template.versions_archive', id, { ids, hashes: [...hashes] });
        await client.query('COMMIT');
        return { ok: true, archived: hashes.size, skipped };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /** استرجاع تصاميم مؤرشفة (archived_at = NULL) لكل صف بنفس بصمة md5. الزمن O(n+v). */
    async restoreTemplateVersions(id, versionIds, actor = null) {
      if (!Array.isArray(versionIds) || !versionIds.length) return { ok: false, error: 'bad_body' };
      if (versionIds.length > 50) return { ok: false, error: 'too_many' };
      const ids = [...new Set(versionIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
      if (!ids.length) return { ok: false, error: 'bad_body' };
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at FROM art_templates WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const skipped = [];
        const hashes = new Set();
        for (const vid of ids) {
          const v = await client.query(
            `SELECT template_id, (content IS NOT NULL) AS has_file, coalesce(md5(content), '') AS h, archived_at
             FROM art_template_versions WHERE id = $1`, [vid]);
          if (!v.rowCount || v.rows[0].template_id !== id) { skipped.push({ id: vid, reason: 'not_found' }); continue; }
          if (!v.rows[0].has_file || !v.rows[0].archived_at) { skipped.push({ id: vid, reason: 'not_archived' }); continue; }
          hashes.add(v.rows[0].h);
        }
        if (!hashes.size) {
          await client.query('COMMIT');
          return { ok: true, restored: 0, skipped };
        }
        await client.query(
          `UPDATE art_template_versions SET archived_at = NULL
           WHERE template_id = $1 AND archived_at IS NOT NULL AND coalesce(md5(content), '') = ANY($2::text[])`,
          [id, [...hashes]]);
        await writeAudit(client, actor, 'template.versions_restore', id, { ids, hashes: [...hashes] });
        await client.query('COMMIT');
        return { ok: true, restored: hashes.size, skipped };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async getTemplateFile(versionId) {
      const r = await pool.query('SELECT mime, content FROM art_template_versions WHERE id = $1 AND content IS NOT NULL', [versionId]);
      return r.rowCount ? { mime: r.rows[0].mime, content: r.rows[0].content } : null;
    },
    async addTemplateVersion({ templateId, title, visibility, mime = null, byteSize = null, content = null, fields, width = null, height = null, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at FROM art_templates WHERE id = $1 FOR UPDATE', [templateId]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const fieldsJson = fields === undefined ? null : JSON.stringify(fields);
        const ins = await client.query(
          `INSERT INTO art_template_versions (template_id, title, visibility, mime, byte_size, content, fields, width, height, created_by)
           SELECT $1, $2, $3::jsonb,
                  CASE WHEN $6::bytea IS NULL THEN v.mime ELSE $4 END,
                  CASE WHEN $6::bytea IS NULL THEN v.byte_size ELSE $5 END,
                  COALESCE($6::bytea, v.content),
                  COALESCE($7::jsonb, v.fields),
                  CASE WHEN $6::bytea IS NULL THEN v.width ELSE $8::integer END,
                  CASE WHEN $6::bytea IS NULL THEN v.height ELSE $9::integer END,
                  $10
           FROM art_templates t
           JOIN art_template_versions v ON v.id = t.current_version_id
           WHERE t.id = $1
           RETURNING id`,
          [templateId, title, JSON.stringify(visibility), mime, byteSize, content, fieldsJson, width, height, actor && actor.id ? actor.id : null]);
        let versionId;
        if (ins.rowCount) versionId = Number(ins.rows[0].id);
        else {
          const fresh = await client.query(
            `INSERT INTO art_template_versions (template_id, title, visibility, mime, byte_size, content, fields, width, height, created_by)
             VALUES ($1, $2, $3::jsonb, $4, $5, $6, COALESCE($7::jsonb, '[]'::jsonb), $8, $9, $10) RETURNING id`,
            [templateId, title, JSON.stringify(visibility), mime, byteSize, content, fieldsJson, width, height, actor && actor.id ? actor.id : null]);
          versionId = Number(fresh.rows[0].id);
        }
        await client.query(
          `UPDATE art_templates SET title = $2, visibility = $3::jsonb, current_version_id = $4, updated_at = now() WHERE id = $1`,
          [templateId, title, JSON.stringify(visibility), versionId]);
        await writeAudit(client, actor, 'template.version', templateId, { versionId, title, visibility });
        await client.query('COMMIT');
        return { ok: true, id: templateId, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async createUploadTemplate({ id, title, visibility, mime, byteSize, content, fields = [], width = null, height = null, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO art_templates (id, kind, title, visibility, status) VALUES ($1, 'upload', $2, $3::jsonb, 'draft')`,
          [id, title, JSON.stringify(visibility)]);
        const ins = await client.query(
          `INSERT INTO art_template_versions (template_id, title, visibility, mime, byte_size, content, fields, width, height, created_by)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6, COALESCE($7::jsonb, '[]'::jsonb), $8, $9, $10) RETURNING id`,
          [id, title, JSON.stringify(visibility), mime, byteSize, content, JSON.stringify(fields || []), width ?? null, height ?? null, actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_templates SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, versionId]);
        await writeAudit(client, actor, 'template.upload', id, { versionId, title, visibility, mime, byteSize });
        await client.query('COMMIT');
        return { ok: true, id, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /** حذف ملف تصميم واحد نهائيًا يدويًا فقط (لا يُستدعى تلقائيًا عند الرفع). O(v). */
    async deleteTemplateDesign(id, versionId, actor = null, exceptId = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query(
          `SELECT t.archived_at, t.kind, t.title, t.visibility, t.current_version_id, v.fields, md5(v.content) AS cur_h FROM art_templates t
           LEFT JOIN art_template_versions v ON v.id = t.current_version_id WHERE t.id = $1 FOR UPDATE OF t`, [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const tgt = await client.query('SELECT md5(content) AS h FROM art_template_versions WHERE id = $1 AND template_id = $2 AND content IS NOT NULL', [versionId, id]);
        if (!tgt.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const h = tgt.rows[0].h;
        let nextUp = null;
        if (cur.rows[0].kind === 'upload' && cur.rows[0].cur_h === h && exceptId == null) {
          const o = await client.query(
            `SELECT id FROM art_template_versions WHERE template_id = $1 AND content IS NOT NULL AND archived_at IS NULL AND md5(content) <> $2 ORDER BY id DESC LIMIT 1`, [id, h]);
          if (!o.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'last_file' }; }
          nextUp = Number(o.rows[0].id);
        }
        const del = await client.query(
          `UPDATE art_template_versions SET content = NULL, mime = NULL, byte_size = NULL, width = NULL, height = NULL
           WHERE template_id = $1 AND content IS NOT NULL AND md5(content) = $2 AND ($3::bigint IS NULL OR id <> $3::bigint)`, [id, h, exceptId]);
        const c = cur.rows[0];
        let current = c.current_version_id == null ? null : Number(c.current_version_id);
        if (nextUp != null) {
          current = nextUp;
          await client.query('UPDATE art_templates SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, current]);
        } else if (c.cur_h === h && exceptId == null) {
          const ins = await client.query(
            `INSERT INTO art_template_versions (template_id, title, visibility, fields, created_by)
             VALUES ($1, $2, $3::jsonb, COALESCE($4::jsonb, '[]'::jsonb), $5) RETURNING id`,
            [id, c.title, JSON.stringify(c.visibility), c.fields == null ? null : JSON.stringify(c.fields), actor && actor.id ? actor.id : null]);
          current = Number(ins.rows[0].id);
          await client.query('UPDATE art_templates SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, current]);
        }
        await writeAudit(client, actor, 'template.artwork_delete', id, { versionId, deleted: del.rowCount, current });
        await client.query('COMMIT');
        return { ok: true, id, versionId: current, deleted: del.rowCount };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /** T-44: الرجوع للتصميم الأصلي لقالب مدمج = إصدار جديد بلا صورة (الإصدارات السابقة تبقى). */
    async clearTemplateFile(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query(
          `SELECT t.archived_at, t.title, t.visibility, v.fields FROM art_templates t
           LEFT JOIN art_template_versions v ON v.id = t.current_version_id WHERE t.id = $1 FOR UPDATE OF t`, [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const c = cur.rows[0];
        const ins = await client.query(
          `INSERT INTO art_template_versions (template_id, title, visibility, fields, created_by)
           VALUES ($1, $2, $3::jsonb, COALESCE($4::jsonb, '[]'::jsonb), $5) RETURNING id`,
          [id, c.title, JSON.stringify(c.visibility), c.fields == null ? null : JSON.stringify(c.fields), actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_templates SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, versionId]);
        await writeAudit(client, actor, 'template.artwork_revert', id, { versionId });
        await client.query('COMMIT');
        return { ok: true, id, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async rollbackTemplate(id, versionId, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at FROM art_templates WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const src = await client.query(
          `SELECT title, visibility, mime, byte_size, content, fields, width, height FROM art_template_versions WHERE id = $1 AND template_id = $2`,
          [versionId, id]);
        if (!src.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const s = src.rows[0];
        const arch = await client.query('SELECT archived_at FROM art_template_versions WHERE id = $1', [versionId]);
        if (arch.rowCount && arch.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'archived' }; }
        const ins = await client.query(
          `INSERT INTO art_template_versions (template_id, title, visibility, mime, byte_size, content, fields, width, height, created_by)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7::jsonb, $8, $9, $10) RETURNING id`,
          [id, s.title, JSON.stringify(s.visibility), s.mime, s.byte_size, s.content, JSON.stringify(s.fields || []), s.width, s.height, actor && actor.id ? actor.id : null]);
        const next = Number(ins.rows[0].id);
        await client.query(
          `UPDATE art_templates SET title = $2, visibility = $3::jsonb, current_version_id = $4, updated_at = now() WHERE id = $1`,
          [id, s.title, JSON.stringify(s.visibility), next]);
        await writeAudit(client, actor, 'template.rollback', id, { from: versionId, versionId: next });
        await client.query('COMMIT');
        return { ok: true, id, versionId: next };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async setTemplateStatus(id, status, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT status, archived_at FROM art_templates WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        if (cur.rows[0].status !== status) {
          await client.query('UPDATE art_templates SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
          await writeAudit(client, actor, status === 'published' ? 'template.publish' : 'template.draft', id, { from: cur.rows[0].status, to: status });
        }
        await client.query('COMMIT');
        return { ok: true, status };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async archiveTemplate(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query(`SELECT kind, archived_at FROM art_templates WHERE id = $1 FOR UPDATE`, [id]);
        if (!cur.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        if (cur.rows[0].kind === 'builtin') { await client.query('ROLLBACK'); return { ok: false, error: 'builtin' }; }
        if (!cur.rows[0].archived_at) {
          await client.query('UPDATE art_templates SET archived_at = now(), updated_at = now() WHERE id = $1', [id]);
          await writeAudit(client, actor, 'template.archive', id, {});
        }
        await client.query('COMMIT');
        return { ok: true, archived: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /* ART/161: صوتيات الهوية. الإصدارات تُضاف، والأرشفة تخفي ولا تحذف البايتات. */
    async listAudioRows() {
      const r = await pool.query(
        `SELECT a.id, a.title, a.visibility, a.current_version_id, a.archived_at, a.updated_at, v.byte_size
         FROM art_audio a LEFT JOIN art_audio_versions v ON v.id = a.current_version_id
         ORDER BY a.title LIMIT 500`);
      return r.rows.map(audioRow);
    },
    async getAudioRow(id) {
      const r = await pool.query(
        `SELECT a.id, a.title, a.visibility, a.current_version_id, a.archived_at, a.updated_at, v.byte_size
         FROM art_audio a LEFT JOIN art_audio_versions v ON v.id = a.current_version_id
         WHERE a.id = $1`, [id]);
      return r.rowCount ? audioRow(r.rows[0]) : null;
    },
    async getAudioFile(versionId) {
      const r = await pool.query('SELECT mime, content FROM art_audio_versions WHERE id = $1', [versionId]);
      return r.rowCount ? { mime: r.rows[0].mime, content: r.rows[0].content } : null;
    },
    async createAudio({ id, title, visibility, mime, byteSize, content, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('INSERT INTO art_audio (id, title, visibility) VALUES ($1, $2, $3::jsonb)', [id, title, JSON.stringify(visibility)]);
        const ins = await client.query(
          `INSERT INTO art_audio_versions (audio_id, mime, byte_size, content, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [id, mime, byteSize, content, actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_audio SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, versionId]);
        await writeAudit(client, actor, 'audio.upload', id, { versionId, title, visibility, byteSize });
        await client.query('COMMIT');
        return { ok: true, id, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async addAudioVersion({ audioId, mime, byteSize, content, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at FROM art_audio WHERE id = $1 FOR UPDATE', [audioId]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const ins = await client.query(
          `INSERT INTO art_audio_versions (audio_id, mime, byte_size, content, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [audioId, mime, byteSize, content, actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_audio SET current_version_id = $2, updated_at = now() WHERE id = $1', [audioId, versionId]);
        await writeAudit(client, actor, 'audio.version', audioId, { versionId, byteSize });
        await client.query('COMMIT');
        return { ok: true, id: audioId, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async updateAudio({ id, title, visibility, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query(
          `UPDATE art_audio SET title = $2, visibility = $3::jsonb, updated_at = now() WHERE id = $1 AND archived_at IS NULL`,
          [id, title, JSON.stringify(visibility)]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await writeAudit(client, actor, 'audio.update', id, { title, visibility });
        await client.query('COMMIT');
        return { ok: true, id };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async archiveAudio(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query('UPDATE art_audio SET archived_at = now(), updated_at = now() WHERE id = $1 AND archived_at IS NULL', [id]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await writeAudit(client, actor, 'audio.archive', id, {});
        await client.query('COMMIT');
        return { ok: true, archived: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    /* ART/161-هـ: مكتبة الشعارات. كل شعار سجل مستقل، والإصدارات تُضاف، والأرشفة تخفي ولا تحذف البايتات. */
    async listLogoRows() {
      const r = await pool.query(
        `SELECT l.id, l.title, l.visibility, l.colors, l.gradient, l.current_version_id, l.archived_at, l.updated_at,
                v.byte_size, v.mime, v.width, v.height, v.analysis
         FROM art_logos l LEFT JOIN art_logo_versions v ON v.id = l.current_version_id
         ORDER BY l.title LIMIT 500`);
      return r.rows.map(logoRow);
    },
    async getLogoRow(id) {
      const r = await pool.query(
        `SELECT l.id, l.title, l.visibility, l.colors, l.gradient, l.current_version_id, l.archived_at, l.updated_at,
                v.byte_size, v.mime, v.width, v.height, v.analysis
         FROM art_logos l LEFT JOIN art_logo_versions v ON v.id = l.current_version_id
         WHERE l.id = $1`, [id]);
      return r.rowCount ? logoRow(r.rows[0]) : null;
    },
    async getLogoFile(versionId) {
      const r = await pool.query('SELECT mime, content, analysis FROM art_logo_versions WHERE id = $1', [versionId]);
      return r.rowCount ? { mime: r.rows[0].mime, content: r.rows[0].content, analysis: r.rows[0].analysis || {} } : null;
    },
    async createLogo({ id, title, visibility, colors, gradient, mime, byteSize, width, height, analysis, content, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('INSERT INTO art_logos (id, title, visibility, colors, gradient) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)',
          [id, title, JSON.stringify(visibility), JSON.stringify(colors), JSON.stringify(gradient)]);
        const ins = await client.query(
          `INSERT INTO art_logo_versions (logo_id, mime, byte_size, width, height, analysis, content, created_by) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8) RETURNING id`,
          [id, mime, byteSize, width || null, height || null, JSON.stringify(analysis || {}), content, actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_logos SET current_version_id = $2, updated_at = now() WHERE id = $1', [id, versionId]);
        await writeAudit(client, actor, 'logo.upload', id, { versionId, title, visibility, mime, byteSize });
        await client.query('COMMIT');
        return { ok: true, id, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async addLogoVersion({ logoId, mime, byteSize, width, height, analysis, content, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT archived_at FROM art_logos WHERE id = $1 FOR UPDATE', [logoId]);
        if (!cur.rowCount || cur.rows[0].archived_at) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        const ins = await client.query(
          `INSERT INTO art_logo_versions (logo_id, mime, byte_size, width, height, analysis, content, created_by) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8) RETURNING id`,
          [logoId, mime, byteSize, width || null, height || null, JSON.stringify(analysis || {}), content, actor && actor.id ? actor.id : null]);
        const versionId = Number(ins.rows[0].id);
        await client.query('UPDATE art_logos SET current_version_id = $2, updated_at = now() WHERE id = $1', [logoId, versionId]);
        await writeAudit(client, actor, 'logo.version', logoId, { versionId, mime, byteSize });
        await client.query('COMMIT');
        return { ok: true, id: logoId, versionId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async updateLogo({ id, title, visibility, colors, gradient, actor = null }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query(
          `UPDATE art_logos SET title = $2, visibility = $3::jsonb, colors = $4::jsonb, gradient = $5::jsonb, updated_at = now() WHERE id = $1 AND archived_at IS NULL`,
          [id, title, JSON.stringify(visibility), JSON.stringify(colors), JSON.stringify(gradient)]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await writeAudit(client, actor, 'logo.update', id, { title, visibility, colors, gradient });
        await client.query('COMMIT');
        return { ok: true, id };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async archiveLogo(id, actor = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query('UPDATE art_logos SET archived_at = now(), updated_at = now() WHERE id = $1 AND archived_at IS NULL', [id]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        await writeAudit(client, actor, 'logo.archive', id, {});
        await client.query('COMMIT');
        return { ok: true, archived: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async findSession(tokenHash, now) {
      const r = await pool.query(
        `SELECT staff_id, local_admin_id, issuer, subject, access_seal, access_expires_at, scope_id, guest_email, guest_name FROM art_sessions
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > to_timestamp($2 / 1000.0)`,
        [tokenHash, now]);
      if (!r.rowCount) return null;
      const x = r.rows[0];
      return {
        staffId: x.staff_id, localAdminId: x.local_admin_id || null, issuer: x.issuer, subject: x.subject, accessSeal: x.access_seal,
        accessExpiresAt: ms(x.access_expires_at), scopeId: x.scope_id, guestEmail: x.guest_email, guestName: x.guest_name
      };
    },
    async clearExpiredLocalAdminLock(id, now) {
      await pool.query(
        `UPDATE art_local_admins SET failed_attempts = 0, locked_until = NULL, updated_at = now()
         WHERE id = $1 AND locked_until IS NOT NULL AND locked_until <= to_timestamp($2 / 1000.0)`,
        [id, now]);
    },
    async findLocalAdminByUsername(username, now = Date.now()) {
      await pool.query(
        `UPDATE art_local_admins SET failed_attempts = 0, locked_until = NULL, updated_at = now()
         WHERE username = $1 AND locked_until IS NOT NULL AND locked_until <= to_timestamp($2 / 1000.0)`,
        [username, now]);
      const r = await pool.query(
        `SELECT id, username, password_hash, failed_attempts, locked_until, disabled FROM art_local_admins WHERE username = $1 LIMIT 1`,
        [username]);
      if (!r.rowCount) return null;
      const x = r.rows[0];
      return {
        id: x.id, username: x.username, passwordHash: x.password_hash, disabled: !!x.disabled,
        failedAttempts: Number(x.failed_attempts) || 0,
        lockedUntil: x.locked_until ? ms(x.locked_until) : null
      };
    },
    async findLocalAdminById(id, now = Date.now()) {
      await pool.query(
        `UPDATE art_local_admins SET failed_attempts = 0, locked_until = NULL, updated_at = now()
         WHERE id = $1 AND locked_until IS NOT NULL AND locked_until <= to_timestamp($2 / 1000.0)`,
        [id, now]);
      const r = await pool.query(
        `SELECT id, username, display_name, password_hash, failed_attempts, locked_until, disabled FROM art_local_admins WHERE id = $1`,
        [id]);
      if (!r.rowCount) return null;
      const x = r.rows[0];
      return {
        id: x.id, username: x.username, displayName: x.display_name ?? null, passwordHash: x.password_hash, disabled: !!x.disabled,
        failedAttempts: Number(x.failed_attempts) || 0,
        lockedUntil: x.locked_until ? ms(x.locked_until) : null
      };
    },
    async upsertLocalAdmin({ username, passwordHash, displayName = null }) {
      const r = await pool.query(
        `INSERT INTO art_local_admins (username, password_hash, display_name) VALUES ($1, $2, $3)
         ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now(),
           failed_attempts = 0, locked_until = NULL,
           display_name = COALESCE(EXCLUDED.display_name, art_local_admins.display_name)
         RETURNING id, (xmax = 0) AS created`,
        [username, passwordHash, displayName]);
      return { ok: true, id: r.rows[0].id, created: !!r.rows[0].created };
    },
    async recordLocalLoginFailure(id, { now, lockoutAttempts, lockoutMs }) {
      await pool.query(
        `UPDATE art_local_admins SET failed_attempts = 0, locked_until = NULL, updated_at = now()
         WHERE id = $1 AND locked_until IS NOT NULL AND locked_until <= to_timestamp($2 / 1000.0)`,
        [id, now]);
      const r = await pool.query(
        `UPDATE art_local_admins SET failed_attempts = failed_attempts + 1, updated_at = now(),
          locked_until = CASE WHEN failed_attempts + 1 >= $3
            THEN to_timestamp($2 / 1000.0) + ($4::double precision / 1000.0) * interval '1 second'
            ELSE locked_until END
         WHERE id = $1 RETURNING failed_attempts`,
        [id, now, lockoutAttempts, lockoutMs]);
      return r.rowCount ? Number(r.rows[0].failed_attempts) : 0;
    },
    async recordLocalLoginSuccess(id, now) {
      await pool.query(
        `UPDATE art_local_admins SET failed_attempts = 0, locked_until = NULL, last_login_at = to_timestamp($2 / 1000.0), updated_at = now() WHERE id = $1`,
        [id, now]);
    },
    async updateLocalAdminPassword(id, passwordHash, now, keepTokenHash = null) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE art_local_admins SET password_hash = $2, updated_at = to_timestamp($3 / 1000.0), failed_attempts = 0, locked_until = NULL WHERE id = $1`,
          [id, passwordHash, now]);
        await client.query(
          `UPDATE art_sessions SET revoked_at = to_timestamp($3 / 1000.0)
           WHERE local_admin_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR token_hash <> $2)`,
          [id, keepTokenHash, now]);
        await client.query('COMMIT');
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally {
        client.release();
      }
    },
    async createLocalAdminSession({ localAdminId, tokenHash, accessSeal, accessExpiresAt, expiresAt }) {
      await pool.query(
        `INSERT INTO art_sessions (token_hash, staff_id, local_admin_id, issuer, subject, access_seal, access_expires_at, expires_at)
         VALUES ($1, NULL, $2, $3, $4, $5, to_timestamp($6 / 1000.0), to_timestamp($7 / 1000.0))`,
        [tokenHash, localAdminId, 'urn:alzad-art:local-admin', String(localAdminId), accessSeal, accessExpiresAt, expiresAt]);
    },
    async revokeSession(tokenHash, now) {
      await pool.query('UPDATE art_sessions SET revoked_at = to_timestamp($2 / 1000.0) WHERE token_hash = $1 AND revoked_at IS NULL', [tokenHash, now]);
    },
    async getFullKb() {
      const r = await pool.query('SELECT data FROM art_kb WHERE id = 1');
      return r.rowCount ? r.rows[0].data : null;
    },
    async setFullKb(data) {
      await pool.query(
        `INSERT INTO art_kb (id, data) VALUES (1, $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [JSON.stringify(data)]);
    },
    async cleanup(now) {
      await pool.query('DELETE FROM art_auth_csrf WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query('DELETE FROM art_auth_attempts WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query("DELETE FROM art_sessions WHERE expires_at <= to_timestamp($1 / 1000.0) - interval '7 days'", [now]);
    }
  };
}
