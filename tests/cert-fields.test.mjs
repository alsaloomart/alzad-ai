/** ART/161-و: كود لون #RRGGBB وأزرار A+/A− لكل حقل نص في شهادة الشكر، ويستعملها العرض والتصدير. */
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

test('حدود حجم الخط: خطوة 3 وحد أدنى 36 وأقصى 96', () => {
  assert.deepEqual(CERT_SZ, { min: 36, max: 96, step: 3 });
  assert.equal(certSizeStep(72, 3, 36, 96), 75);
  assert.equal(certSizeStep(72, -3, 36, 96), 69);
  assert.equal(certSizeStep(95, 3, 36, 96), 96);
  assert.equal(certSizeStep(37, -3, 36, 96), 36);
  assert.equal(certSizeStep(NaN, 3, 36, 96), 39);
});

test('كل حقول نص الشهادة لها كود لون وأزرار حجم (الاسم له أزرار حجم قائمة)', () => {
  for (const id of ['ceIntro', 'ceName', 'ceP1', 'ceP2', 'ceP3']) {
    assert.match(html, new RegExp("ceHex_'\\+id|id=\"ceHex_'"), 'مولّد كود اللون');
    assert.ok(html.includes("'" + id + "'") || html.includes('id="' + id + '"'), id);
  }
  const init = html.slice(html.indexOf('ART/161-و: لكل حقل نص'), html.indexOf('ART/161-و: لكل حقل نص') + 2600);
  for (const id of ['ceIntro', 'ceName', 'ceP1', 'ceP2', 'ceP3']) assert.match(init, new RegExp(id));
  assert.match(init, /placeholder="#RRGGBB"/);
  assert.match(init, /A−/);
  assert.match(init, /A\+/);
  assert.match(html, /data-t="name" data-d="-6" aria-label="تصغير الاسم">A−</);
  assert.match(html, /data-t="name" data-d="6" aria-label="تكبير الاسم">A\+</);
});

test('العرض والتصدير (PNG وPDF والجماعي) يمرّون بدالة render نفسها بحجم ولون كل حقل', () => {
  const cert = html.slice(html.indexOf('const CERT=(()=>'), html.indexOf('/* ===== clip export'));
  /* الرسم يأخذ حجم كل حقل ولونه لا قيمة مشتركة */
  assert.match(cert, /const introSize=fsz\('ceIntro'\)/);
  assert.match(cert, /fillStyle=zadHexColor\(TC\.intro/);
  assert.match(cert, /fillStyle=zadHexColor\(TC\.name/);
  assert.match(cert, /fillStyle=zadHexColor\(TC\[CKEY\[fields\[j\]\.id\]\]/);
  assert.match(cert, /fsz\(fields\[j\]\.id\)/);
  /* PNG/PDF عبر draw → render، والجماعي عبر render مباشرة */
  assert.match(cert, /async function draw\(\)\{await ready\(\);const fit=render\(\$\('#ceCv'\)/);
  assert.match(cert, /render\(x,dataOf\(rows\[i\]\)\)/);
  assert.ok(cert.includes('rows.forEach(r=>r.fit=render(x,dataOf(r),true))'));
  /* لا بقايا لأحجام/ألوان مشتركة في الرسم */
  assert.doesNotMatch(cert, /x\.fillStyle=TC\.body/);
  assert.doesNotMatch(cert, /x\.fillStyle=TC\.name/);
});

test('إعادة الضبط تعيد أحجام الحقول وألوانها وكودها', () => {
  const cert = html.slice(html.indexOf('$(\'#ceReset\').onclick'), html.indexOf('$(\'#ceReset\').onclick') + 400);
  assert.match(cert, /FSO\[k\]=0/);
  assert.match(cert, /TC\.p1=TC\.p2=TC\.p3='#928888'/);
  assert.match(cert, /tcSync\(\)/);
});
