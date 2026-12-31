/**
 * إقلاع قاعدة البيانات: محاولات بتراجع أسي ثم إعادة خلفية.
 * O(1) مكاني لكل محاولة (تجمع اتصال واحد).
 */
import { createPool, migrate, createStore } from './db.mjs';
import { guardedEnsureBuiltinTemplates } from './cert-guard.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function readDbRetryEnv(env = process.env) {
  const startupMs = clamp(Number(env.DB_STARTUP_RETRY_MS || 60_000), 0, 600_000);
  const backgroundMs = clamp(Number(env.DB_BACKGROUND_RETRY_MS || 20_000), 5_000, 120_000);
  return { startupMs, backgroundMs };
}

function clamp(n, min, max) {
  if (!Number.isFinite(n)) return min === 0 && max === 600_000 ? 60_000 : min;
  return Math.min(Math.max(n, min), max);
}

/** محاولة واحدة: تُغلق التجمع عند الفشل. */
export async function tryConnectDatabase(cfg, log) {
  let pool = null;
  try {
    pool = createPool(cfg);
    pool.on('error', () => log?.warn('db_pool_error'));
    await migrate(pool, log);
    await guardedEnsureBuiltinTemplates(pool, log);
    return { pool, store: createStore(pool) };
  } catch (e) {
    if (pool) await pool.end().catch(() => {});
    throw e;
  }
}

/**
 * تراجع أسي حتى startupMs. O(k) زمني، k عدد المحاولات.
 */
export async function connectWithStartupRetry(cfg, log, { startupMs = 60_000, initialDelayMs = 400, maxDelayMs = 5_000 } = {}) {
  const deadline = Date.now() + startupMs;
  let attempt = 0;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      return await tryConnectDatabase(cfg, log);
    } catch (e) {
      lastErr = e;
      if (e && (e.code === 'backup_failed' || e.code === 'cert_guard_failed')) throw e;
      attempt += 1;
      const backoff = Math.min(maxDelayMs, initialDelayMs * 2 ** (attempt - 1));
      const wait = Math.min(backoff, Math.max(0, deadline - Date.now()));
      if (wait > 0) log?.warn('db_connect_retry', { attempt, code: e?.code, waitMs: wait });
      if (wait > 0) await sleep(wait);
    }
  }
  throw lastErr;
}