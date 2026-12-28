/**
 * إدارة الموظفين من داخل المنصة: لمدير المنصة فقط (دور admin في art_staff).
 * يعرض طلبات الانضمام ودليل الموظفين، ويعتمد/يرفض/يضيف/يعدّل/يحذف، ويصدّر الدليل ملف CSV يفتحه إكسل.
 * كل طلب يُفحص فيه دور الجلسة من القاعدة، والتعديلات تشترط نفس الأصل وترويسة x-requested-with: zad.
 */
import { ORG, departmentsForForm } from './departments.mjs';
import { blocksLastAdmin } from './authz.mjs';
import { syncVisibility } from './templates.mjs';

export const ROLES = ['admin', 'media', 'brand', 'relations', 'ai', 'staff'];
const ROLE_AR = { admin: 'مدير المنصة', media: 'الإعلام', brand: 'الهوية', relations: 'العلاقات', ai: 'الذكاء الاصطناعي', staff: 'موظف' };
const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* القوالب والأدوات التي يحدد مدير المنصة من يراها. المعرّفات نفسها في الواجهة (data-v). */
export const VIS_TOOLS = [
  'cert', 'condo', 'welcome-back', 'new-staff', 'new-staff-v', 'newborn', 'prof-cert', 'endcard', 'qr', 'wa-dp', 'monthly', 'thameen-job',
  'about', 'lguide', 'colors', 'font', 'logo', 'icons', 'lgm', 'motion', 'mlib', 'counter', 'pptx', 'prompt',
  'audio', 'logos'
];

/** صلاحيات الظهور: { أداة: '*' (كل الموظفين) | [معرّفات أقسام/إدارات] }. الأداة الغائبة تبقى على الإعداد الافتراضي. */
export function cleanVisibility(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = {};
  for (const [tool, v] of Object.entries(input)) {
    if (!VIS_TOOLS.includes(tool)) return null;
    if (v === '*') { out[tool] = '*'; continue; }
    if (!Array.isArray(v) || v.length > 30) return null;
    const ids = [...new Set(v.map(String))];
    if (ids.some((id) => !ORG[id])) return null;
    out[tool] = ids;
  }
  return out;
}

export async function readVisibility(store) {
  if (!store || typeof store.getSetting !== 'function') return {};
  try { return cleanVisibility(await store.getSetting('visibility')) || {}; } catch { return {}; }
}

export const isAdmin = (staff) => !!(staff && staff.isActive !== false && staff.role === 'admin');

/** يتحقق من بيانات موظف واردة من الواجهة ويعيدها مطبّعة، أو { error }. */
export function cleanStaffInput(body, { partial = false, current = null } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const pick = (k) => (b[k] === undefined && current ? current[k] : b[k]);
  const email = String(pick('email') ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: 'bad_email' };
  const name = String(pick('name') ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 120) return { error: 'bad_name' };
  const role = String(pick('role') ?? 'staff');
  if (!ROLES.includes(role)) return { error: 'bad_role' };
  let departments = pick('departments');
  if (departments === '*' || role === 'admin') departments = '*';
  else {
    if (!Array.isArray(departments)) return { error: 'bad_departments' };
    departments = [...new Set(departments.map(String))];
    if (departments.length > 20 || departments.some((id) => !ORG[id])) return { error: 'bad_departments' };
    if (!departments.length && role === 'staff') return { error: 'bad_departments' };
  }
  let isActive = pick('isActive');
  isActive = isActive === undefined ? true : isActive === true;
  if (partial && b.isActive !== undefined && typeof b.isActive !== 'boolean') return { error: 'bad_active' };
  return { email, name, role, departments, isActive };
}

const scopeName = (id) => (id === '*' ? 'كل الإدارات والأقسام' : (ORG[id] && ORG[id].name) || id || '');
const deptOf = (id) => {
  const n = ORG[id];
  if (!n) return '';
  return n.type === 'sec' && n.parent ? ORG[n.parent].name : n.name;
};

