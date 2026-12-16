/** مسارات القوالب بذاكرة، ومسار القاعدة عند TEST_DATABASE_URL. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleTemplates, BUILTINS } from '../server/templates.mjs';
import { createPool, createStore, migrate } from '../server/db.mjs';

function mem() {
  const templates = BUILTINS.map((t, i) => ({
    id: t.id, kind: 'builtin', title: t.title, visibility: t.visibility,
    versionId: i + 1, archivedAt: null, hasFile: false, status: 'published', fields: [], width: null, height: null
  }));
  const versions = templates.map((t) => ({ id: t.versionId, templateId: t.id, title: t.title, visibility: t.visibility, content: null, mime: null, byteSize: null, fields: [], width: null, height: null }));
  let seq = 100;
  const audit = [];
  const store = {
    audit, templates, versions,
    async listTemplateRows() { return templates.map((t) => ({ ...t })); },
    async ensureBuiltinTemplates() {},
    async getTemplateRow(id) { const t = templates.find((x) => x.id === id); return t ? { ...t } : null; },
    vHash(v) { return v.content ? createHash('md5').update(v.content).digest('hex') : ''; },
    versListed(id, archived) {
      const seen = new Set();
      const rows = [];
      for (const v of [...versions].reverse().filter((x) => x.templateId === id && !!x.archived === !!archived)) {
        const h = store.vHash(v);
        if (seen.has(h)) continue;
        seen.add(h);
        const t = store.templates.find((x) => x.id === id);
        const cur = t && v.id === t.versionId;
        rows.push({ id: v.id, title: v.title, visibility: v.visibility, byteSize: v.byteSize, hasFile: !!v.content, current: !!cur, createdAt: null });
      }
      return rows;
    },
    async listTemplateVersions(id) {
      return { versions: this.versListed(id, false), archivedVersions: this.versListed(id, true) };
    },
    async getTemplateFile(versionId) {
      const v = versions.find((x) => x.id === versionId && x.content);
      return v ? { mime: v.mime, content: v.content } : null;
    },
    async addTemplateVersion({ templateId, title, visibility, mime = null, byteSize = null, content = null, fields, width = null, height = null, actor }) {
      const t = templates.find((x) => x.id === templateId);
      if (!t || t.archivedAt) return { ok: false, error: 'not_found' };
      const prev = [...versions].reverse().find((v) => v.templateId === templateId);
      const nextContent = content == null ? (prev && prev.content) : content;
      const nextFields = fields === undefined ? ((prev && prev.fields) || []) : fields;
      const id = ++seq;
      versions.push({
        id, templateId, title, visibility,
        mime: content == null ? (prev && prev.mime) : mime,
        byteSize: content == null ? (prev && prev.byteSize) : byteSize,
        content: nextContent, fields: nextFields,
        width: content == null ? (prev && prev.width) : width,
        height: content == null ? (prev && prev.height) : height
      });
      Object.assign(t, { title, visibility, versionId: id, hasFile: !!nextContent, fields: nextFields, width: content == null ? t.width : width, height: content == null ? t.height : height });
      audit.push({ action: 'template.version', target: templateId, actor });
      return { ok: true, id: templateId, versionId: id };
    },
    async createUploadTemplate({ id, title, visibility, mime, byteSize, content, fields = [], width = null, height = null, actor }) {
      const versionId = ++seq;
      templates.push({ id, kind: 'upload', title, visibility, versionId, archivedAt: null, hasFile: true, status: 'draft', fields, width, height });
      versions.push({ id: versionId, templateId: id, title, visibility, mime, byteSize, content, fields, width, height });
      audit.push({ action: 'template.upload', target: id, actor });
      return { ok: true, id, versionId };
    },
    async setTemplateStatus(id, status, actor) {
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      if (!t) return { ok: false, error: 'not_found' };
      t.status = status;
      audit.push({ action: status === 'published' ? 'template.publish' : 'template.draft', target: id, actor });
      return { ok: true, status };
    },
    async rollbackTemplate(id, versionId, actor) {
      const src = versions.find((v) => v.id === versionId && v.templateId === id);
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      if (!src || !t) return { ok: false, error: 'not_found' };
      return store.addTemplateVersion({ templateId: id, title: src.title, visibility: src.visibility, mime: src.mime, byteSize: src.byteSize, content: src.content, actor });
    },
    async getTemplateVersionFile(templateId, versionId) {
      const v = versions.find((x) => x.id === versionId && x.templateId === templateId && x.content);
      return v ? { mime: v.mime, content: v.content } : null;
    },
    async activateTemplateVersion(id, versionId, actor) {
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      const v = versions.find((x) => x.id === versionId && x.templateId === id);
      if (!t || !v) return { ok: false, error: 'not_found' };
      const h = store.vHash(v);
      if (v.archived || (h && versions.some((x) => x.templateId === id && store.vHash(x) === h && x.archived))) {
        return { ok: false, error: 'archived' };
      }
      Object.assign(t, { versionId, hasFile: !!v.content, fields: v.fields || [], width: v.width, height: v.height });
      audit.push({ action: 'template.activate', target: id, actor });
      return { ok: true, id, versionId };
    },
    async archiveTemplateVersions(id, versionIds, actor) {
      if (versionIds.length > 50) return { ok: false, error: 'too_many' };
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      if (!t) return { ok: false, error: 'not_found' };
      const curV = versions.find((x) => x.id === t.versionId);
      const curH = store.vHash(curV);
      const skipped = [];
      const hashes = new Set();
      for (const vid of versionIds) {
        const v = versions.find((x) => x.id === Number(vid));
        if (!v || v.templateId !== id) { skipped.push({ id: vid, reason: 'not_found' }); continue; }
        if (!v.content) { skipped.push({ id: vid, reason: 'no_file' }); continue; }
        const h = store.vHash(v);
        if (h && h === curH) { skipped.push({ id: vid, reason: 'current' }); continue; }
        if (v.archived) { skipped.push({ id: vid, reason: 'archived' }); continue; }
        hashes.add(h);
      }
      if (!hashes.size) return { ok: true, archived: 0, skipped };
      versions.forEach((v) => { if (v.templateId === id && v.content && hashes.has(store.vHash(v))) v.archived = true; });
      audit.push({ action: 'template.versions_archive', target: id, actor });
      return { ok: true, archived: hashes.size, skipped };
    },
    async restoreTemplateVersions(id, versionIds, actor) {
      if (versionIds.length > 50) return { ok: false, error: 'too_many' };
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      if (!t) return { ok: false, error: 'not_found' };
      const skipped = [];
      const hashes = new Set();
      for (const vid of versionIds) {
        const v = versions.find((x) => x.id === Number(vid));
        if (!v || v.templateId !== id) { skipped.push({ id: vid, reason: 'not_found' }); continue; }
        if (!v.content || !v.archived) { skipped.push({ id: vid, reason: 'not_archived' }); continue; }
        hashes.add(store.vHash(v));
      }
      if (!hashes.size) return { ok: true, restored: 0, skipped };
      versions.forEach((v) => { if (v.templateId === id && v.content && hashes.has(store.vHash(v))) v.archived = false; });
      audit.push({ action: 'template.versions_restore', target: id, actor });
      return { ok: true, restored: hashes.size, skipped };
    },
    async deleteTemplateDesign(id, versionId, actor, exceptId = null) {
      const t = templates.find((x) => x.id === id && !x.archivedAt);
      const tgt = versions.find((v) => v.id === versionId && v.templateId === id && v.content);
      if (!t || !tgt) return { ok: false, error: 'not_found' };
      const h = tgt.content, cur = versions.find((v) => v.id === t.versionId);
      const wasCurrent = cur && cur.content && Buffer.compare(cur.content, h) === 0;
      let deleted = 0;
      if (wasCurrent && exceptId == null && t.kind === 'upload' && !versions.some((v) => v.templateId === id && v.content && Buffer.compare(v.content, h) !== 0)) return { ok: false, error: 'last_file' };
      for (const v of versions) if (v.templateId === id && v.content && Buffer.compare(v.content, h) === 0 && v.id !== exceptId) { Object.assign(v, { content: null, mime: null, byteSize: null, width: null, height: null }); deleted += 1; }
      if (wasCurrent && exceptId == null && t.kind === 'upload') {
        const other = [...versions].reverse().find((v) => v.templateId === id && v.content && !v.archived && Buffer.compare(v.content, h) !== 0);
        if (!other) return { ok: false, error: 'last_file' };
        Object.assign(t, { versionId: other.id, hasFile: true });
        audit.push({ action: 'template.artwork_delete', target: id, actor });
        return { ok: true, id, versionId: other.id, deleted };
      }
      if (wasCurrent && exceptId == null) {
        const vid = ++seq;
        versions.push({ id: vid, templateId: id, title: t.title, visibility: t.visibility, content: null, mime: null, byteSize: null, fields: t.fields, width: null, height: null });
        Object.assign(t, { versionId: vid, hasFile: false, width: null, height: null });
      }
      audit.push({ action: 'template.artwork_delete', target: id, actor });
      return { ok: true, id, versionId: t.versionId, deleted };
    },
    async archiveTemplate(id, actor) {
      const t = templates.find((x) => x.id === id);
      if (!t) return { ok: false, error: 'not_found' };
      if (t.kind === 'builtin') return { ok: false, error: 'builtin' };
      t.archivedAt = 1;
      audit.push({ action: 'template.archive', target: id, actor });
      return { ok: true, archived: true };
    },
    async getSetting() { return {}; },
    async setSetting() {}
  };
  return store;
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const media = { id: '11111111-2222-4333-8444-555555555555', email: 'media@example.invalid', role: 'media', isActive: true, departments: ['sec-hr'] };
const deptStaff = { id: '22222222-2222-4333-8444-555555555555', email: 'hr@example.invalid', role: 'staff', isActive: true, departments: ['sec-media'] };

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

test('السجل يُظهر العام للجميع ويخفي قالب القسم عن عضو بلا ذلك القسم', async () => {
  const store = mem();
  const anon = await call(store, '/api/templates', 'GET');
  assert.equal(anon.status, 200);
  assert.ok(anon.obj.templates.some((t) => t.id === 'counter' && t.visibility === '*'));
  assert.ok(!anon.obj.templates.some((t) => t.id === 'cert'));
  const see = await call(store, '/api/templates', 'GET', { staff: { role: 'staff', isActive: true, departments: ['sec-hr'] } });
  assert.ok(see.obj.templates.some((t) => t.id === 'cert'));
  assert.equal(see.obj.canEdit, false);
});

test('الرفع لدور media فقط، والصورة تُحفظ، والأرشفة تُبقي البايتات', async () => {
  const store = mem();
  const denied = await call(store, '/api/templates', 'POST', { staff: deptStaff, raw: png, type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '*' }) });
  assert.equal(denied.status, 403);
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: png, type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '["sec-hr"]' }) });
  assert.equal(up.status, 200);
  const id = up.obj.id;
  assert.equal(store.templates.find((t) => t.id === id).status, 'draft');
  const draft = await call(store, `/api/templates/${id}/file`, 'GET', { staff: { role: 'staff', isActive: true, departments: ['sec-hr'] } });
  assert.equal(draft.status, 404);
  const own = await call(store, `/api/templates/${id}/file`, 'GET', { staff: media });
  assert.equal(own.status, 200);
  assert.equal((await call(store, `/api/templates/${id}/publish`, 'POST', { staff: media, json: { status: 'published' } })).status, 200);
  const file = await call(store, `/api/templates/${id}/file`, 'GET', { staff: { role: 'staff', isActive: true, departments: ['sec-hr'] } });
  assert.equal(file.status, 200);
  assert.equal(file.type, 'image/png');
  const hidden = await call(store, `/api/templates/${id}/file`, 'GET', { staff: deptStaff });
  assert.equal(hidden.status, 404);
  const bad = await call(store, '/api/templates', 'POST', { staff: media, raw: Buffer.from('GIF89aXXXXXXXX'), type: 'image/gif', query: new URLSearchParams({ title: 'لا', visibility: '*' }) });
  assert.equal(bad.status, 400);
  const saved = await call(store, `/api/templates/${id}`, 'POST', { staff: media, json: { title: 'غلاف ٢', visibility: '*' } });
  assert.equal(saved.status, 200);
  assert.ok(store.audit.some((e) => e.action === 'template.version'));
  const arch = await call(store, `/api/templates/${id}/archive`, 'POST', { staff: media, json: {} });
  assert.equal(arch.status, 200);
  const gone = await call(store, `/api/templates/${id}/file`, 'GET', { staff: media });
  assert.equal(gone.status, 404);
  assert.ok(store.versions.some((v) => v.templateId === id && v.content));
  const builtin = await call(store, '/api/templates/counter/archive', 'POST', { staff: media, json: {} });
  assert.equal(builtin.status, 409);
});

test('قاعدة القوالب والتدقيق وآخر مدير', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL غير مضبوط' }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  const store = createStore(pool);
  try {
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await migrate(pool);
    const names = (await pool.query('SELECT version FROM art_schema_migrations ORDER BY version')).rows.map((r) => r.version);
    assert.deepEqual(names.filter((n) => n.startsWith('00')), ['001_init.sql', '002_kb.sql', '003_session_scope.sql', '004_staff_admin.sql', '005_settings.sql', '006_audit_events.sql', '007_templates.sql', '008_template_publish.sql', '009_audio.sql']);
    const counter = await store.getTemplateRow('counter');
    assert.equal(counter.visibility, '*');
    const a = await store.createStaff({ email: 'a@example.invalid', name: 'أ', role: 'admin', departments: '*' }, null);
    const b = await store.createStaff({ email: 'b@example.invalid', name: 'ب', role: 'admin', departments: '*' }, { id: a.id, email: 'a@example.invalid' });
    assert.equal((await store.updateStaff(b.id, { email: 'b@example.invalid', name: 'ب', role: 'staff', departments: ['sec-hr'], isActive: true }, { id: a.id, email: 'a@example.invalid' })).ok, true);
    const last = await store.updateStaff(a.id, { email: 'a@example.invalid', name: 'أ', role: 'staff', departments: ['sec-hr'], isActive: true }, { id: a.id, email: 'a@example.invalid' });
    assert.equal(last.error, 'last_admin');
    const stop = await store.deleteStaff(a.id, { id: a.id, email: 'a@example.invalid' });
    assert.equal(stop.error, 'last_admin');
    const emp = await store.createStaff({ email: 'e@example.invalid', name: 'م', role: 'staff', departments: ['sec-it'] }, { id: a.id, email: 'a@example.invalid' });
    assert.equal((await store.deleteStaff(emp.id, { id: a.id, email: 'a@example.invalid' })).archived, true);
    const row = await store.findStaff(emp.id);
    assert.equal(row.isActive, false);
    const audits = await pool.query(`SELECT action FROM art_audit_events WHERE target = $1 ORDER BY id`, [emp.id]);
    assert.ok(audits.rows.some((r) => r.action === 'staff.deactivate'));
    const up = await store.createUploadTemplate({
      id: 'up-0123456789abcdef', title: 'مرفق', visibility: ['sec-it'], mime: 'image/png', byteSize: png.length, content: png,
      actor: { id: a.id, email: 'a@example.invalid' }
    });
    assert.equal(up.ok, true);
    const bin = await store.getTemplateFile(up.versionId);
    assert.equal(bin.content.length, png.length);
    await store.addTemplateVersion({ templateId: up.id, title: 'مرفق ٢', visibility: ['sec-it'], actor: { id: a.id, email: 'a@example.invalid' } });
    const back = await store.rollbackTemplate(up.id, up.versionId, { id: a.id, email: 'a@example.invalid' });
    assert.equal(back.ok, true);
    assert.equal((await store.getTemplateFile(back.versionId)).content.length, png.length);
    const nver = await pool.query('SELECT count(*)::int AS n FROM art_template_versions WHERE template_id = $1', [up.id]);
    assert.ok(nver.rows[0].n >= 3);
    assert.equal((await store.archiveTemplate(up.id, { id: a.id, email: 'a@example.invalid' })).archived, true);
    const left = await pool.query('SELECT count(*)::int AS n FROM art_template_versions WHERE template_id = $1 AND content IS NOT NULL', [up.id]);
    assert.ok(left.rows[0].n >= 2);
    const visible = (await store.listTemplateRows()).find((t) => t.id === up.id);
    assert.ok(visible.archivedAt);
  } finally { await pool.end(); }
});

/* T-44: تحديث تصميم القالب المدمج في مكانه، بإصدارات ورجوع للأصلي، لمدير المنصة فقط */
test('T-44: تصميم القالب المدمج يُستبدل في مكانه ويُرجع للأصلي (مدير فقط)', async () => {
  const { prepareImage } = await import('../server/images.mjs');
  const sharp = (await import('sharp')).default;
  const store = mem();
  store.clearTemplateFile = async (id, actor) => {
    const t = store.templates.find((x) => x.id === id);
    if (!t) return { ok: false, error: 'not_found' };
    const vid = 900 + store.versions.length;
    store.versions.push({ id: vid, templateId: id, title: t.title, visibility: t.visibility, content: null, mime: null, byteSize: null, fields: t.fields, width: null, height: null });
    Object.assign(t, { versionId: vid, hasFile: false, width: null, height: null });
    store.audit.push({ action: 'template.artwork_revert', target: id, actor });
    return { ok: true, id, versionId: vid };
  };
  const admin = { ...media, role: 'admin' };
  const art = await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#ffffff' } }).png().toBuffer();
  const wrong = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#ffffff' } }).png().toBuffer();
  assert.ok(prepareImage);
  const mediaTry = await call(store, '/api/templates/newborn/artwork', 'POST', { staff: media, raw: art, type: 'image/png' });
  assert.equal(mediaTry.status, 403, 'دور media لا يبدّل التصميم');
  const codeDrawn = await call(store, '/api/templates/wa-dp/artwork', 'POST', { staff: admin, raw: art, type: 'image/png' });
  assert.equal(codeDrawn.status, 409);
  const bad = await call(store, '/api/templates/newborn/artwork', 'POST', { staff: admin, raw: wrong, type: 'image/png' });
  assert.equal(bad.status, 400);
  assert.equal(bad.obj.error, 'bad_size');
  const ok = await call(store, '/api/templates/newborn/artwork', 'POST', { staff: admin, raw: art, type: 'image/png' });
  assert.equal(ok.status, 200);
  const t = store.templates.find((x) => x.id === 'newborn');
  assert.equal(t.hasFile, true);
  assert.equal(t.kind, 'builtin', 'لا يُنشأ قالب «محدّث» جديد');
  assert.equal(store.templates.length, BUILTINS.length);
  const list = await call(store, '/api/templates', 'GET', { staff: admin });
  const row = list.obj.templates.find((x) => x.id === 'newborn');
  assert.equal(row.render.engine, 'builtin');
  assert.match(row.render.artwork, /^\/api\/templates\/newborn\/file\?v=\d+$/);
  const file = await call(store, '/api/templates/newborn/file', 'GET', { staff: { role: 'staff', isActive: true, departments: ['sec-hr'] } });
  assert.equal(file.status, 200);
  /* تعديل الظهور لا يمسح التصميم البديل */
  await call(store, '/api/templates/newborn', 'POST', { staff: admin, json: { title: t.title, visibility: ['sec-hr', 'sec-media'] } });
  assert.equal(store.templates.find((x) => x.id === 'newborn').hasFile, true);
  const rev = await call(store, '/api/templates/newborn/artwork/revert', 'POST', { staff: admin, json: {} });
  assert.equal(rev.status, 200);
  assert.equal(store.templates.find((x) => x.id === 'newborn').hasFile, false);
  const after = await call(store, '/api/templates', 'GET', { staff: admin });
  assert.equal(after.obj.templates.find((x) => x.id === 'newborn').render.artwork, undefined);
  assert.ok(store.versions.filter((v) => v.templateId === 'newborn').length >= 4, 'الإصدارات تُضاف ولا تُحذف');
});

