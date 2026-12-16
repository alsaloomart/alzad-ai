/**
 * تكامل PostgreSQL: قفل منتهٍ، حساب معطّل، وإلغاء جلسات عند تغيير كلمة المرور.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPool, createStore, migrate } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';
import * as L from '../server/local-admin.mjs';
import { sealString } from '../server/muwahid.mjs';

const DB = process.env.TEST_DATABASE_URL;
const skipDb = !DB && 'TEST_DATABASE_URL غير مضبوط';
const quiet = createLogger('error', { write() {} });
const NOW = 1_950_000_000_000;
const USER = 'مدير قاعدة';
const PASS = 'dbpassword12';
const SEAL = 's'.repeat(48);

async function fresh() {
  const pool = createPool({ databaseUrl: DB });
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await migrate(pool, quiet);
  return { pool, store: createStore(pool) };
}

async function insertAdmin(pool, { username = USER, password = PASS, displayName = null, disabled = false, failedAttempts = 0, lockedUntilMs = null } = {}) {
  const passwordHash = await L.hashPassword(password);
  const r = await pool.query(
    `INSERT INTO art_local_admins (username, password_hash, display_name, disabled, failed_attempts, locked_until)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
  [
      username, passwordHash, displayName, disabled, failedAttempts,
      lockedUntilMs == null ? null : new Date(lockedUntilMs)
    ]);
  return { id: r.rows[0].id, passwordHash };
}

test('PostgreSQL: انتهاء القفل يصفّر failed_attempts ويسمح بالدخول', { skip: skipDb }, async () => {
  const { pool, store } = await fresh();
  try {
    const lockEnded = NOW - 60_000;
    await insertAdmin(pool, { failedAttempts: 5, lockedUntilMs: lockEnded });
    const row = await store.findLocalAdminByUsername(USER, NOW);
    assert.equal(row.failedAttempts, 0);
    assert.equal(row.lockedUntil, null);
    const login = await L.completeLocalLogin({ store, sealSecret: SEAL, nowMs: NOW }, { username: USER, password: PASS });
    assert.equal(login.outcome, 'session');
    const after = await pool.query('SELECT failed_attempts, locked_until FROM art_local_admins WHERE username = $1', [USER]);
    assert.equal(after.rows[0].failed_attempts, 0);
    assert.equal(after.rows[0].locked_until, null);
  } finally {
    await pool.end();
  }
});

test('PostgreSQL: الحساب المعطّل يرفض الدخول والجلسة', { skip: skipDb }, async () => {
  const { pool, store } = await fresh();
  try {
    const { id, passwordHash } = await insertAdmin(pool, { disabled: true });
    const admin = await store.findLocalAdminById(id, NOW);
    assert.equal(admin.disabled, true);
    const match = await L.verifyLoginPassword(PASS, admin, NOW);
    assert.equal(match, false);
    const login = await L.completeLocalLogin({ store, sealSecret: SEAL, nowMs: NOW }, { username: USER, password: PASS });
    assert.equal(login.outcome, 'deny');
    const tokenHash = 'aa'.repeat(32);
    const exp = NOW + L.LOCAL_SESSION_MAX_MS;
    await store.createLocalAdminSession({
      localAdminId: id, tokenHash, accessSeal: sealString(SEAL, 'local-admin'),
      accessExpiresAt: exp, expiresAt: exp
    });
    const session = await store.findSession(tokenHash, NOW);
    const staff = await L.authorizeLocalSession({ store, nowMs: NOW }, session);
    assert.equal(staff, null);
  } finally {
    await pool.end();
  }
});

test('PostgreSQL: display_name يظهر في الجلسة وإلا username', { skip: skipDb }, async () => {
  const { pool, store } = await fresh();
  try {
    const { id } = await insertAdmin(pool, { displayName: 'مدير المنصة' });
    const exp = NOW + L.LOCAL_SESSION_MAX_MS;
    const tokenHash = 'd'.repeat(64);
    await store.createLocalAdminSession({
      localAdminId: id, tokenHash, accessSeal: sealString(SEAL, 'local-admin'),
      accessExpiresAt: exp, expiresAt: exp
    });
    const session = await store.findSession(tokenHash, NOW);
    const withName = await L.authorizeLocalSession({ store, nowMs: NOW }, session);
    assert.equal(withName.name, 'مدير المنصة');
    await pool.query('UPDATE art_local_admins SET display_name = NULL WHERE id = $1', [id]);
    const bare = await L.authorizeLocalSession({ store, nowMs: NOW }, session);
    assert.equal(bare.name, USER);
  } finally {
    await pool.end();
  }
});

test('PostgreSQL: تغيير كلمة المرور يلغي الجلسات الأخرى فقط', { skip: skipDb }, async () => {
  const { pool, store } = await fresh();
  try {
    const { id, passwordHash } = await insertAdmin(pool);
    const exp = NOW + L.LOCAL_SESSION_MAX_MS;
    const seal = sealString(SEAL, 'local-admin');
    const keep = 'b'.repeat(64);
    const drop = 'c'.repeat(64);
    await store.createLocalAdminSession({ localAdminId: id, tokenHash: keep, accessSeal: seal, accessExpiresAt: exp, expiresAt: exp });
    await store.createLocalAdminSession({ localAdminId: id, tokenHash: drop, accessSeal: seal, accessExpiresAt: exp, expiresAt: exp });
    const nextHash = await L.hashPassword('newpassword99');
    await store.updateLocalAdminPassword(id, nextHash, NOW, keep);
    assert.ok(await store.findSession(keep, NOW));
    assert.equal(await store.findSession(drop, NOW), null);
    const revoked = await pool.query('SELECT revoked_at FROM art_sessions WHERE token_hash = $1', [drop]);
    assert.ok(revoked.rows[0].revoked_at);
    void passwordHash;
  } finally {
    await pool.end();
  }
});