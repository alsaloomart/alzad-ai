/**
 * سجل القوالب. سرد الظهور O(n·d)، وحفظ إصدار O(1)، والرفع O(s) حيث s ≤ 5MB.
 * الإصدارات تُضاف. الأرشفة لا تحذف البايتات. القوالب المدمجة تبدأ بظهورها الحالي.
 */
import { randomBytes } from 'node:crypto';
import { ORG, contentScopes, staffSeesAll } from './departments.mjs';
import { hasMediaGrant } from './authz.mjs';

export const MAX_IMAGE = 5 * 1024 * 1024;

/** الظهور الحالي في الواجهة: قسم واحد أو أكثر، أو '*' لكل الموظفين. عدّاد الأرقام للجميع. */
export const BUILTINS = [
  { id: 'cert', title: 'شهادة شكر وتقدير', visibility: ['sec-hr'] },
  { id: 'condo', title: 'تعزية', visibility: ['sec-pr'] },
  { id: 'welcome-back', title: 'عودًا حميدًا للموظف', visibility: ['sec-hr', 'sec-media', 'sec-pr'] },
  { id: 'newborn', title: 'تهنئة مولود', visibility: ['sec-hr'] },
  { id: 'prof-cert', title: 'الحصول على شهادة مهنية', visibility: ['sec-hr', 'sec-media'] },
  { id: 'endcard', title: 'كليشة الختام', visibility: ['sec-media'] },
  { id: 'qr', title: 'حركة الباركود', visibility: ['sec-media'] },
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

export function sniffImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.length > MAX_IMAGE) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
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

/** هل يرى هذا الموظف القالب. المدير ودور media يريان غير المؤرشف. O(d). */
export function templateVisible(tpl, staff) {
  if (!tpl || tpl.archivedAt) return false;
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
    versionId: t.versionId, hasFile: !!t.hasFile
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

  const one = /^\/api\/templates\/([a-z0-9-]+)$/.exec(p);
  if (one && method === 'GET') {
    const row = await store.getTemplateRow(one[1]);
    if (!row || !templateVisible(row, staff)) { json(404, { error: 'not_found' }); return true; }
    const versions = canEdit ? await store.listTemplateVersions(row.id) : [];
    json(200, { ...publicRow(row), versions });
    return true;
  }

  if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
  if (!canEdit) { json(staff ? 403 : 401, { error: staff ? 'forbidden' : 'unauthenticated' }); return true; }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }

  if (p === '/api/templates') {
    let buf;
    try { buf = await deps.readRaw(MAX_IMAGE); } catch { json(413, { error: 'too_large' }); return true; }
    const mime = sniffImage(buf);
    const declared = String(deps.contentType || '').split(';')[0].trim().toLowerCase();
    if (!mime || (declared && declared !== mime)) { json(400, { error: 'bad_type' }); return true; }
    const q = deps.query;
    const title = cleanTitle((q && q.get('title')) || deps.header('x-zad-title'));
    let visRaw = (q && q.get('visibility')) || deps.header('x-zad-visibility');
    let parsed = '*';
    if (visRaw) { try { parsed = JSON.parse(visRaw); } catch { json(400, { error: 'bad_visibility' }); return true; } }
    const visibility = cleanTemplateVisibility(parsed);
    if (!title || !visibility) { json(400, { error: title ? 'bad_visibility' : 'bad_title' }); return true; }
    const id = 'up-' + randomBytes(8).toString('hex');
    const r = await store.createUploadTemplate({ id, title, visibility, mime, byteSize: buf.length, content: buf, actor });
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

  const arch = /^\/api\/templates\/([a-z0-9-]+)\/archive$/.exec(p);
  if (arch) {
    if (BUILTIN_IDS.has(arch[1])) { json(409, { error: 'builtin' }); return true; }
    const r = await store.archiveTemplate(arch[1], actor);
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
    if (!title || !visibility) { json(400, { error: title ? 'bad_visibility' : 'bad_title' }); return true; }
    const r = await store.addTemplateVersion({ templateId: row.id, title, visibility, actor });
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