/* اختيار التصميم المعتمد من قائمة «الإصدارات» بمربع الصح ثم حفظ، بدل إنشاء قالب جديد لكل تصميم */
test('اعتماد تصميم سابق: المدمج لمدير المنصة فقط، والمرفوع لمن يملك التعديل، ولا يُنشأ إصدار جديد', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const admin = { ...media, role: 'admin' };
  const a1 = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const a2 = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#00ff00' } }).png().toBuffer();
  const first = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: a1, type: 'image/png' });
  const second = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: a2, type: 'image/png' });
  assert.equal(first.status, 200); assert.equal(second.status, 200);
  const n = store.versions.length;
  assert.equal((await call(store, '/api/templates/cert/activate', 'POST', { staff: media, json: { versionId: first.obj.versionId } })).status, 403);
  assert.equal((await call(store, '/api/templates/cert/activate', 'POST', { staff: deptStaff, json: { versionId: first.obj.versionId } })).status, 403);
  assert.equal((await call(store, '/api/templates/cert/activate', 'POST', { staff: admin, json: { versionId: 'x' } })).status, 400);
  const other = store.versions.find((v) => v.templateId === 'condo').id;
  assert.equal((await call(store, '/api/templates/cert/activate', 'POST', { staff: admin, json: { versionId: other } })).status, 404, 'إصدار قالب آخر مرفوض');
  assert.equal((await call(store, '/api/templates/wa-dp/activate', 'POST', { staff: admin, json: { versionId: 1 } })).status, 409);
  const ok = await call(store, '/api/templates/cert/activate', 'POST', { staff: admin, json: { versionId: first.obj.versionId } });
  assert.equal(ok.status, 200);
  assert.equal(store.versions.length, n, 'الاعتماد لا يضيف إصدارًا');
  const list = await call(store, '/api/templates', 'GET', { staff: admin });
  assert.match(list.obj.templates.find((x) => x.id === 'cert').render.artwork, new RegExp('v=' + first.obj.versionId + '$'));
  const file = await call(store, '/api/templates/cert/file', 'GET', { staff: admin });
  assert.equal(file.body.length, (await call(store, '/api/templates/cert/versions/' + first.obj.versionId + '/file', 'GET', { staff: admin })).body.length);
  assert.equal((await call(store, '/api/templates/cert/versions/' + first.obj.versionId + '/file', 'GET', { staff: { role: 'staff', isActive: true, departments: ['sec-hr'] } })).status, 403, 'معاينة الإصدارات للمحررين فقط');
  assert.equal((await call(store, '/api/templates/cert/versions/' + other + '/file', 'GET', { staff: admin })).status, 404);
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: png, type: 'image/png', query: new URLSearchParams({ title: 'شهادة', visibility: '["sec-hr"]' }) });
  await call(store, `/api/templates/${up.obj.id}/file`, 'POST', { staff: media, raw: png, type: 'image/png' });
  assert.equal(up.status, 200, JSON.stringify(up.obj));
  const back = await call(store, `/api/templates/${up.obj.id}/activate`, 'POST', { staff: media, json: { versionId: up.obj.versionId } });
  assert.equal(back.status, 200);
  assert.equal(store.templates.find((x) => x.id === up.obj.id).versionId, up.obj.versionId);
});

