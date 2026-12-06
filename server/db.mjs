/**
 * طبقة PostgreSQL: ترحيل المخطط ومخزن الجلسات (موحّد أو إنترَا: المحاولات والربط).
 * كل الاستعلامات بمعاملات؛ لا تُسجَّل القيم.
 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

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

export async function migrate(pool, log) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727272)');
    await client.query(`CREATE TABLE IF NOT EXISTS art_schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Set((await client.query('SELECT version FROM art_schema_migrations')).rows.map((r) => r.version));
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, f), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
        await client.query('COMMIT');
        if (log) log.info('db_migration_applied', { version: f });
      } catch (e) {
        await client.query('ROLLBACK');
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

function staffRow(r) {
  if (!r) return null;
  return { id: r.id, email: r.email, name: r.name, role: r.role, departments: r.departments, isActive: r.is_active };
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
    async linkAndCreateSession({ issuer, subject, staffId, tokenHash, accessSeal, accessExpiresAt, expiresAt }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const st = await client.query('SELECT is_active FROM art_staff WHERE id = $1 FOR UPDATE', [staffId]);
        if (!st.rowCount || !st.rows[0].is_active) { await client.query('ROLLBACK'); return 'staff_inactive'; }
        const bySub = await client.query('SELECT staff_id FROM art_identity_links WHERE issuer = $1 AND subject = $2', [issuer, subject]);
        if (bySub.rowCount && bySub.rows[0].staff_id !== staffId) { await client.query('ROLLBACK'); return 'subject_linked'; }
        if (!bySub.rowCount) {
          const byStaff = await client.query('SELECT 1 FROM art_identity_links WHERE staff_id = $1', [staffId]);
          if (byStaff.rowCount) { await client.query('ROLLBACK'); return 'staff_linked'; }
          await client.query('INSERT INTO art_identity_links (issuer, subject, staff_id) VALUES ($1, $2, $3)', [issuer, subject, staffId]);
        }
        await client.query(
          `INSERT INTO art_sessions (token_hash, staff_id, issuer, subject, access_seal, access_expires_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0), to_timestamp($7 / 1000.0))`,
          [tokenHash, staffId, issuer, subject, accessSeal, accessExpiresAt, expiresAt]);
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
    async findSession(tokenHash, now) {
      const r = await pool.query(
        `SELECT staff_id, issuer, subject, access_seal, access_expires_at, scope_id, guest_email, guest_name FROM art_sessions
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > to_timestamp($2 / 1000.0)`,
        [tokenHash, now]);
      if (!r.rowCount) return null;
      const x = r.rows[0];
      return {
        staffId: x.staff_id, issuer: x.issuer, subject: x.subject, accessSeal: x.access_seal, accessExpiresAt: ms(x.access_expires_at),
        scopeId: x.scope_id, guestEmail: x.guest_email, guestName: x.guest_name
      };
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
    async appendAudit({ actorId = null, actorEmail = null, action, target = null, detail = {} }) {
      const act = typeof action === 'string' ? action.slice(0, 64) : '';
      if (!act) return;
      const email = typeof actorEmail === 'string' ? actorEmail.slice(0, 320) : null;
      const tgt = typeof target === 'string' ? target.slice(0, 200) : null;
      await pool.query(
        `INSERT INTO art_audit_events (actor_id, actor_email, action, target, detail)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [actorId || null, email, act, tgt, JSON.stringify(detail && typeof detail === 'object' ? detail : {})]
      );
    },
    async cleanup(now) {
      await pool.query('DELETE FROM art_auth_csrf WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query('DELETE FROM art_auth_attempts WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query("DELETE FROM art_sessions WHERE expires_at <= to_timestamp($1 / 1000.0) - interval '7 days'", [now]);
    }
  };
}
