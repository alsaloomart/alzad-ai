/**
 * ART/241 — إصدار جماعي لخطابات السكرتير.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import http from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';
import { sha256Hex } from '../server/muwahid.mjs';
import { LETTERS, readValues, replacementPairs, labelFills, missingFields } from '../server/letters-catalog.mjs';
import {
  autoMapColumns, dedupeFileName, resolveOutputMode, safeFileBase,
  cleanupBulkJobs, BULK_ROOT, JOB_TTL_MS, tryClaimBulkSlot, resetBulkLocksForTests,
  resetBulkJanitorForTests, buildSkippedReportText, waitBulkStartupCleanup
} from '../server/letters-bulk.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const HAS_SOFFICE = spawnSync('which', ['soffice']).status === 0;

function makeStore(staffByToken) {
  const issuer = 'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0';
  const staff = Object.values(staffByToken);
  return {
    issuer,
    async findSession(hash, now) {
      for (const [token, who] of Object.entries(staffByToken)) {
        if (hash === sha256Hex(token)) return { issuer, accessExpiresAt: now + 120_000, staffId: who.id };
      }
      return null;
    },
    async findStaff(id) { return staff.find((s) => s.id === id) || null; }
  };
}

function testApp(store) {
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  const log = createLogger('error', { write() {} });
  return createApp({ cfg, content: loadContent(root), store, root, log });
}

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
  for (const raw of ['a/b', 'a\\b', '../سرقة', '..\\x', 'مجلد/فرعي\\ملف']) {
    const out = safeFileBase(raw);
    assert.equal(out.includes('/'), false, raw);
    assert.equal(out.includes('\\'), false, raw);
    assert.equal(out.includes('..'), false, raw);
  }
});

test('tryClaimBulkSlot يمنع مستخدمين مختلفين من حجز المهمة العالمية معًا', () => {
  resetBulkLocksForTests();
  assert.equal(tryClaimBulkSlot('user-a'), true);
  assert.equal(tryClaimBulkSlot('user-b'), false);
  resetBulkLocksForTests();
});

test('دُفعة docx: XML سليم + خط المهند + إزالة NUL', () => {
  const letter = LETTERS.visit;
  const values = readValues(letter, { addressee: 'جهة\u0000أ' });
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
      rowIndex: 1,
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
  assert.equal(xml.includes('\u0000'), false);
  assert.equal(xml.includes('</w:r>>'), false);
  assert.match(xml, /w:rFonts[^>]*w:cs="AL-Mohanad Bold"/);
  assert.match(xml, /جهةأ|جهة أ/);
});

test('سلوك جدول الرفع: صف ناقص يُحدَّد ويُستبعد من التوليد', () => {
  const letter = LETTERS.visit;
  const fields = letter.fields.map((f) => ({ id: f.id, label: f.label }));
  const headers = ['اسم الجهة أو المخاطب'];
  const map = autoMapColumns(headers, fields);
  const rowOk = readValues(letter, { addressee: map[0] ? 'جهة' : '' });
  const rowBad = readValues(letter, {});
  assert.deepEqual(missingFields(letter, rowOk), []);
  assert.ok(missingFields(letter, rowBad).length > 0);
  const report = buildSkippedReportText([{ row: 2, missing: missingFields(letter, rowBad) }]);
  assert.match(report, /صف 2:/);
  assert.match(report, /اسم الجهة/);
});

test('دورة حياة API: صلاحية، تملّك، تنظيف 24 ساعة', async () => {
  resetBulkLocksForTests();
  const token = 'B'.repeat(43);
  const staff = { id: 'sec-bulk', email: 'sec@alzaad.org.sa', name: 'سكرتير', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const other = { id: 'sec2', email: 'o@alzaad.org.sa', name: 'آخر', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const token2 = 'C'.repeat(43);
  const store = makeStore({ [token]: staff, [token2]: other });
  const app = testApp(store);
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
    const noZad = await fetch(base + '/api/letters/bulk', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(rowBody)
    });
    assert.equal(noZad.status, 403);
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
    const foreign = await fetch(base + '/api/letters/bulk/' + jobId, {
      headers: { 'x-requested-with': 'zad', cookie: 'art_session=' + token2 }
    });
    assert.equal(foreign.status, 403);
    const oldDir = path.join(BULK_ROOT, '00000000-0000-4000-8000-000000000001');
    mkdirSync(oldDir, { recursive: true });
    writeFileSync(path.join(oldDir, 'job.json'), '{}');
    const ancient = Date.now() - JOB_TTL_MS - 60_000;
    utimesSync(oldDir, ancient / 1000, ancient / 1000);
    const removed = await cleanupBulkJobs(createLogger('error', { write() {} }));
    assert.ok(removed >= 1);
  } finally {
    srv.close();
    resetBulkLocksForTests();
  }
});

test('طلبان متزامنان من مستخدمين مختلفين: ٢٠٢ واحد و٤٢٩ للآخر', async () => {
  resetBulkLocksForTests();
  const tokenA = 'E'.repeat(43);
  const tokenB = 'F'.repeat(43);
  const staffA = { id: 'bulk-a', email: 'a@alzaad.org.sa', name: 'أ', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const staffB = { id: 'bulk-b', email: 'b@alzaad.org.sa', name: 'ب', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const store = makeStore({ [tokenA]: staffA, [tokenB]: staffB });
  const app = testApp(store);
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const visit = LETTERS.visit;
  const body = JSON.stringify({
    letterId: 'visit',
    outputMode: 'separate',
    rows: [{ index: 1, values: readValues(visit, { addressee: 'جهة' }) }],
    lineSpacing: 100,
    firstLineIndent: 360
  });
  const post = (cookie) => fetch(base + '/api/letters/bulk', {
    method: 'POST',
    headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
    body
  });
  try {
    const [ra, rb] = await Promise.all([
      post('art_session=' + tokenA),
      post('art_session=' + tokenB)
    ]);
    const codes = [ra.status, rb.status].sort();
    assert.deepEqual(codes, [202, 429]);
    const rejected = ra.status === 429 ? await ra.json() : await rb.json();
    assert.equal(rejected.error, 'bulk_busy');
  } finally {
    srv.close();
    resetBulkLocksForTests();
  }
});

test('تنظيف المهام القديمة عند إقلاع التطبيق', async () => {
  resetBulkJanitorForTests();
  resetBulkLocksForTests();
  const staleId = '00000000-0000-4000-8000-000000000099';
  const staleDir = path.join(BULK_ROOT, staleId);
  mkdirSync(staleDir, { recursive: true });
  writeFileSync(path.join(staleDir, 'job.json'), '{}');
  const ancient = Date.now() - JOB_TTL_MS - 120_000;
  utimesSync(staleDir, ancient / 1000, ancient / 1000);
  const token = 'G'.repeat(43);
  const staff = { id: 'janitor', email: 'j@alzaad.org.sa', name: 'ج', role: 'staff', departments: ['sec-secretary'], isActive: true };
  testApp(makeStore({ [token]: staff }));
  await waitBulkStartupCleanup();
  assert.equal(existsSync(staleDir), false);
});

test('تقرير الصفوف الناقصة داخل ZIP عند إرسال صفوف ناقصة', { timeout: 180_000 }, async () => {
  if (!HAS_SOFFICE) return;
  resetBulkLocksForTests();
  const token = 'H'.repeat(43);
  const staff = { id: 'zip-report', email: 'z@alzaad.org.sa', name: 'ز', role: 'staff', departments: ['sec-secretary'], isActive: true };
  const store = makeStore({ [token]: staff });
  const app = testApp(store);
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const cookie = 'art_session=' + token;
  const visit = LETTERS.visit;
  const body = {
    letterId: 'visit',
    outputMode: 'separate',
    rows: [
      { index: 1, values: readValues(visit, { addressee: 'جهة صالحة' }) },
      { index: 2, values: readValues(visit, {}) }
    ],
    lineSpacing: 100,
    firstLineIndent: 360
  };
  try {
    const created = await fetch(base + '/api/letters/bulk', {
      method: 'POST',
      headers: { 'x-requested-with': 'zad', cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    assert.equal(created.status, 202);
    const { jobId } = await created.json();
    let done = false;
    for (let i = 0; i < 90 && !done; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const st = await fetch(base + '/api/letters/bulk/' + jobId, {
        headers: { 'x-requested-with': 'zad', cookie }
      });
      const j = await st.json();
      if (j.status === 'done') done = true;
      if (j.status === 'error') assert.fail(j.error || 'job_error');
    }
    assert.ok(done);
    const dl = await fetch(base + '/api/letters/bulk/' + jobId + '/download', {
      headers: { 'x-requested-with': 'zad', cookie }
    });
    assert.equal(dl.status, 200);
    const zipBuf = Buffer.from(await dl.arrayBuffer());
    const zipPath = path.join(mkdtempSync(path.join(tmpdir(), 'zad-zip-')), 'out.zip');
    writeFileSync(zipPath, zipBuf);
    const listing = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
    assert.match(listing, /تقرير-الصفوف-المستبعدة\.txt/);
    const report = execFileSync('unzip', ['-p', zipPath, 'تقرير-الصفوف-المستبعدة.txt'], { encoding: 'utf8' });
    assert.match(report, /صف 2:/);
  } finally {
    srv.close();
    resetBulkLocksForTests();
  }
});