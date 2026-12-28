/**
 * سجل القوالب. سرد الظهور O(n·d)، وحفظ إصدار O(1)، والرفع O(s) حيث s ≤ 5MB.
 * إعادة الترميز O(p) حيث p البكسلات. الإصدارات تُضاف. الأرشفة لا تحذف البايتات.
 * القوالب المدمجة تبدأ بظهورها الحالي. المسودة لا يراها إلا المدير ودور media.
 */
import { randomBytes } from 'node:crypto';
import { ORG, contentScopes, staffSeesAll } from './departments.mjs';
import { hasMediaGrant } from './authz.mjs';
import { canAccessThameenJob } from './thameen-job.mjs';
import { sniffImage, prepareImage, MAX_IMAGE } from './images.mjs';

export { sniffImage, prepareImage, MAX_IMAGE, MAX_EDGE, imageSize } from './images.mjs';

/** الظهور الحالي في الواجهة: قسم واحد أو أكثر، أو '*' لكل الموظفين. عدّاد الأرقام للجميع. */
export const BUILTINS = [
  { id: 'cert', title: 'شهادة شكر وتقدير', visibility: ['sec-hr'] },
  { id: 'condo', title: 'تعزية', visibility: ['sec-pr'] },
  { id: 'welcome-back', title: 'عودًا حميدًا للموظف', visibility: ['sec-hr', 'sec-media', 'sec-pr'] },
  { id: 'new-staff', title: 'ترحيب موظف ( عرضي )', visibility: ['sec-hr'] },
  { id: 'new-staff-v', title: 'ترحيب موظف ( طولي )', visibility: ['sec-hr'] },
  { id: 'newborn', title: 'تهنئة مولود', visibility: ['sec-hr'] },
  { id: 'prof-cert', title: 'الحصول على شهادة مهنية', visibility: ['sec-hr', 'sec-media'] },
  { id: 'endcard', title: 'كليشة الختام', visibility: ['sec-media'] },
  { id: 'qr', title: 'حركة الباركود', visibility: ['sec-media'] },
  { id: 'wa-dp', title: 'صورة عرض واتس اب', visibility: ['sec-media'] },
  { id: 'monthly', title: 'الزاد في شهر', visibility: ['sec-media'] },
  { id: 'thameen-job', title: 'قالب إعلان وظيفي', visibility: ['sec-hr', 'dept-thameen'] },
  { id: 'about', title: 'عن الجمعية ونبرة الكتابة', visibility: '*' },
  { id: 'lguide', title: 'استخدام الشعار', visibility: '*' },
  { id: 'colors', title: 'الألوان', visibility: '*' },
  { id: 'font', title: 'خط جمعية الزاد', visibility: '*' },
  { id: 'logo', title: 'الشعار والسوشل ميديا', visibility: '*' },
  { id: 'icons', title: 'أيقونات الزاد', visibility: '*' },
  { id: 'lgm', title: 'حركات الشعار', visibility: '*' },
  { id: 'motion', title: 'موشن الزاد', visibility: '*' },
  { id: 'mlib', title: 'مكتبة الحركات', visibility: '*' },
  { id: 'counter', title: 'عدّاد الأرقام', visibility: '*' },
  { id: 'pptx', title: 'قوالب عروض بوربوينت', visibility: '*' },
  { id: 'prompt', title: 'البرومبت', visibility: '*' }
];

const BUILTIN_IDS = new Set(BUILTINS.map((t) => t.id));

/**
 * T-44: القوالب المدمجة التي تصميمها صورة واحدة تُستبدل في مكانها (والخيارات كلها تبقى في الكود).
 * المقاس هو مقاس صورة التصميم الأصلية؛ يُقبل أي مقاس بالنسبة نفسها (±2٪). البقية مرسومة بالكود.
 */
export const ARTWORK = {
  cert: { w: 3508, h: 2480 },
  condo: { w: 1821, h: 2576 },
  'welcome-back': { w: 1920, h: 1080 },
  'new-staff': { w: 1920, h: 1080 },
  'new-staff-v': { w: 1080, h: 1920 },
  newborn: { w: 1080, h: 1920 }
};