test('قاعدة البيانات: قائمة التصاميم بلا تكرار، والاعتماد يغيّر المؤشر فقط', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await migrate(pool);
    const store = createStore(pool);
    const id = 'up-' + Date.now().toString(16).padStart(16, '0').slice(-16);
    const png2 = Buffer.concat([png, Buffer.from([0])]);
    const a = await store.createUploadTemplate({ id, title: 'تصميم', visibility: '*', mime: 'image/png', byteSize: png.length, content: png });
    await store.addTemplateVersion({ templateId: id, title: 'تصميم', visibility: ['sec-hr'] });
    const b = await store.addTemplateVersion({ templateId: id, title: 'تصميم', visibility: ['sec-hr'], mime: 'image/png', byteSize: png2.length, content: png2 });
    const list = await store.listTemplateVersions(id);
    assert.equal(list.versions.length, 2, 'تغيير الظهور وحده لا يظهر تصميمًا مكررًا');
    assert.equal(list.versions.find((v) => v.current).id, b.versionId);
    const count = async () => (await pool.query('SELECT count(*)::int AS n FROM art_template_versions WHERE template_id = $1', [id])).rows[0].n;
    const before = await count();
    const r = await store.activateTemplateVersion(id, a.versionId, null);
    assert.equal(r.ok, true);
    assert.equal(await count(), before);
    const row = await store.getTemplateRow(id);
    assert.equal(row.versionId, a.versionId);
    assert.deepEqual(row.visibility, ['sec-hr'], 'الظهور يبقى كما هو');
    assert.equal((await store.getTemplateVersionFile(id, a.versionId)).content.length, png.length);
    assert.equal(await store.getTemplateVersionFile('cert', a.versionId), null);
    assert.equal((await store.activateTemplateVersion('cert', a.versionId, null)).error, 'not_found');
    const audit = await pool.query(`SELECT count(*)::int AS n FROM art_audit_events WHERE action = 'template.activate' AND target = $1`, [id]);
    assert.equal(audit.rows[0].n, 1);
  } finally { await pool.end(); }
});

