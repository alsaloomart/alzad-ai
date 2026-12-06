/**
 * شجرة الإدارات والأقسام الرسمية. التعقيد: التحقق O(1)، وتصفية المعرفة O(n) زمنًا وO(n) مساحة.
 * المعرّفات هي نفسها في الواجهة (AUTH_CONFIG.departmentPermissions).
 */
export const ORG = {
  'dept-care': { type: 'dept', name: 'إدارة الرعاية والتمكين', children: ['sec-care', 'sec-empower'] },
  'sec-care': { type: 'sec', name: 'قسم الرعاية', parent: 'dept-care' },
  'sec-empower': { type: 'sec', name: 'قسم التمكين', parent: 'dept-care' },
  'dept-comm': { type: 'dept', name: 'إدارة الاتصال المؤسسي', children: ['sec-media', 'sec-pr', 'sec-fundraising'] },
  'sec-media': { type: 'sec', name: 'قسم الإعلام', parent: 'dept-comm' },
  'sec-pr': { type: 'sec', name: 'قسم العلاقات والشراكات', parent: 'dept-comm' },
  'sec-fundraising': { type: 'sec', name: 'قسم تنمية الموارد المالية', parent: 'dept-comm' },
  'dept-solidarity': { type: 'dept', name: 'إدارة التكافل المجتمعي', children: ['sec-community', 'sec-volunteer'] },
  'sec-community': { type: 'sec', name: 'القسم المجتمعي', parent: 'dept-solidarity' },
  'sec-volunteer': { type: 'sec', name: 'قسم التطوع', parent: 'dept-solidarity' },
  'dept-performance': { type: 'dept', name: 'إدارة الأداء والنمو', children: ['sec-hr', 'sec-pmo'] },
  'sec-hr': { type: 'sec', name: 'قسم الموارد البشرية', parent: 'dept-performance' },
  'sec-pmo': { type: 'sec', name: 'مكتب المشاريع', parent: 'dept-performance' },
  'dept-growth': { type: 'dept', name: 'إدارة إسناد ونمو', children: [] },
  'dept-admin': { type: 'dept', name: 'إدارة الشؤون الإدارية', children: ['sec-it'] },
  'sec-it': { type: 'sec', name: 'القسم التقني', parent: 'dept-admin' },
  'dept-finance': { type: 'dept', name: 'إدارة الشؤون المالية', children: [] },
  'dept-thameen': { type: 'dept', name: 'إدارة ثمين', children: [] }
};

const ID_RE = /^[a-z0-9-]{1,40}$/;

/** إدارة بلا أقسام، أو قسم تابع للإدارة المختارة. وإلا null. */
export function resolveChoice(department, section) {
  const dept = typeof department === 'string' ? department : '';
  const sec = typeof section === 'string' ? section : '';
  if (!ID_RE.test(dept) || (sec && !ID_RE.test(sec))) return null;
  const node = ORG[dept];
  if (!node || node.type !== 'dept') return null;
  const children = node.children || [];
  if (children.length) return children.includes(sec) ? sec : null;
  return sec ? null : dept;
}

export function isSessionScope(id) {
  const node = ORG[id];
  if (!node) return false;
  if (node.type === 'sec') return true;
  return node.type === 'dept' && !(node.children || []).length;
}

export function departmentsForForm() {
  return Object.entries(ORG).filter(([, n]) => n.type === 'dept').map(([id, n]) => ({
    id,
    name: n.name,
    children: (n.children || []).map((cid) => ({ id: cid, name: ORG[cid].name }))
  }));
}

function asList(departments) {
  if (departments === '*' || departments === 'all' || departments === 'admin') return '*';
  if (Array.isArray(departments)) return departments.filter((x) => typeof x === 'string');
  if (typeof departments === 'string' && departments.trim()) return [departments.trim()];
  return [];
}

export function staffSeesAll(staff) {
  if (!staff) return false;
  if (staff.role === 'admin' || staff.role === 'media') return true;
  const d = asList(staff.departments);
  if (d === '*') return true;
  // قسم الإعلام مفتوح الصلاحيات (يضيف القوالب لكل الأقسام). لا يصل إلى هنا إلا من صف art_staff.
  return Array.isArray(d) && d.some((id) => id === '*' || id === 'all' || id === 'sec-media');
}

/** نطاقات المحتوى: العام + المعرّف المختار، وأبناء الإدارة إن كان الاختيار إدارة كاملة. */
export function contentScopes(departments) {
  const set = new Set(['general']);
  const list = asList(departments);
  if (list === '*') return '*';
  for (const id of list) {
    const node = ORG[id];
    if (!node) continue;
    set.add(id);
    if (node.type === 'dept') for (const c of node.children || []) set.add(c);
  }
  return set;
}

function scopesOf(entry) {
  const sc = entry && entry.scope != null ? entry.scope : 'general';
  return Array.isArray(sc) ? sc : [sc];
}

function inScopes(entry, scopes) {
  return scopesOf(entry).some((s) => s === 'general' || scopes.has(s));
}

/** نسخة المعرفة التي يجوز لهذه الجلسة. الوصول الكامل يُعيد الكائن كما هو. */
export function scopeKnowledge(kb, staff) {
  if (!kb || typeof kb !== 'object') return kb;
  if (staffSeesAll(staff)) return kb;
  const scopes = contentScopes(staff && staff.departments);
  const templates = {};
  const src = kb.departmentTemplates && typeof kb.departmentTemplates === 'object' ? kb.departmentTemplates : {};
  for (const [id, block] of Object.entries(src)) {
    if (id.startsWith('_') || !scopes.has(id)) continue;
    templates[id] = block;
  }
  return {
    version: kb.version,
    updated: kb.updated,
    locale: kb.locale,
    associationInfo: kb.associationInfo,
    systemInstructions: kb.systemInstructions,
    entries: (kb.entries || []).filter((e) => e && e.enabled !== false && inScopes(e, scopes)),
    departmentTemplates: templates,
    reportSource: kb.reportSource
  };
}

/**
 * هل يطابق القسم المختار في شاشة الدخول قسم الموظف في دليل art_staff؟
 * المشرف وقسم الإعلام يدخلان من أي قسم. غيرهم: القسم المختار يجب أن يكون من أقسامهم
 * (أو تابعًا لإدارة مسجلين فيها كاملة). بلا صف في الدليل لا يطابق أي قسم.
 */
export function staffMatchesChoice(staff, scopeId) {
  if (!staff || !isSessionScope(scopeId)) return false;
  if (staffSeesAll(staff)) return true;
  const scopes = contentScopes(staff.departments);
  return scopes === '*' || scopes.has(scopeId);
}
