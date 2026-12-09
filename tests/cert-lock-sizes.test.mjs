/** قفل حجم المقدمة (96) والاسم (104) في شهادة الشكر مع بقاء النص قابلًا للتعديل. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extractCertStackYs() {
  const start = html.indexOf('const certStackYs=');
  assert.ok(start >= 0);
  const open = html.indexOf('=>', start);
  let depth = 0;
  let bodyStart = -1;
  for (let j = open; j < html.length; j++) {
    if (html[j] === '{') {
      if (depth === 0) bodyStart = j;
      depth += 1;
    } else if (html[j] === '}') {
      depth -= 1;
      if (depth === 0) {
        let end = j + 1;
        if (html[end] === ';') end += 1;
        return html.slice(start, end);
      }
    }
  }
  throw new Error('unclosed certStackYs');
}

const { CERT_INTRO_FZ, CERT_NAME_FZ, certStackYs } = new Function(
  'const CERT_INTRO_FZ=96,CERT_NAME_FZ=104;' +
    extractCertStackYs() +
    '; return { CERT_INTRO_FZ, CERT_NAME_FZ, certStackYs };'
)();

test('ثوابت الحجم المقفل: مقدمة 96 واسم 104', () => {
  assert.equal(CERT_INTRO_FZ, 96);
  assert.equal(CERT_NAME_FZ, 104);
  assert.match(html, /CERT_INTRO_FZ=96,CERT_NAME_FZ=104/);
});

test('لا أزرار تغيير حجم للمقدمة ولا للاسم في النموذج', () => {
  const form = html.slice(html.indexOf('id="v-cert"'), html.indexOf('id="v-condo"'));
  assert.doesNotMatch(form, /حجم الاسم/);
  assert.doesNotMatch(form, /data-t="name"/);
  assert.doesNotMatch(form, /id="ceNameV"/);
  assert.doesNotMatch(form, /id="ceFsV_ceIntro"/);
  const init = html.slice(html.indexOf('ART/161-و: لكل حقل نص'), html.indexOf('ART/161-و: لكل حقل نص') + 2800);
  assert.match(init, /id==='ceName'\|\|id==='ceIntro'\)return/);
});

test('حقلا المقدمة والاسم يبقيان قابلين للكتابة', () => {
  const form = html.slice(html.indexOf('id="v-cert"'), html.indexOf('id="v-condo"'));
  assert.match(form, /<input[^>]*id="ceIntro"[^>]*>/);
  assert.match(form, /<input[^>]*id="ceName"[^>]*>/);
  assert.doesNotMatch(form, /id="ceIntro"[^>]*readonly/);
  assert.doesNotMatch(form, /id="ceName"[^>]*readonly/);
  const cert = html.slice(html.indexOf('const CERT=(()=>'), html.indexOf('/* ===== clip export'));
  assert.match(cert, /#ceIntro','#ceName'[^\n]*addEventListener\('input',draw\)/);
});

test('الرسم يفرض fsz للمقدمة والاسم ويعيد ضبط Z.name', () => {
  const cert = html.slice(html.indexOf('const CERT=(()=>'), html.indexOf('/* ===== clip export'));
  assert.match(cert, /id==='ceIntro'\?CERT_INTRO_FZ:id==='ceName'\?CERT_NAME_FZ/);
  assert.match(cert, /const introSize=fsz\('ceIntro'\),nameSize=fsz\('ceName'\)/);
  assert.match(cert, /lockCertSizes=\(\)=>\{Z\.name=DEF\.name\}/);
  assert.match(cert, /async function draw\(\)\{lockCertSizes\(\)/);
  assert.match(cert, /if\(t==='name'\)return/);
  assert.doesNotMatch(cert, /\$\('#ceNameV'\)/);
});

test('certStackYs يستخدم الحجمين المقفلين لا Z.body ولا Z.name', () => {
  const Z = { name: 60, body: 48 };
  const TOP = 1226;
  const withIntro = certStackYs(
    { intro: 'مقدمة', name: 'اسم', introLines: 1 },
    Z,
    TOP
  );
  assert.equal(withIntro.intro, TOP + CERT_INTRO_FZ * 0.62);
  const nameOnly = certStackYs({ intro: '', name: 'فهد', introLines: 1 }, Z, TOP);
  assert.equal(nameOnly.name, TOP + CERT_NAME_FZ * 0.62);
});