test('أرشفة واسترجاع تصاميم متعددة: رفض المعتمد والصلاحية، والبايتات تبقى', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const admin = { ...media, role: 'admin' };
  const a1 = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const a2 = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#00ff00' } }).png().toBuffer();
  const a3 = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#0000ff' } }).png().toBuffer();
  const f1 = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: a1, type: 'image/png' });
  const f2 = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: a2, type: 'image/png' });
  const f3 = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: a3, type: 'image/png' });
  const curVid = f3.obj.versionId;
  const old1 = f1.obj.versionId;
  const old2 = f2.obj.versionId;
  assert.equal((await call(store, '/api/templates/cert/versions/archive', 'POST', { staff: media, json: { versionIds: [old1] } })).status, 403);
  const toobig = { versionIds: Array.from({ length: 51 }, (_, i) => i + 1) };
  assert.equal((await call(store, '/api/templates/cert/versions/archive', 'POST', { staff: admin, json: toobig })).status, 400);
  const arch = await call(store, '/api/templates/cert/versions/archive', 'POST', { staff: admin, json: { versionIds: [curVid, old1, old2] } });
  assert.equal(arch.status, 200);
  assert.ok(arch.obj.skipped.some((x) => x.reason === 'current'));
  assert.equal(arch.obj.archived, 2);
  const bytesBefore = store.versions.filter((v) => v.templateId === 'cert' && v.content).length;
  const one = await call(store, '/api/templates/cert', 'GET', { staff: admin });
  assert.ok(one.obj.versions.length >= 1);
  assert.equal(one.obj.archivedVersions.length, 2);
  assert.equal((await call(store, '/api/templates/cert/activate', 'POST', { staff: admin, json: { versionId: old1 } })).obj.error, 'archived');
  const rest = await call(store, '/api/templates/cert/versions/restore', 'POST', { staff: admin, json: { versionIds: [old1] } });
  assert.equal(rest.status, 200);
  assert.equal(rest.obj.restored, 1);
  const bytesAfter = store.versions.filter((v) => v.templateId === 'cert' && v.content).length;
  assert.equal(bytesBefore, bytesAfter);
  assert.ok(store.audit.some((e) => e.action === 'template.versions_archive'));
});

