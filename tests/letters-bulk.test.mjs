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
  resetBulkJanitorForTests, buildSkippedReportText, waitBulkStartupCleanup,
  mapPdfConversionChunk, pdfConversionReason, mergeDocxFailureReason
} from '../server/letters-bulk.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILL = path.join(root, 'server', 'letters_fill.py');
const REPORT_NAME = 'تقرير-الصفوف-المستبعدة.txt';

const CORRUPT_DOCX_PY = `import zipfile, io, sys
from pathlib import Path
p = Path(sys.argv[1])
buf = io.BytesIO()
with zipfile.ZipFile(p) as zin, zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
    for info in zin.infolist():
        data = zin.read(info.filename)
        if info.filename == 'word/document.xml':
            data = b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>INVALID'
        zout.writestr(info, data)
p.write_bytes(buf.getvalue())`;

function corruptDocxDocumentXml(docxPath) {
  const r = spawnSync('python3', ['-c', CORRUPT_DOCX_PY, docxPath], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || 'corrupt_failed');
}

function zipNamelist(zipPath) {
  return JSON.parse(execFileSync('python3', [
    '-c',
    'import zipfile,sys,json; print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))',
    zipPath
  ], { encoding: 'utf8' }));
}

function zipReadUtf8(zipPath, entry) {
  return execFileSync('python3', [
    '-c',
    'import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]).decode("utf-8"), end="")',
    zipPath,
    entry
  ], { encoding: 'utf8' });
}

function installStubSoffice() {
  const binDir = mkdtempSync(path.join(tmpdir(), 'zad-stub-soffice-'));
  const script = `#!/bin/sh
OUTDIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --outdir) OUTDIR="$2"; shift 2; continue ;;
    -*) shift; continue ;;
    *.docx)
      f="$1"
      base=$(basename "$f" .docx)
      if [ "$ZAD_SOFFICE_STUB_FAIL_R1" = "1" ] && [ "$base" = "r1" ]; then exit 1; fi
      if [ -n "$OUTDIR" ]; then printf '%%PDF-1.4\\n' > "$OUTDIR/$base.pdf"; fi
      shift
      ;;
    *) shift ;;
  esac
done
exit 0
`;
  writeFileSync(path.join(binDir, 'soffice'), script, { mode: 0o755 });
  return path.join(binDir, 'soffice');
}

async function withStubSofficeAsync(fn) {
  const stub = installStubSoffice();
  const prev = process.env.ZAD_SOFFICE;
  process.env.ZAD_SOFFICE = stub;
  try {
    await fn();
  } finally {
    if (prev === undefined) delete process.env.ZAD_SOFFICE;
    else process.env.ZAD_SOFFICE = prev;
  }
}

function withStubSofficeSync(fn) {
  const stub = installStubSoffice();
  const prev = process.env.ZAD_SOFFICE;
  process.env.ZAD_SOFFICE = stub;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.ZAD_SOFFICE;
    else process.env.ZAD_SOFFICE = prev;
  }
}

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
  await withStubSofficeAsync(async () => {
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
    const names = zipNamelist(zipPath);
    assert.ok(names.includes(REPORT_NAME));
    const report = zipReadUtf8(zipPath, REPORT_NAME);
    assert.match(report, /صف 2:/);
  } finally {
    srv.close();
    resetBulkLocksForTests();
  }
  });
});

