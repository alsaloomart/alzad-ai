/** ART/161: صوتيات الهوية MP3 — الفحص والحد والظهور والصلاحية، والترحيل 009 الإضافي. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handleAudio, sniffMp3, MAX_AUDIO, AUDIO_DEFAULT_VISIBILITY } from '../server/audio.mjs';
import { VIS_TOOLS } from '../server/admin.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';

const frame = Buffer.from([0xff, 0xfb, 0x90, 0x64]);
const mp3 = Buffer.concat([frame, Buffer.alloc(400, 0x55)]);
const id3 = Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, 0, 0, 0, 20]), Buffer.alloc(20, 0x20), Buffer.alloc(3), frame, Buffer.alloc(100, 1)]);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('فحص MP3 بالرأس لا بالامتداد', () => {
  assert.equal(sniffMp3(mp3), 'audio/mpeg');
  assert.equal(sniffMp3(id3), 'audio/mpeg');
  assert.equal(sniffMp3(Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, 0, 0, 0, 20]), Buffer.alloc(20)])), null, 'وسم بلا صوت');
  assert.equal(sniffMp3(png), null);
  assert.equal(sniffMp3(Buffer.from('not really an mp3 file')), null);
  assert.equal(sniffMp3(Buffer.from([0xff, 0xfd, 0x90, 0x64])), null, 'Layer II ليس MP3');
  assert.equal(sniffMp3(Buffer.from([0xff, 0xfb, 0xf0, 0x64])), null, 'معدل بت غير صالح');
  assert.equal(MAX_AUDIO, 10 * 1024 * 1024);
});

function mem() {
  const audio = [], versions = [], audit = [];
  let seq = 0;
  return {
    audio, versions, audit,
    async listAudioRows() { return audio.map((a) => ({ ...a })); },
    async getAudioRow(id) { const a = audio.find((x) => x.id === id); return a ? { ...a } : null; },
    async getAudioFile(v) { const x = versions.find((y) => y.id === v); return x ? { mime: x.mime, content: x.content } : null; },
    async createAudio({ id, title, visibility, mime, byteSize, content, actor }) {
      const versionId = ++seq; versions.push({ id: versionId, audioId: id, mime, byteSize, content });
      audio.push({ id, title, visibility, versionId, archivedAt: null, byteSize }); audit.push({ action: 'audio.upload', actor }); return { ok: true, id, versionId };
    },
    async addAudioVersion({ audioId, mime, byteSize, content }) {
      const a = audio.find((x) => x.id === audioId && !x.archivedAt); if (!a) return { ok: false, error: 'not_found' };
      const versionId = ++seq; versions.push({ id: versionId, audioId, mime, byteSize, content }); a.versionId = versionId; a.byteSize = byteSize; return { ok: true, id: audioId, versionId };
    },
    async updateAudio({ id, title, visibility }) { const a = audio.find((x) => x.id === id && !x.archivedAt); if (!a) return { ok: false, error: 'not_found' }; Object.assign(a, { title, visibility }); return { ok: true, id }; },
    async archiveAudio(id) { const a = audio.find((x) => x.id === id && !x.archivedAt); if (!a) return { ok: false, error: 'not_found' }; a.archivedAt = 1; return { ok: true, archived: true }; }
  };
}

async function call(store, p, method, extra = {}) {
  let out;
  await handleAudio(p, method, {
    store, staff: extra.staff || null, sameOrigin: extra.sameOrigin !== false, contentType: extra.type ?? 'audio/mpeg',
    query: extra.query || new URLSearchParams(), header: (n) => (extra.headers || {})[n] || '',
    readRaw: async (max) => { if (extra.raw && extra.raw.length > max) throw new Error('body_too_large'); return extra.raw; },
    readJson: async () => extra.json || {},
    json: (status, obj) => { out = { status, obj }; },
    send: (status, body, type, headers) => { out = { status, body, type, headers }; }
  });
  return out;
}
const media = { id: '11111111-2222-4333-8444-555555555555', email: 'media@example.invalid', role: 'media', isActive: true, departments: ['sec-hr'] };
const mediaDept = { role: 'staff', isActive: true, departments: ['sec-media'] };
const hr = { role: 'staff', isActive: true, departments: ['sec-hr'] };

test('الرفع لمن يملك التعديل فقط، والنوع والحد يُفحصان', async () => {
  const s = mem();
  const q = new URLSearchParams({ title: 'نغمة الزاد' });
  assert.equal((await call(s, '/api/audio', 'GET')).status, 401);
  assert.equal((await call(s, '/api/audio', 'POST', { staff: hr, raw: mp3, query: q })).status, 403);
  assert.equal((await call(s, '/api/audio', 'POST', { staff: media, raw: mp3, query: q, sameOrigin: false })).status, 403);
  assert.equal((await call(s, '/api/audio', 'POST', { staff: media, raw: png, query: q })).obj.error, 'bad_type');
  assert.equal((await call(s, '/api/audio', 'POST', { staff: media, raw: mp3, query: q, type: 'image/png' })).status, 400);
  const big = Buffer.concat([frame, Buffer.alloc(MAX_AUDIO - 3)]);
  const tooBig = await call(s, '/api/audio', 'POST', { staff: media, raw: big, query: q });
  assert.equal(tooBig.status, 413);
  const edge = Buffer.concat([frame, Buffer.alloc(MAX_AUDIO - 4)]);
  assert.equal((await call(s, '/api/audio', 'POST', { staff: media, raw: edge, query: new URLSearchParams({ title: 'على الحد' }) })).status, 200, '10MB بالضبط مقبول');
  assert.equal(s.audio.length, 1);
  const up = await call(s, '/api/audio', 'POST', { staff: media, raw: mp3, query: q });
  assert.equal(up.status, 200);
  assert.deepEqual(s.audio.find((a) => a.id === up.obj.id).visibility, AUDIO_DEFAULT_VISIBILITY);
  assert.deepEqual(AUDIO_DEFAULT_VISIBILITY, ['sec-media']);
});

test('ظهور الصوتيات حسب القسم: الإعلام افتراضيًا، ويُغيَّر من نافذة القلم', async () => {
  const s = mem();
  const up = await call(s, '/api/audio', 'POST', { staff: media, raw: mp3, query: new URLSearchParams({ title: 'فاصل' }) });
  const id = up.obj.id;
  const list = async (staff) => (await call(s, '/api/audio', 'GET', { staff })).obj.audio.map((a) => a.id);
  assert.deepEqual(await list(mediaDept), [id]);
  assert.deepEqual(await list(hr), []);
  assert.equal((await call(s, `/api/audio/${id}/file`, 'GET', { staff: hr })).status, 404);
  const file = await call(s, `/api/audio/${id}/file`, 'GET', { staff: mediaDept });
  assert.equal(file.status, 200);
  assert.equal(file.type, 'audio/mpeg');
  assert.equal(file.body.length, mp3.length);
  assert.match(file.headers['Content-Disposition'], /^inline/);
  const dl = await call(s, `/api/audio/${id}/file`, 'GET', { staff: mediaDept, query: new URLSearchParams({ download: '1' }) });
  assert.match(dl.headers['Content-Disposition'], /^attachment/);
  const part = await call(s, `/api/audio/${id}/file`, 'GET', { staff: mediaDept, headers: { range: 'bytes=0-9' } });
  assert.equal(part.status, 206); assert.equal(part.body.length, 10);
  assert.equal((await call(s, `/api/audio/${id}`, 'POST', { staff: hr, json: { visibility: '*' } })).status, 403);
  assert.equal((await call(s, `/api/audio/${id}`, 'POST', { staff: media, json: { visibility: ['nope'] } })).status, 400);
  assert.equal((await call(s, `/api/audio/${id}`, 'POST', { staff: media, json: { visibility: '*' } })).status, 200);
  assert.deepEqual(await list(hr), [id]);
  assert.equal((await call(s, `/api/audio/${id}/file`, 'POST', { staff: media, raw: id3 })).status, 200);
  assert.equal(s.versions.filter((v) => v.audioId === id).length, 2, 'الإصدار يُضاف');
  assert.equal((await call(s, `/api/audio/${id}/archive`, 'POST', { staff: media })).status, 200);
  assert.deepEqual(await list(mediaDept), []);
  assert.ok(s.versions.some((v) => v.audioId === id && v.content), 'الأرشفة لا تحذف البايتات');
  assert.equal((await call(s, '/api/audio/../x', 'GET', { staff: media })).status, 404);
});

test('الواجهة: أداة الصوتيات في أدوات الهوية والإعلام، وظهورها الافتراضي قسم الإعلام', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /\['#audio','صوتيات الزاد'\],?\n/);
  assert.match(html, /mediaTools: \['endcard','qr','audio'(,'wa-dp')?(,'monthly')?\]/);
  assert.match(html, /\['audio', 'صوتيات الزاد'\]\]\]/);
  assert.match(html, /<a href="#audio" data-v="audio" class="mtool">/);
  assert.match(html, /id="v-audio"/);
  assert.match(html, /accept="audio\/mpeg,\.mp3"/);
  assert.match(html, /'logo','social','cert'/, 'الشعار يبقى ضمن الأقسام المشتركة');
  assert.ok(VIS_TOOLS.includes('audio'));
  const start = html.indexOf('const audCardsHtml=');
  const end = html.indexOf('window.ZadAudio = (() => {');
  const esc = html.slice(html.indexOf('const tplEsc='), html.indexOf('const tplPenHtml='));
  const fns = new Function(esc + html.slice(start, end) + '; return { audCardsHtml, audFileOk };')();
  const rows = [{ id: 'au-0123456789abcdef', title: 'نغمة', byteSize: 2 * 1048576 }];
  assert.doesNotMatch(fns.audCardsHtml(rows, false), /aud-pen/);
  assert.equal((fns.audCardsHtml(rows, true).match(/class="aud-pen"/g) || []).length, 1);
  assert.match(fns.audCardsHtml(rows, false), /<audio controls preload="none" src="\/api\/audio\/au-0123456789abcdef\/file">/);
  assert.match(fns.audCardsHtml(rows, false), /download>تحميل/);
  assert.equal(fns.audFileOk({ name: 'a.wav', type: 'audio/wav', size: 10 }, MAX_AUDIO), 'الملف يجب أن يكون MP3');
  assert.equal(fns.audFileOk({ name: 'a.mp3', type: 'audio/mpeg', size: MAX_AUDIO + 1 }, MAX_AUDIO), 'الحد 10MB');
  assert.equal(fns.audFileOk({ name: 'a.mp3', type: 'audio/mpeg', size: MAX_AUDIO }, MAX_AUDIO), '');
});

test('الترحيل 009 إضافي فقط', () => {
  const sql = readFileSync(new URL('../db/migrations/009_audio.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bALTER\s+TABLE\b|\bUPDATE\s+art_/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS art_audio \(/);
  assert.match(sql, /byte_size <= 10485760/);
});

const DB = process.env.TEST_DATABASE_URL;
const skip = !DB && 'TEST_DATABASE_URL غير مضبوط';
const migDir = new URL('../db/migrations/', import.meta.url);

test('الترحيل 009 على قاعدة فارغة وعلى قاعدة عند 008', { skip }, async () => {
  const pool = createPool({ databaseUrl: DB });
  const store = createStore(pool);
  try {
    await pool.query('DROP SCHEMA public CASCADE'); await pool.query('CREATE SCHEMA public');
    await migrate(pool);
    const names = (await pool.query('SELECT version FROM art_schema_migrations ORDER BY version')).rows.map((r) => r.version);
    assert.deepEqual(names, readdirSync(migDir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort());
    assert.ok(names.includes('009_audio.sql'));
    await migrate(pool);

    /* قاعدة عند 008 ببيانات قائمة، ثم الترحيل يطبّق 009 وحده ولا يمسّ ما سبق */
    await pool.query('DROP SCHEMA public CASCADE'); await pool.query('CREATE SCHEMA public');
    await pool.query('CREATE TABLE art_schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of readdirSync(migDir).filter((x) => /^00[1-8]_.+\.sql$/.test(x)).sort()) {
      await pool.query(readFileSync(new URL(f, migDir), 'utf8'));
      await pool.query('INSERT INTO art_schema_migrations (version) VALUES ($1)', [f]);
    }
    const a = await store.createStaff({ email: 'a@example.invalid', name: 'أ', role: 'admin', departments: '*' }, null);
    /* بصمة كل نسخة قائمة قبل الترحيل. الترحيلات اللاحقة (مثل 012 و013) قد تضيف قوالب مدمجة جديدة،
       فالمقياس الصحيح أن كل ما سبق بقي كما هو، لا أن العدد لم يتغيّر. */
    const snap = async () => (await pool.query('SELECT id::text AS id, md5(row(v.*)::text) AS h FROM art_template_versions v ORDER BY id')).rows;
    const before = await snap();
    assert.equal((await pool.query("SELECT to_regclass('art_audio') AS t")).rows[0].t, null);
    await migrate(pool);
    const after = (await pool.query('SELECT version FROM art_schema_migrations ORDER BY version')).rows.map((r) => r.version);
    assert.ok(after.includes('009_audio.sql'));
    const afterRows = new Map((await snap()).map((r) => [r.id, r.h]));
    assert.ok(before.length > 0);
    for (const r of before) assert.equal(afterRows.get(r.id), r.h, 'نسخة قالب قائمة تغيّرت أو حُذفت: ' + r.id);
    assert.ok(await store.findStaff(a.id));

    const actor = { id: a.id, email: 'a@example.invalid' };
    const up = await store.createAudio({ id: 'au-0123456789abcdef', title: 'نغمة', visibility: ['sec-media'], mime: 'audio/mpeg', byteSize: mp3.length, content: mp3, actor });
    assert.equal(up.ok, true);
    assert.equal((await store.getAudioFile(up.versionId)).content.length, mp3.length);
    const v2 = await store.addAudioVersion({ audioId: up.id, mime: 'audio/mpeg', byteSize: id3.length, content: id3, actor });
    assert.equal((await store.getAudioRow(up.id)).versionId, v2.versionId);
    assert.equal((await store.updateAudio({ id: up.id, title: 'نغمة ٢', visibility: '*', actor })).ok, true);
    assert.equal((await store.getAudioRow(up.id)).visibility, '*');
    assert.equal((await store.archiveAudio(up.id, actor)).archived, true);
    assert.equal((await store.addAudioVersion({ audioId: up.id, mime: 'audio/mpeg', byteSize: 4, content: frame, actor })).ok, false);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM art_audio_versions WHERE audio_id = $1', [up.id])).rows[0].n, 2);
    const acts = (await pool.query("SELECT action FROM art_audit_events WHERE target = $1 ORDER BY id", [up.id])).rows.map((r) => r.action);
    assert.deepEqual(acts, ['audio.upload', 'audio.version', 'audio.update', 'audio.archive']);
    await assert.rejects(pool.query("INSERT INTO art_audio_versions (audio_id, mime, byte_size, content) VALUES ($1, 'audio/mpeg', 10485761, '\\x00')", [up.id]));
    await assert.rejects(pool.query("INSERT INTO art_audio_versions (audio_id, mime, byte_size, content) VALUES ($1, 'audio/wav', 4, '\\x00')", [up.id]));
  } finally { await pool.end(); }
});
