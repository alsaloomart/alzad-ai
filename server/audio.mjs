/**
 * صوتيات الهوية (ART/161). MP3 فقط حتى 10MB، والفحص بالرأس لا بالامتداد.
 * الخدمة للموظف المسجَّل فقط وحسب ظهور كل ملف ('*' أو أقسام؛ الافتراضي قسم الإعلام).
 * الرفع والتعديل لمن يملك منحة الإعلام أو مدير المنصة. الإصدارات تُضاف، والأرشفة لا تحذف البايتات.
 */
import { randomBytes } from 'node:crypto';
import { contentScopes, staffSeesAll } from './departments.mjs';
import { hasMediaGrant } from './authz.mjs';
import { cleanTitle, cleanTemplateVisibility } from './templates.mjs';

export const MAX_AUDIO = 10 * 1024 * 1024;
export const AUDIO_DEFAULT_VISIBILITY = ['sec-media'];
const DECLARED_OK = new Set(['', 'audio/mpeg', 'audio/mp3', 'audio/mpeg3', 'application/octet-stream']);

/** إطار MPEG صوتي (Layer III) عند الموضع i. */
function mpegFrameAt(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return false;
  const version = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3;
  const bitrate = b[i + 2] >> 4, rate = (b[i + 2] >> 2) & 3;
  return version !== 1 && layer === 1 && bitrate !== 0 && bitrate !== 15 && rate !== 3;
}

/** يعيد 'audio/mpeg' إن كان الملف MP3 فعلًا (وسم ID3v2 يتبعه إطار، أو إطار مباشر)، وإلا null. O(1)~O(padding). */
export function sniffMp3(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  let off = 0;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    if (buf.length < 10 || buf[3] === 0xff || buf[4] === 0xff) return null;
    if ((buf[6] | buf[7] | buf[8] | buf[9]) & 0x80) return null;
    const size = (buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9];
    off = 10 + size + ((buf[5] & 0x10) ? 10 : 0);
    const stop = Math.min(buf.length, off + 65536);
    while (off < stop && buf[off] === 0) off += 1;
  }
  return mpegFrameAt(buf, off) ? 'audio/mpeg' : null;
}

export function audioVisible(row, staff) {
  if (!row || row.archivedAt || !staff) return false;
  if (hasMediaGrant(staff)) return true;
  const v = row.visibility;
  if (v === '*') return true;
  if (!Array.isArray(v)) return false;
  if (staffSeesAll(staff)) return true;
  const scopes = contentScopes(staff.departments);
  if (scopes === '*') return true;
  return v.some((id) => scopes.has(id));
}

const publicRow = (r) => ({ id: r.id, title: r.title, visibility: r.visibility, byteSize: r.byteSize || null, versionId: r.versionId, updatedAt: r.updatedAt || null });

async function readMp3(deps, json) {
  let buf;
  try { buf = await deps.readRaw(MAX_AUDIO); } catch { json(413, { error: 'too_large' }); return null; }
  if (!buf || !buf.length) { json(400, { error: 'empty' }); return null; }
  if (buf.length > MAX_AUDIO) { json(413, { error: 'too_large' }); return null; }
  const declared = String(deps.contentType || '').split(';')[0].trim().toLowerCase();
  if (!DECLARED_OK.has(declared) || !sniffMp3(buf)) { json(400, { error: 'bad_type' }); return null; }
  return buf;
}

function parseVisibility(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  let v = raw;
  if (typeof raw === 'string' && raw !== '*') { try { v = JSON.parse(raw); } catch { return null; } }
  return cleanTemplateVisibility(v);
}

export async function handleAudio(p, method, deps) {
  const { store, staff, json, send } = deps;
  if (p !== '/api/audio' && !p.startsWith('/api/audio/')) return false;
  if (!store || typeof store.listAudioRows !== 'function') { json(503, { error: 'unavailable' }); return true; }
  if (!staff) { json(401, { error: 'unauthenticated' }); return true; }
  const canEdit = hasMediaGrant(staff);
  const actor = staff.id ? { id: staff.id, email: staff.email } : null;

  if (method === 'GET' && p === '/api/audio') {
    const rows = await store.listAudioRows();
    json(200, { audio: rows.filter((r) => audioVisible(r, staff)).map(publicRow), canEdit, maxBytes: MAX_AUDIO });
    return true;
  }

  const m = /^\/api\/audio\/(au-[0-9a-f]{16})(\/file|\/archive)?$/.exec(p);
  if (p !== '/api/audio' && !m) { json(404, { error: 'not_found' }); return true; }

  if (m && method === 'GET' && (m[2] === '/file' || !m[2])) {
    const row = await store.getAudioRow(m[1]);
    if (!row || !audioVisible(row, staff)) { json(404, { error: 'not_found' }); return true; }
    if (!m[2]) { json(200, publicRow(row)); return true; }
    const bin = await store.getAudioFile(row.versionId);
    if (!bin) { json(404, { error: 'not_found' }); return true; }
    const name = encodeURIComponent(row.title) + '.mp3';
    const disp = (deps.query && deps.query.get('download')) ? 'attachment' : 'inline';
    const headers = { 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Disposition': `${disp}; filename="audio.mp3"; filename*=UTF-8''${name}`, 'X-Content-Type-Options': 'nosniff' };
    const total = bin.content.length;
    const range = /^bytes=(\d*)-(\d*)$/.exec(String((deps.header && deps.header('range')) || ''));
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
      if (start > end || start >= total) { send(416, '', null, { 'Content-Range': `bytes */${total}` }); return true; }
      send(206, bin.content.subarray(start, end + 1), 'audio/mpeg', { ...headers, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': end - start + 1 });
      return true;
    }
    send(200, bin.content, 'audio/mpeg', { ...headers, 'Content-Length': total });
    return true;
  }

  if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
  if (!canEdit) { json(403, { error: 'forbidden' }); return true; }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }

  if (p === '/api/audio') {
    const q = deps.query;
    const title = cleanTitle((q && q.get('title')) || deps.header('x-zad-title'));
    const visibility = parseVisibility((q && q.get('visibility')) || deps.header('x-zad-visibility'), AUDIO_DEFAULT_VISIBILITY);
    if (!title) { json(400, { error: 'bad_title' }); return true; }
    if (!visibility) { json(400, { error: 'bad_visibility' }); return true; }
    const buf = await readMp3(deps, json);
    if (!buf) return true;
    const id = 'au-' + randomBytes(8).toString('hex');
    const r = await store.createAudio({ id, title, visibility, mime: 'audio/mpeg', byteSize: buf.length, content: buf, actor });
    json(r.ok ? 200 : 409, r);
    return true;
  }

  const row = await store.getAudioRow(m[1]);
  if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }

  if (m[2] === '/file') {
    const buf = await readMp3(deps, json);
    if (!buf) return true;
    const r = await store.addAudioVersion({ audioId: row.id, mime: 'audio/mpeg', byteSize: buf.length, content: buf, actor });
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }
  if (m[2] === '/archive') {
    const r = await store.archiveAudio(row.id, actor);
    json(r.ok ? 200 : 404, r);
    return true;
  }
  let body;
  try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
  const title = body.title === undefined ? row.title : cleanTitle(body.title);
  const visibility = body.visibility === undefined ? row.visibility : parseVisibility(body.visibility, null);
  if (!title || !visibility) { json(400, { error: !title ? 'bad_title' : 'bad_visibility' }); return true; }
  const r = await store.updateAudio({ id: row.id, title, visibility, actor });
  json(r.ok ? 200 : 404, r);
  return true;
}
