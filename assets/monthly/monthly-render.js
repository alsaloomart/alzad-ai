/* «الزاد في شهر» — محرك الرسم على Canvas. نفس الدالة للمعاينة والتصدير، فالنتيجة مطابقة ولا تظهر أدوات التحرير في الملف. */
(function (G) {
  'use strict';
  const C = G.ZadMonthlyCore;
  const FONT = '"Itf Huwiya Arabic","IBM Plex Sans Arabic",sans-serif';
  /* أيقونات خطية بنمط المنصة (مسارات SVG فقط لتُرسم بـ Path2D أيضًا) */
  const ICONS = {
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2',
    basket: 'M3 10h18l-1.8 9a2 2 0 0 1-2 1.6H6.8a2 2 0 0 1-2-1.6L3 10zM7.5 10l3-6M16.5 10l-3-6M9 14v3M12 14v3M15 14v3',
    home: 'M3.5 11L12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20',
    heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
    hands: 'M4 14l3.5-3.5a2 2 0 0 1 2.8 0L12 12l1.7-1.5a2 2 0 0 1 2.8 0L20 14M4 14v4.5h16V14M9 8.5a3 3 0 0 1 6 0',
    box: 'M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4v-9zM3.5 7.5L12 11.5l8.5-4M12 11.5v9',
    star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z',
    chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
    calendar: 'M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5zM3.5 10h17M8 3.5v4M16 3.5v4',
    pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    meal: 'M5 3.5v7a2.5 2.5 0 0 0 5 0v-7M7.5 3.5v17M17 3.5c-1.8 1.4-2.8 3.6-2.8 6.6v3.4H17v7',
    graduate: 'M3 9l9-4.5L21 9l-9 4.5L3 9zM7 11.2V15c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-3.8M21 9v5',
    image: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5zM8.5 11a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM20.5 15.5l-5-5-9 9',
    x: 'M4.5 4.5l6.2 8.3L4.6 19.5M19.4 4.5l-6.1 6.6M9.2 4.5h-4.7l10.3 15h4.7z',
    instagram: 'M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4zM12 15.8a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM17.2 6.8v.01',
    snapchat: 'M12 3.5c-3 0-5 2.3-5 5.2v2.1l-1.8.4c-.6.2-.6 1 0 1.2l1.5.6c-.6 1.6-1.7 2.8-3.2 3.4.8.9 2 .9 2.8 1.1.2.6.3 1.3.9 1.3.7 0 1.6-.4 2.7.2.9.5 1.4 1.4 2.1 1.4s1.2-.9 2.1-1.4c1.1-.6 2-.2 2.7-.2.6 0 .7-.7.9-1.3.8-.2 2-.2 2.8-1.1-1.5-.6-2.6-1.8-3.2-3.4l1.5-.6c.6-.2.6-1 0-1.2l-1.8-.4V8.7c0-2.9-2-5.2-5-5.2z',
    tiktok: 'M13.5 3.5v11.2a3.3 3.3 0 1 1-3.3-3.3M13.5 3.5c.4 2.6 2.2 4.4 5 4.6',
    youtube: 'M4.2 7.1c.2-1.3 1.1-2.1 2.4-2.2C8.4 4.8 10.2 4.7 12 4.7s3.6.1 5.4.2c1.3.1 2.2.9 2.4 2.2.2 1.6.3 3.2.3 4.9s-.1 3.3-.3 4.9c-.2 1.3-1.1 2.1-2.4 2.2-1.8.1-3.6.2-5.4.2s-3.6-.1-5.4-.2c-1.3-.1-2.2-.9-2.4-2.2-.2-1.6-.3-3.2-.3-4.9s.1-3.3.3-4.9zM10.2 9v6l5-3-5-3z',
    whatsapp: 'M4 20l1.2-4A8.2 8.2 0 1 1 8.3 19L4 20zM9.2 8.4c.3-.4.6-.4.9-.4l.6 1.4c.1.2 0 .5-.2.7l-.4.5c.6 1.2 1.6 2.2 2.8 2.8l.5-.4c.2-.2.5-.3.7-.2l1.4.6c0 .3 0 .6-.4.9-.7.7-1.8.8-2.9.3a8 8 0 0 1-3.6-3.6c-.5-1.1-.4-2.2.3-2.9z',
    phone: 'M6.6 3.5h2.6l1.4 4.1-1.9 1.5a11 11 0 0 0 6.2 6.2l1.5-1.9 4.1 1.4v2.6a2 2 0 0 1-2.2 2A16.8 16.8 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z'
  };
  const ICON_AR = { people: 'مستفيدون', basket: 'سلال', home: 'سكن', heart: 'رعاية', hands: 'تطوع', box: 'طرود', star: 'إنجاز', chart: 'نمو', calendar: 'تقويم', pin: 'موقع', meal: 'وجبات', graduate: 'تعليم' };
  const SOCIAL = ['x', 'instagram', 'snapchat', 'tiktok', 'youtube', 'whatsapp'];
  const P2 = {}; const path = (k) => P2[k] || (ICONS[k] ? (P2[k] = new Path2D(ICONS[k])) : null);
  function drawIcon(x, k, cx, cy, size, stroke, lw) {
    const p = path(k); if (!p) return;
    x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24);
    x.lineWidth = lw || 1.75; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = stroke; x.stroke(p); x.restore();
  }

  /* ---------- الألوان ---------- */
  function hexA(h, a) { const n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function paintOf(x, c, bx, by, bw, bh) {
    if (!c) return '#FFFFFF';
    if (c.k === 'grad') return G.ZadColorFX ? G.ZadColorFX.gradient(x, bx, by, bw, bh, c.ang == null ? 270 : c.ang, (c.span || 58) / 100) : '#951A41';
    return C.colorHex(c);
  }
  const alphaOf = (c) => (c && c.op != null ? c.op / 100 : 1);

  /* ---------- المسارات ---------- */
  function rr(x, X, Y, W, H, r) {
    const m = Math.min(W, H) / 2, k = (v) => Math.max(0, Math.min(m, v || 0));
    const tl = k(r.tl), tr = k(r.tr), br = k(r.br), bl = k(r.bl);
    x.beginPath(); x.moveTo(X + tl, Y); x.lineTo(X + W - tr, Y); x.arcTo(X + W, Y, X + W, Y + tr, tr); x.lineTo(X + W, Y + H - br); x.arcTo(X + W, Y + H, X + W - br, Y + H, br);
    x.lineTo(X + bl, Y + H); x.arcTo(X, Y + H, X, Y + H - bl, bl); x.lineTo(X, Y + tl); x.arcTo(X, Y, X + tl, Y, tl); x.closePath();
  }
  function rrPath(X, Y, W, H, r) { const p = new Path2D(); const m = Math.min(W, H) / 2, k = (v) => Math.max(0, Math.min(m, v || 0)); const tl = k(r.tl), tr = k(r.tr), br = k(r.br), bl = k(r.bl); p.moveTo(X + tl, Y); p.lineTo(X + W - tr, Y); p.arcTo(X + W, Y, X + W, Y + tr, tr); p.lineTo(X + W, Y + H - br); p.arcTo(X + W, Y + H, X + W - br, Y + H, br); p.lineTo(X + bl, Y + H); p.arcTo(X, Y + H, X, Y + H - bl, bl); p.lineTo(X, Y + tl); p.arcTo(X, Y, X + tl, Y, tl); p.closePath(); return p; }
  const inner = (el) => { const m = el.style.margin; return { x: el.x + m.l, y: el.y + m.t, w: Math.max(4, el.w - m.l - m.r), h: Math.max(4, el.h - m.t - m.b) }; };

  /* ---------- الصور ---------- */
  const FILTER_OK = (() => { try { const c = document.createElement('canvas').getContext('2d'); return typeof c.filter === 'string' && (c.filter = 'brightness(1.1)', c.filter === 'brightness(1.1)'); } catch (e) { return false; } })();
  const fxCache = new WeakMap();
  /* سطوع/تباين/تشبع: Canvas filter إن توفر، وإلا معالجة بكسلات (سفاري) — مخزنة مؤقتًا */
  function processed(img, st) {
    const key = st.br + '|' + st.ct + '|' + st.sat;
    if (key === '0|0|0') return img;
    let m = fxCache.get(img); if (!m) { m = {}; fxCache.set(img, m); }
    if (m[key]) return m[key];
    const W = img.width || img.naturalWidth, H = img.height || img.naturalHeight, k = Math.min(1, 1800 / Math.max(W, H));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const x = c.getContext('2d');
    if (FILTER_OK) { x.filter = 'brightness(' + (1 + st.br / 100) + ') contrast(' + (1 + st.ct / 100) + ') saturate(' + (1 + st.sat / 100) + ')'; x.drawImage(img, 0, 0, c.width, c.height); }
    else {
      x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      const b = 1 + st.br / 100, ct = 1 + st.ct / 100, s = 1 + st.sat / 100;
      for (let i = 0; i < p.length; i += 4) {
        let r = p[i] * b, g = p[i + 1] * b, bl = p[i + 2] * b;
        r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; bl = (bl - 128) * ct + 128;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl; r = l + (r - l) * s; g = l + (g - l) * s; bl = l + (bl - l) * s;
        p[i] = r; p[i + 1] = g; p[i + 2] = bl;
      }
      x.putImageData(d, 0, 0);
    }
    m[key] = c; return c;
  }
  /* رسم صورة داخل إطار: ملء/احتواء بلا تشويه، تكبير، تحريك نقطة التركيز، دوران */
  function imgXf(img, R, st, extra) {
    const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    const s0 = st.fit === 'contain' ? Math.min(R.w / iw, R.h / ih) : Math.max(R.w / iw, R.h / ih);
    const s = s0 * (st.zoom || 100) / 100 * (extra ? extra.scale / 100 : 1);
    const w = iw * s, h = ih * s;
    const fx = (st.px == null ? 50 : st.px) / 100, fy = (st.py == null ? 50 : st.py) / 100;
    /* نقطة التركيز: نفس الصيغة للملء والاحتواء */
    let cx = R.x + (R.w - w) * fx + w / 2, cy = R.y + (R.h - h) * fy + h / 2;
    if (extra) { cx += R.w * extra.dx / 100; cy += R.h * extra.dy / 100; }
    return { cx, cy, w, h, rot: st.rot || 0 };
  }
  function drawImg(x, img, t) { x.save(); x.translate(t.cx, t.cy); if (t.rot) x.rotate(t.rot * Math.PI / 180); x.drawImage(img, -t.w / 2, -t.h / 2, t.w, t.h); x.restore(); }
  function placeholder(x, R, scale) {
    x.save(); x.fillStyle = '#D6D3D3'; x.fillRect(R.x, R.y, R.w, R.h);
    const s = Math.min(R.w, R.h) * 0.22; drawIcon(x, 'image', R.x + R.w / 2, R.y + R.h / 2, s, 'rgba(255,255,255,.95)', 1.5); x.restore();
  }

  /* ---------- النص ---------- */
  function fontOf(t) { return (t.w || 400) + ' ' + Math.max(4, t.size) + 'px ' + FONT; }
  function wrap(x, text, maxW) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean); if (!words.length) { out.push(''); return; }
      let line = words[0];
      for (let i = 1; i < words.length; i++) { const t = line + ' ' + words[i]; if (x.measureText(t).width <= maxW) line = t; else { out.push(line); line = words[i]; } }
      out.push(line);
    });
    return out;
  }
  function measureBlock(x, text, t, maxW) {
    x.font = fontOf(t); if ('letterSpacing' in x) x.letterSpacing = (t.ls || 0) + 'px';
    const lines = wrap(x, text, maxW); const lh = t.size * (t.lh || 130) / 100;
    return { lines, lh, h: lines.length ? lines.length * lh : 0 };
  }
  function drawBlock(x, b, t, X, Y, W) {
    x.save(); x.font = fontOf(t); if ('letterSpacing' in x) x.letterSpacing = (t.ls || 0) + 'px';
    x.direction = 'rtl'; x.textBaseline = 'middle';
    x.globalAlpha *= alphaOf(t.c);
    const al = t.al || 'right'; x.textAlign = al === 'center' ? 'center' : al === 'left' ? 'left' : 'right';
    const ax = al === 'center' ? X + W / 2 : al === 'left' ? X : X + W;
    b.lines.forEach((ln, i) => { const ly = Y + i * b.lh + b.lh / 2; x.fillStyle = paintOf(x, t.c, X, ly - b.lh / 2, W, b.lh); x.fillText(ln, ax, ly); });
    x.restore();
  }

  /* ---------- الشعارات ---------- */
  /* res(key) يعيد صورة جاهزة: 'asset:white' | 'asset:official' | 'lib:<id>' | 'b:<blob>' — والتلوين بقناع الشفافية بدقة الرسم الفعلية */
  const tintCache = new Map();
  function tinted(src, paint, w, h, ang, span) {
    if (!paint || paint === 'orig') return src;
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    const key = paint + '|' + W + '|' + H + '|' + ang + '|' + span;
    let m = tintCache.get(src); if (!m) { m = new Map(); tintCache.set(src, m); }
    if (m.has(key)) return m.get(key);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.drawImage(src, 0, 0, W, H); x.globalCompositeOperation = 'source-in';
    x.fillStyle = paint === 'grad' ? paintOf(x, { k: 'grad', ang, span }, 0, 0, W, H) : C.colorHex({ k: paint });
    x.fillRect(0, 0, W, H);
    if (m.size > 40) m.clear(); m.set(key, c); return c;
  }
  function drawLogo(x, src, R, lg, scale, original) {
    if (!src) return null;
    const iw = src.width || src.naturalWidth, ih = src.height || src.naturalHeight; if (!iw || !ih) return null;
    let w, h;
    if (lg.lock !== false || !lg.w || !lg.h) { const s = Math.min(R.w / iw, R.h / ih) * (lg.size || 100) / 100; w = iw * s; h = ih * s; }
    else { w = lg.w; h = lg.h; }
    const cx = R.x + R.w * (lg.x == null ? 50 : lg.x) / 100, cy = R.y + R.h * (lg.y == null ? 50 : lg.y) / 100;
    const paint = original ? (lg.paint === 'orig' ? 'orig' : lg.paint) : lg.paint;
    const img = paint === 'orig' && original ? original : tinted(src, paint === 'orig' ? '' : paint, w * scale, h * scale, lg.ang, lg.span);
    x.save(); x.translate(cx, cy); if (lg.rot) x.rotate(lg.rot * Math.PI / 180); x.drawImage(img, -w / 2, -h / 2, w, h); x.restore();
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  /* ---------- تدرج فوق الصورة ---------- */
  function overlay(x, R, g) {
    if (!g || !g.on) return;
    const c1 = C.colorHex(g.c1.k === 'grad' ? { k: '#941A41' } : g.c1), c2 = C.colorHex(g.c2.k === 'grad' ? { k: '#C4693D' } : g.c2);
    const a1 = (g.c1.op == null ? 90 : g.c1.op) / 100, a2 = (g.c2.op == null ? 0 : g.c2.op) / 100;
    const ext = Math.max(0.05, (g.extent || 60) / 100), soft = Math.max(0.02, (g.soft == null ? 60 : g.soft) / 100);
    let gr;
    if (g.type === 'radial') {
      const r = Math.hypot(R.w, R.h) / 2; gr = x.createRadialGradient(R.x + R.w / 2, R.y + R.h / 2, 0, R.x + R.w / 2, R.y + R.h / 2, r);
      /* الدائري: المركز شفاف (c2) والأطراف c1 */
      const s = Math.max(0, 1 - ext); gr.addColorStop(0, hexA(c2, a2)); gr.addColorStop(Math.min(.98, s), hexA(c2, a2)); gr.addColorStop(Math.min(1, s + (1 - s) * soft + .001), hexA(c1, a1)); gr.addColorStop(1, hexA(c1, a1));
    } else {
      const ang = g.pos === 'top' ? 180 : g.pos === 'right' ? 270 : g.pos === 'left' ? 90 : g.pos === 'custom' || g.pos === 'full' ? (g.ang || 0) : 0;
      const a = ang * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), L = (Math.abs(dx) * R.w + Math.abs(dy) * R.h) / 2, cx = R.x + R.w / 2, cy = R.y + R.h / 2;
      /* البداية (c1) عند الحافة المختارة، تمتد بنسبة extent ثم تتلاشى إلى c2 */
      gr = x.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
      if (g.pos === 'full') { gr.addColorStop(0, hexA(c1, a1)); gr.addColorStop(1, hexA(c2, a2)); }
      else { const hard = ext * (1 - soft); gr.addColorStop(0, hexA(c1, a1)); gr.addColorStop(Math.min(.99, hard), hexA(c1, a1)); gr.addColorStop(Math.min(1, ext), hexA(c2, a2)); gr.addColorStop(1, hexA(c2, a2)); }
    }
    x.save(); x.fillStyle = gr; x.fillRect(R.x, R.y, R.w, R.h); x.restore();
  }

  /* ---------- البطاقة ---------- */
  function drawEl(x, doc, el, A, opt) {
    const st = el.style, ct = doc.content[el.id] || {}, scale = opt.scale || 1;
    const R = inner(el); const rad = st.radius;
    x.save();
    x.globalAlpha = (st.op == null ? 100 : st.op) / 100;
    if (st.rot) { x.translate(R.x + R.w / 2, R.y + R.h / 2); x.rotate(st.rot * Math.PI / 180); x.translate(-(R.x + R.w / 2), -(R.y + R.h / 2)); }
    if (st.blur && FILTER_OK) x.filter = 'blur(' + st.blur + 'px)';
    const bgA = alphaOf(st.bg);
    /* الظل والخلفية */
    if (el.kind !== 'logo' || bgA > 0) {
      if (st.shadow && st.shadow.on && bgA > 0) { x.save(); x.shadowColor = 'rgba(0,0,0,' + (st.shadow.op / 100) + ')'; x.shadowBlur = st.shadow.blur * scale; x.shadowOffsetY = st.shadow.y * scale; rr(x, R.x, R.y, R.w, R.h, rad); x.fillStyle = '#FFFFFF'; x.globalAlpha *= bgA; x.fill(); x.restore(); }
      if (bgA > 0) { x.save(); x.globalAlpha *= bgA; rr(x, R.x, R.y, R.w, R.h, rad); x.fillStyle = paintOf(x, st.bg, R.x, R.y, R.w, R.h); x.fill(); x.restore(); }
    }
    /* الصورة والتدرج داخل الإطار */
    const hasImgArea = el.kind === 'news' || el.kind === 'image' || (ct.img && st.img.show !== false && el.kind !== 'header' && el.kind !== 'footer');
    let IR = null;
    if (hasImgArea) {
      const area = Math.max(10, Math.min(100, st.img.area || 100)) / 100;
      IR = area >= 1 ? R : { x: R.x, y: R.y, w: R.w, h: R.h * area };
      x.save(); rr(x, R.x, R.y, R.w, R.h, rad); x.clip();
      if (area < 1) { rr(x, IR.x, IR.y, IR.w, IR.h, st.imgRadius); x.clip(); }
      const img = ct.img && A.get(ct.img);
      if (img) drawImg(x, processed(img, st.img), imgXf(img, IR, st.img)); else placeholder(x, IR, scale);
      overlay(x, IR, st.grad);
      x.restore();
    }
    /* الحد */
    if (st.border && st.border.on && el.kind !== 'footer') { x.save(); rr(x, R.x + st.border.w / 2, R.y + st.border.w / 2, R.w - st.border.w, R.h - st.border.w, rad); x.lineWidth = st.border.w; x.globalAlpha *= alphaOf(st.border.c); x.strokeStyle = paintOf(x, st.border.c, R.x, R.y, R.w, R.h); x.stroke(); x.restore(); }
    x.filter = 'none';
    const pad = st.pad, B = { x: R.x + pad.l, y: R.y + pad.t, w: Math.max(10, R.w - pad.l - pad.r), h: Math.max(10, R.h - pad.t - pad.b) };
    const T = st.text, logoSrc = ct.logo && A.get(ct.logo.src), logoOrig = ct.logo && A.get(ct.logo.src + '#orig');
    const k = el.kind;
    if (k === 'news' || k === 'text' || k === 'image' || k === 'shape') {
      if (k === 'image' || k === 'shape') { if (logoSrc) drawLogo(x, logoSrc, B, st.logo, scale, logoOrig); }
      else textStack(x, el, ct, B, A, scale);
    } else if (k === 'stat') {
      const isz = st.icon.size; if (ct.icon) drawIcon(x, ct.icon, B.x + B.w - isz / 2, B.y + isz / 2, isz, paintOf(x, st.icon.c, B.x, B.y, B.w, B.h), 1.6);
      const nb = measureBlock(x, ct.num, T.num, B.w), tb = measureBlock(x, ct.title, T.title, B.w);
      const tot = nb.h + T.gap + tb.h; const y0 = Math.max(B.y + (ct.icon ? isz + T.gap : 0), B.y + B.h - tot);
      if (T.num.show !== false) drawBlock(x, nb, T.num, B.x, y0, B.w);
      if (T.title.show !== false) drawBlock(x, tb, T.title, B.x, y0 + nb.h + T.gap, B.w);
    } else if (k === 'partner') {
      const tb = T.title.show !== false && ct.title ? measureBlock(x, ct.title, T.title, B.w) : { h: 0, lines: [] };
      const LB = { x: B.x, y: B.y, w: B.w, h: Math.max(10, B.h - tb.h - (tb.h ? T.gap : 0)) };
      if (logoSrc) drawLogo(x, logoSrc, LB, st.logo, scale, logoOrig); else drawIcon(x, 'image', LB.x + LB.w / 2, LB.y + LB.h / 2, Math.min(LB.w, LB.h) * 0.42, '#B9B4B4', 1.4);
      if (tb.h) drawBlock(x, tb, T.title, B.x, B.y + B.h - tb.h, B.w);
    } else if (k === 'band') {
      const stats = (ct.stats || []).filter((s) => s && (s.num || s.label));
      const headW = B.w * (stats.length ? 0.34 : 1);
      const HB = { x: B.x + B.w - headW, y: B.y, w: headW, h: B.h };
      if (logoSrc && st.logo.replace !== false) drawLogo(x, logoSrc, HB, st.logo, scale, logoOrig);
      else { const tb = measureBlock(x, ct.title, T.title, HB.w); drawBlock(x, tb, T.title, HB.x, HB.y + (HB.h - tb.h) / 2, HB.w); }
      if (stats.length) {
        const SW = (B.w - headW) / stats.length; x.save(); x.strokeStyle = paintOf(x, T.desc.c, B.x, B.y, B.w, B.h); x.globalAlpha *= 0.45; x.lineWidth = Math.max(1, 1.5 * doc.page.w / 1080);
        for (let i = 0; i <= stats.length - 1; i++) { const lx = B.x + B.w - headW - i * SW; x.beginPath(); x.moveTo(lx, B.y + B.h * 0.18); x.lineTo(lx, B.y + B.h * 0.82); x.stroke(); }
        x.restore();
        stats.forEach((s, i) => { const sx = B.x + B.w - headW - (i + 1) * SW, nb = measureBlock(x, s.num, T.num, SW - 8), lb = measureBlock(x, s.label, T.desc, SW - 8); const y0 = B.y + (B.h - nb.h - lb.h - T.gap) / 2; drawBlock(x, nb, T.num, sx + 4, y0, SW - 8); drawBlock(x, lb, T.desc, sx + 4, y0 + nb.h + T.gap, SW - 8); });
      }
    } else if (k === 'logo') {
      if (logoSrc) drawLogo(x, logoSrc, R, st.logo, scale, logoOrig); else drawIcon(x, 'image', R.x + R.w / 2, R.y + R.h / 2, Math.min(R.w, R.h) * .4, '#B9B4B4');
    } else if (k === 'header') drawHeader(x, doc, el, ct, B, A, scale);
    else if (k === 'footer') drawFooter(x, doc, el, ct, R, scale);
    x.restore();
    /* البروز: طبقة الشخص فوق حافة الإطار العليا، والخلفية تبقى مقصوصة داخله */
    if (st.pop && st.pop.on && IR) {
      const cutImg = A.get(ct.cut) ; const base = ct.img && A.get(ct.img);
      if (cutImg) {
        const lift = R.h * (st.pop.lift || 0) / 100;
        x.save(); x.globalAlpha = (st.op == null ? 100 : st.op) / 100;
        const clip = new Path2D(); clip.rect(R.x, R.y - lift, R.w, lift + R.h * 0.5); clip.addPath(rrPath(R.x, R.y, R.w, R.h, rad)); x.clip(clip);
        const extra = { scale: st.pop.scale || 100, dx: (st.pop.x == null ? 50 : st.pop.x) - 50, dy: (st.pop.y == null ? 50 : st.pop.y) - 50 };
        /* القص التلقائي من نفس الصورة يطابق تحويلها تمامًا؛ صورة PNG مرفوعة تُحتوى أسفل الإطار */
        const t0 = ct.cutSame && base ? imgXf(base, IR, st.img, extra) : imgXf(cutImg, IR, { fit: 'contain', zoom: 100, px: 50, py: 100, rot: 0 }, extra);
        drawImg(x, ct.cutSame ? processed(cutImg, st.img) : cutImg, t0);
        x.restore();
      }
    }
  }
  function textStack(x, el, ct, B, A, scale) {
    const T = el.style.text, st = el.style;
    const parts = [];
    const logoSrc = ct.logo && A.get(ct.logo.src), logoOrig = ct.logo && A.get(ct.logo.src + '#orig');
    if (ct.cat && T.cat.show !== false) parts.push(['cat', measureBlock(x, ct.cat, T.cat, B.w)]);
    if (logoSrc && st.logo.replace !== false) {
      const lh = Math.max(20, B.h * 0.28 * (st.logo.size || 100) / 100);
      parts.push(['logo', { h: lh }]);
    } else if (ct.title && T.title.show !== false) parts.push(['title', measureBlock(x, ct.title, T.title, B.w)]);
    if (ct.sub && T.sub.show !== false) parts.push(['sub', measureBlock(x, ct.sub, T.sub, B.w)]);
    if (ct.desc && T.desc.show !== false) parts.push(['desc', measureBlock(x, ct.desc, T.desc, B.w)]);
    if (ct.num && T.num.show !== false) parts.push(['num', measureBlock(x, ct.num, T.num, B.w)]);
    if (ct.date && T.date.show !== false) parts.push(['date', measureBlock(x, ct.date, T.date, B.w)]);
    if (ct.icon) parts.unshift(['icon', { h: st.icon.size }]);
    const tot = parts.reduce((a, p) => a + p[1].h, 0) + T.gap * Math.max(0, parts.length - 1);
    let y = T.pos === 'top' ? B.y : T.pos === 'center' ? B.y + (B.h - tot) / 2 : B.y + B.h - tot;
    parts.forEach(([k, b]) => {
      if (k === 'icon') drawIcon(x, ct.icon, B.x + B.w - b.h / 2, y + b.h / 2, b.h, paintOf(x, st.icon.c, B.x, B.y, B.w, B.h), 1.6);
      else if (k === 'logo') { const lg = Object.assign({}, st.logo, { size: 100, x: T.title.al === 'center' ? 50 : T.title.al === 'left' ? 0 : 100, y: 50 }); const LB = { x: B.x, y, w: B.w, h: b.h }; const r = drawLogoAligned(x, logoSrc, LB, st.logo, T.title.al, scale, logoOrig); void r; void lg; }
      else if (k === 'cat') { drawChip(x, b, T.cat, B, y); }
      else drawBlock(x, b, T[k], B.x, y, B.w);
      y += b.h + T.gap;
    });
  }
  function drawLogoAligned(x, src, LB, lg, al, scale, orig) {
    const iw = src.width || src.naturalWidth, ih = src.height || src.naturalHeight; const s = Math.min(LB.w / iw, LB.h / ih); const w = iw * s, h = ih * s;
    const X = al === 'center' ? LB.x + (LB.w - w) / 2 : al === 'left' ? LB.x : LB.x + LB.w - w;
    const img = lg.paint === 'orig' && orig ? orig : tinted(src, lg.paint === 'orig' ? '' : lg.paint, w * scale, h * scale, lg.ang, lg.span);
    x.drawImage(img, X, LB.y + (LB.h - h) / 2, w, h);
  }
  function drawChip(x, b, t, B, y) { drawBlock(x, b, t, B.x, y, B.w); }
  function drawHeader(x, doc, el, ct, B, A, scale) {
    const st = el.style, T = st.text;
    /* الشعار يسارًا */
    const lsrc = A.get(ct.logo ? ct.logo.src : 'asset:white'), lorig = A.get(ct.logo ? ct.logo.src + '#orig' : 'asset:white#orig');
    const LW = B.w * 0.3 * (st.logo.size || 100) / 100, LB = { x: B.x, y: B.y, w: LW, h: B.h };
    if (lsrc) drawLogo(x, lsrc, LB, Object.assign({}, st.logo, { size: 100, x: 50, y: 50 }), scale, lorig);
    const TW = B.w - LW - B.w * 0.04;
    /* يصغر العنوان تلقائيًا إن تجاوز ارتفاع الهيدر، فلا يُقص سطر التاريخ */
    let TT = T.title, tb = measureBlock(x, ct.title, TT, TW);
    const avail = B.h - (ct.sub && T.sub.show !== false ? T.sub.size * (T.sub.lh || 130) / 100 + T.gap : 0) - (T.date.show !== false ? Math.max(T.date.size * 2.1, T.date.size * 1.3 * (doc.dates.sep === 'nl' && doc.dates.show === 'both' ? 2 : 1)) + T.gap * 1.6 : 0);
    for (let i = 0; i < 12 && tb.h > avail && TT.size > T.title.size * 0.45; i++) { TT = Object.assign({}, TT, { size: TT.size * 0.9 }); tb = measureBlock(x, ct.title, TT, TW); }
    const sb = ct.sub && T.sub.show !== false ? measureBlock(x, ct.sub, T.sub, TW) : { h: 0, lines: [] };
    const lines = C.dateLines(doc.dates);
    const showCal = st.cal !== false;
    const db = T.date.show !== false ? measureBlock(x, lines.join('\n'), T.date, TW - (showCal ? T.date.size * 2.6 : 0)) : { h: 0, lines: [] };
    const tot = tb.h + (sb.h ? T.gap + sb.h : 0) + (db.h ? T.gap * 1.6 + Math.max(db.h, showCal ? T.date.size * 2.1 : 0) : 0);
    let y = B.y + (B.h - tot) / 2; const X = B.x + B.w - TW;
    if (sb.h) { drawBlock(x, sb, T.sub, X, y, TW); y += sb.h + T.gap; }
    drawBlock(x, tb, TT, X, y, TW); y += tb.h + T.gap * 1.6;
    if (db.h) {
      const cs = T.date.size * 2.1;
      if (showCal) { drawCalendar(x, B.x + B.w - cs / 2, y + Math.max(db.h, cs) / 2, cs, doc.dates, paintOf(x, st.icon.c, B.x, B.y, B.w, B.h), T.date); }
      drawBlock(x, db, T.date, X, y + (Math.max(db.h, showCal ? cs : 0) - db.h) / 2, TW - (showCal ? cs * 1.25 : 0));
    }
  }
  /* رسم التقويم: يتحدث تلقائيًا برقم الشهر الميلادي والسنة الهجرية */
  function drawCalendar(x, cx, cy, s, dt, stroke, t) {
    x.save(); x.strokeStyle = stroke; x.fillStyle = stroke; x.lineWidth = Math.max(1.2, s * 0.06); x.lineCap = 'round'; x.lineJoin = 'round';
    const X = cx - s / 2, Y = cy - s / 2 + s * 0.08, W = s, H = s * 0.88; rr(x, X, Y, W, H, { tl: s * .14, tr: s * .14, br: s * .14, bl: s * .14 }); x.stroke();
    x.beginPath(); x.moveTo(X, Y + H * 0.28); x.lineTo(X + W, Y + H * 0.28); x.stroke();
    x.beginPath(); x.moveTo(X + W * .3, Y - s * .1); x.lineTo(X + W * .3, Y + s * .1); x.moveTo(X + W * .7, Y - s * .1); x.lineTo(X + W * .7, Y + s * .1); x.stroke();
    x.font = '900 ' + (H * 0.44) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'ltr';
    x.fillText(String(dt.primary === 'g' ? dt.g1.m : dt.h1.m), cx, Y + H * 0.64);
    x.restore();
  }
  function drawFooter(x, doc, el, ct, R, scale) {
    const st = el.style, T = st.text;
    if (st.border && st.border.on) { x.save(); x.globalAlpha *= alphaOf(st.border.c); x.strokeStyle = paintOf(x, st.border.c, R.x, R.y, R.w, 2); x.lineWidth = st.border.w; x.beginPath(); x.moveTo(R.x, R.y + st.border.w / 2); x.lineTo(R.x + R.w, R.y + st.border.w / 2); x.stroke(); x.restore(); }
    const cy = R.y + R.h / 2 + st.border.w, isz = st.icon.size, stroke = paintOf(x, st.icon.c, R.x, R.y, R.w, R.h);
    const icons = (ct.icons || []).filter((k) => ICONS[k]);
    let xr = R.x + R.w;
    icons.forEach((k) => { drawIcon(x, k, xr - isz / 2, cy, isz, stroke, 1.6); xr -= isz * 1.45; });
    if (ct.title) { const b = measureBlock(x, ct.title, Object.assign({}, T.title, { al: 'right' }), R.w / 2); drawBlock(x, b, Object.assign({}, T.title, { al: 'right' }), xr - R.w / 2 - isz * 0.1, cy - b.h / 2, R.w / 2); }
    if (ct.sub) {
      x.save(); x.font = fontOf(T.title); x.direction = 'ltr'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = paintOf(x, T.title.c, R.x, R.y, R.w, R.h); x.globalAlpha *= alphaOf(T.title.c);
      drawIcon(x, 'phone', R.x + isz / 2, cy, isz * 0.9, stroke, 1.6); x.fillText(ct.sub, R.x + isz * 1.3, cy); x.restore();
    }
  }

  /* الرسم الكامل للصفحة. opt.only: رسم بطاقة واحدة (تصدير خبر مستقل) */
  function render(x, doc, A, opt) {
    opt = opt || {}; const P = doc.page;
    x.save();
    if (!opt.only) {
      x.globalAlpha = alphaOf(P.bg); x.fillStyle = paintOf(x, P.bg, 0, 0, P.w, P.h); x.fillRect(0, 0, P.w, P.h); x.globalAlpha = 1;
    }
    doc.design.elements.forEach((el) => { if (el.hidden) return; if (opt.only && !opt.only.includes(el.id)) return; drawEl(x, doc, el, A, opt); });
    x.restore();
  }
  /* حدود الرسم الفعلية لعنصر (تشمل البروز فوق الإطار) */
  function bounds(el) { const R = inner(el); const lift = el.style.pop && el.style.pop.on ? R.h * (el.style.pop.lift || 0) / 100 : 0; return { x: el.x, y: el.y - lift, w: el.w, h: el.h + lift }; }
  G.ZadMonthlyRender = { render, drawEl, bounds, ICONS, ICON_AR, SOCIAL, FONT, drawIcon, FILTER_OK };
})(typeof window !== 'undefined' ? window : globalThis);
