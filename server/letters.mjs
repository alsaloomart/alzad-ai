/**
 * إصدار خطابات المكتبة من خادم المنصة. الملفات الأصلية لا تُعدَّل.
 * التحميل: docx من النص الأصلي بعد استبدال الحقول، وPDF عبر LibreOffice حتى يبقى التخطيط العربي.
 */
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DONOR, LETTERHEAD_DOC, canUseLetters, letterById, missingFields,   labelFills, publicCatalog, readValues, replacementPairs
} from './letters-catalog.mjs';

const FILL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'letters_fill.py');
const ID_RE = /^[a-z0-9-]{1,40}$/;

/* تحويل ليبر أوفيس يُسلسَل وحده. نص المعاينة لا ينتظره. */
let officeChain = Promise.resolve();
function queuedOffice(fn) {
  const run = officeChain.then(fn, fn);
  officeChain = run.then(() => {}, () => {});
  return run;
}

const FONT_FILES = {
  'AL-Mohanad.ttf': 'AL-Mohanad.ttf',
  'AL-Mohanad-Bold.ttf': 'AL-Mohanad Bold.ttf',
  'AL-Mohanad-ExtraBold.ttf': 'AL-Mohanad Extra Bold.ttf'
};
let letterheadJpeg = null;

export function readLetterAsset(root, name) {
  if (name === 'letterhead.jpg') {
    if (!letterheadJpeg) {
      const doc = path.join(root, LETTERHEAD_DOC);
      letterheadJpeg = execFileSync('unzip', ['-p', doc, 'word/media/image1.jpg']);
    }
    return { body: letterheadJpeg, type: 'image/jpeg' };
  }
  const file = FONT_FILES[name];
  if (!file) return null;
  return { body: readFileSync(path.join(root, 'letters', 'fonts', file)), type: 'font/ttf' };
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

function layoutOf(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const layout = {};
  if (typeof src.body === 'string') layout.body = src.body.slice(0, 20000);
  const sig = src.signature;
  if (sig && typeof sig === 'object') {
    const n = (v) => {
      const x = Number(v);
      if (!Number.isFinite(x)) return 0;
      return Math.max(-4000, Math.min(4000, Math.round(x)));
    };
    layout.signature = { dx: n(sig.dx), dy: n(sig.dy) };
  }
  if (src.lineSpacing != null && src.lineSpacing !== '') {
    const x = Number(src.lineSpacing);
    if (Number.isFinite(x)) layout.lineSpacing = Math.max(60, Math.min(200, Math.round(x)));
  }
  if (src.fontWeight != null && src.fontWeight !== '' && src.fontWeight !== 'original') {
    const x = Number(src.fontWeight);
    if (x === 400 || x === 700 || x === 800) layout.fontWeight = x;
  }
  if (src.firstLineIndent != null && src.firstLineIndent !== '') {
    const x = Number(src.firstLineIndent);
    if (Number.isFinite(x)) layout.firstLineIndent = Math.max(0, Math.min(1440, Math.round(x)));
  }
  return layout;
}

function missingWarning(letter, values) {
  const missing = missingFields(letter, values);
  if (!missing.length) return null;
  return {
    missing,
    message: `تنبيه: الحقول التالية فارغة وسيظهر الخطاب دونها: ${missing.join('، ')}`
  };
}

export async function invokeFill(payload) {
  return fill(payload);
}

export function runLetterQueued(fn) {
  return queuedOffice(fn);
}

export { layoutOf };

export async function renderLetter(root, letter, values, formats, layout) {
  const extra = layout && typeof layout === 'object' ? layout : {};
  const needsOffice = formats.some((f) => f === 'pdf' || f === 'png');
  const run = async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'zad-letter-'));
    try {
      const made = await fill({
        root,
        letterId: letter.id,
        source: path.posix.join('letters/library', letter.file),
        paragraphs: letter.paragraphs || null,
        replacements: replacementPairs(letter, values),
        labelFills: labelFills(letter, values),
        letterhead: letter.letterhead,
        donor: DONOR,
        letterheadDoc: LETTERHEAD_DOC,
        formats,
        body: Object.prototype.hasOwnProperty.call(extra, 'body') ? extra.body : null,
        signature: extra.signature || null,
        lineSpacing: extra.lineSpacing == null ? null : extra.lineSpacing,
        fontWeight: extra.fontWeight == null ? null : extra.fontWeight,
        firstLineIndent: extra.firstLineIndent == null ? null : extra.firstLineIndent,
        emitText: formats.includes('text'),
        outDir: dir
      });
      const docx = made.docx ? await readFile(made.docx) : null;
      const pdf = made.pdf ? await readFile(made.pdf) : null;
      const png = made.png ? await readFile(made.png) : null;
      return { docx, pdf, png, text: made.text || '' };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
  return needsOffice ? queuedOffice(run) : run();
}

function disposition(filename, fallback) {
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function handleLetters(p, method, ctx) {
  const { staff, json, send, readJson, root } = ctx;
  if (!staff) return json(401, { error: 'unauthorized' });
  if (!canUseLetters(staff)) return json(403, { error: 'forbidden' });
  if (p === '/api/letters' && method === 'GET') return json(200, publicCatalog());
  const m = /^\/api\/letters\/([a-z0-9-]{1,40})\/(docx|pdf|preview|text)$/.exec(p);
  if (!m || method !== 'POST') return json(404, { error: 'not_found' });
  if (!ID_RE.test(m[1])) return json(404, { error: 'not_found' });
  const letter = letterById(m[1]);
  if (!letter) return json(404, { error: 'not_found' });
  let body = {};
  try { body = await readJson(); } catch { return json(400, { error: 'bad_request' }); }
  const values = readValues(letter, body && body.values);
  const kind = m[2];
  const warn = (kind === 'docx' || kind === 'pdf') ? missingWarning(letter, values) : null;
  const layout = kind === 'text' ? {} : layoutOf(body);
  const formats = kind === 'docx' ? ['docx'] : kind === 'pdf' ? ['pdf'] : kind === 'text' ? ['text'] : ['png'];
  let made;
  try {
    made = await renderLetter(root, letter, values, formats, layout);
  } catch (e) {
    const detail = e && e.message ? String(e.message).trim() : '';
    return json(500, { error: 'render_failed', detail: detail || undefined });
  }
  const warnHdr = warn ? { 'X-Zad-Missing-Fields': encodeURIComponent(JSON.stringify(warn)) } : {};
  if (kind === 'text') return json(200, { text: made.text });
  const base = letter.title;
  if (kind === 'docx') {
    return send(200, made.docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', {
      'Content-Disposition': disposition(`${base}.docx`, 'letter.docx'),
      'Cache-Control': 'no-store',
      ...warnHdr
    });
  }
  if (kind === 'pdf') {
    return send(200, made.pdf, 'application/pdf', {
      'Content-Disposition': disposition(`${base}.pdf`, 'letter.pdf'),
      'Cache-Control': 'no-store',
      ...warnHdr
    });
  }
  return send(200, made.png, 'image/png', { 'Cache-Control': 'no-store' });
}
