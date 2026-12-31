/**
 * قالب إعلان وظيفي لإدارة ثمين.
 * الصلاحية الافتراضية: مدير النظام، أو قسم الموارد البشرية، أو عضوية إدارة ثمين.
 * لا يوجد في الدليل دور مستقل باسم مدير ثمين ولا حقل مسمى وظيفي، فعضوية dept-thameen هي أقرب ربط.
 * departments = '*' تعني رؤية كل الأقسام وليست دور مدير، فلا تمنح هذا القالب وحدها.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readVisibility } from './admin.mjs';

export const THAMEEN_JOB_ID = 'thameen-job';
export const THAMEEN_JOB_SCOPES = ['sec-hr', 'dept-thameen'];

function departmentList(departments) {
  if (departments === '*' || departments === 'all' || departments === 'admin') return '*';
  if (Array.isArray(departments)) return departments.filter((x) => typeof x === 'string');
  if (typeof departments === 'string' && departments.trim()) return [departments.trim()];
  return [];
}

function matchesScopes(staff, scopes) {
  const departments = departmentList(staff.departments);
  if (departments === '*') return false;
  return scopes.some((id) => departments.includes(id));
}

/**
 * visibility: undefined = الافتراضي، '*' = كل الموظفين المسجّلين، أو قائمة أقسام.
 * المدير يرى القالب دائمًا. دور الإعلام و'*' لا يكفيان وحدهما.
 */
export function canAccessThameenJob(staff, visibility) {
  if (!staff || staff.isActive === false) return false;
  if (staff.role === 'admin') return true;
  if (visibility === '*') return true;
  if (Array.isArray(visibility)) return matchesScopes(staff, visibility);
  return matchesScopes(staff, THAMEEN_JOB_SCOPES);
}

export function normalizeAssetRel(rel) {
  const raw = String(rel || '').replace(/\\/g, '/');
  const parts = [];
  raw.split('/').forEach((part) => {
    if (!part || part === '.') return;
    if (part === '..') parts.pop();
    else parts.push(part);
  });
  return parts.join('/');
}

export function isThameenJobAsset(rel) {
  const n = normalizeAssetRel(rel);
  return n === 'thameen-job/base.png' || n === 'thameen-job/reference.png';
}

async function effectiveVisibility(deps) {
  if (deps.visibility !== undefined) return deps.visibility;
  if (!deps.store) return undefined;
  const vis = await readVisibility(deps.store);
  return Object.prototype.hasOwnProperty.call(vis, THAMEEN_JOB_ID) ? vis[THAMEEN_JOB_ID] : undefined;
}

function draftEmail(staff) {
  return String(staff && staff.email || '').trim().toLowerCase();
}

const DRAFT_TEXT_MAX = 2000;
const DRAFT_IMAGE_MAX = 900000;
const DRAFT_JSON_MAX = 64 * 1024;
const DRAFT_JSON_IMAGE_MAX = 960 * 1024;
const DRAFT_KEYS_MAX = 80;
const DRAFT_LIST_MAX = 200;
const DRAFT_NODES_MAX = 4000;
const DRAFT_DEPTH_MAX = 12;

function inspectDraftValue(value, key, depth, acc) {
  if (depth > DRAFT_DEPTH_MAX) return 'bad_draft';
  acc.nodes += 1;
  if (acc.nodes > DRAFT_NODES_MAX) return 'draft_too_large';
  if (typeof value === 'string') {
    const image = key === 'image' && value.startsWith('data:image/');
    if (value.length > (image ? DRAFT_IMAGE_MAX : DRAFT_TEXT_MAX)) return 'draft_too_large';
    if (image) acc.hasImage = true;
    return null;
  }
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return null;
  if (Array.isArray(value)) {
    if (value.length > DRAFT_LIST_MAX) return 'draft_too_large';
    for (const item of value) {
      const err = inspectDraftValue(item, key, depth + 1, acc);
      if (err) return err;
    }
    return null;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length > DRAFT_KEYS_MAX) return 'draft_too_large';
    for (const k of keys) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return 'bad_draft';
      const err = inspectDraftValue(value[k], k, depth + 1, acc);
      if (err) return err;
    }
    return null;
  }
  return 'bad_draft';
}

/** حدود المسودة: نص كل حقل، وعدد العقد، وحجم JSON. التعقيد O(n) زمنًا ومساحة لحجم المسودة n. */
export function validateThameenJobDraft(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return 'bad_draft';
  let json;
  try { json = JSON.stringify(draft); } catch { return 'bad_draft'; }
  if (typeof json !== 'string') return 'bad_draft';
  const acc = { nodes: 0, hasImage: false };
  const err = inspectDraftValue(draft, '', 0, acc);
  if (err) return err;
  const max = acc.hasImage ? DRAFT_JSON_IMAGE_MAX : DRAFT_JSON_MAX;
  if (Buffer.byteLength(json) > max) return 'draft_too_large';
  return null;
}

export async function handleThameenJob(p, method, deps) {
  if (p !== '/api/thameen-job' && !p.startsWith('/api/thameen-job/')) return false;
  const staff = deps.staff;
  if (!staff) {
    deps.json(401, { error: 'unauthenticated' });
    return true;
  }
  const visibility = await effectiveVisibility(deps);
  if (!canAccessThameenJob(staff, visibility)) {
    deps.json(403, { error: 'forbidden' });
    return true;
  }
  if (p === '/api/thameen-job/draft') {
    const email = draftEmail(staff);
    if (!email) {
      deps.json(400, { error: 'no_email' });
      return true;
    }
    if (!deps.store || typeof deps.store.getThameenJobDraft !== 'function') {
      deps.json(503, { error: 'draft_store_unavailable' });
      return true;
    }
    if (method === 'GET' || method === 'HEAD') {
      const data = await deps.store.getThameenJobDraft(email);
      deps.json(200, { draft: data || null });
      return true;
    }
    if (method === 'PUT' || method === 'POST') {
      if (deps.sameOrigin === false) {
        deps.json(403, { error: 'forbidden' });
        return true;
      }
      let body;
      try { body = await deps.readJson(); } catch { deps.json(400, { error: 'bad_body' }); return true; }
      if (!body || typeof body !== 'object' || !body.draft || typeof body.draft !== 'object') {
        deps.json(400, { error: 'bad_draft' });
        return true;
      }
      const draftErr = validateThameenJobDraft(body.draft);
      if (draftErr) {
        deps.json(400, { error: draftErr });
        return true;
      }
      try {
        await deps.store.setThameenJobDraft(email, body.draft);
      } catch {
        deps.json(500, { error: 'draft_save_failed' });
        return true;
      }
      deps.json(200, { ok: true });
      return true;
    }
    deps.json(405, { error: 'method_not_allowed' });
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