test('رفع ملف جديد يبقي الملفات السابقة دائمًا (بدون حذف تلقائي)', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const admin = { ...media, role: 'admin' };
  const img = (c) => sharp({ create: { width: 3508, height: 2480, channels: 3, background: c } }).png().toBuffer();
  const files = () => store.versions.filter((v) => v.templateId === 'cert' && v.content).map((v) => v.id);
  const a = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#ff0000'), type: 'image/png' });
  const b = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#00ff00'), type: 'image/png' });
  const c = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#0000ff'), type: 'image/png' });
  assert.deepEqual(new Set(files()), new Set([a.obj.versionId, b.obj.versionId, c.obj.versionId]), 'كل الرفعات تبقى في السجل');
  assert.equal(store.templates.find((x) => x.id === 'cert').versionId, c.obj.versionId);
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: await img('#111111'), type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '["sec-hr"]' }) });
  const id = up.obj.id;
  const f0 = up.obj.versionId;
  const f1 = await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: await img('#222222'), type: 'image/png' });
  assert.deepEqual(new Set(store.versions.filter((v) => v.templateId === id && v.content).map((v) => v.id)), new Set([f0, f1.obj.versionId]));
});

test('«حذف ملف» يدويًا: الصلاحيات والحذف الانتقائي دون مس الرفع التلقائي', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const admin = { ...media, role: 'admin' };
  const img = (c) => sharp({ create: { width: 3508, height: 2480, channels: 3, background: c } }).png().toBuffer();
  const files = () => store.versions.filter((v) => v.templateId === 'cert' && v.content).map((v) => v.id);
  const a = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#ff0000'), type: 'image/png' });
  const b = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#00ff00'), type: 'image/png' });
  const c = await call(store, '/api/templates/cert/artwork', 'POST', { staff: admin, raw: await img('#0000ff'), type: 'image/png' });
  assert.deepEqual(files().length, 3);
  assert.equal((await call(store, '/api/templates/cert/artwork/delete', 'POST', { staff: media, json: {} })).status, 403);
  assert.equal((await call(store, '/api/templates/wa-dp/artwork/delete', 'POST', { staff: admin, json: {} })).status, 409);
  const one = await call(store, '/api/templates/cert/artwork/delete', 'POST', { staff: admin, json: { versionId: a.obj.versionId } });
  assert.equal(one.status, 200);
  assert.deepEqual(new Set(files()), new Set([b.obj.versionId, c.obj.versionId]));
  assert.equal(store.templates.find((x) => x.id === 'cert').versionId, c.obj.versionId);
  const cur = await call(store, '/api/templates/cert/artwork/delete', 'POST', { staff: admin, json: {} });
  assert.equal(cur.status, 200);
  assert.deepEqual(new Set(files()), new Set([b.obj.versionId]));
  assert.ok(store.audit.some((x) => x.action === 'template.artwork_delete'));
});