/** تبديل التصميم لمدير المنصة فقط. O(1). */
export function canManageArtwork(staff) {
  return !!(staff && staff.isActive !== false && staff.role === 'admin');
}

export function artworkFits(id, width, height) {
  const a = ARTWORK[id];
  if (!a || !(width > 0) || !(height > 0)) return false;
  return Math.abs(width / height - a.w / a.h) <= 0.02 * (a.w / a.h);
}

export function cleanFields(v) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 20) return null;
  const out = [];
  for (const f of v) {
    if (!f || typeof f !== 'object') return null;
    const label = String(f.label ?? '').trim().replace(/\s+/g, ' ');
    const x = Number(f.x), y = Number(f.y);
    const size = Number(f.size);
    if (!label || label.length > 80 || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return null;
    out.push({ label, x, y, size: Number.isFinite(size) ? Math.min(72, Math.max(10, Math.round(size))) : 18 });
  }
  return out;
}

/** محرك العرض: الصورة المرفوعة تُرسم مع حقولها، والقالب المدمج يبقى صفحته الحالية. O(f). */
export function renderModel(tpl) {
  if (!tpl) return null;
  if (tpl.kind === 'upload' && tpl.hasFile) {
    return {
      engine: 'image',
      src: '/api/templates/' + tpl.id + '/file',
      width: tpl.width || null,
      height: tpl.height || null,
      fields: Array.isArray(tpl.fields) ? tpl.fields : []
    };
  }
  /* القالب المدمج بتصميم بديل: الخيارات من الكود والصورة من آخر إصدار */
  if (tpl.hasFile && ARTWORK[tpl.id]) return { engine: 'builtin', id: tpl.id, artwork: '/api/templates/' + tpl.id + '/file?v=' + (tpl.versionId || '') };
  return { engine: 'builtin', id: tpl.id };
}

export function cleanTemplateVisibility(v) {
  if (v === '*') return '*';
  if (!Array.isArray(v) || !v.length || v.length > 30) return null;
  const ids = [...new Set(v.map(String))];
  if (ids.some((id) => !ORG[id])) return null;
  return ids;
}

export function cleanTitle(v) {
  const t = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 120) return null;
  return t;
}

/** هل يرى هذا الموظف القالب. المدير ودور media يريان المسودة وغير المؤرشف. O(d). */
export function templateVisible(tpl, staff) {
  if (!tpl || tpl.archivedAt) return false;
  if (tpl.id === 'thameen-job') return canAccessThameenJob(staff, tpl.visibility === '*' || Array.isArray(tpl.visibility) ? tpl.visibility : undefined);
  if (tpl.status === 'draft' && !hasMediaGrant(staff)) return false;
  if (hasMediaGrant(staff)) return true;
  const v = tpl.visibility;
  if (v === '*') return true;
  if (!Array.isArray(v) || !staff) return false;
  if (staffSeesAll(staff)) return true;
  const scopes = contentScopes(staff.departments);
  if (scopes === '*') return true;
  return v.some((id) => scopes.has(id));
}

function sameVis(a, b) {
  if (a === '*' || b === '*') return a === b;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((id, i) => id === y[i]);
}

function publicRow(t) {
  return {
    id: t.id, title: t.title, kind: t.kind, visibility: t.visibility,
    versionId: t.versionId, hasFile: !!t.hasFile, status: t.status || 'published',
    fields: Array.isArray(t.fields) ? t.fields : [], width: t.width || null, height: t.height || null,
    render: renderModel(t)
  };
}

/**
 * يطبّق خريطة ظهور صفحة الإدارة على سجل القوالب المدمجة.
 * الغائب عن الخريطة يعود لظهوره الحالي الأصلي، ويُحفظ إصدار فقط عند الاختلاف.
 */
export async function syncVisibility(store, map, actor) {
  if (!store || typeof store.listTemplateRows !== 'function') return;
  await store.ensureBuiltinTemplates(BUILTINS);
  const rows = await store.listTemplateRows();
  for (const b of BUILTINS) {
    const row = rows.find((t) => t.id === b.id);
    if (!row || row.archivedAt) continue;
    const desired = Object.prototype.hasOwnProperty.call(map, b.id) ? map[b.id] : b.visibility;
    const vis = cleanTemplateVisibility(desired);
    if (!vis || sameVis(vis, row.visibility)) continue;
    await store.addTemplateVersion({
      templateId: b.id, title: row.title, visibility: vis, actor
    });
  }
}

