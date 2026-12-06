/**
 * حراسة آخر مدير نشط. الزمن O(n) والمساحة O(1) حيث n عدد صفوف الدليل (حد القائمة 5000).
 * لا يُسحب دور آخر مدير نشط ولا يُوقف.
 */
export function blocksLastAdmin(list, id, next) {
  const rows = Array.isArray(list) ? list : [];
  const cur = rows.find((s) => s && s.id === id);
  if (!cur || cur.role !== 'admin' || cur.isActive === false) return false;
  const nextRole = next && next.role !== undefined ? next.role : cur.role;
  const nextActive = next && next.isActive !== undefined ? next.isActive !== false : cur.isActive !== false;
  if (nextRole === 'admin' && nextActive) return false;
  let others = 0;
  for (const s of rows) {
    if (s && s.id !== id && s.role === 'admin' && s.isActive !== false) others += 1;
  }
  return others === 0;
}

/** دور الإعلام أو مدير المنصة. عضوية قسم الإعلام وحدها لا تمنح الإدارة. O(1). */
export function hasMediaGrant(staff) {
  return !!(staff && staff.isActive !== false && (staff.role === 'admin' || staff.role === 'media'));
}
