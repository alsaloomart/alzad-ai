/** ART/161-ج: حقل مقدمة شهادة الشكر قبل الاسم، ولونه من ألوان الزاد فقط. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extract(name) {
  const start = html.indexOf('const ' + name + '=');
  assert.ok(start >= 0, name);
  const eq = html.indexOf('=', start) + 1;
  let i = eq;
  while (html[i] === ' ' || html[i] === '\n') i += 1;
  if (html[i] === "'" || html[i] === '"' || html[i] === '`') {
    const q = html[i];
    i += 1;
    while (i < html.length) {
      if (html[i] === '\\') { i += 2; continue; }
      if (html[i] === q) { i += 1; if (html[i] === ';') i += 1; return html.slice(start, i); }
      i += 1;
    }
  }
  /* Arrow function: skip until the body brace. Array/object: first [ or {. */
  const body = html.indexOf('{', i);
  const arr = html.indexOf('[', i);
  const open = (html[i] === '[' || (arr !== -1 && (body === -1 || arr < body) && html.slice(i, arr + 1).search(/[^\s\w=>(\[]/) === -1)) ? arr : body;
  const oc = html[open], cc = oc === '[' ? ']' : '}';
  let depth = 0;
  for (let j = open; j < html.length; j++) {
    if (html[j] === oc) depth += 1;
    else if (html[j] === cc) {
      depth -= 1;
      if (depth === 0) { let end = j + 1; if (html[end] === ';') end += 1; return html.slice(start, end); }
    }
  }
  throw new Error('unclosed ' + name);
}

const { zadBrandColors, zadBrandColor, certStackYs, certIntroDefault } = new Function(
  extract('zadBrandColors') +
    extract('zadBrandColor') +
    'const CERT_INTRO_FZ=96,CERT_NAME_FZ=104;' +
    extract('certStackYs') +
    extract('certIntroDefault') +
    '; return { zadBrandColors, zadBrandColor, certStackYs, certIntroDefault };'
)();

test('المقدمة في النموذج قبل الاسم وبنصها الافتراضي', () => {
  const intro = html.indexOf('id="ceIntro"');
  const name = html.indexOf('id="ceName"');
  assert.ok(intro > 0 && intro < name);
  assert.match(html, /id="ceIntro"[^>]*value="تتقدم إدارة جمعية الزاد بخالص الشكر والتقدير لـ"/);
  assert.equal(certIntroDefault, 'تتقدم إدارة جمعية الزاد بخالص الشكر والتقدير لـ');
  const form = html.slice(html.indexOf('id="v-cert"'), html.indexOf('id="bkT"'));
  assert.ok(form.indexOf('المقدمة') < form.indexOf('>الاسم<'));
});

test('ألوان المقدمة محصورة بألوان الزاد المعتمدة، والافتراضي ذهبي', () => {
  const hexes = zadBrandColors.map((c) => c.hex);
  assert.deepEqual(hexes, ['#951A41', '#E6B022', '#928888', '#4B4B4B', '#6D6B6C', '#383838']);
  assert.ok(zadBrandColors.every((c) => c.name && /^#[0-9A-F]{6}$/i.test(c.hex)));
  assert.doesNotMatch(JSON.stringify(zadBrandColors), /#C3663C|#FFFFFF|#E5E5E5|#000000|#DFA326/);
  const cert = html.slice(html.indexOf('id="v-cert"'), html.indexOf('const CERT='));
  /* النقاط تُبنى من zadBrandColors عند التشغيل؛ الحاوية فارغة في المصدر */
  assert.match(html, /id="ceCI"/);
  assert.match(html, /paintIntroColors/);
  assert.match(html, /TC\.intro='#E6B022'/);
  assert.equal(zadBrandColor(undefined, '#E6B022'), '#E6B022');
});

test('اللون غير المعتمد يُرفض ويُعاد إلى الذهبي (أو الاحتياطي المعتمد)', () => {
  assert.equal(zadBrandColor('#E6B022'), '#E6B022');
  assert.equal(zadBrandColor('#e6b022'), '#E6B022');
  assert.equal(zadBrandColor('951A41'), '#951A41');
  assert.equal(zadBrandColor('#ff0000'), '#E6B022');
  assert.equal(zadBrandColor('not-a-color', '#951A41'), '#951A41');
  assert.equal(zadBrandColor('#00ff00', '#00ff00'), '#E6B022', 'احتياطي غير معتمد يعود للذهبي');
  assert.equal(zadBrandColor(''), '#E6B022');
  assert.equal(zadBrandColor(null), '#E6B022');
});

test('المقدمة تُرسم قبل الاسم، وإن خلت بقي موضع الاسم كما كان', () => {
  const Z = { name: 104, body: 72 };
  const TOP = 1226;
  const NAME_FZ = 104;
  const withIntro = certStackYs({ intro: certIntroDefault, name: 'أ/ عبدالرحمن بن محمد العودة', introLines: 1 }, Z, TOP);
  assert.ok(withIntro.intro < withIntro.name);
  const empty = certStackYs({ intro: '', name: 'فهد', introLines: 1 }, Z, TOP);
  assert.equal(empty.intro, undefined);
  assert.equal(empty.name, TOP + NAME_FZ * 0.62);
  const two = certStackYs({ intro: 'سطر طويل', name: 'فهد', introLines: 2 }, Z, TOP);
  assert.ok(two.name > withIntro.name);
  const gapped = certStackYs({ intro: certIntroDefault, name: 'فهد', introLines: 1 }, Z, TOP, 48);
  assert.equal(gapped.name - withIntro.name, 48, 'فراغ إضافي بين المقدمة والاسم في تصميم الشهادة الجديد');
  assert.equal(gapped.intro, withIntro.intro);
  /* التصدير والمعاينة يمرّان على formData/dataOf مع المقدمة */
  const mod = html.slice(html.indexOf('const CERT=(()=>{'), html.indexOf('return{init}})();') + 20);
  assert.match(mod, /formData=\(\)=>\(\{intro:\$\('#ceIntro'\)\.value/);
  assert.match(mod, /return\{intro:\$\('#ceIntro'\)\.value,name:r\.name/);
  assert.match(mod, /x\.direction='rtl'/);
  assert.doesNotMatch(html.slice(0, html.indexOf('id="v-condo"') === -1 ? 0 : html.indexOf('<section class="view wrap icv" id="v-condo"')), /أ\//);
});

test('لقب مثل «أ/» يبقى داخل حقل الاسم كما هو، بلا حقل مستقل', () => {
  const cert = html.slice(html.indexOf('id="v-cert"'), html.indexOf('id="v-condo"'));
  assert.doesNotMatch(cert, /id="ceTitle"|id="cePrefix"|اللقب/);
  assert.match(cert, /id="ceName" value="أ\.فهد بن صالح السلوم"/);
});

test('شهادة الشكر بالتصميم الجديد: نص الصيغتين والدعاء بلا خاتمة، والهوامش والأحجام', () => {
  const t = html.slice(html.indexOf("const CERT_TYPES=["), html.indexOf("window.CERT_TYPES=CERT_TYPES;"));
  assert.match(t, /تقديرًا لجهوده المتميزة وعطائه المثمر في عمله بمسمى/);
  assert.match(t, /تقديرًا لجهودها المتميزة وعطائها المثمر في عملها بمسمى/);
  assert.match(t, /'سائلين الله له المزيد من التوفيق والتقدم والإنجاز\.'/);
  assert.match(t, /'سائلين الله لها المزيد من التوفيق والتقدم والإنجاز\.'/);
  assert.match(t, /closing:''/);
  assert.doesNotMatch(t, /إلتنزام/);
  assert.match(t, /من تاريخ 1446\/03\/19 هـ حتى 1448\/02\/08 هـ/, 'التاريخ هجري وبلا مسافات داخله فلا ينقسم بين سطرين');
  const mod = html.slice(html.indexOf('const CERT=(()=>{'), html.indexOf('return{init}})();'));
  assert.match(mod, /const R=3136,L=478,TOP=1295,LIMIT=2140,PG=0,NGAP=39,/);
  assert.match(mod, /const DEF=\{name:104,body:67,lh:1\.62\}/);
});

test('ART/205: خلفية الشهادة بمسار مُرقَّم ?v=3 لكسر ذاكرة المتصفح (24 ساعة) في الموضعين', () => {
  assert.match(html, /const DEF=\{cert:'assets\/cert-bg\.jpg\?v=3',/);
  assert.match(html, /const BG='assets\/cert-bg\.jpg\?v=3'/);
});
