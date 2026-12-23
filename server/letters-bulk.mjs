/**
 * إصدار جماعي لخطابات السكرتير: مهام خلفية على القرص، بلا تخزين في القاعدة.
 */
import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  mkdir, readFile, readdir, rename, rm, stat, writeFile
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DONOR, LETTERHEAD_DOC, canUseLetters, labelFills, letterById, missingFields,
  normLetterQuery, readValues, replacementPairs
} from './letters-catalog.mjs';
import { spawnSync } from 'node:child_process';
import { invokeFill, layoutOf, runLetterQueued } from './letters.mjs';

export const BULK_ROOT = process.env.ZAD_BULK_DIR || path.join(os.tmpdir(), 'zad-bulk');
export const JOB_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_BULK_BODY_BYTES = 10 * 1024 * 1024;
const CHUNK_DOCX = 40;
const CHUNK_PDF = 40;

let janitorStarted = false;
let startupCleanup = null;
let globalBulkSlot = false;
const activeByUser = new Map();

export function normColumnHeader(value) {
  return normLetterQuery(value);
}

export function autoMapColumns(headers, fields) {
  const byNorm = new Map();
  for (const field of fields) {
    const n = normColumnHeader(field.label);
    if (n && !byNorm.has(n)) byNorm.set(n, field.id);
  }
  const map = {};
  headers.forEach((h, ci) => {
    const n = normColumnHeader(h);
    if (n && byNorm.has(n)) map[ci] = byNorm.get(n);
  });
  return map;
}

