/** تصميم شفاف فوق تصميم سابق: اللوحة تُمسح وتُعبأ بالأبيض قبل الرسم، والتحديث يخص القالب المختار فقط. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const ZadArtwork=(()=>{');
const end = html.indexOf('window.ZadArtwork=ZadArtwork;');
const events = [];
const document = { dispatchEvent(e) { events.push(e.detail.ids.slice()); } };
const ZadArtwork = new Function('document', html.slice(start, end) + '\nreturn ZadArtwork;')(document);

function parseHex(c) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c).trim());
  if (!m) return [0, 0, 0, 255];
  const h = m[1].length === 3 ? m[1].replace(/./g, (ch) => ch + ch) : m[1];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** لوحة بكسلات بسيطة تطابق source-over بعد مسح التحويل. الزمن O(W×H). */
function canvas(w, h, seed) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = seed[0]; data[i + 1] = seed[1]; data[i + 2] = seed[2]; data[i + 3] = seed[3];
  }
  const stack = [];
  const st = { alpha: 1, op: 'source-over', fill: '#000000', filter: 'none' };
  const ctx = {
    canvas: { width: w, height: h },
    data,
    get fillStyle() { return st.fill; },
    set fillStyle(v) { st.fill = v; },
    get globalAlpha() { return st.alpha; },
    set globalAlpha(v) { st.alpha = v; },
    get globalCompositeOperation() { return st.op; },
    set globalCompositeOperation(v) { st.op = v; },
    get filter() { return st.filter; },
    set filter(v) { st.filter = v; },
    save() { stack.push({ ...st }); },
    restore() { Object.assign(st, stack.pop()); },
    setTransform() {},
    clearRect(x, y, rw, rh) {
      for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) {
        const i = (yy * w + xx) * 4;
        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      }
    },
    fillRect(x, y, rw, rh) {
      const [r, g, b, a0] = parseHex(st.fill);
      const sa = (a0 / 255) * st.alpha;
      for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) {
        const i = (yy * w + xx) * 4;
        const da = data[i + 3] / 255;
        const oa = sa + da * (1 - sa);
        const mix = (s, d) => oa ? Math.round((s * sa + d * da * (1 - sa)) / oa) : 0;
        data[i] = mix(r, data[i]);
        data[i + 1] = mix(g, data[i + 1]);
        data[i + 2] = mix(b, data[i + 2]);
        data[i + 3] = Math.round(oa * 255);
      }
    },
    drawImage(img, dx, dy, dw, dh) {
      for (let yy = 0; yy < dh; yy++) for (let xx = 0; xx < dw; xx++) {
        const sx = Math.min(img.width - 1, Math.floor(xx * img.width / dw));
        const sy = Math.min(img.height - 1, Math.floor(yy * img.height / dh));
        const s = (sy * img.width + sx) * 4;
        const i = ((dy + yy) * w + (dx + xx)) * 4;
        const sa = (img.data[s + 3] / 255) * st.alpha;
        const da = data[i + 3] / 255;
        const oa = sa + da * (1 - sa);
        const mix = (k) => oa ? Math.round((img.data[s + k] * sa + data[i + k] * da * (1 - sa)) / oa) : 0;
        data[i] = mix(0); data[i + 1] = mix(1); data[i + 2] = mix(2);
        data[i + 3] = Math.round(oa * 255);
      }
    }
  };
  return ctx;
}

function image(w, h, at) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b, a] = at(x, y);
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
  }
  return { width: w, height: h, data };
}

function px(ctx, x, y) {
  const i = (y * ctx.canvas.width + x) * 4;
  return [ctx.data[i], ctx.data[i + 1], ctx.data[i + 2], ctx.data[i + 3]];
}

test('تصميم شفاف فوق تصميم سابق لا يُبقي اللون القديم، والمعتم يُرسم كما هو', () => {
  const prev = [149, 26, 65, 255];
  const ctx = canvas(4, 2, prev);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#123456';
  ctx.globalCompositeOperation = 'destination-over';
  const next = image(4, 2, (x) => (x < 2 ? [10, 80, 200, 255] : [0, 0, 0, 0]));
  ZadArtwork.paint(ctx, next, 4, 2);
  assert.deepEqual(px(ctx, 0, 0), [10, 80, 200, 255]);
  assert.deepEqual(px(ctx, 1, 1), [10, 80, 200, 255]);
  assert.deepEqual(px(ctx, 2, 0), [255, 255, 255, 255]);
  assert.deepEqual(px(ctx, 3, 1), [255, 255, 255, 255]);
  for (let i = 0; i < ctx.data.length; i += 4) {
    const maroon = ctx.data[i] === 149 && ctx.data[i + 1] === 26 && ctx.data[i + 2] === 65;
    assert.equal(maroon, false);
  }
  assert.equal(ctx.globalAlpha, 0.35);
  assert.equal(ctx.fillStyle, '#123456');
  assert.equal(ctx.globalCompositeOperation, 'destination-over');
});

test('تصدير عدة شهادات على اللوحة نفسها لا يسرّب الرسم السابق', () => {
  const ctx = canvas(2, 2, [0, 0, 0, 0]);
  const red = image(2, 2, () => [220, 20, 20, 255]);
  const clear = image(2, 2, () => [0, 0, 0, 0]);
  ZadArtwork.paint(ctx, red, 2, 2);
  assert.deepEqual(px(ctx, 0, 0), [220, 20, 20, 255]);
  ZadArtwork.paint(ctx, clear, 2, 2);
  assert.deepEqual(px(ctx, 0, 0), [255, 255, 255, 255]);
  assert.deepEqual(px(ctx, 1, 1), [255, 255, 255, 255]);
  assert.match(html, /render\(x,dataOf\(rows\[i\]\)\)/);
  assert.match(html, /if\(!noBg\)ZadArtwork\.paint\(x,bg,3508,2480\)/);
});

test('كل قالب صورته تُستبدل يُرسم عبر paint، وتحديث واحد لا يعيد رسم غيره', () => {
  for (const spec of [
    ['cert', 'ZadArtwork.paint(x,bg,3508,2480)'],
    ['condo', 'ZadArtwork.paint(x,bg,1821,2576)'],
    ['welcome-back', 'ZadArtwork.paint(x,base,1920,1080)'],
    ['newborn', 'ZadArtwork.paint(x,base,W,H)']
  ]) {
    assert.ok(html.includes(spec[1]), spec[0]);
    assert.ok(ZadArtwork.supports(spec[0]), spec[0]);
  }
  assert.equal(ZadArtwork.supports('wa-dp'), false);
  assert.match(html, /\/artwork', \{ method: 'POST'/);
  assert.match(html, /encodeURIComponent\(editing\) \+ '\/artwork'/);

  const art = (id, v) => ({ id, render: { artwork: '/api/templates/' + id + '/file?v=' + v } });
  events.length = 0;
  ZadArtwork.setRows([art('cert', 1), art('condo', 1), art('welcome-back', 1), art('newborn', 1)]);
  assert.equal(events.length, 1);
  events.length = 0;
  ZadArtwork.setRows([art('cert', 2), art('condo', 1), art('welcome-back', 1), art('newborn', 1)]);
  assert.deepEqual(events, [['cert']]);
  events.length = 0;
  ZadArtwork.setRows([art('cert', 2), art('condo', 1), art('welcome-back', 1), art('newborn', 3)]);
  assert.deepEqual(events, [['newborn']]);
});
