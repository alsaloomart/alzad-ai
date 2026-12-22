/**
 * بذر شعارات مكتبة قسم الإعلام من ملفات الورقة المعتمدة.
 * كل شعار سجل مستقل بمعرّف ثابت. العنوان والملف يُزامَنان من الكتالوج، والألوان المعدَّلة لا تُمس.
 * الشعارات المسحوبة من الكتالوج تُؤرشف ولا تُحذف بايتاتها.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prepareUpload, ZAD_LOGO_COLORS, ZAD_LOGO_GRADIENT } from './logos.mjs';

export const GROWTH_LOGO_COLORS = Object.freeze(['#21AC9F', '#4593A4', '#FFFFFF']);
export const GROWTH_LOGO_GRADIENT = Object.freeze([
  Object.freeze({ color: '#21AC9F', pos: 0 }),
  Object.freeze({ color: '#4593A4', pos: 100 })
]);
/** ألوان شعار ثمين المسحوبة من ملف الشعار: برتقالي، أخضر مريمي، أحمر، كحلي، رصاصي مزرق، ثم الأبيض. */
export const THAMEEN_LOGO_COLORS = Object.freeze(['#F8981C', '#5F8671', '#B71F25', '#1E2859', '#7C87A1', '#FFFFFF']);
/** بطاقات سابقة قُسمت خطأ من القفل الجامع، وتُؤرشف بعد استبدالها. */
export const RETIRED_LOGO_IDS = Object.freeze(['lg-6d65ba8b576fdd91', 'lg-f424f666e3b5642a']);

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

async function preparedFile(dir, item) {
  const buf = await readFile(path.join(dir, item.file));
  const up = await prepareUpload(buf, 'image/png');
  if (up.error) return up;
  /* الشعارات شفافة ومعدّة لإعادة التلوين؛ تنبيه «متعدد الألوان» يخص الصور لا هذه الملفات */
  const analysis = { ...up.analysis, multicolor: false, warnings: (up.analysis.warnings || []).filter((w) => w !== 'multicolor') };
  return { ...up, analysis };
}

export async function seedLibraryLogos(store, root, log) {
  if (!store || typeof store.listLogoRows !== 'function' || typeof store.createLogo !== 'function') {
    return { ok: false, error: 'unavailable', added: 0, skipped: 0 };
  }
  const { dir, catalog } = await loadLogoCatalog(root);
  let rows = await store.listLogoRows();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const titles = new Set(rows.map((r) => r.title));
  let added = 0, updated = 0, skipped = 0, archived = 0;
  for (const item of catalog) {
    if (!item || !/^lg-[0-9a-f]{16}$/.test(item.id) || !item.title || !item.file) { skipped += 1; continue; }
    const up = await preparedFile(dir, item);
    if (up.error) {
      log?.warn?.('logo_seed_bad_file', { id: item.id, error: up.error });
      skipped += 1;
      continue;
    }
    const existing = byId.get(item.id);
    if (existing && !existing.archivedAt) {
      let changed = false;
      const pal = PALETTE[item.palette] || PALETTE.zad;
      const staleThameen = item.palette === 'thameen' && Array.isArray(existing.colors) && existing.colors.length === 1 && String(existing.colors[0]).toUpperCase() === '#FFFFFF';
      const nextColors = staleThameen ? pal.colors() : existing.colors;
      if ((existing.title !== item.title || staleThameen) && typeof store.updateLogo === 'function') {
        const r = await store.updateLogo({
          id: existing.id,
          title: item.title,
          visibility: existing.visibility,
          colors: nextColors,
          gradient: existing.gradient,
          actor: null
        });
        if (r && r.ok) {
          titles.delete(existing.title);
          titles.add(item.title);
          existing.title = item.title;
          existing.colors = nextColors;
          changed = true;
        }
      }
      if (typeof store.getLogoFile === 'function' && typeof store.addLogoVersion === 'function' && existing.versionId) {
        const file = await store.getLogoFile(existing.versionId);
        if (file && Buffer.compare(file.content, up.content) !== 0) {
          const v = await store.addLogoVersion({
            logoId: existing.id, mime: up.mime, byteSize: up.content.length, width: up.width, height: up.height,
            analysis: up.analysis, content: up.content, actor: null
          });
          if (v && v.ok) { existing.versionId = v.versionId; changed = true; }
        }
      }
      if (changed) updated += 1; else skipped += 1;
      continue;
    }
    if (existing || titles.has(item.title)) { skipped += 1; continue; }
    const pal = PALETTE[item.palette] || PALETTE.zad;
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
      analysis: up.analysis,
      content: up.content,
      actor: null
    });
    if (r && r.ok) {
      added += 1;
      titles.add(item.title);
      byId.set(item.id, { id: item.id, title: item.title, versionId: r.versionId, archivedAt: null });
    } else skipped += 1;
  }
  if (typeof store.archiveLogo === 'function') {
    rows = await store.listLogoRows();
    for (const id of RETIRED_LOGO_IDS) {
      const row = rows.find((r) => r.id === id);
      if (!row || row.archivedAt) continue;
      const r = await store.archiveLogo(id, null);
      if (r && r.ok) archived += 1;
    }
  }
  log?.info?.('logo_library_seeded', { added, updated, skipped, archived, total: catalog.length });
  return { ok: true, added, updated, skipped, archived, total: catalog.length };
}
