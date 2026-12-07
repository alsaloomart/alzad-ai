/** فجوات الخطة: محرك العرض، الحقول، المسودة، نسخة الصورة، حد المقاس، التدقيق، قفل آخر مدير. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { handleTemplates, renderModel, cleanFields } from '../server/templates.mjs';
import { imageSize, prepareImage, MAX_EDGE } from '../server/images.mjs';
import { handleAdmin } from '../server/admin.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const media = { id: '11111111-2222-4333-8444-555555555555', email: 'media@example.invalid', role: 'media', isActive: true, departments: ['sec-hr'] };

function pngDim(w, h) {
  const b = Buffer.alloc(24);
  b[0] = 0x89; b[1] = 0x50; b[2] = 0x4e; b[3] = 0x47; b[4] = 0x0d; b[5] = 0x0a; b[6] = 0x1a; b[7] = 0x0a;
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 4, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

function withText(src, secret) {
  const data = Buffer.concat([Buffer.from('Comment\0'), Buffer.from(secret)]);
  const body = Buffer.concat([Buffer.from('tEXt'), data]);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
  const chunk = Buffer.concat([len, body, crc]);
  return Buffer.concat([src.subarray(0, src.length - 12), chunk, src.subarray(src.length - 12)]);
}

function mem() {
  const templates = [];
  const versions = [];
  let seq = 1;
  return {
    templates, versions,
    async listTemplateRows() { return templates.map((t) => ({ ...t })); },
    async ensureBuiltinTemplates() {},
    async getTemplateRow(id) { const t = templates.find((x) => x.id === id); return t ? { ...t } : null; },
    async listTemplateVersions(id) { return versions.filter((v) => v.templateId === id).map((v) => ({ id: v.id, title: v.title })); },
    async getTemplateFile(versionId) {
      const v = versions.find((x) => x.id === versionId && x.content);
      return v ? { mime: v.mime, content: v.content } : null;
    },
    async addTemplateVersion({ templateId, title, visibility, mime = null, byteSize = null, content = null, fields, width = null, height = null }) {
      const t = templates.find((x) => x.id === templateId && !x.archivedAt);
      if (!t) return { ok: false, error: 'not_found' };
      const prev = [...versions].reverse().find((v) => v.templateId === templateId);
      const nextContent = content == null ? prev.content : content;
      const id = ++seq;
      versions.push({ id, templateId, title, visibility, content: nextContent, mime: content == null ? prev.mime : mime, byteSize, fields: fields === undefined ? prev.fields : fields, width, height });
      Object.assign(t, { title, visibility, versionId: id, hasFile: !!nextContent, fields: fields === undefined ? t.fields : fields, width: content == null ? t.width : width, height: content == null ? t.height : height });
      return { ok: true, id: templateId, versionId: id };
    },
    async createUploadTemplate({ id, title, visibility, mime, content, fields = [], width = null, height = null }) {
      const versionId = ++seq;
      templates.push({ id, kind: 'upload', title, visibility, versionId, archivedAt: null, hasFile: true, status: 'draft', fields, width, height });
      versions.push({ id: versionId, templateId: id, title, visibility, mime, content, fields, width, height });
      return { ok: true, id, versionId };
    },
    async setTemplateStatus(id, status) {
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      if (!t) return { ok: false, error: 'not_found' };
      t.status = status;
      return { ok: true, status };
    }
  };
}

async function call(store, p, method, extra = {}) {
  let out;
  await handleTemplates(p, method, {
    store, staff: extra.staff || null, sameOrigin: extra.sameOrigin !== false,
    contentType: extra.type || '',
    query: extra.query || new URLSearchParams(),
    header: () => '',
    readRaw: async () => extra.raw,
    readJson: async () => extra.json || {},
    json: (status, obj) => { out = { status, obj }; },
    send: (status, body, type) => { out = { status, body, type }; }
  });
  return out;
}

test('مقاس الصورة يُرفض فوق الحد وتُزال البيانات الوصفية عند إعادة الترميز', async () => {
  const big = pngDim(MAX_EDGE + 1, 8);
  assert.equal(imageSize(big).width, MAX_EDGE + 1);
  assert.equal((await prepareImage(big)).error, 'too_big');
  const tagged = withText(png, 'SECRET-META');
  assert.ok(tagged.includes(Buffer.from('SECRET-META')));
  const out = await prepareImage(tagged);
  assert.equal(out.mime, 'image/png');
  assert.equal(out.width, 1);
  assert.equal(out.height, 1);
  assert.ok(!out.content.includes(Buffer.from('SECRET-META')));
});

test('الحقول والمسودة ونسخة الصورة ومحرك العرض', async () => {
  const store = mem();
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: png, type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '["sec-hr"]' }) });
  assert.equal(up.status, 200);
  const id = up.obj.id;
  const anon = await call(store, '/api/templates', 'GET');
  assert.ok(!anon.obj.templates.some((t) => t.id === id));
  const fields = await call(store, `/api/templates/${id}`, 'POST', {
    staff: media, json: { fields: [{ label: 'اسم', x: 12, y: 20, size: 16 }], visibility: ['sec-hr', 'sec-pr'] }
  });
  assert.equal(fields.status, 200);
  const one = await call(store, `/api/templates/${id}`, 'GET', { staff: media });
  assert.equal(one.obj.fields[0].label, 'اسم');
  assert.deepEqual(one.obj.visibility, ['sec-hr', 'sec-pr']);
  assert.equal(one.obj.render.engine, 'image');
  assert.equal(one.obj.render.src, `/api/templates/${id}/file`);
  const next = await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: png, type: 'image/png' });
  assert.equal(next.status, 200);
  assert.notEqual(next.obj.versionId, up.obj.versionId);
  assert.ok(store.versions.filter((v) => v.templateId === id && v.content).length >= 2);
  assert.equal((await call(store, '/api/templates/cert/file', 'POST', { staff: media, raw: png, type: 'image/png' })).status, 409);
  const huge = await call(store, '/api/templates', 'POST', { staff: media, raw: pngDim(5000, 10), type: 'image/png', query: new URLSearchParams({ title: 'كبير', visibility: '*' }) });
  assert.equal(huge.obj.error, 'too_big');
  assert.equal(cleanFields([{ label: '', x: 1, y: 1 }]), null);
  assert.equal(renderModel({ id: 'cert', kind: 'builtin', hasFile: false }).engine, 'builtin');
});

test('قائمة القوالب من السجل وفيها أقلام وتأكيد الظهور', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="registryMenu"/);
  assert.match(html, /id="tplVisBoxes"/);
  assert.match(html, /id="tplNewFile"/);
  assert.doesNotMatch(html, /id="tplFields"/);
  assert.match(html, /id="uploadTplFields"/);
  assert.match(html, /tpl-pen/);
  assert.match(html, /هل أنت متأكد من نشر هذا القالب؟/);
  assert.match(html, /هل أنت متأكد من حفظ ظهور هذا القالب؟/);
  assert.match(html, /manageTemplates/);
  assert.match(html, /id="qrFile"/);
  assert.match(html, /id="wbFile"/);
  assert.doesNotMatch(html, /id="tplPencil"/);
  assert.doesNotMatch(html, /id="tplVis"[\s\S]{0,80}<select/);
});

test('سجل التدقيق للمدير فقط ويرفض غير المدير', async () => {
  const events = [{ action: 'request.reject', target: 'r1', actorEmail: 'boss@example.invalid' }];
  const store = { async listAudit() { return events; }, async listStaff() { return []; }, async listRequests() { return []; } };
  const admin = { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', email: 'boss@example.invalid', role: 'admin', isActive: true, departments: '*' };
  let out;
  await handleAdmin('/api/admin/audit', 'GET', { store, staff: admin, query: new URLSearchParams(), json: (status, obj) => { out = { status, obj }; }, send() {}, readJson: async () => ({}) });
  assert.equal(out.status, 200);
  assert.equal(out.obj.events[0].action, 'request.reject');
  await handleAdmin('/api/admin/audit', 'GET', { store, staff: { ...admin, role: 'staff' }, query: new URLSearchParams(), json: (status, obj) => { out = { status, obj }; }, send() {}, readJson: async () => ({}) });
  assert.equal(out.status, 403);
});

test('قفل صفوف المدراء ورفض الطلب يُسجَّل', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  const store = createStore(pool);
  try {
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await migrate(pool);
    const sql = readFileSync(new URL('../db/migrations/008_template_publish.sql', import.meta.url), 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    const a = await store.createStaff({ email: 'a@example.invalid', name: 'أ', role: 'admin', departments: '*' }, null);
    const b = await store.createStaff({ email: 'b@example.invalid', name: 'ب', role: 'admin', departments: '*' }, { id: a.id, email: 'a@example.invalid' });
    const [r1, r2] = await Promise.all([
      store.updateStaff(a.id, { email: 'a@example.invalid', name: 'أ', role: 'staff', departments: ['sec-hr'], isActive: true }, { id: a.id, email: 'a@example.invalid' }),
      store.updateStaff(b.id, { email: 'b@example.invalid', name: 'ب', role: 'staff', departments: ['sec-hr'], isActive: true }, { id: b.id, email: 'b@example.invalid' })
    ]);
    const results = [r1, r2];
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(results.filter((r) => r.error === 'last_admin').length, 1);
    const left = (await store.listStaff()).filter((s) => s.role === 'admin' && s.isActive);
    assert.equal(left.length, 1);
    await store.insertRequest({ issuer: 'https://login.example/tenant', subject: 'oid-1', email: 'new@example.invalid', name: 'جديد', scopeId: 'sec-hr' });
    const req = (await store.listRequests())[0];
    assert.equal((await store.rejectRequest(req.id, { id: left[0].id, email: left[0].email })).ok, true);
    const events = await store.listAudit(20);
    assert.ok(events.some((e) => e.action === 'request.reject' && e.target === req.id));
  } finally { await pool.end(); }
});
