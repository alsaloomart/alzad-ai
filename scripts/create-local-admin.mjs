#!/usr/bin/env node
/**
 * إنشاء أو تحديث مدير محلي: node scripts/create-local-admin.mjs "اسم المستخدم"
 * كلمة المرور من LOCAL_ADMIN_PASSWORD فقط (لا stdin).
 */
import { loadConfig } from '../server/config.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';
import { hashPassword, normalizeUsername } from '../server/local-admin.mjs';

const username = normalizeUsername(process.argv[2]);
if (!username) {
  console.error('usage: LOCAL_ADMIN_PASSWORD=... node scripts/create-local-admin.mjs "<username>"');
  process.exit(1);
}

const password = process.env.LOCAL_ADMIN_PASSWORD;
if (password == null || String(password).length === 0) {
  console.error('LOCAL_ADMIN_PASSWORD is required');
  process.exit(1);
}
if (String(password).length < 10) { console.error('password must be at least 10 characters'); process.exit(1); }

const cfg = loadConfig(process.env);
if (!cfg.databaseUrl) { console.error('DATABASE_URL is not set'); process.exit(1); }

const pool = createPool(cfg);
const log = createLogger('info');
try {
  await migrate(pool, log);
  const store = createStore(pool);
  const passwordHash = await hashPassword(String(password));
  const displayRaw = process.env.LOCAL_ADMIN_DISPLAY_NAME;
  const displayName = displayRaw != null && String(displayRaw).trim() !== ''
    ? String(displayRaw).normalize('NFC').trim()
    : null;
  const r = await store.upsertLocalAdmin({ username, passwordHash, displayName });
  if (!r.ok) { console.error(r.error || 'upsert_failed'); process.exit(1); }
  console.log(JSON.stringify({ ok: true, id: r.id, username, displayName, created: !!r.created }));
} finally {
  await pool.end();
}