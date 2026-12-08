/** ART/161-و: أزرار −/+ لحجم خط كل حقل نص في شهادة الشكر، وألوان الهوية فقط في العرض والتصدير. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function block(start, open, close) {
  let depth = 0;
  for (let i = open; i < html.length; i++) {
    if (html[i] === open_c(open)) depth += 1;
    else if (html[i] === close) { depth -= 1; if (depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error('unclosed');
}
const open_c = (i) => html[i];
function extract(name) {
  const start = html.indexOf('const ' + name + '=');
  assert.ok(start >= 0, name);
  const open = html.indexOf('{', start);
  const end = block(start, open, '}');
  return end + ';';
}

const { zadHexColor, certSizeStep, CERT_SZ } = new Function(
  extract('zadHexColor') + extract('certSizeStep') + extract('CERT_SZ') + '; return { zadHexColor, certSizeStep, CERT_SZ };'
)();

test('zadHexColor يقبل #RRGGBB فقط ويوحّد الحروف الكبيرة', () => {
  assert.equal(zadHexColor('#00aa55'), '#00AA55');
  assert.equal(zadHexColor('00AA55'), '#00AA55');
  assert.equal(zadHexColor('  #951a41 '), '#951A41');
  assert.equal(zadHexColor('#fff'), null);
  assert.equal(zadHexColor('#12345G'), null);
  assert.equal(zadHexColor('#1234567'), null);
  assert.equal(zadHexColor('javascript:alert(1)'), null);
  assert.equal(zadHexColor('', '#E6B022'), '#E6B022');
  assert.equal(zadHexColor('bad', 'also bad'), null);
});

test('حدود حجم الخط: خطوة 3 وحد أدنى 36 وأقصى 120 (مقدمة التصميم الجديد 105)', () => {
  assert.deepEqual(CERT_SZ, { min: 36, max: 120, step: 3 });
  assert.equal(certSizeStep(72, 3, 36, 96), 75);
  assert.equal(certSizeStep(72, -3, 36, 96), 69);
  assert.equal(certSizeStep(95, 3, 36, 96), 96);
  assert.equal(certSizeStep(37, -3, 36, 96), 36);
  assert.equal(certSizeStep(NaN, 3, 36, 96), 39);
});

test('حقول سبب الشكر والدعاء والخاتمة لها أزرار حجم؛ المقدمة والاسم مقفلان', () => {
  for (const id of ['ceIntro', 'ceName', 'ceP1', 'ceP2', 'ceP3']) {
    assert.ok(html.includes("'" + id + "'") || html.includes('id="' + id + '"'), id);
  }
  const init = html.slice(html.indexOf('ART/161-و: لكل حقل نص'), html.indexOf('ART/161-و: لكل حقل نص') + 2800);
  for (const id of ['ceP1', 'ceP2', 'ceP3']) assert.match(init, new RegExp(id));
  assert.doesNotMatch(init, /ceFsV_ceIntro/);
  assert.match(init, /id==='ceName'\|\|id==='ceIntro'\)return/);
  assert.doesNotMatch(init, /ceHex_/);
  assert.doesNotMatch(init, /class="cfhex"/);
  assert.doesNotMatch(init, /class="hexin"/);
  assert.doesNotMatch(init, /placeholder="#RRGGBB"/);
  assert.match(init, /aria-label="تصغير خط[^>]*>−</);
  assert.match(init, /aria-label="تكبير خط[^>]*>\+</);
  assert.doesNotMatch(init, />A[−+]</);
  const certForm = html.slice(html.indexOf('id="v-cert"'), html.indexOf('id="v-condo"'));
  assert.doesNotMatch(certForm, /data-t="name"/);
});

test('العرض والتصدير (PNG وPDF والجماعي) يمرّون بدالة render نفسها بحجم ولون هوية كل حقل', () => {
  const cert = html.slice(html.indexOf('const CERT=(()=>'), html.indexOf('/* ===== clip export'));
  /* الرسم يأخذ حجم كل حقل ولون الهوية لا قيمة حرّة */
  assert.match(cert, /const introSize=fsz\('ceIntro'\),nameSize=fsz\('ceName'\)/);
  assert.match(cert, /fillStyle=certSnap\('intro',TC\.intro\)/);
  assert.match(cert, /fillStyle=certSnap\('name',TC\.name\)/);
  assert.match(cert, /fillStyle=certSnap\(CKEY\[fields\[j\]\.id\],TC\[CKEY\[fields\[j\]\.id\]\]\)/);
  assert.match(cert, /fsz\(fields\[j\]\.id\)/);
  /* PNG/PDF عبر draw → render، والجماعي عبر render مباشرة */
  assert.match(cert, /async function draw\(\)\{lockCertSizes\(\);await ready\(\);const fit=render\(\$\('#ceCv'\)/);
  assert.match(cert, /render\(x,dataOf\(rows\[i\]\)\)/);
  assert.ok(cert.includes('rows.forEach(r=>r.fit=render(x,dataOf(r),true))'));
  /* لا بقايا لأحجام/ألوان مشتركة أو كود حر في الرسم */
  assert.doesNotMatch(cert, /x\.fillStyle=TC\.body/);
  assert.doesNotMatch(cert, /x\.fillStyle=TC\.name/);
  assert.doesNotMatch(cert, /fillStyle=zadHexColor\(TC\./);
});

test('إعادة الضبط تعيد أحجام الحقول وألوانها', () => {
  const cert = html.slice(html.indexOf('$(\'#ceReset\').onclick'), html.indexOf('$(\'#ceReset\').onclick') + 400);
  assert.match(cert, /FSO\[k\]=FSO0\[k\]/, "الإعادة لأحجام التصميم الافتراضية (المقدمة 105)");
  assert.match(cert, /TC\.p1=TC\.p2=TC\.p3='#928888'/);
  assert.match(cert, /tcSync\(\)/);
});

test('لا خيار لون مخصص في محررات القوالب', () => {
  const frames = html.slice(html.indexOf('const ZadFrameFX='), html.indexOf('window.ZadFrameFX'));
  assert.doesNotMatch(frames, /مخصص/);
  assert.doesNotMatch(frames, /type="color"/);
  assert.doesNotMatch(frames, /data-c="custom"/);
  assert.doesNotMatch(html, /custom:true/);
  assert.match(frames, /متدرج الزاد/);
  const cert = html.slice(html.indexOf('const CERT='), html.indexOf('/* ===== clip export'));
  assert.doesNotMatch(cert, /ceHex_/);
  assert.doesNotMatch(cert, /class="cfhex"/);
  assert.doesNotMatch(cert, /class="hexin"/);
  assert.doesNotMatch(cert, /placeholder="#RRGGBB"/);
  assert.doesNotMatch(cert, /اختيار لون مخصص/);
});