test('تحويل دفعي: صف تالف لا يوقف بقية الصفوف', { timeout: 120_000 }, () => {
  const prevFail = process.env.ZAD_SOFFICE_STUB_FAIL_R1;
  process.env.ZAD_SOFFICE_STUB_FAIL_R1 = '1';
  try {
  withStubSofficeSync(() => {
  const letter = LETTERS.visit;
  const outDir = mkdtempSync(path.join(tmpdir(), 'zad-bulk-pdf-'));
  const shared = {
    root,
    source: path.posix.join('letters/library', letter.file),
    paragraphs: letter.paragraphs || null,
    letterhead: letter.letterhead,
    donor: 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
    letterheadDoc: 'letters/letterhead.docx'
  };
  const makeRow = (idx, name) => ({
    rowIndex: idx,
    docxName: `r${idx}.docx`,
    replacements: replacementPairs(letter, readValues(letter, { addressee: name })),
    labelFills: labelFills(letter, readValues(letter, { addressee: name }))
  });
  const batch = spawnSync('python3', [FILL], {
    input: JSON.stringify({
      op: 'batch_docx',
      outDir,
      shared,
      entries: [makeRow(1, 'جهة تالفة'), makeRow(2, 'جهة سليمة')]
    }),
    encoding: 'utf8'
  });
  assert.equal(batch.status, 0, batch.stderr || batch.stdout);
  corruptDocxDocumentXml(path.join(outDir, 'r1.docx'));
  const conv = spawnSync('python3', [FILL], {
    input: JSON.stringify({
      op: 'convert_docx',
      docx: [path.join(outDir, 'r1.docx'), path.join(outDir, 'r2.docx')],
      outDir
    }),
    encoding: 'utf8'
  });
  assert.equal(conv.status, 0, conv.stderr || conv.stdout);
  const out = JSON.parse(conv.stdout);
  assert.equal(out.pdf[0], null);
  assert.ok(out.pdf[1]);
  assert.ok(out.errors.length >= 1);
  const chunkItems = [
    { row: { index: 1 }, docx: path.join(outDir, 'r1.docx'), base: 'جهة تالفة' },
    { row: { index: 2 }, docx: path.join(outDir, 'r2.docx'), base: 'جهة سليمة' }
  ];
  const mapped = mapPdfConversionChunk(chunkItems, out);
  assert.equal(mapped.ok.length, 1);
  assert.equal(mapped.failed.length, 1);
  assert.equal(mapped.failed[0].row, 1);
  assert.match(mapped.failed[0].missing[0], /PDF/);
  });
  } finally {
    if (prevFail === undefined) delete process.env.ZAD_SOFFICE_STUB_FAIL_R1;
    else process.env.ZAD_SOFFICE_STUB_FAIL_R1 = prevFail;
  }
});

test('دمج docx يتخطى word/document.xml التالف', () => {
  const letter = LETTERS.visit;
  const outDir = mkdtempSync(path.join(tmpdir(), 'zad-merge-'));
  const shared = {
    root,
    source: path.posix.join('letters/library', letter.file),
    paragraphs: letter.paragraphs || null,
    letterhead: letter.letterhead,
    donor: 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
    letterheadDoc: 'letters/letterhead.docx'
  };
  const row = (idx, name) => ({
    rowIndex: idx,
    docxName: `r${idx}.docx`,
    replacements: replacementPairs(letter, readValues(letter, { addressee: name })),
    labelFills: labelFills(letter, readValues(letter, { addressee: name }))
  });
  const batch = spawnSync('python3', [FILL], {
    input: JSON.stringify({
      op: 'batch_docx',
      outDir,
      shared,
      entries: [row(1, 'جهة تالفة'), row(2, 'جهة سليمة')]
    }),
    encoding: 'utf8'
  });
  assert.equal(batch.status, 0, batch.stderr || batch.stdout);
  corruptDocxDocumentXml(path.join(outDir, 'r1.docx'));
  const merged = path.join(outDir, 'merged.docx');
  const merge = spawnSync('python3', [FILL], {
    input: JSON.stringify({
      op: 'merge_docx',
      docx: [path.join(outDir, 'r1.docx'), path.join(outDir, 'r2.docx')],
      out: merged
    }),
    encoding: 'utf8'
  });
  assert.equal(merge.status, 0, merge.stderr || merge.stdout);
  const out = JSON.parse(merge.stdout);
  assert.equal(out.failed.length, 1);
  assert.equal(out.failed[0].index, 0);
  assert.ok(out.docx);
  assert.ok(existsSync(merged));
});

