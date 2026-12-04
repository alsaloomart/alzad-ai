/** يستورد قاعدة المعرفة الكاملة (للموظفين) إلى PostgreSQL: npm run kb:import -- /path/to/knowledge-base.full.json */
import { readFileSync } from 'node:fs';
import { loadConfig } from '../server/config.mjs';
import { createPool, migrate, createStore } from '../server/db.mjs';
import { createLogger } from '../server/app.mjs';
const cfg = loadConfig(process.env);
const file = process.argv[2];
if (!cfg.databaseUrl || !file) { console.error('usage: DATABASE_URL=... node scripts/import-kb.mjs <full-kb.json>'); process.exit(1); }
const data = JSON.parse(readFileSync(file, 'utf8'));
if (!data || !Array.isArray(data.entries)) { console.error('invalid knowledge base'); process.exit(1); }
const pool = createPool(cfg);
try { await migrate(pool, createLogger('info')); await createStore(pool).setFullKb(data); console.log('imported entries:', data.entries.length); }
finally { await pool.end(); }
