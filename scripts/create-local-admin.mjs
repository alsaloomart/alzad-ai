#!/usr/bin/env node
/**
 * إنشاء أو تحديث مدير محلي: node scripts/create-local-admin.mjs "اسم المستخدم"
 * كلمة المرور من LOCAL_ADMIN_PASSWORD أو stdin (سطر واحد)، ولا تُطبع أبداً.
 */
import { createInterface } from 'node:readline';
import { loadConfig } from '../server/config.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';
import { hashPassword, normalizeUsername } from '../server/local-admin.mjs';

const username = normalizeUsername(process.argv[2]);
if (!username) {
  console.error('usage: node scripts/create-local-admin.mjs "<username>"');
  process.exit(1);
}

async function readPassword() {
  const fromEnv = process.env.LOCAL_ADMIN_PASSWORD;
  if (fromEnv != null && String(fromEnv).length > 0) return String(fromEnv);
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
  return new Promise((resolve) => {
    rl.question('كلمة المرور: ', (line) => { rl.close(); resolve(line); });
  });
}

const cfg = loadConfig(process.env);
if (!cfg.databaseUrl) { console.error('DATABASE_URL is not set'); process.exit(1); }
const password = await readPassword();
if (password.length < 10) { console.error('password must be at least 10 characters'); process.exit(1); }

const pool = createPool(cfg);
const log = createLogger('info');
try {
  await migrate(pool, log);
  const store = createStore(pool);
  const passwordHash = await hashPassword(password);
  const r = await store.upsertLocalAdmin({ username, passwordHash });
  if (!r.ok) { console.error(r.error || 'upsert_failed'); process.exit(1); }
  console.log(JSON.stringify({ ok: true, id: r.id, username, created: !!r.created }));
} finally {
  await pool.end();
}