test('قاعدة البيانات: حذف ملف يدويًا يمسح كل نسخه بالبصمة نفسها ويُبقي غيره', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await migrate(pool);
    const store = createStore(pool);
    await store.ensureBuiltinTemplates(BUILTINS);
    const png2 = Buffer.concat([png, Buffer.from([1])]);
    const t = await store.getTemplateRow('condo');
    const a = await store.addTemplateVersion({ templateId: 'condo', title: t.title, visibility: t.visibility, mime: 'image/png', byteSize: png.length, content: png });
    await store.addTemplateVersion({ templateId: 'condo', title: t.title, visibility: ['sec-pr'] });
    const b = await store.addTemplateVersion({ templateId: 'condo', title: t.title, visibility: ['sec-pr'], mime: 'image/png', byteSize: png2.length, content: png2 });
    const r = await store.deleteTemplateDesign('condo', a.versionId, null);
    assert.equal(r.ok, true);
    assert.equal(r.deleted, 2);
    assert.equal((await store.getTemplateRow('condo')).versionId, b.versionId);
  } finally { await pool.end(); }
});

test('القالب المرفوع: الرفع يبقي السابق، والحذف اليدوي لا يمس آخر ملف', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const img = (c) => sharp({ create: { width: 800, height: 600, channels: 3, background: c } }).png().toBuffer();
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: await img('#ff0000'), type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '["sec-hr"]' }) });
  const id = up.obj.id;
  const files = () => store.versions.filter((v) => v.templateId === id && v.content).map((v) => v.id);
  assert.equal((await call(store, `/api/templates/${id}/artwork/delete`, 'POST', { staff: media, json: {} })).obj.error, 'last_file');
  const b = await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: await img('#00ff00'), type: 'image/png' });
  assert.deepEqual(new Set(files()), new Set([up.obj.versionId, b.obj.versionId]));
  const c = await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: await img('#0000ff'), type: 'image/png' });
  assert.deepEqual(files().length, 3);
  assert.equal((await call(store, `/api/templates/${id}/activate`, 'POST', { staff: media, json: { versionId: b.obj.versionId } })).status, 200);
  const del = await call(store, `/api/templates/${id}/artwork/delete`, 'POST', { staff: media, json: {} });
  assert.equal(del.status, 200);
  assert.equal(store.templates.find((t) => t.id === id).versionId, c.obj.versionId);
});

