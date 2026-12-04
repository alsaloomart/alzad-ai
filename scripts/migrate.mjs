/** تطبيق ترحيلات القاعدة يدوياً: npm run migrate (يقرأ DATABASE_URL من البيئة). */
import { loadConfig } from '../server/config.mjs';
import { createPool, migrate } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';
const cfg = loadConfig(process.env);
if (!cfg.databaseUrl) { console.error('DATABASE_URL is not set'); process.exit(1); }
const pool = createPool(cfg);
try { await migrate(pool, createLogger('info')); } finally { await pool.end(); }
