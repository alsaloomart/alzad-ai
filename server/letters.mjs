/**
 * إصدار خطابات المكتبة من خادم المنصة. الملفات الأصلية لا تُعدَّل.
 * التحميل: docx من النص الأصلي بعد استبدال الحقول، وPDF عبر LibreOffice حتى يبقى التخطيط العربي.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DONOR, LETTERHEAD_DOC, canUseLetters, letterById, missingFields,   labelFills, publicCatalog, readValues, replacementPairs
} from './letters-catalog.mjs';

const FILL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'letters_fill.py');
const ID_RE = /^[a-z0-9-]{1,40}$/;

let chain = Promise.resolve();
function queued(fn) {
  const run = chain.then(fn, fn);
  chain = run.then(() => {}, () => {});
  return run;
}

function fill(payload) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [FILL], { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    child.stdout.on('data', (c) => out.push(c));
    child.stderr.on('data', (c) => err.push(c));
    child.on('error', reject);
    child.on('close', (code) => {
      const stderr = Buffer.concat(err).toString('utf8').trim();
      if (code !== 0) reject(new Error(stderr || 'fill_failed'));
      else {
        try { resolve(JSON.parse(Buffer.concat(out).toString('utf8'))); }
        catch { reject(new Error(stderr || 'fill_bad_output')); }
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

export async function renderLetter(root, letter, values, formats) {
  return queued(async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'zad-letter-'));
    try {
      const made = await fill({
        root,
        source: path.posix.join('letters/library', letter.file),
        paragraphs: letter.paragraphs || null,
        replacements: replacementPairs(letter, values),
        labelFills: labelFills(letter, values),
        letterhead: letter.letterhead,
        donor: DONOR,
        letterheadDoc: LETTERHEAD_DOC,
        formats,
        outDir: dir
      });
      const docx = made.docx ? await readFile(made.docx) : null;
      const pdf = made.pdf ? await readFile(made.pdf) : null;
      const png = made.png ? await readFile(made.png) : null;
      return { docx, pdf, png };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
}

function disposition(filename, fallback) {
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function handleLetters(p, method, ctx) {
  const { staff, json, send, readJson, root } = ctx;
  if (!staff) return json(401, { error: 'unauthorized' });
  if (!canUseLetters(staff)) return json(403, { error: 'forbidden' });
  if (p === '/api/letters' && method === 'GET') return json(200, publicCatalog());
  const m = /^\/api\/letters\/([a-z0-9-]{1,40})\/(docx|pdf|preview)$/.exec(p);
  if (!m || method !== 'POST') return json(404, { error: 'not_found' });
  if (!ID_RE.test(m[1])) return json(404, { error: 'not_found' });
  const letter = letterById(m[1]);
  if (!letter) return json(404, { error: 'not_found' });
  let body = {};
  try { body = await readJson(); } catch { return json(400, { error: 'bad_request' }); }
  const values = readValues(letter, body && body.values);
  const missing = missingFields(letter, values);
  if (missing.length) return json(400, { error: 'missing_fields', missing });
  const kind = m[2];
  const formats = kind === 'docx' ? ['docx'] : kind === 'pdf' ? ['pdf'] : ['png'];
  let made;
  try {
    made = await renderLetter(root, letter, values, formats);
  } catch {
    return json(500, { error: 'render_failed' });
  }
  const base = letter.title;
  if (kind === 'docx') {
    return send(200, made.docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', {
      'Content-Disposition': disposition(`${base}.docx`, 'letter.docx'),
      'Cache-Control': 'no-store'
    });
  }
  if (kind === 'pdf') {
    return send(200, made.pdf, 'application/pdf', {
      'Content-Disposition': disposition(`${base}.pdf`, 'letter.pdf'),
      'Cache-Control': 'no-store'
    });
  }
  return send(200, made.png, 'image/png', { 'Cache-Control': 'no-store' });
}