async function readPrepared(deps, json) {
  let buf;
  try { buf = await deps.readRaw(MAX_IMAGE); } catch { json(413, { error: 'too_large' }); return null; }
  const sniffed = sniffImage(buf);
  const declared = String(deps.contentType || '').split(';')[0].trim().toLowerCase();
  if (!sniffed || (declared && declared !== sniffed)) { json(400, { error: 'bad_type' }); return null; }
  const made = await prepareImage(buf);
  if (made.error) { json(made.error === 'too_large' ? 413 : 400, { error: made.error }); return null; }
  return made;
}

export async function handleTemplates(p, method, deps) {
  const { store, staff, json, send } = deps;
  if (p !== '/api/templates' && !p.startsWith('/api/templates/')) return false;
  if (!store || typeof store.listTemplateRows !== 'function') { json(503, { error: 'unavailable' }); return true; }

  const actor = staff && staff.id ? { id: staff.id, email: staff.email } : null;
  const canEdit = hasMediaGrant(staff);

  if (method === 'GET' && p === '/api/templates') {
    await store.ensureBuiltinTemplates(BUILTINS);
    const rows = await store.listTemplateRows();
    json(200, { templates: rows.filter((t) => templateVisible(t, staff)).map(publicRow), canEdit });
    return true;
  }

  const file = /^\/api\/templates\/([a-z0-9-]+)\/file$/.exec(p);
  if (file && method === 'GET') {
    const row = await store.getTemplateRow(file[1]);
    if (!row || !templateVisible(row, staff) || !row.hasFile) { json(404, { error: 'not_found' }); return true; }
    const bin = await store.getTemplateFile(row.versionId);
    if (!bin) { json(404, { error: 'not_found' }); return true; }
    send(200, bin.content, bin.mime, { 'Cache-Control': 'private, no-store', 'Content-Length': bin.content.length });
    return true;
  }

  /* معاينة تصميم إصدار سابق في قائمة «الإصدارات»: لمن يملك التعديل فقط */
  const verFile = /^\/api\/templates\/([a-z0-9-]+)\/versions\/(\d+)\/file$/.exec(p);
  if (verFile && method === 'GET') {
    if (!canEdit) { json(staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' }); return true; }
    const bin = typeof store.getTemplateVersionFile === 'function' ? await store.getTemplateVersionFile(verFile[1], Number(verFile[2])) : null;
    if (!bin) { json(404, { error: 'not_found' }); return true; }
    send(200, bin.content, bin.mime, { 'Cache-Control': 'private, max-age=86400', 'Content-Length': bin.content.length });
    return true;
  }

  const one = /^\/api\/templates\/([a-z0-9-]+)$/.exec(p);
  if (one && method === 'GET') {
    const row = await store.getTemplateRow(one[1]);
    if (!row || !templateVisible(row, staff)) { json(404, { error: 'not_found' }); return true; }
    let versions = [], archivedVersions = [];
    if (canEdit && typeof store.listTemplateVersions === 'function') {
      const listed = await store.listTemplateVersions(row.id);
      if (Array.isArray(listed)) { versions = listed; }
      else { versions = listed.versions || []; archivedVersions = listed.archivedVersions || []; }
    }
    json(200, { ...publicRow(row), versions, archivedVersions });
    return true;
  }

  if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
  if (!canEdit) { json(staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' }); return true; }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }

  if (p === '/api/templates') {
    const made = await readPrepared(deps, json);
    if (!made) return true;
    const q = deps.query;
    const title = cleanTitle((q && q.get('title')) || deps.header('x-zad-title'));
    let visRaw = (q && q.get('visibility')) || deps.header('x-zad-visibility');
    let parsed = '*';
    if (visRaw) { try { parsed = JSON.parse(visRaw); } catch { json(400, { error: 'bad_visibility' }); return true; } }
    const visibility = cleanTemplateVisibility(parsed);
    if (!title || !visibility) { json(400, { error: title ? 'bad_visibility' : 'bad_title' }); return true; }
    const id = 'up-' + randomBytes(8).toString('hex');
    const r = await store.createUploadTemplate({
      id, title, visibility, mime: made.mime, byteSize: made.content.length, content: made.content,
      width: made.width, height: made.height, fields: [], actor
    });
    json(r.ok ? 200 : 409, r);
    return true;
  }

  const roll = /^\/api\/templates\/([a-z0-9-]+)\/rollback$/.exec(p);
  if (roll) {
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const versionId = Number(body && body.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) { json(400, { error: 'bad_version' }); return true; }
    const r = await store.rollbackTemplate(roll[1], versionId, actor);
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }

  /* اعتماد تصميم من قائمة «الإصدارات» (مربع الصح ثم حفظ): يشير القالب لإصدار قائم، فيصل لكل الموظفين.
     المدمج بتصميم صورة لمدير المنصة فقط (مثل تحديث التصميم)، والمرفوع لمن يملك التعديل. */
  const versionBatchPost = async (id, run) => {
    if (BUILTIN_IDS.has(id)) {
      if (!canManageArtwork(staff)) { json(403, { error: 'forbidden' }); return null; }
      if (!ARTWORK[id]) { json(409, { error: 'no_artwork' }); return null; }
    } else if (!canEdit) { json(staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' }); return null; }
    if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return null; }
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return null; }
    const raw = body && body.versionIds;
    if (!Array.isArray(raw) || !raw.length) { json(400, { error: 'bad_body' }); return null; }
    return run(id, raw);
  };

  const verArch = /^\/api\/templates\/([a-z0-9-]+)\/versions\/archive$/.exec(p);
  if (verArch) {
    if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
    if (typeof store.archiveTemplateVersions !== 'function') { json(503, { error: 'unavailable' }); return true; }
    const r = await versionBatchPost(verArch[1], (id, versionIds) => store.archiveTemplateVersions(id, versionIds, actor));
    if (!r) return true;
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 400, r);
    return true;
  }

  const verRest = /^\/api\/templates\/([a-z0-9-]+)\/versions\/restore$/.exec(p);
  if (verRest) {
    if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
    if (typeof store.restoreTemplateVersions !== 'function') { json(503, { error: 'unavailable' }); return true; }
    const r = await versionBatchPost(verRest[1], (id, versionIds) => store.restoreTemplateVersions(id, versionIds, actor));
    if (!r) return true;
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 400, r);
    return true;
  }

  const act = /^\/api\/templates\/([a-z0-9-]+)\/activate$/.exec(p);
  if (act) {
    const id = act[1];
    if (BUILTIN_IDS.has(id)) {
      if (!canManageArtwork(staff)) { json(403, { error: 'forbidden' }); return true; }
      if (!ARTWORK[id]) { json(409, { error: 'no_artwork' }); return true; }
    }
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const versionId = Number(body && body.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) { json(400, { error: 'bad_version' }); return true; }
    if (typeof store.activateTemplateVersion !== 'function') { json(503, { error: 'unavailable' }); return true; }
    const r = await store.activateTemplateVersion(id, versionId, actor);
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }

  const arch = /^\/api\/templates\/([a-z0-9-]+)\/archive$/.exec(p);
  if (arch) {
    if (BUILTIN_IDS.has(arch[1])) { json(409, { error: 'builtin' }); return true; }
    const r = await store.archiveTemplate(arch[1], actor);
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }

  const artDel = /^\/api\/templates\/([a-z0-9-]+)\/artwork\/delete$/.exec(p);
  if (artDel && method === 'POST') {
    const id = artDel[1];
    const upload = !BUILTIN_IDS.has(id);
    if (!upload && !canManageArtwork(staff)) { json(403, { error: 'forbidden' }); return true; }
    if (!upload && (!BUILTIN_IDS.has(id) || !ARTWORK[id])) { json(409, { error: 'no_artwork' }); return true; }
    if (upload && !canEdit) { json(staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' }); return true; }
    const row = await store.getTemplateRow(id);
    if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }
    if (upload && row.kind !== 'upload') { json(409, { error: 'no_artwork' }); return true; }
    if (typeof store.deleteTemplateDesign !== 'function') { json(503, { error: 'unavailable' }); return true; }
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const vid = body && body.versionId != null ? Number(body.versionId) : row.versionId;
    if (!Number.isInteger(vid) || vid < 1) { json(400, { error: 'bad_version' }); return true; }
    if (body && body.versionId == null && !row.hasFile) { json(200, { ok: true, id, versionId: row.versionId, unchanged: true }); return true; }
    const r = await store.deleteTemplateDesign(id, vid, actor);
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }

  /* T-44: تحديث تصميم قالب مدمج في مكانه (إصدار جديد بالصورة)، والرجوع للتصميم الأصلي (إصدار بلا صورة). مدير المنصة فقط. */
  const art = /^\/api\/templates\/([a-z0-9-]+)\/artwork(\/revert)?$/.exec(p);
  if (art) {
    const id = art[1];
    if (!canManageArtwork(staff)) { json(403, { error: 'forbidden' }); return true; }
    if (!BUILTIN_IDS.has(id) || !ARTWORK[id]) { json(409, { error: 'no_artwork' }); return true; }
    const row = await store.getTemplateRow(id);
    if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }
    if (art[2]) {
      if (!row.hasFile) { json(200, { ok: true, id, versionId: row.versionId, unchanged: true }); return true; }
      if (typeof store.clearTemplateFile !== 'function') { json(503, { error: 'unavailable' }); return true; }
      const r = await store.clearTemplateFile(id, actor);
      json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
      return true;
    }
    const made = await readPrepared(deps, json);
    if (!made) return true;
    if (!artworkFits(id, made.width, made.height)) { json(400, { error: 'bad_size', expected: ARTWORK[id] }); return true; }
    const r = await store.addTemplateVersion({
      templateId: id, title: row.title, visibility: row.visibility,
      mime: made.mime, byteSize: made.content.length, content: made.content,
      width: made.width, height: made.height, fields: row.fields, actor
    });
    json(r.ok ? 200 : 409, r);
    return true;
  }

  const filePost = /^\/api\/templates\/([a-z0-9-]+)\/file$/.exec(p);
  if (filePost) {
    if (BUILTIN_IDS.has(filePost[1])) { json(409, { error: 'builtin' }); return true; }
    const row = await store.getTemplateRow(filePost[1]);
    if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }
    const made = await readPrepared(deps, json);
    if (!made) return true;
    const r = await store.addTemplateVersion({
      templateId: row.id, title: row.title, visibility: row.visibility,
      mime: made.mime, byteSize: made.content.length, content: made.content,
      width: made.width, height: made.height, fields: row.fields, actor
    });
    json(r.ok ? 200 : 409, r);
    return true;
  }

  const pub = /^\/api\/templates\/([a-z0-9-]+)\/publish$/.exec(p);
  if (pub) {
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const status = body && (body.status === 'draft' || body.status === 'published') ? body.status : null;
    if (!status) { json(400, { error: 'bad_status' }); return true; }
    const r = await store.setTemplateStatus(pub[1], status, actor);
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);
    return true;
  }

  if (one) {
    let body;
    try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const row = await store.getTemplateRow(one[1]);
    if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }
    const title = body.title === undefined ? row.title : cleanTitle(body.title);
    const visibility = body.visibility === undefined ? row.visibility : cleanTemplateVisibility(body.visibility);
    const fields = body.fields === undefined ? undefined : cleanFields(body.fields);
    if (!title || !visibility || fields === null) { json(400, { error: !title ? 'bad_title' : !visibility ? 'bad_visibility' : 'bad_fields' }); return true; }
    const r = await store.addTemplateVersion({ templateId: row.id, title, visibility, fields, actor });
    if (r.ok && BUILTIN_IDS.has(row.id) && !sameVis(visibility, row.visibility) && typeof store.getSetting === 'function') {
      const cur = (await store.getSetting('visibility')) || {};
      const builtin = BUILTINS.find((b) => b.id === row.id);
      const next = { ...cur };
      if (builtin && sameVis(visibility, builtin.visibility)) delete next[row.id];
      else next[row.id] = visibility;
      await store.setSetting('visibility', next);
    }
    json(r.ok ? 200 : 409, r);
    return true;
  }

  json(404, { error: 'not_found' });
  return true;
}