export function safeFileBase(name) {
  const s = String(name || '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '')
    .replace(/\.\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return s || 'خطاب';
}

export function dedupeFileName(base, used) {
  const key = base.toLowerCase();
  const n = (used.get(key) || 0) + 1;
  used.set(key, n);
  return n === 1 ? base : `${base} (${n})`;
}

export function resolveOutputMode(rowCount, requested) {
  if (rowCount > 50) return 'separate';
  if (requested === 'combined' || requested === 'separate') return requested;
  return 'separate';
}

export function tryClaimBulkSlot(userId) {
  if (globalBulkSlot) return false;
  if (activeByUser.has(userId)) return false;
  globalBulkSlot = true;
  activeByUser.set(userId, '__pending__');
  return true;
}

export function resetBulkLocksForTests() {
  globalBulkSlot = false;
  activeByUser.clear();
}

export function resetBulkJanitorForTests() {
  janitorStarted = false;
  startupCleanup = null;
}

export function waitBulkStartupCleanup() {
  return startupCleanup || Promise.resolve(0);
}

export function buildSkippedReportText(skipped) {
  return [
    'صفوف مستبعدة من الإصدار الجماعي',
    '',
    ...skipped.map((s) => {
      const who = s.label ? ` — ${s.label}` : '';
      return `صف ${s.row}${who}: ${(s.missing || []).join('، ')}`;
    })
  ].join('\n');
}

export function pdfConversionReason(raw) {
  if (!raw || raw === 'pdf_missing') return 'تعذّر تحويل الخطاب إلى PDF';
  return 'تعذّر تحويل الخطاب إلى PDF (فشل LibreOffice)';
}

export function mergeDocxFailureReason() {
  return 'تعذّر دمج الخطاب في الملف المجمع';
}

function corruptDocumentXmlInDocx(docxPath) {
  const py = `import zipfile, io, sys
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
  const r = spawnSync('python3', ['-c', py, docxPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || 'corrupt_docx_failed');
}

export function mapPdfConversionChunk(chunkItems, conv) {
  const pdfList = conv.pdf || [];
  const errByDocx = new Map((conv.errors || []).map((e) => [path.resolve(e.docx), e.error]));
  const ok = [];
  const failed = [];
  for (let k = 0; k < chunkItems.length; k++) {
    const item = chunkItems[k];
    const pdfPath = pdfList[k];
    if (pdfPath) ok.push({ item, pdf: pdfPath });
    else {
      failed.push({
        row: item.row.index,
        label: item.base,
        missing: [pdfConversionReason(errByDocx.get(path.resolve(item.docx)))]
      });
    }
  }
  return { ok, failed };
}

function layoutPayload(layout) {
  const extra = layout && typeof layout === 'object' ? layout : {};
  const o = {};
  if (typeof extra.body === 'string') o.body = extra.body.slice(0, 20000);
  if (extra.signature && typeof extra.signature === 'object') o.signature = extra.signature;
  if (extra.lineSpacing != null) o.lineSpacing = extra.lineSpacing;
  if (extra.fontWeight != null) o.fontWeight = extra.fontWeight;
  if (extra.firstLineIndent != null) o.firstLineIndent = extra.firstLineIndent;
  return o;
}

function sharedTemplate(root, letter) {
  return {
    root,
    letterId: letter.id,
    source: path.posix.join('letters/library', letter.file),
    paragraphs: letter.paragraphs || null,
    letterhead: letter.letterhead,
    donor: DONOR,
    letterheadDoc: LETTERHEAD_DOC
  };
}

async function readMeta(jobDir) {
  const raw = await readFile(path.join(jobDir, 'job.json'), 'utf8');
  return JSON.parse(raw);
}

async function writeMeta(jobDir, patch) {
  const cur = await readMeta(jobDir);
  const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
  await writeFile(path.join(jobDir, 'job.json'), JSON.stringify(next), 'utf8');
  return next;
}

export async function cleanupBulkJobs(log) {
  let removed = 0;
  const now = Date.now();
  let names = [];
  try {
    names = await readdir(BULK_ROOT);
  } catch (e) {
    if (e && e.code === 'ENOENT') return 0;
    throw e;
  }
  for (const name of names) {
    if (!/^[a-f0-9-]{36}$/i.test(name)) continue;
    const dir = path.join(BULK_ROOT, name);
    try {
      const st = await stat(dir);
      if (now - st.mtimeMs < JOB_TTL_MS) continue;
      await rm(dir, { recursive: true, force: true });
      removed++;
    } catch { /* */ }
  }
  if (removed && log) log.info('bulk_cleanup', { removed });
  return removed;
}

export function ensureBulkJanitor(log) {
  if (janitorStarted) return;
  janitorStarted = true;
  startupCleanup = cleanupBulkJobs(log);
  startupCleanup.catch(() => {});
  const t = setInterval(() => cleanupBulkJobs(log).catch(() => {}), 3600_000);
  t.unref();
}

function releaseBulk(userId) {
  globalBulkSlot = false;
  if (userId) activeByUser.delete(userId);
}

function pickTitleBase(letter, values) {
  if (letter.nameField && values[letter.nameField]) return values[letter.nameField];
  const add = values.addressee;
  if (add) return add;
  for (const f of letter.fields) {
    const v = String(values[f.id] || '').trim();
    if (v) return v;
  }
  return letter.title;
}

async function addSkippedReport(zipEntries, skipped, jobDir) {
  if (!skipped.length) return;
  const reportPath = path.join(jobDir, 'skipped-rows.txt');
  await writeFile(reportPath, buildSkippedReportText(skipped), 'utf8');
  zipEntries.push({ arc: 'تقرير-الصفوف-المستبعدة.txt', path: reportPath });
}

async function runBulkJob(jobDir, root, letter, rows, skipped, outputMode, layout) {
  const meta = await readMeta(jobDir);
  const userId = meta.userId;
  const skippedAcc = [...skipped];
  try {
    await writeMeta(jobDir, { status: 'running', done: 0 });
    const shared = sharedTemplate(root, letter);
    const layoutFields = layoutPayload(layout);
    const docxDir = path.join(jobDir, 'docx');
    const pdfDir = path.join(jobDir, 'pdf');
    await mkdir(docxDir, { recursive: true });
    await mkdir(pdfDir, { recursive: true });
    const produced = [];
    let doneCount = 0;
    for (let i = 0; i < rows.length; i += CHUNK_DOCX) {
      const chunk = rows.slice(i, i + CHUNK_DOCX);
      const entries = chunk.map((row) => ({
        rowIndex: row.index,
        docxName: `r${row.index}.docx`,
        replacements: replacementPairs(letter, row.values),
        labelFills: labelFills(letter, row.values),
        ...layoutFields
      }));
      const made = await runLetterQueued(() => invokeFill({
        op: 'batch_docx',
        shared,
        entries,
        outDir: docxDir
      }));
      const errors = made.errors || [];
      let errAt = 0;
      for (let j = 0; j < chunk.length; j++) {
        const docxPath = made.docx[j];
        if (docxPath) {
          produced.push({ row: chunk[j], docx: docxPath });
          doneCount++;
        } else {
          const err = errors[errAt++];
          skippedAcc.push({
            row: chunk[j].index,
            missing: [err && err.error ? String(err.error) : 'تعذّر توليد الخطاب']
          });
        }
      }
      await writeMeta(jobDir, { done: doneCount, skipped: skippedAcc });
      await new Promise((r) => setImmediate(r));
    }
    if (!produced.length) {
      await writeMeta(jobDir, { status: 'error', error: 'all_rows_failed', skipped: skippedAcc });
      return;
    }

    if (process.env.ZAD_BULK_TEST_CORRUPT_FIRST_DOCX === '1' && produced.length > 1) {
      corruptDocumentXmlInDocx(produced[0].docx);
    }

    const allDocx = produced.map((p) => p.docx);
    const used = new Map();
    const titled = produced.map((p) => ({
      row: p.row,
      docx: p.docx,
      base: safeFileBase(pickTitleBase(letter, p.row.values))
    }));

    if (outputMode === 'combined') {
      const merged = path.join(jobDir, 'merged.docx');
      const mergeRes = await runLetterQueued(() => invokeFill({
        op: 'merge_docx',
        docx: allDocx,
        out: merged
      }));
      const mergeFailed = mergeRes.failed || [];
      for (const f of mergeFailed) {
        const p = produced[f.index];
        if (!p) continue;
        skippedAcc.push({
          row: p.row.index,
          label: pickTitleBase(letter, p.row.values),
          missing: [mergeDocxFailureReason()]
        });
      }
      const mergedOk = produced.filter((_, idx) => !mergeFailed.some((f) => f.index === idx));
      if (!mergeRes.docx) {
        await writeMeta(jobDir, { status: 'error', error: 'all_rows_failed', skipped: skippedAcc });
        return;
      }
      const pdfOut = path.join(jobDir, 'output');
      await mkdir(pdfOut, { recursive: true });
      const conv = await runLetterQueued(() => invokeFill({
        op: 'convert_docx',
        docx: [mergeRes.docx],
        outDir: pdfOut
      }));
      const mergedPdf = conv.pdf && conv.pdf[0];
      const validCount = mergedOk.length;
      if (mergedPdf) {
        const finalPdf = path.join(jobDir, `${safeFileBase(letter.title)}.pdf`);
        await rename(mergedPdf, finalPdf);
        await writeMeta(jobDir, {
          status: 'done',
          done: validCount,
          outputFile: path.basename(finalPdf),
          outputType: 'pdf',
          skipped: skippedAcc
        });
        return;
      }
      const titledOk = mergedOk.map((p) => ({
        row: p.row,
        docx: p.docx,
        base: safeFileBase(pickTitleBase(letter, p.row.values))
      }));
      const readyForZip = [];
      for (let i = 0; i < titledOk.length; i += CHUNK_PDF) {
        const chunkItems = titledOk.slice(i, i + CHUNK_PDF);
        const slice = chunkItems.map((t) => t.docx);
        const convChunk = await runLetterQueued(() => invokeFill({
          op: 'convert_docx',
          docx: slice,
          outDir: pdfDir
        }));
        const mapped = mapPdfConversionChunk(chunkItems, convChunk);
        readyForZip.push(...mapped.ok);
        skippedAcc.push(...mapped.failed);
      }
      if (!readyForZip.length) {
        await writeMeta(jobDir, { status: 'error', error: 'all_rows_failed', skipped: skippedAcc });
        return;
      }
      const usedFb = new Map();
      const zipEntries = [];
      for (const { item, pdf } of readyForZip) {
        zipEntries.push({ arc: dedupeFileName(item.base, usedFb) + '.pdf', path: pdf });
      }
      await addSkippedReport(zipEntries, skippedAcc, jobDir);
      const zipPath = path.join(jobDir, `${safeFileBase(letter.title)}-جماعي.zip`);
      await runLetterQueued(() => invokeFill({
        op: 'zip_files',
        out: zipPath,
        files: zipEntries
      }));
      await writeMeta(jobDir, {
        status: 'done',
        done: readyForZip.length,
        outputFile: path.basename(zipPath),
        outputType: 'zip',
        skipped: skippedAcc
      });
      return;
    }

    const readyForZip = [];
    for (let i = 0; i < titled.length; i += CHUNK_PDF) {
      const chunkItems = titled.slice(i, i + CHUNK_PDF);
      const slice = chunkItems.map((t) => t.docx);
      const conv = await runLetterQueued(() => invokeFill({
        op: 'convert_docx',
        docx: slice,
        outDir: pdfDir
      }));
      const mapped = mapPdfConversionChunk(chunkItems, conv);
      readyForZip.push(...mapped.ok);
      skippedAcc.push(...mapped.failed);
      await writeMeta(jobDir, { done: readyForZip.length, skipped: skippedAcc });
      await new Promise((r) => setImmediate(r));
    }
    if (!readyForZip.length) {
      await writeMeta(jobDir, { status: 'error', error: 'all_rows_failed', skipped: skippedAcc });
      return;
    }
    const zipEntries = [];
    for (const { item, pdf } of readyForZip) {
      const name = dedupeFileName(item.base, used) + '.pdf';
      zipEntries.push({ arc: name, path: pdf });
    }
    await addSkippedReport(zipEntries, skippedAcc, jobDir);
    const zipPath = path.join(jobDir, `${safeFileBase(letter.title)}-جماعي.zip`);
    await runLetterQueued(() => invokeFill({
      op: 'zip_files',
      out: zipPath,
      files: zipEntries
    }));
    await writeMeta(jobDir, {
      status: 'done',
      done: readyForZip.length,
      outputFile: path.basename(zipPath),
      outputType: 'zip',
      skipped: skippedAcc
    });
  } catch (e) {
    await writeMeta(jobDir, {
      status: 'error',
      error: e && e.message ? String(e.message).slice(0, 500) : 'bulk_failed',
      skipped: skippedAcc
    });
  } finally {
    releaseBulk(userId);
  }
}

export async function handleLettersBulk(p, method, ctx) {
  const { staff, json, send, pipe, readJson, root, log } = ctx;
  if (!staff) return json(401, { error: 'unauthorized' });
  if (!canUseLetters(staff)) return json(403, { error: 'forbidden' });

  const post = p === '/api/letters/bulk' && method === 'POST';
  const st = /^\/api\/letters\/bulk\/([a-f0-9-]{36})$/.exec(p);
  const dl = /^\/api\/letters\/bulk\/([a-f0-9-]{36})\/download$/.exec(p);

  if (post) {
    let body;
    try { body = await readJson(); } catch { return json(413, { error: 'payload_too_large' }); }
    const letterId = body && body.letterId;
    const letter = letterId ? letterById(letterId) : null;
    if (!letter) return json(400, { error: 'bad_letter' });
    const rawRows = Array.isArray(body.rows) ? body.rows : [];
    if (!rawRows.length) return json(400, { error: 'no_rows' });

    const layout = layoutOf(body);
    const valid = [];
    const skipped = [];
    for (const raw of rawRows) {
      const index = Number(raw.index) || valid.length + skipped.length + 1;
      const values = readValues(letter, raw.values);
      const miss = missingFields(letter, values);
      if (miss.length) {
        skipped.push({ row: index, missing: miss });
        continue;
      }
      valid.push({ index, values });
    }
    if (!valid.length) return json(400, { error: 'all_rows_invalid', skipped });

    if (!tryClaimBulkSlot(staff.id)) {
      return json(429, { error: activeByUser.has(staff.id) ? 'user_busy' : 'bulk_busy' });
    }

    const outputMode = resolveOutputMode(valid.length, body.outputMode);
    const jobId = randomUUID();
    const jobDir = path.join(BULK_ROOT, jobId);
    try {
      await mkdir(jobDir, { recursive: true });
      const meta = {
        jobId,
        userId: staff.id,
        letterId: letter.id,
        letterTitle: letter.title,
        status: 'queued',
        done: 0,
        total: valid.length,
        skipped,
        outputMode,
        createdAt: new Date().toISOString()
      };
      await writeFile(path.join(jobDir, 'job.json'), JSON.stringify(meta), 'utf8');
      activeByUser.set(staff.id, jobId);
      runBulkJob(jobDir, root, letter, valid, skipped, outputMode, layout).catch(() => {});
      return json(202, {
        jobId,
        status: 'queued',
        total: valid.length,
        skipped: skipped.length,
        outputMode
      });
    } catch {
      releaseBulk(staff.id);
      return json(500, { error: 'bulk_setup_failed' });
    }
  }

  const id = (st || dl) && (st ? st[1] : dl[1]);
  if (!id) return json(404, { error: 'not_found' });

  const jobDir = path.join(BULK_ROOT, id);
  let meta;
  try {
    meta = await readMeta(jobDir);
  } catch {
    return json(404, { error: 'not_found' });
  }
  if (meta.userId !== staff.id) return json(403, { error: 'forbidden' });

  if (st && method === 'GET') {
    return json(200, {
      jobId: meta.jobId,
      status: meta.status,
      done: meta.done || 0,
      total: meta.total || 0,
      outputMode: meta.outputMode,
      outputType: meta.outputType || null,
      skipped: meta.skipped || [],
      error: meta.error || null,
      ready: meta.status === 'done'
    });
  }

  if (dl && method === 'GET') {
    if (meta.status !== 'done' || !meta.outputFile) return json(409, { error: 'not_ready' });
    const file = path.join(jobDir, meta.outputFile);
    const stFile = await stat(file);
    const type = meta.outputType === 'pdf' ? 'application/pdf' : 'application/zip';
    const stream = createReadStream(file);
    return pipe(200, stream, type, {
      'Content-Length': String(stFile.size),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.outputFile)}`,
      'Cache-Control': 'no-store'
    });
  }

  return json(404, { error: 'not_found' });
}