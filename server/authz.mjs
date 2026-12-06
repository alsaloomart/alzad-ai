/**
 * تفويض مركزي لكل مسار يقدّم بيانات محمية.
 * اختيار الإدارة على الشاشة لا يدخل هذه الدوال؛ المصدر صف art_staff فقط.
 * التعقيد: O(d) زمنًا وO(d) مساحة، وd عدد معرّفات الإدارات في الصف (ثابت صغير).
 */
import { scopesForStaff } from './departments.mjs';

export function hasMediaGrant(staff) {
  return !!(staff && staff.isActive !== false && (staff.role === 'admin' || staff.role === 'media'));
}

export function isSystemAdmin(staff) {
  return !!(staff && staff.isActive !== false && staff.role === 'admin');
}

function deny(staff) {
  return staff && staff.isActive !== false
    ? { allow: false, status: 403, error: 'forbidden' }
    : { allow: false, status: 401, error: 'unauthenticated' };
}

/**
 * action: session | knowledge | templates.read | templates.manage | staff.admin
 * المعرفة للزائر تبقى النسخة العامة. الموظف بلا صف دليل يُقيَّد بنطاق baseline.
 */
export function authorize(staff, action) {
  const active = staff && staff.isActive !== false ? staff : null;
  switch (action) {
    case 'session':
      return active ? { allow: true, staff: active } : { allow: false, status: 401, error: 'unauthenticated' };
    case 'knowledge':
      if (!active) return { allow: true, mode: 'public' };
      return { allow: true, mode: 'scoped', scopes: scopesForStaff(active), staff: active };
    case 'templates.read':
      return { allow: true, scopes: scopesForStaff(active), staff: active };
    case 'templates.manage':
      return hasMediaGrant(active) ? { allow: true, staff: active } : deny(active);
    case 'staff.admin':
      return isSystemAdmin(active) ? { allow: true, staff: active } : deny(active);
    default:
      return { allow: false, status: 403, error: 'forbidden' };
  }
}

/** القالب العام (all) ظاهر للجميع. غير ذلك: تقاطع مع نطاق الجلسة. المشرف والإعلام نطاقهم '*'. */
export function templateVisible(allowed, scopes) {
  if (allowed === 'all' || allowed === '*') return true;
  if (scopes === '*') return true;
  if (!scopes || typeof scopes.has !== 'function' || !Array.isArray(allowed)) return false;
  return allowed.some((id) => scopes.has(id));
}

export async function recordAudit(store, event) {
  if (!store || typeof store.appendAudit !== 'function' || !event || typeof event.action !== 'string') return;
  try { await store.appendAudit(event); } catch { /* السجل لا يُفشل الطلب */ }
}
