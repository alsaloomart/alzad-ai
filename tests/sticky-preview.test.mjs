import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* المعاينة الثابتة الموحّدة: كل محرر فيه معاينة يستخدم الحاوية المشتركة ZadStickyPreview */
const SCOPES = ['.cewrap', '.ecwrap', '.lmo-b', '.cnwrap', '.mlpanel'];
const PREVIEWS = ['.cestage', '.ecstage', '.lmo-stage', '.cnstage', '.mlstage'];

test('مساعد المعاينة الثابتة الموحّد موجود ويغطي كل حاويات المحررات', () => {
  assert.match(html, /const ZadStickyPreview=\(\(\)=>\{/);
  const scopes = html.match(/const SCOPES='([^']+)'/)[1].split(',');
  const prevs = html.match(/const PREVIEWS='([^']+)'/)[1].split(',');
  for (const s of SCOPES) assert.ok(scopes.includes(s), s);
  for (const s of PREVIEWS) assert.ok(prevs.includes(s), s);
  assert.match(html, /scope\.classList\.add\('zad-stick-scope'\)/);
  assert.match(html, /prev\.classList\.add\('zad-stick-preview'\)/);
});

test('كل قالب فيه معاينة يستخدم حاوية من الحاويات المشتركة', () => {
  const body = html.replace(/<script\b[\s\S]*?<\/script>/g, '');
  const views = ['v-cert', 'v-prof-cert', 'v-condo', 'v-welcome-back', 'v-new-staff', 'v-new-staff-v', 'v-newborn', 'v-wa-dp', 'v-endcard', 'v-qr', 'v-lgm'];
  for (const v of views) {
    const i = body.indexOf(`id="${v}"`);
    assert.ok(i > 0, v);
    const next = body.slice(i + 10).search(/<(section|div) class="view/);
    const blk = body.slice(i, next > 0 ? i + 10 + next : undefined);
    const has = SCOPES.some((s) => new RegExp(`class="[^"]*\\b${s.slice(1)}\\b`).test(blk));
    assert.ok(has, `${v} بلا حاوية معاينة مشتركة`);
  }
});

test('قسم الإصدار الجماعي للشهادات داخل حاوية المعاينة حتى تبقى المعاينة ظاهرة عنده', () => {
  const i = html.indexOf('id="v-cert"');
  const wrap = html.indexOf('<div class="cewrap">', i);
  const bulk = html.indexOf('<section class="bulk"', i);
  const end = html.indexOf('id="v-pptx"');
  assert.ok(wrap < bulk && bulk < end);
  // لا يوجد إغلاق لحاوية cewrap بين بدايتها وقسم الإصدار الجماعي: نحسب توازن div
  const seg = html.slice(wrap, bulk);
  const open = (seg.match(/<div\b/g) || []).length;
  const close = (seg.match(/<\/div>/g) || []).length;
  assert.ok(open > close, 'bulk خارج cewrap');
});

test('قاعدة المعاينة الثابتة: عمود في التخطيط الجانبي وعمود مرن في التخطيط المكدّس', () => {
  assert.match(html, /\.cewrap\.zad-stick-scope>\.zad-stick-preview\{grid-column:1;grid-row:1 \/ span 99\}/);
  assert.match(html, /\.zad-stick-stack>\.zad-stick-preview\{[\s\S]*?position:sticky;top:var\(--hdr-h\)/);
  assert.match(html, /max-height:34vh!important/);
});