test('مهمة جماعية بملف تالف تكتمل مع تقرير وملف سليم', { timeout: 180_000 }, async () => {
  await withStubSofficeAsync(async () => {
  const prev = process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX;
  const prevFail = process.env.ZAD_SOFFICE_STUB_FAIL_R1;
  process.env.ZAD_SOFFICE_STUB_FAIL_R1 = '1';
  process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX = '1';
  resetBulkLocksForTests();
  const token = 'J'.repeat(43);
  const staff = { id: 'pdf-fail', email: 'p@alzaad.org.sa', name: 'پ', role: 'staff', departments: ['sec-secretary'], isActive: true };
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
      { index: 1, values: readValues(visit, { addressee: 'جهة أولى' }) },
      { index: 2, values: readValues(visit, { addressee: 'جهة ثانية' }) }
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
    let meta = null;
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const st = await fetch(base + '/api/letters/bulk/' + jobId, {
        headers: { 'x-requested-with': 'zad', cookie }
      });
      meta = await st.json();
      if (meta.status === 'done' || meta.status === 'error') break;
    }
    assert.equal(meta.status, 'done');
    assert.equal(meta.done, 1);
    const dl = await fetch(base + '/api/letters/bulk/' + jobId + '/download', {
      headers: { 'x-requested-with': 'zad', cookie }
    });
    assert.equal(dl.status, 200);
    const zipPath = path.join(mkdtempSync(path.join(tmpdir(), 'zad-zip-bad-')), 'out.zip');
    writeFileSync(zipPath, Buffer.from(await dl.arrayBuffer()));
    const names = zipNamelist(zipPath);
    const pdfCount = names.filter((n) => n.endsWith('.pdf')).length;
    assert.equal(pdfCount, 1);
    assert.ok(names.includes(REPORT_NAME));
    const report = zipReadUtf8(zipPath, REPORT_NAME);
    assert.match(report, /صف 1/);
    assert.match(report, /جهة أولى/);
    assert.match(report, /تعذّر تحويل الخطاب إلى PDF/);
  } finally {
    if (prev === undefined) delete process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX;
    else process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX = prev;
    if (prevFail === undefined) delete process.env.ZAD_SOFFICE_STUB_FAIL_R1;
    else process.env.ZAD_SOFFICE_STUB_FAIL_R1 = prevFail;
    srv.close();
    resetBulkLocksForTests();
  }
  });
});

test('وضع مجمع بصف تالف يُكتمل مع PDF للصفوف السليمة', { timeout: 180_000 }, async () => {
  await withStubSofficeAsync(async () => {
    const prev = process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX;
    process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX = '1';
    resetBulkLocksForTests();
    const token = 'K'.repeat(43);
    const staff = { id: 'comb-fail', email: 'c@alzaad.org.sa', name: 'ج', role: 'staff', departments: ['sec-secretary'], isActive: true };
    const store = makeStore({ [token]: staff });
    const app = testApp(store);
    const srv = http.createServer(app);
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    const cookie = 'art_session=' + token;
    const visit = LETTERS.visit;
    const body = {
      letterId: 'visit',
      outputMode: 'combined',
      rows: [
        { index: 1, values: readValues(visit, { addressee: 'جهة أولى' }) },
        { index: 2, values: readValues(visit, { addressee: 'جهة ثانية' }) }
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
      let meta = null;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const st = await fetch(base + '/api/letters/bulk/' + jobId, {
          headers: { 'x-requested-with': 'zad', cookie }
        });
        meta = await st.json();
        if (meta.status === 'done' || meta.status === 'error') break;
      }
      assert.equal(meta.status, 'done', meta.error || '');
      assert.equal(meta.outputType, 'pdf');
      assert.equal(meta.done, 1);
      assert.ok(meta.skipped && meta.skipped.some((s) => s.row === 1));
      assert.ok(meta.skipped.some((s) => (s.missing || []).includes(mergeDocxFailureReason())));
      const dl = await fetch(base + '/api/letters/bulk/' + jobId + '/download', {
        headers: { 'x-requested-with': 'zad', cookie }
      });
      assert.equal(dl.status, 200);
      assert.match(dl.headers.get('content-type') || '', /application\/pdf/);
      const buf = Buffer.from(await dl.arrayBuffer());
      assert.ok(buf.length > 4);
    } finally {
      if (prev === undefined) delete process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX;
      else process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX = prev;
      srv.close();
      resetBulkLocksForTests();
    }
  });
});