/**
 * نقطة تشغيل خادم الزاد/آرت (Node 22).
 * - بدون DATABASE_URL أو عند تعذّر القاعدة: تعمل المنصة بوضع الزائر ولا تتوقف.
 * - MUWAHID_ENABLED وENTRA_ENABLED مطفآن افتراضياً، ويمكن تفعيلهما معًا (إنترَا كلاسيكي، وموحّد على /auth/muwahid/*).
 */
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadConfig } from './server/config.mjs';
import { ping } from './server/db.mjs';
import { readDbRetryEnv, connectWithStartupRetry, tryConnectDatabase } from './server/db-startup.mjs';
import { loadContent, fullKbFrom } from './server/kb.mjs';
import { createApp, createLogger } from './server/app.mjs';
import { seedLibraryLogos } from './server/logo-seed.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const cfg = loadConfig(process.env);
const log = createLogger(cfg.logLevel);
const retryEnv = readDbRetryEnv(process.env);

if (cfg.muwahidState === 'invalid') log.warn('muwahid_config_invalid_login_disabled');
if (cfg.entraState === 'invalid') log.warn('entra_config_invalid_login_disabled');

const live = { store: null, pool: null, fullKb: null };
let cleanup = null;
let backgroundRetry = null;
let backgroundBusy = false;

function markAuthDbUnavailable() {
  if (cfg.muwahid && cfg.muwahidState === 'on') cfg.muwahidState = 'db_unavailable';
  if (cfg.entra && cfg.entraState === 'on') cfg.entraState = 'db_unavailable';
}

function markAuthDbReady() {
  if (cfg.muwahid && cfg.muwahidState === 'db_unavailable') cfg.muwahidState = 'on';
  if (cfg.entra && cfg.entraState === 'db_unavailable') cfg.entraState = 'on';
}

async function attachDatabase({ pool, store }) {
  live.pool = pool;
  live.store = store;
  live.fullKb = fullKbFrom(store);
  markAuthDbReady();
  log.info('db_ready');
  try { await seedLibraryLogos(store, root, log); }
  catch (e) { log.warn('logo_library_seed_failed', { code: e && e.code, message: e && e.message }); }
  if (!cleanup) {
    cleanup = setInterval(() => live.store?.cleanup(Date.now()).catch(() => {}), 10 * 60_000);
    cleanup.unref();
  }
}

function startBackgroundDbRetry() {
  if (!cfg.databaseUrl || backgroundRetry) return;
  backgroundRetry = setInterval(async () => {
    if (live.store || backgroundBusy) return;
    backgroundBusy = true;
    try {
      const conn = await tryConnectDatabase(cfg, log);
      await attachDatabase(conn);
      log.info('db_reconnected');
    } catch (e) {
      if (e && e.code === 'backup_failed') {
        log.error('db_backup_failed_refuse_migrate', { reason: e.reason || 'backup_failed' });
        process.exit(1);
      }
      if (e && e.code === 'cert_guard_failed') {
        log.error('cert_guard_failed_refuse_start', { reason: e.reason || 'cert_guard_failed' });
        process.exit(1);
      }
      log.warn('db_background_retry_failed', { code: e && e.code });
    } finally {
      backgroundBusy = false;
    }
  }, retryEnv.backgroundMs);
  backgroundRetry.unref();
}

if (cfg.databaseUrl) {
  try {
    await attachDatabase(await connectWithStartupRetry(cfg, log, { startupMs: retryEnv.startupMs }));
  } catch (e) {
    if (e && e.code === 'backup_failed') {
      log.error('db_backup_failed_refuse_migrate', { reason: e.reason || 'backup_failed' });
      process.exit(1);
    }
    if (e && e.code === 'cert_guard_failed') {
      log.error('cert_guard_failed_refuse_start', { reason: e.reason || 'cert_guard_failed' });
      process.exit(1);
    }
    log.error('db_unavailable_visitor_mode', { code: e && e.code });
    live.store = null;
    live.pool = null;
    live.fullKb = null;
    markAuthDbUnavailable();
    startBackgroundDbRetry();
  }
}

const content = loadContent(root);
log.info('content_loaded', content.stats);

const dbStatus = async () => {
  if (!cfg.databaseUrl) return 'off';
  if (!live.store) return 'down';
  return ping(live.pool);
};

const handler = createApp({ cfg, content, fullKb: live.fullKb, store: live.store, pool: live.pool, live, log, root, dbStatus });
const server = http.createServer(handler);
server.headersTimeout = 20_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 65_000;
server.listen(cfg.port, '0.0.0.0', () => log.info('listening', {
  port: cfg.port,
  muwahid: cfg.muwahidState,
  entra: cfg.entraState,
  db: live.store ? 'on' : 'off'
}));

const shutdown = (sig) => {
  log.info('shutdown', { signal: sig });
  if (backgroundRetry) clearInterval(backgroundRetry);
  if (cleanup) clearInterval(cleanup);
  server.close(() => { (live.pool ? live.pool.end() : Promise.resolve()).finally(() => process.exit(0)); });
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));