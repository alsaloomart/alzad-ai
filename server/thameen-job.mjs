/**
 * قالب إعلان وظيفي لإدارة ثمين.
 * الصلاحية: مدير النظام، أو قسم الموارد البشرية، أو إدارة ثمين.
 * دور الإعلام وحده لا يكفي. الزائر مرفوض.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const THAMEEN_JOB_ID = 'thameen-job';
export const THAMEEN_JOB_SCOPES = ['sec-hr', 'dept-thameen'];

function departmentList(departments) {
  if (departments === '*' || departments === 'all' || departments === 'admin') return '*';
  if (Array.isArray(departments)) return departments.filter((x) => typeof x === 'string');
  if (typeof departments === 'string' && departments.trim()) return [departments.trim()];
  return [];
}

/** الموارد البشرية = sec-hr، ومدير ثمين = عضوية إدارة ثمين لأن دور المدير غير موجود مستقلًا. */
export function canAccessThameenJob(staff) {
  if (!staff || staff.isActive === false) return false;
  if (staff.role === 'admin') return true;
  const departments = departmentList(staff.departments);
  if (departments === '*') return true;
  return THAMEEN_JOB_SCOPES.some((id) => departments.includes(id));
}

export function isThameenJobAsset(rel) {
  const n = String(rel || '').replace(/\\/g, '/');
  return n === 'thameen-job/base.png' || n === 'thameen-job/reference.png';
}

export async function handleThameenJob(p, method, deps) {
  if (p !== '/api/thameen-job' && !p.startsWith('/api/thameen-job/')) return false;
  const staff = deps.staff;
  if (!staff) {
    deps.json(401, { error: 'unauthenticated' });
    return true;
  }
  if (!canAccessThameenJob(staff)) {
    deps.json(403, { error: 'forbidden' });
    return true;
  }
  if (method !== 'GET' && method !== 'HEAD') {
    deps.json(405, { error: 'method_not_allowed' });
    return true;
  }
  if (p === '/api/thameen-job') {
    deps.json(200, {
      id: THAMEEN_JOB_ID,
      title: 'قالب إعلان وظيفي',
      department: 'dept-thameen',
      category: 'الإعلانات الوظيفية',
      width: 1440,
      height: 2560,
      artwork: '/api/thameen-job/artwork'
    });
    return true;
  }
  if (p === '/api/thameen-job/artwork') {
    const file = path.join(deps.root, 'assets', 'thameen-job', 'base.png');
    const buf = readFileSync(file);
    deps.send(200, method === 'HEAD' ? '' : buf, 'image/png', {
      'Cache-Control': 'private, no-store',
      'Content-Length': buf.length
    });
    return true;
  }
  deps.json(404, { error: 'not_found' });
  return true;
}
