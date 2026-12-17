/**
 * ART/241 — إصدار جماعي لخطابات السكرتير.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';
import { sha256Hex } from '../server/muwahid.mjs';
import { LETTERS, readValues, replacementPairs, labelFills } from '../server/letters-catalog.mjs';
import {
  autoMapColumns, dedupeFileName, resolveOutputMode, safeFileBase,
  cleanupBulkJobs, BULK_ROOT, JOB_TTL_MS, normColumnHeader
} from '../server/letters-bulk.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

test('مطابقة الأعمدة العربية وتسمية الملفات المكررة ووضع الإخراج', () => {
  const fields = [
    { id: 'addressee', label: 'اسم الجهة أو المخاطب' },
    { id: 'year', label: 'سنة التقرير' }
  ];
  const headers = ['إسم الجهة أو المخاطب', 'سنة التقرير'];
  const map = autoMapColumns(headers, fields);
  assert.equal(map[0], 'addressee');
  assert.equal(map[1], 'year');
  assert.equal(resolveOutputMode(10, 'combined'), 'combined');
  assert.equal(resolveOutputMode(51, 'combined'), 'separate');
  assert.equal(resolveOutputMode(3, 'nope'), 'separate');
  const used = new Map();
  assert.equal(dedupeFileName('مؤسسة', used), 'مؤسسة');
  assert.equal(dedupeFileName('مؤسسة', used), 'مؤسسة (2)');
  assert.ok(safeFileBase('  جهة/تجربة  ').length > 2);
});

test('دُفعة docx: XML سليم + خط المهند', () => {
  const letter = LETTERS.visit;
  const values = readValues(letter, { addressee: 'جهة أ' });
  const outDir = mkdtempSync(path.join(tmpdir(), 'zad-bulk-docx-'));
  const job = {
    op: 'batch_docx',
    outDir,
    shared: {
      root,
      source: path.posix.join('letters/library', letter.file),
      paragraphs: letter.paragraphs || null,
      letterhead: letter.letterhead,
      donor: 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
      letterheadDoc: 'letters/letterhead.docx'
    },
    entries: [{
      docxName: 'a.docx',
      replacements: replacementPairs(letter, values),
      labelFills: labelFills(letter, values),
      lineSpacing: 120,
      firstLineIndent: 360
    }]
  };
  const run = spawnSync('python3', [FILL], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const xml = spawnSync('unzip', ['-p', path.join(outDir, 'a.docx'), 'word/document.xml'], { encoding: 'utf8' }).stdout;
  assert.equal(xml.includes('</w:r>>'), false);
  assert.match(xml, /w:rFonts[^>]*w:cs="AL-Mohanad Bold"/);
});

test('دورة حياة API: صلاحية، تملّك، تزامن، تنظيف 24 ساعة', async () => {
  const token = 'B'.repeat(43);
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const staff = { id: 'sec-bulk', email: 'sec@alzaad.org.sa', name: 'سكرتير', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const other = { id: 'sec2', email: 'o@alzaad.org.sa', name: 'آخر', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const store = {
    async findSession(hash, now) {
      if (hash !== sha256Hex(token)) return null;
      return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
    },
    async findStaff(id) {
      if (id === staff.id) return staff;
      if (id === other.id) return other;
      return null;
    }
  };
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  const log = createLogger('error', { write() {} });
  const app = createApp({ cfg, content: loadContent(root), store, root, log });
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const cookie = 'art_session=' + token;
  const visit = LETTERS.visit;
  const rowBody = {
    letterId: 'visit',
    outputMode: 'separate',
    rows: [{ index: 1, values: readValues(visit, { addressee: 'أ' }) }],
    lineSpacing: 100,
    firstLineIndent: 360
  };
  try {
    const denied = await fetch(base + '/api/letters/bulk', { headers: { 'x-requested-with': 'zad' } });
    assert.equal(denied.status, 401);
    const created = await fetch(base + '/api/letters/bulk', {
      method: 'POST',
      headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify(rowBody)
    });
    assert.equal(created.status, 202);
    const { jobId } = await created.json();
    assert.ok(jobId);
    const busy = await fetch(base + '/api/letters/bulk', {
      method: 'POST',
      headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify(rowBody)
    });
    assert.equal(busy.status, 429);
    const token2 = 'C'.repeat(43);
    store.findSession = async (hash, now) => {
      if (hash === sha256Hex(token2)) return { issuer, accessExpiresAt: now + 60_000, staffId: other.id };
      if (hash === sha256Hex(token)) return { issuer, accessExpiresAt: now + 60_000, staffId: staff.id };
      return null;
    };
    const foreign = await fetch(base + '/api/letters/bulk/' + jobId, {
      headers: { 'x-requested-with': 'zad', cookie: 'art_session=' + token2 }
    });
    assert.equal(foreign.status, 403);
    const oldDir = path.join(BULK_ROOT, '00000000-0000-4000-8000-000000000001');
    mkdirSync(oldDir, { recursive: true });
    writeFileSync(path.join(oldDir, 'job.json'), '{}');
    const ancient = Date.now() - JOB_TTL_MS - 60_000;
    utimesSync(oldDir, ancient / 1000, ancient / 1000);
    const removed = await cleanupBulkJobs(log);
    assert.ok(removed >= 1);
  } finally {
    srv.close();
  }
});

test('واجهة السكرتير تحتوي قسم الإصدار الجماعي', () => {
  assert.match(html, /إصدار جماعي للخطابات/);
  assert.match(html, /ltrBkFile/);
  assert.match(html, /ltrBkTpl/);
  assert.match(html, /ltrBkStart/);
  assert.match(html, /ltr-bulk/);
});