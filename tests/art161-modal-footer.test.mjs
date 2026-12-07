/** ART/161-ز: أزرار الحفظ والإضافة ثابتة أسفل يسار النافذة ولا تختفي بعد اختيار الظهور. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function box(id) {
  const start = html.indexOf('id="' + id + '"');
  assert.ok(start > 0, id);
  const open = html.lastIndexOf('<div', start);
  let depth = 0;
  for (let i = open; i < html.length; i++) {
    if (html.startsWith('<div', i)) depth += 1;
    else if (html.startsWith('</div>', i)) {
      depth -= 1;
      if (depth === 0) return html.slice(open, i + 6);
    }
  }
  throw new Error('unclosed ' + id);
}

function cssRule(sel) {
  const rules = [];
  const re = new RegExp(sel.replace(/\./g, '\\.') + '\\{([^}]+)\\}', 'g');
  let m;
  while ((m = re.exec(html))) rules.push(m[1]);
  return rules.join(';');
}

function actsContains(card, id) {
  const a = card.indexOf('class="tplacts"');
  const b = card.indexOf('class="tplbody"');
  assert.ok(a > 0, 'tplacts in ' + id);
  const actsEnd = card.indexOf('</div>', a);
  /* acts may contain nested divs? usually not; use a safer slice from acts to the next sibling close via card structure */
  const actsStart = card.lastIndexOf('<div', a);
  let depth = 0, end = -1;
  for (let i = actsStart; i < card.length; i++) {
    if (card.startsWith('<div', i)) depth += 1;
    else if (card.startsWith('</div>', i)) {
      depth -= 1;
      if (depth === 0) { end = i + 6; break; }
    }
  }
  return { acts: card.slice(actsStart, end), bodyStart: b, actsAt: a };
}

test('نافذة رفع القالب وقلم القالب: أزرار الرفع والتحديث والحفظ داخل الشريط السفلي لا داخل منطقة التمرير', () => {
  const card = box('tplBox');
  assert.match(card, /class="tplbody"/);
  const { acts, bodyStart, actsAt } = actsContains(card, 'tplBox');
  assert.ok(bodyStart > 0 && bodyStart < actsAt, 'منطقة التمرير قبل الشريط السفلي');
  assert.match(acts, /id="tplUploadLabel"/);
  assert.match(acts, /id="tplNewLabel"/);
  assert.match(acts, /id="tplSave"/);
  assert.match(acts, /id="tplPublish"/);
  const body = card.slice(card.indexOf('class="tplbody"'), actsAt);
  assert.doesNotMatch(body, /id="tplUploadLabel"|id="tplNewLabel"|id="tplSave"/);
  assert.match(body, /id="tplVis"/);
  assert.match(body, /id="tplVersWrap"/);
  assert.match(body, /id="tplBuiltinUp"/, 'شرح القالب المدمج يبقى في المتن دون تغيير سلوك الصورة');
});

test('نافذة مكتبة الشعارات: زر إضافة الملف وزر الحفظ في الشريط السفلي', () => {
  const card = box('zlbBox');
  const { acts, bodyStart, actsAt } = actsContains(card, 'zlbBox');
  assert.ok(bodyStart > 0 && bodyStart < actsAt);
  assert.match(acts, /id="zlbFileLabel"/);
  assert.match(acts, /id="zlbSave"/);
  const body = card.slice(card.indexOf('class="tplbody"'), actsAt);
  assert.doesNotMatch(body, /id="zlbFileLabel"|id="zlbSave"/);
  assert.match(body, /id="zlbVis"/);
  assert.doesNotMatch(card, /id="zlbColorWrap"|type="color"|zlb-hex/, 'ألوان الشعار تُختار من بطاقته بخمسة ألوان الزاد');
});

test('شريط الأفعال خارج التمرير، مثبت أسفل يسار النافذة (نهاية السطر في RTL)', () => {
  const card = cssRule('.tplcard');
  assert.match(card, /display:\s*flex/);
  assert.match(card, /flex-direction:\s*column/);
  assert.match(card, /overflow:\s*hidden/);
  const body = cssRule('.tplbody');
  assert.match(body, /overflow:\s*auto/);
  assert.match(body, /flex:\s*1/);
  const acts = cssRule('.tplacts');
  assert.match(acts, /justify-content:\s*flex-end/);
  assert.doesNotMatch(acts, /position:\s*sticky/);
  assert.match(acts, /flex:\s*none/);
});
