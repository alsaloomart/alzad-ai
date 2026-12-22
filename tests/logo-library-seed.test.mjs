/** بذر شعارات ورقة المشاريع: كتالوج كامل، ملفات شفافة، وألوان إسناد/ثمين دون تكرار. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { seedLibraryLogos, loadLogoCatalog, GROWTH_LOGO_COLORS, GROWTH_LOGO_GRADIENT, THAMEEN_LOGO_COLORS } from '../server/logo-seed.mjs';
import { ZAD_LOGO_COLORS, ZAD_LOGO_GRADIENT } from '../server/logos.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('كتالوج ورقة الشعارات: كل ملف موجود وشفاف وبلا تكرار عنوان', async () => {
  const { dir, catalog } = await loadLogoCatalog(root);
  assert.equal(catalog.length, 32);
  const titles = new Set(), ids = new Set();
  for (const item of catalog) {
    assert.match(item.id, /^lg-[0-9a-f]{16}$/);
    assert.ok(item.title && item.file && item.slug);
    assert.ok(['zad', 'growth', 'thameen'].includes(item.palette), item.title);
    assert.equal(ids.has(item.id), false, item.id);
    assert.equal(titles.has(item.title), false, item.title);
    ids.add(item.id); titles.add(item.title);
    const fp = path.join(dir, item.file);
    assert.equal(existsSync(fp), true, item.file);
    const meta = await sharp(fp).metadata();
    assert.equal(meta.format, 'png');
    assert.equal(meta.hasAlpha, true, item.file);
    const { data, info } = await sharp(fp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparent = 0, opaque = 0;
    for (let i = 0; i < info.width * info.height; i += 1) {
      if (data[i * 4 + 3] < 12) transparent += 1;
      else opaque += 1;
    }
    assert.ok(transparent > 20, item.file + ' بلا خلفية شفافة');
    assert.ok(opaque > 20, item.file + ' بلا رسم');
  }
  const growth = catalog.filter((x) => x.palette === 'growth').map((x) => x.title).sort();
  const thameen = catalog.filter((x) => x.palette === 'thameen').map((x) => x.title).sort();
  assert.deepEqual(growth, ['إسناد ونمو', 'برنامج مُعين', 'مُعين', 'مُعين | إسناد ونمو'].sort());
  assert.deepEqual(thameen, ['ثمين THAMEEN', 'رمز ثمين'].sort());
});

test('البذر يضيف كل شعار مرة واحدة بألوانه', async () => {
  const logos = [];
  const store = {
    async listLogoRows() { return logos.map((l) => ({ ...l })); },
    async createLogo(row) { logos.push({ ...row, archivedAt: null }); return { ok: true, id: row.id }; }
  };
  const first = await seedLibraryLogos(store, root);
  assert.equal(first.ok, true);
  assert.equal(first.added, 32);
  assert.equal(logos.length, 32);
  const again = await seedLibraryLogos(store, root);
  assert.equal(again.added, 0);
  assert.equal(logos.length, 32);
  const byTitle = Object.fromEntries(logos.map((l) => [l.title, l]));
  assert.deepEqual(byTitle['إطعام الطعام'].colors, ZAD_LOGO_COLORS);
  assert.deepEqual(byTitle['إطعام الطعام'].gradient, ZAD_LOGO_GRADIENT);
  assert.deepEqual(byTitle['إسناد ونمو'].colors, [...GROWTH_LOGO_COLORS]);
  assert.deepEqual(byTitle['مُعين'].gradient, GROWTH_LOGO_GRADIENT.map((s) => ({ ...s })));
  assert.deepEqual(byTitle['ثمين THAMEEN'].colors, [...THAMEEN_LOGO_COLORS]);
  assert.deepEqual(byTitle['رمز ثمين'].colors, [...THAMEEN_LOGO_COLORS]);
  assert.equal(byTitle['جمعية الزاد | الشعار'].mime, 'image/png');
  assert.deepEqual(byTitle['زكاة الفطر'].analysis.warnings, []);
});

test('واجهة المكتبة تعرض لوحة كل شعار ولا تحقن خمسة الزاد في إسناد وثمين', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /palette: swatches/);
  assert.match(html, /rot\.palette==='growth'/);
  assert.match(html, /LG_GROWTH_COLORS=\['#21AC9F','#4593A4','#FFFFFF'\]/);
});