test('حذف ملف مرفوع معتمد: لا يُعتمد التالي إن كان مؤرشفًا', async () => {
  const sharp = (await import('sharp')).default;
  const store = mem();
  const img = (c) => sharp({ create: { width: 800, height: 600, channels: 3, background: c } }).png().toBuffer();
  const up = await call(store, '/api/templates', 'POST', { staff: media, raw: await img('#111111'), type: 'image/png', query: new URLSearchParams({ title: 'غلاف', visibility: '["sec-hr"]' }) });
  const id = up.obj.id;
  const a = up.obj.versionId;
  const b = (await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: await img('#222222'), type: 'image/png' })).obj.versionId;
  const c = (await call(store, `/api/templates/${id}/file`, 'POST', { staff: media, raw: await img('#333333'), type: 'image/png' })).obj.versionId;
  await store.archiveTemplateVersions(id, [a], media);
  store.templates.find((t) => t.id === id).versionId = c;
  store.versions.find((v) => v.id === c).content = (await img('#333333'));
  const r = await store.deleteTemplateDesign(id, c, media);
  assert.equal(r.ok, true);
  assert.equal(store.templates.find((t) => t.id === id).versionId, b);
});

test('حذف معتمد مرفوع: التالي النشيط لا المؤرشف (قاعدة)', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await migrate(pool);
    const store = createStore(pool);
    const id = 'up-' + Date.now().toString(16).padStart(16, '0').slice(-16);
    const v2buf = Buffer.concat([png, Buffer.from([9])]);
    const v3buf = Buffer.concat([png, Buffer.from([8])]);
    await store.createUploadTemplate({ id, title: 'أ', visibility: '*', mime: 'image/png', byteSize: png.length, content: png });
    const v2 = await store.addTemplateVersion({ templateId: id, title: 'أ', visibility: '*', mime: 'image/png', byteSize: v2buf.length, content: v2buf });
    const v3 = await store.addTemplateVersion({ templateId: id, title: 'أ', visibility: '*', mime: 'image/png', byteSize: v3buf.length, content: v3buf });
    const up = await store.getTemplateRow(id);
    await store.archiveTemplateVersions(id, [up.versionId], null);
    const del = await store.deleteTemplateDesign(id, v3.versionId, null);
    assert.equal(del.ok, true);
    assert.equal((await store.getTemplateRow(id)).versionId, v2.versionId);
  } finally { await pool.end(); }
});

