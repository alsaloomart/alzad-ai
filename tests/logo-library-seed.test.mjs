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
  assert.equal(catalog.length, 31);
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
  assert.deepEqual(growth, ['إسناد ونمو', 'مُعين', 'برنامج مُعين | إسناد ونمو'].sort());
  assert.deepEqual(thameen, ['ثمين THAMEEN', 'رمز ثمين'].sort());
  for (const title of ['عمرة الخير', 'غراس', 'فرحة', 'الإفطار السيار', 'ابتلت العروق', 'تفقّدهم الشتوية', 'تفقّدهم الدراسية', 'مراسي', 'أحبتي', 'نادي التكافل', 'حصيف', 'أثر']) {
    assert.equal(titles.has(title), true, title);
  }
  for (const stale of ['إطعام الطعام', 'سقيا', 'فرحة يتيم', 'الإفطار السنوي', 'بيت العروس', 'تتقدّم الشتوية', 'تتقدّم الدراسية', 'مرابي', 'أضحيتي', 'أيام التطوع', 'حنيف', 'رشاد', 'برنامج مُعين', 'مُعين | إسناد ونمو']) {
    assert.equal(titles.has(stale), false, stale);
  }
});

test('البذر يضيف كل شعار مرة واحدة بألوانه', async () => {
  const logos = [];
  const versions = [];
  let seq = 0;
  const store = {
    async listLogoRows() { return logos.map((l) => ({ ...l })); },
    async createLogo(row) {
      const versionId = ++seq;
      versions.push({ id: versionId, content: row.content });
      logos.push({ ...row, versionId, archivedAt: null });
      return { ok: true, id: row.id, versionId };
    },
    async updateLogo({ id, title, visibility, colors, gradient }) {
      const row = logos.find((l) => l.id === id && !l.archivedAt);
      if (!row) return { ok: false, error: 'not_found' };
      Object.assign(row, { title, visibility, colors, gradient });
      return { ok: true, id };
    },
    async getLogoFile(versionId) {
      const v = versions.find((x) => x.id === versionId);
      return v ? { mime: 'image/png', content: v.content, analysis: {} } : null;
    },
    async addLogoVersion({ logoId, content }) {
      const row = logos.find((l) => l.id === logoId && !l.archivedAt);
      if (!row) return { ok: false, error: 'not_found' };
      const versionId = ++seq;
      versions.push({ id: versionId, content });
      row.versionId = versionId;
      row.content = content;
      return { ok: true, id: logoId, versionId };
    },
    async archiveLogo(id) {
      const row = logos.find((l) => l.id === id && !l.archivedAt);
      if (!row) return { ok: false, error: 'not_found' };
      row.archivedAt = 1;
      return { ok: true, archived: true };
    }
  };
  const first = await seedLibraryLogos(store, root);
  assert.equal(first.ok, true);
  assert.equal(first.added, 31);
  assert.equal(logos.filter((l) => !l.archivedAt).length, 31);
  const again = await seedLibraryLogos(store, root);
  assert.equal(again.added, 0);
  assert.equal(logos.filter((l) => !l.archivedAt).length, 31);
  const byTitle = Object.fromEntries(logos.filter((l) => !l.archivedAt).map((l) => [l.title, l]));
  assert.deepEqual(byTitle['عمرة الخير'].colors, ZAD_LOGO_COLORS);
  assert.deepEqual(byTitle['عمرة الخير'].gradient, ZAD_LOGO_GRADIENT);
  assert.deepEqual(byTitle['إسناد ونمو'].colors, [...GROWTH_LOGO_COLORS]);
  assert.deepEqual(byTitle['مُعين'].gradient, GROWTH_LOGO_GRADIENT.map((s) => ({ ...s })));
  assert.deepEqual(byTitle['ثمين THAMEEN'].colors, [...THAMEEN_LOGO_COLORS]);
  assert.deepEqual(byTitle['رمز ثمين'].colors, [...THAMEEN_LOGO_COLORS]);
  assert.deepEqual([...THAMEEN_LOGO_COLORS], ['#F8981C', '#5F8671', '#B71F25', '#1E2859', '#7C87A1', '#FFFFFF']);
  assert.equal(byTitle['جمعية الزاد | الشعار'].mime, 'image/png');
  assert.equal(byTitle['برنامج مُعين | إسناد ونمو'].mime, 'image/png');
  assert.deepEqual(byTitle['زكاة الفطر'].analysis.warnings, []);
});

test('البذر يصحّح العناوين القديمة ويؤرشف البطاقتين المقسومتين', async () => {
  const logos = [
    { id: 'lg-9c8cfb408e67bac9', title: 'إطعام الطعام', visibility: '*', colors: [...ZAD_LOGO_COLORS], gradient: ZAD_LOGO_GRADIENT.map((s) => ({ ...s })), versionId: 1, archivedAt: null },
    { id: 'lg-6d65ba8b576fdd91', title: 'برنامج مُعين', visibility: '*', colors: ['#21AC9F'], gradient: GROWTH_LOGO_GRADIENT.map((s) => ({ ...s })), versionId: 2, archivedAt: null },
    { id: 'lg-f424f666e3b5642a', title: 'مُعين | إسناد ونمو', visibility: '*', colors: ['#21AC9F'], gradient: GROWTH_LOGO_GRADIENT.map((s) => ({ ...s })), versionId: 3, archivedAt: null }
  ];
  const store = {
    async listLogoRows() { return logos.map((l) => ({ ...l })); },
    async createLogo(row) { logos.push({ ...row, versionId: logos.length + 10, archivedAt: null }); return { ok: true, id: row.id, versionId: logos.length + 10 }; },
    async updateLogo({ id, title }) { const row = logos.find((l) => l.id === id); row.title = title; return { ok: true, id }; },
    async getLogoFile() { return { content: Buffer.from('old'), mime: 'image/png', analysis: {} }; },
    async addLogoVersion({ logoId }) { const row = logos.find((l) => l.id === logoId); row.versionId += 100; return { ok: true, id: logoId, versionId: row.versionId }; },
    async archiveLogo(id) { const row = logos.find((l) => l.id === id && !l.archivedAt); if (!row) return { ok: false }; row.archivedAt = 1; return { ok: true }; }
  };
  const r = await seedLibraryLogos(store, root);
  assert.equal(r.ok, true);
  assert.equal(logos.find((l) => l.id === 'lg-9c8cfb408e67bac9').title, 'عمرة الخير');
  assert.equal(logos.find((l) => l.id === 'lg-6d65ba8b576fdd91').archivedAt, 1);
  assert.equal(logos.find((l) => l.id === 'lg-f424f666e3b5642a').archivedAt, 1);
  assert.equal(logos.some((l) => l.title === 'برنامج مُعين | إسناد ونمو' && !l.archivedAt), true);
});

test('واجهة المكتبة تعرض لوحة كل شعار ولا تحقن خمسة الزاد في إسناد وثمين', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /palette: swatches/);
  assert.match(html, /rot\.palette==='growth'/);
  assert.match(html, /LG_GROWTH_COLORS=\['#21AC9F','#4593A4','#FFFFFF'\]/);
});
