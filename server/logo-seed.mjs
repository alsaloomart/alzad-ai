/**
 * بذر شعارات مكتبة قسم الإعلام من ملفات الورقة المعتمدة.
 * كل شعار سجل مستقل بمعرّف ثابت. إن وُجد العنوان أو المعرّف لا يُعاد الإدراج ولا تُمس الألوان المعدَّلة.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prepareUpload, ZAD_LOGO_COLORS, ZAD_LOGO_GRADIENT } from './logos.mjs';

export const GROWTH_LOGO_COLORS = Object.freeze(['#21AC9F', '#4593A4', '#FFFFFF']);
export const GROWTH_LOGO_GRADIENT = Object.freeze([
  Object.freeze({ color: '#21AC9F', pos: 0 }),
  Object.freeze({ color: '#4593A4', pos: 100 })
]);
export const THAMEEN_LOGO_COLORS = Object.freeze(['#FFFFFF']);

const PALETTE = {
  zad: { colors: () => [...ZAD_LOGO_COLORS], gradient: () => ZAD_LOGO_GRADIENT.map((s) => ({ ...s })) },
  growth: { colors: () => [...GROWTH_LOGO_COLORS], gradient: () => GROWTH_LOGO_GRADIENT.map((s) => ({ ...s })) },
  thameen: { colors: () => [...THAMEEN_LOGO_COLORS], gradient: () => ZAD_LOGO_GRADIENT.map((s) => ({ ...s })) }
};

export async function loadLogoCatalog(root) {
  const dir = path.join(root, 'assets', 'logos', 'library');
  const catalog = JSON.parse(await readFile(path.join(dir, 'catalog.json'), 'utf8'));
  if (!Array.isArray(catalog) || !catalog.length) throw new Error('logo_catalog_empty');
  return { dir, catalog };
}

export async function seedLibraryLogos(store, root, log) {
  if (!store || typeof store.listLogoRows !== 'function' || typeof store.createLogo !== 'function') {
    return { ok: false, error: 'unavailable', added: 0, skipped: 0 };
  }
  const { dir, catalog } = await loadLogoCatalog(root);
  const rows = await store.listLogoRows();
  const ids = new Set(rows.map((r) => r.id));
  const titles = new Set(rows.map((r) => r.title));
  let added = 0, skipped = 0;
  for (const item of catalog) {
    if (!item || !/^lg-[0-9a-f]{16}$/.test(item.id) || !item.title || !item.file) { skipped += 1; continue; }
    if (ids.has(item.id) || titles.has(item.title)) { skipped += 1; continue; }
    const pal = PALETTE[item.palette] || PALETTE.zad;
    const buf = await readFile(path.join(dir, item.file));
    const up = await prepareUpload(buf, 'image/png');
    if (up.error) {
      log?.warn?.('logo_seed_bad_file', { id: item.id, error: up.error });
      skipped += 1;
      continue;
    }
    /* الشعارات شفافة ومعدّة لإعادة التلوين؛ تنبيه «متعدد الألوان» يخص الصور لا هذه الملفات */
    const analysis = { ...up.analysis, multicolor: false, warnings: (up.analysis.warnings || []).filter((w) => w !== 'multicolor') };
    const r = await store.createLogo({
      id: item.id,
      title: item.title,
      visibility: '*',
      colors: pal.colors(),
      gradient: pal.gradient(),
      mime: up.mime,
      byteSize: up.content.length,
      width: up.width,
      height: up.height,
      analysis,
      content: up.content,
      actor: null
    });
    if (r && r.ok) {
      added += 1;
      ids.add(item.id);
      titles.add(item.title);
    } else skipped += 1;
  }
  log?.info?.('logo_library_seeded', { added, skipped, total: catalog.length });
  return { ok: true, added, skipped, total: catalog.length };
}
