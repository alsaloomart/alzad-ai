/**
 * نقطة تشغيل خادم الزاد/آرت (Node 22).
 * - بدون DATABASE_URL أو عند تعذّر القاعدة: تعمل المنصة بوضع الزائر ولا تتوقف.
 * - MUWAHID_ENABLED وENTRA_ENABLED مطفآن افتراضياً. تفعيلهما معًا يوقف الإقلاع.
 */
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadConfig } from './server/config.mjs';
import { createPool, migrate, ping, createStore } from './server/db.mjs';
import { loadContent, fullKbFrom } from './server/kb.mjs';
import { createApp, createLogger } from './server/app.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
let cfg;
try {
  cfg = loadConfig(process.env);
} catch (e) {
  if (e && e.code === 'both_providers') {
    process.stderr.write(JSON.stringify({
      ts: new Date().toISOString(), level: 'error', event: 'auth_providers_conflict', code: 'both_providers',
      message: 'لا يمكن تفعيل موحّد وإنترَا معًا. عطّل MUWAHID_ENABLED أو ENTRA_ENABLED.'
    }) + '\n');
    process.exit(1);
  }
  throw e;
}
const log = createLogger(cfg.logLevel);

if (cfg.muwahidState === 'invalid') log.warn('muwahid_config_invalid_login_disabled');
if (cfg.entraState === 'invalid') log.warn('entra_config_invalid_login_disabled');

let pool = null, store = null;
if (cfg.databaseUrl) {
  try {
    pool = createPool(cfg);
    pool.on('error', () => log.warn('db_pool_error'));
    await migrate(pool, log);
    store = createStore(pool);
    log.info('db_ready');
  } catch (e) {
    log.error('db_unavailable_visitor_mode', { code: e && e.code });
    store = null;
  }
}
if (cfg.muwahid && !store) {
  cfg.muwahid = null;
  cfg.muwahidState = 'db_unavailable';
}
if (cfg.entra && !store) {
  cfg.entra = null;
  cfg.entraState = 'db_unavailable';
}

const content = loadContent(root);
log.info('content_loaded', content.stats);

const handler = createApp({ cfg, content, fullKb: fullKbFrom(store), store, pool, log, root, dbStatus: () => ping(pool) });
const server = http.createServer(handler);
server.headersTimeout = 20_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 65_000;
server.listen(cfg.port, '0.0.0.0', () => log.info('listening', { port: cfg.port, muwahid: cfg.muwahidState, entra: cfg.entraState, db: store ? 'on' : 'off' }));

const cleanup = store ? setInterval(() => store.cleanup(Date.now()).catch(() => {}), 10 * 60_000) : null;
if (cleanup) cleanup.unref();

const shutdown = (sig) => {
  log.info('shutdown', { signal: sig });
  server.close(() => { (pool ? pool.end() : Promise.resolve()).finally(() => process.exit(0)); });
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
