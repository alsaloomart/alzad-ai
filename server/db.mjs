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
        `SELECT id, email, name, scope_id, created_at, updated_at FROM art_access_requests
         WHERE closed_at IS NULL ORDER BY updated_at DESC LIMIT 500`);
      return r.rows.map((x) => ({ id: x.id, email: x.email, name: x.name, scopeId: x.scope_id, createdAt: ms(x.created_at), updatedAt: ms(x.updated_at) }));
    },
    async listStaff() {
      const r = await pool.query('SELECT id, email, name, role, departments, is_active, updated_at FROM art_staff ORDER BY name LIMIT 5000');
      return r.rows.map((x) => ({ ...staffRow(x), updatedAt: ms(x.updated_at) }));
    },
    async createStaff({ email, name, role, departments }) {
      const r = await pool.query(
        `INSERT INTO art_staff (email, name, role, departments) VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (email) DO NOTHING RETURNING id`, [email, name, role, JSON.stringify(departments)]);
      return r.rowCount ? { ok: true, id: r.rows[0].id } : { ok: false, error: 'duplicate' };
    },
    async updateStaff(id, { email, name, role, departments, isActive }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT email, role, departments, is_active FROM art_staff WHERE id = $1 FOR UPDATE', [id]);
        if (!cur.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'not_found' }; }
        if (email !== cur.rows[0].email) {
          const dup = await client.query('SELECT 1 FROM art_staff WHERE email = $1 AND id <> $2', [email, id]);
          if (dup.rowCount) { await client.query('ROLLBACK'); return { ok: false, error: 'duplicate' }; }
          // بريد جديد = حساب مايكروسوفت جديد غالبًا: يُفك الربط القديم ليرتبط الجديد عند أول دخول
          await client.query('DELETE FROM art_identity_links WHERE staff_id = $1', [id]);
        }
        await client.query(
          `UPDATE art_staff SET email = $2, name = $3, role = $4, departments = $5::jsonb, is_active = $6, updated_at = now() WHERE id = $1`,
          [id, email, name, role, JSON.stringify(departments), isActive]);
        // تغيير البريد أو الصلاحيات ينهي الجلسات المفتوحة حتى يُطبَّق فورًا (تغيير الاسم وحده لا)
        const c0 = cur.rows[0];
        if (email !== c0.email || role !== c0.role || isActive !== c0.is_active || JSON.stringify(departments) !== JSON.stringify(c0.departments)) {
          await client.query('UPDATE art_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL', [id]);
        }
        await client.query('COMMIT');
        return { ok: true };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async deleteStaff(id) {
      const r = await pool.query('DELETE FROM art_staff WHERE id = $1', [id]);
      return r.rowCount ? { ok: true } : { ok: false, error: 'not_found' };
    },
    async approveRequest(id, { name, role, departments }) {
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
        await client.query('COMMIT');
        return { ok: true, id: staffId };
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch {}
        throw e;
      } finally { client.release(); }
    },
    async rejectRequest(id) {
      const r = await pool.query(`UPDATE art_access_requests SET closed_at = now(), decision = 'REJECTED' WHERE id = $1 AND closed_at IS NULL`, [id]);
      return r.rowCount ? { ok: true } : { ok: false, error: 'not_found' };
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
    async cleanup(now) {
      await pool.query('DELETE FROM art_auth_csrf WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query('DELETE FROM art_auth_attempts WHERE expires_at <= to_timestamp($1 / 1000.0)', [now]);
      await pool.query("DELETE FROM art_sessions WHERE expires_at <= to_timestamp($1 / 1000.0) - interval '7 days'", [now]);
    }
  };
}