test('ترحيل 016: عمود archived_at إضافي فقط وقابل لإعادة التطبيق', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = createPool({ databaseUrl: process.env.TEST_DATABASE_URL });
  try {
    await migrate(pool);
    await migrate(pool);
    const col = await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'art_template_versions' AND column_name = 'archived_at'`);
    assert.equal(col.rowCount, 1);
    const id = 'up-' + Date.now().toString(16).padStart(16, '0').slice(-16);
    const store = createStore(pool);
    const up = await store.createUploadTemplate({ id, title: 'أ', visibility: '*', mime: 'image/png', byteSize: png.length, content: png });
  const v2buf = Buffer.concat([png, Buffer.from([1])]);
  const v2 = await store.addTemplateVersion({ templateId: id, title: 'أ', visibility: '*', mime: 'image/png', byteSize: v2buf.length, content: v2buf });
    const before = await pool.query('SELECT content, current_version_id FROM art_templates t JOIN art_template_versions v ON v.id = t.current_version_id WHERE t.id = $1', [id]);
    const arch = await store.archiveTemplateVersions(id, [up.versionId], null);
    assert.equal(arch.archived, 1);
    const after = await pool.query('SELECT content, current_version_id FROM art_templates t JOIN art_template_versions v ON v.id = t.current_version_id WHERE t.id = $1', [id]);
    assert.equal(after.rows[0].current_version_id, before.rows[0].current_version_id);
    assert.equal(after.rows[0].content.length, before.rows[0].content.length);
    const flagged = await pool.query('SELECT archived_at FROM art_template_versions WHERE template_id = $1 AND content IS NOT NULL', [id]);
    assert.ok(flagged.rows.some((r) => r.archived_at));
    assert.ok(flagged.rows.some((r) => !r.archived_at));
  } finally { await pool.end(); }
});