/** الدليل بصيغة CSV (UTF-8 مع BOM حتى يفتحه إكسل بالعربية). يُحيَّد ما يبدأ بـ = + - @ لمنع حقن الصيغ. */
export function staffCsv(staff) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const rows = [['الاسم', 'الإيميل', 'الإدارة', 'القسم', 'الصلاحية', 'الحالة']];
  for (const s of staff) {
    const list = s.departments === '*' ? ['*'] : (Array.isArray(s.departments) && s.departments.length ? s.departments : ['']);
    for (const id of list) {
      const n = ORG[id];
      const dept = id === '*' ? 'كل الإدارات' : deptOf(id);
      const sec = id === '*' ? '' : n && n.type === 'sec' ? n.name : 'الإدارة كاملة';
      rows.push([s.name, s.email, dept, sec, ROLE_AR[s.role] || s.role, s.isActive ? 'نشط' : 'موقوف']);
    }
  }
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/**
 * يعالج مسارات /api/admin/*. يعيد true إن عالج الطلب.
 * deps: { store, staff (الجلسة الحالية أو null), sameOrigin, readJson, json, send }
 */
export async function handleAdmin(p, method, deps) {
  const { store, staff, json, send } = deps;
  if (!p.startsWith('/api/admin/')) return false;
  if (!store || !staff) { json(401, { error: 'unauthenticated' }); return true; }
  if (!isAdmin(staff)) { json(403, { error: 'forbidden' }); return true; }

  if (method === 'GET' && p === '/api/admin/staff') {
    const [list, requests] = await Promise.all([store.listStaff(), store.listRequests()]);
    const mw = deps.muwahid || null;
    const links = mw && typeof store.listIdentityLinks === 'function' ? await store.listIdentityLinks(mw.issuer) : [];
    /* مرشحو الربط لطلب موحّد: موظفون بالبريد نفسه (للعرض فقط؛ المدير هو من يقرر الربط). */
    const candidates = (email) => (email ? list.filter((s) => String(s.email).toLowerCase() === String(email).toLowerCase()).map((s) => ({ id: s.id, name: s.name, isActive: s.isActive })) : []);
    json(200, {
      me: staff.id,
      staff: list,
      muwahid: mw ? { enabled: true, trustEmail: mw.trustEmail, kid: mw.kid, thumbprint: mw.thumbprint, redirectUri: mw.redirectUri, startUrl: mw.startUrl, links } : { enabled: false },
      requests: requests.map((r) => {
        const provider = mw && r.issuer === mw.issuer ? 'muwahid' : 'entra';
        return { ...r, provider, scopeName: scopeName(r.scopeId), deptName: deptOf(r.scopeId), candidates: provider === 'muwahid' ? candidates(r.email) : [] };
      }),
      departments: departmentsForForm(),
      roles: ROLES.map((id) => ({ id, name: ROLE_AR[id] }))
    });
    return true;
  }
  if (method === 'GET' && p === '/api/admin/audit') {
    const limit = deps.query ? Number(deps.query.get('limit')) : 100;
    const events = typeof store.listAudit === 'function' ? await store.listAudit(limit) : [];
    json(200, { events });
    return true;
  }
  if (method === 'GET' && p === '/api/admin/staff.csv') {
    const list = await store.listStaff();
    send(200, staffCsv(list), 'text/csv; charset=utf-8', {
      'Cache-Control': 'no-store',
      'Content-Disposition': "attachment; filename=\"alzad-staff.csv\"; filename*=UTF-8''%D8%AF%D9%84%D9%8A%D9%84-%D8%A7%D9%84%D9%85%D9%88%D8%B8%D9%81%D9%8A%D9%86.csv"
    });
    return true;
  }

  if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }
  if (p === '/api/admin/visibility') {
    let b;
    try { b = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
    const v = cleanVisibility(b && b.visibility);
    if (!v) { json(400, { error: 'bad_visibility' }); return true; }
    await store.setSetting('visibility', v);
    try { await syncVisibility(store, v, { id: staff.id, email: staff.email }); } catch { /* السجل يُحدَّث عند توفر الجدول */ }
    json(200, { ok: true, visibility: v });
    return true;
  }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }
  let body;
  try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }

  const reply = (r) => json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, r);

    if (p === '/api/admin/staff') {
    const v = cleanStaffInput(body);
    if (v.error) { json(400, v); return true; }
    reply(await store.createStaff(v, { id: staff.id, email: staff.email }));
    return true;
  }

  let m = /^\/api\/admin\/staff\/([^/]+)(\/delete)?$/.exec(p);
  if (m) {
    const id = m[1];
    if (!UUID_RE.test(id)) { json(404, { error: 'not_found' }); return true; }
    const self = id === staff.id;
    const list = await store.listStaff();
    if (m[2]) {
      if (self) { json(409, { error: 'self' }); return true; }
      const target = list.find((s) => s.id === id);
      if (!target) { json(404, { error: 'not_found' }); return true; }
      if (blocksLastAdmin(list, id, { role: target.role, isActive: false })) { json(409, { error: 'last_admin' }); return true; }
      reply(await store.deleteStaff(id, { id: staff.id, email: staff.email }));
      return true;
    }
    const cur = list.find((s) => s.id === id);
    if (!cur) { json(404, { error: 'not_found' }); return true; }
    const v = cleanStaffInput(body, { partial: true, current: cur });
    if (v.error) { json(400, v); return true; }
    if (self && (v.role !== 'admin' || !v.isActive)) { json(409, { error: 'self' }); return true; }
    if (blocksLastAdmin(list, id, v)) { json(409, { error: 'last_admin' }); return true; }
    reply(await store.updateStaff(id, v, { id: staff.id, email: staff.email }));
    return true;
  }

  m = /^\/api\/admin\/requests\/([^/]+)\/link$/.exec(p);
  if (m) {
    const id = m[1];
    const staffId = body && typeof body.staffId === 'string' ? body.staffId : '';
    if (!UUID_RE.test(id) || !UUID_RE.test(staffId)) { json(404, { error: 'not_found' }); return true; }
    if (typeof store.linkRequestToStaff !== 'function') { json(404, { error: 'not_found' }); return true; }
    reply(await store.linkRequestToStaff(id, staffId, { id: staff.id, email: staff.email }));
    return true;
  }

  m = /^\/api\/admin\/muwahid\/links\/([^/]+)\/unlink$/.exec(p);
  if (m) {
    const id = m[1];
    if (!deps.muwahid || !UUID_RE.test(id) || typeof store.unlinkIdentity !== 'function') { json(404, { error: 'not_found' }); return true; }
    reply(await store.unlinkIdentity(id, deps.muwahid.issuer, { id: staff.id, email: staff.email }));
    return true;
  }

  m = /^\/api\/admin\/requests\/([^/]+)\/(approve|reject)$/.exec(p);
  if (m) {
    const id = m[1];
    if (!UUID_RE.test(id)) { json(404, { error: 'not_found' }); return true; }
    if (m[2] === 'reject') { reply(await store.rejectRequest(id, { id: staff.id, email: staff.email })); return true; }
    const req = (await store.listRequests()).find((r) => r.id === id);
    if (!req) { json(404, { error: 'not_found' }); return true; }
    const v = cleanStaffInput({
      email: req.email || '',
      name: body.name !== undefined ? body.name : (req.name || req.email || ''),
      role: body.role !== undefined ? body.role : 'staff',
      departments: body.departments !== undefined ? body.departments : (req.scopeId ? [req.scopeId] : [])
    });
    if (v.error) { json(400, v); return true; }
    reply(await store.approveRequest(id, v, { id: staff.id, email: staff.email }));
    return true;
  }

  json(404, { error: 'not_found' });
  return true;
}
