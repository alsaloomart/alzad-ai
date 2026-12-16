/**
 * إعادة محاولة اتصال القاعدة عند الإقلاع والصحة الفعلية لإنترَا.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDbRetryEnv, connectWithStartupRetry } from '../server/db-startup.mjs';
import { loadConfig } from '../server/config.mjs';
import { loadContent } from '../server/kb.mjs';
import { createApp, createLogger } from '../server/app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quiet = createLogger('error', { write() {} });

test('readDbRetryEnv: افتراضي وحدود آمنة', () => {
  const d = readDbRetryEnv({});
  assert.equal(d.startupMs, 60_000);
  assert.equal(d.backgroundMs, 20_000);
  assert.equal(readDbRetryEnv({ DB_STARTUP_RETRY_MS: '120000' }).startupMs, 120_000);
  assert.equal(readDbRetryEnv({ DB_BACKGROUND_RETRY_MS: '15000' }).backgroundMs, 15_000);
});

test('connectWithStartupRetry: مهلة صفر تعني محاولة واحدة ثم فشل', async () => {
  await assert.rejects(
    () => connectWithStartupRetry({ databaseUrl: 'postgres://127.0.0.1:9/none' }, null, { startupMs: 0 })
  );
});

test('الصحة: entra db_unavailable عند ضبط إنترَا بلا مخزن', async () => {
  const cfg = loadConfig({
    NODE_ENV: 'test',
    COOKIE_SECURE: 'false',
    DATABASE_URL: 'postgres://example',
    SESSION_SECRET: 'x'.repeat(48),
    ENTRA_ENABLED: 'true',
    ENTRA_TENANT_ID: '11111111-1111-4111-8111-111111111111',
    ENTRA_CLIENT_ID: '22222222-2222-4222-8222-222222222222',
    ENTRA_CLIENT_SECRET: 'secret-secret-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  assert.equal(cfg.entraState, 'on');
  cfg.entraState = 'db_unavailable';
  const live = { store: null, pool: null, fullKb: null };
  const srv = http.createServer(createApp({
    cfg, content: loadContent(root), live, root, log: quiet,
    dbStatus: async () => 'down'
  }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const h = await (await fetch(base + '/health')).json();
    assert.equal(h.db, 'down');
    assert.equal(h.entra, 'db_unavailable');
    assert.equal((await fetch(base + '/auth/start', { redirect: 'manual' })).status, 404);
  } finally {
    srv.close();
  }
});

test('live: تفعيل المخزن يعيد /auth/start دون إعادة تشغيل', async () => {
  const cfg = loadConfig({
    NODE_ENV: 'test',
    COOKIE_SECURE: 'false',
    DATABASE_URL: 'postgres://example',
    SESSION_SECRET: 'x'.repeat(48),
    ENTRA_ENABLED: 'true',
    ENTRA_TENANT_ID: '11111111-1111-4111-8111-111111111111',
    ENTRA_CLIENT_ID: '22222222-2222-4222-8222-222222222222',
    ENTRA_CLIENT_SECRET: 'secret-secret-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  cfg.entraState = 'db_unavailable';
  const live = { store: null, pool: null, fullKb: null };
  const srv = http.createServer(createApp({ cfg, content: loadContent(root), live, root, log: quiet }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal((await fetch(base + '/auth/start', { redirect: 'manual' })).status, 404);
    live.store = { findSession: async () => null, cleanup: async () => {} };
    cfg.entraState = 'on';
    const me = await (await fetch(base + '/api/auth/me')).json();
    assert.equal(me.entraEnabled, true);
    assert.equal((await (await fetch(base + '/health')).json()).entra, 'on');
  } finally {
    srv.close();
  }
});