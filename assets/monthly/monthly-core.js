/* «الزاد في شهر» — النواة الصافية (بلا DOM): نموذج البيانات، التواريخ بأم القرى، التخطيط وإعادة التوزيع، العمليات، السجل.
   المحتوى (content) منفصل عن التصميم (design): إعادة التصميم مستقبلًا تحتفظ بالأخبار كما هي. */
(function (G) {
  'use strict';
  const FIVE = ['grad', 'burg', 'gold', 'gray', 'white'];
  const HEX = { burg: '#951A41', gold: '#E6B022', gray: '#928888', white: '#FFFFFF' };
  const HMONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const GMONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  /* المقاسات: كما طلب فهد، و1200×675 لـ X. A4 بدقة 150 نقطة (300 DPI = ×2) */
  const SIZES = {
    story: { w: 1080, h: 1920, ar: 'ستوري 1080×1920' },
    square: { w: 1080, h: 1080, ar: 'مربع 1080×1080' },
    portrait: { w: 1080, h: 1350, ar: 'إنستقرام 1080×1350' },
    x: { w: 1200, h: 675, ar: 'X ‏1200×675' },
    a4: { w: 1240, h: 1754, ar: 'A4 للطباعة' },
    custom: { w: 1080, h: 1350, ar: 'مقاس مخصص' }
  };
  /* المسافات الافتراضية كنسبة من عرض الصفحة (تتناسب مع كل مقاس) */
  /* نسب من عرض الصفحة مقيسة من عينة فهد الثانية (1080×1920): هامش خارجي 26، فراغ بين البطاقات 14–18،
     ارتفاع الهيدر 309، الفراغ بعد الهيدر 14، نصف قطر الزوايا 33، حشو البطاقات الداخلي ~25 يمينًا و~39 أسفل،
     التذييل من أعلى خطه 1873 إلى آخره 1893، والهامش السفلي 27. */
  const RATIOS = { margin: 0.024, gap: 0.0148, headerH: 0.286, headerGap: 0.013, pad: 0.028, radius: 0.0306, footerH: 0.055 };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (n) => Math.round(n);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let seq = 0;
  const uid = (p) => (p || 'e') + Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1e4).toString(36);

  /* ---------------- التواريخ (أم القرى عبر Intl) ---------------- */
  let FMT = null;
  const fmt = () => FMT || (FMT = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }));
  function hijriOf(date) {
    const p = {}; fmt().formatToParts(date).forEach((x) => { p[x.type] = x.value; });
    return { d: +p.day, m: +p.month, y: parseInt(p.year, 10) };
  }
  const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  /* أول يوم ميلادي في الشهر الهجري (m: 1..12) */
  function hijriStart(m, y) {
    const approx = utc(622, 7, 16).getTime() + ((y - 1) * 354.367 + (m - 1) * 29.53) * 864e5;
    for (let k = -45; k <= 45; k++) {
      const dt = new Date(approx + k * 864e5); const h = hijriOf(dt);
      if (h.y === y && h.m === m && h.d === 1) return dt;
    }
    for (let k = -45; k <= 45; k++) { const dt = new Date(approx + k * 864e5); const h = hijriOf(dt); if (h.y === y && h.m === m) return new Date(dt.getTime() - (h.d - 1) * 864e5); }
    return new Date(approx);
  }
  const nextH = (m, y) => (m === 12 ? { m: 1, y: y + 1 } : { m: m + 1, y });
  function hijriEnd(m, y) { const n = nextH(m, y); return new Date(hijriStart(n.m, n.y).getTime() - 864e5); }
  const gStart = (m, y) => utc(y, m, 1);
  const gEnd = (m, y) => utc(y, m + 1, 0);
  const cmp = (a, b) => (a.y - b.y) || (a.m - b.m);
  function rangeText(a, b, names, suffix) {
    if (!b || cmp(a, b) === 0) return names[a.m - 1] + ' ' + a.y + ' ' + suffix;
    if (a.y === b.y) return names[a.m - 1] + ' – ' + names[b.m - 1] + ' ' + a.y + ' ' + suffix;
    return names[a.m - 1] + ' ' + a.y + ' – ' + names[b.m - 1] + ' ' + b.y + ' ' + suffix;
  }
  /* يحدّث السطر الآخر تلقائيًا من السطر الأساسي (primary: 'h' أو 'g') */
  function syncDates(dt) {
    const d = clone(dt);
    if (d.mode !== 'range') { d.h2 = clone(d.h1); d.g2 = clone(d.g1); }
    if (cmp(d.h2, d.h1) < 0) d.h2 = clone(d.h1);
    if (cmp(d.g2, d.g1) < 0) d.g2 = clone(d.g1);
    if (d.primary === 'g') {
      const a = hijriOf(gStart(d.g1.m, d.g1.y)), b = hijriOf(gEnd(d.g2.m, d.g2.y));
      d.h1 = { m: a.m, y: a.y }; d.h2 = { m: b.m, y: b.y };
    } else {
      const s = hijriStart(d.h1.m, d.h1.y), e = hijriEnd(d.h2.m, d.h2.y);
      d.g1 = { m: s.getUTCMonth() + 1, y: s.getUTCFullYear() }; d.g2 = { m: e.getUTCMonth() + 1, y: e.getUTCFullYear() };
    }
    return d;
  }
  function dateLines(dt) {
    const h = dt.manual && dt.hText ? dt.hText : rangeText(dt.h1, dt.h2, HMONTHS, 'هـ');
    const g = dt.manual && dt.gText ? dt.gText : rangeText(dt.g1, dt.g2, GMONTHS, 'م');
    if (dt.show === 'h') return [h];
    if (dt.show === 'g') return [g];
    if (dt.sep === 'nl') return [h, g];
    return [h + (dt.sep === 'bar' ? '  |  ' : '  ·  ') + g];
  }
  function currentDates(now) {
    now = now || new Date();
    const h = hijriOf(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
    return syncDates({ mode: 'single', primary: 'h', h1: { m: h.m, y: h.y }, h2: { m: h.m, y: h.y }, g1: { m: now.getMonth() + 1, y: now.getFullYear() }, g2: { m: now.getMonth() + 1, y: now.getFullYear() }, show: 'both', sep: 'dot', manual: false, hText: '', gText: '' });
  }

  /* ---------------- الأنماط الافتراضية ---------------- */
  const col = (k, op, ang) => ({ k, op: op == null ? 100 : op, ang: ang == null ? 270 : ang, span: 58 });
  const four = (v) => ({ t: v, r: v, b: v, l: v, link: true });
  const corners = (v) => ({ tl: v, tr: v, br: v, bl: v, link: true });
  const txt = (size, w, c, extra) => Object.assign({ size, w, c: col(c), ls: 0, lh: 130, al: 'right', show: true }, extra || {});
  function baseStyle(kind, W) {
    const R = rnd(W * RATIOS.radius), P = rnd(W * RATIOS.pad), s = W / 1080;
    const st = {
      bg: col('white'), op: 100, border: { on: false, w: 2, c: col('gray', 40) },
      radius: corners(R), imgRadius: corners(0), pad: four(P), margin: four(0),
      shadow: { on: true, blur: rnd(30 * s), y: rnd(10 * s), op: 12 }, blur: 0, rot: 0,
      img: { fit: 'cover', zoom: 100, px: 50, py: 50, rot: 0, br: 0, ct: 0, sat: 0, area: 100, show: true },
      grad: { on: false, type: 'linear', pos: 'bottom', ang: 0, c1: col('burg', 90), c2: col('burg', 0), extent: 65, soft: 60 },
      text: { pos: 'bottom', gap: rnd(8 * s),
        title: txt(rnd(34 * s), 700, 'gray'), desc: txt(rnd(22 * s), 400, 'gray'), num: txt(rnd(44 * s), 900, 'burg'),
        cat: txt(rnd(18 * s), 500, 'burg'), date: txt(rnd(18 * s), 400, 'gray'), sub: txt(rnd(20 * s), 400, 'gray') },
      icon: { c: col('burg'), size: rnd(56 * s) },
      logo: { paint: 'white', ang: 270, span: 58, size: 100, lock: true, w: 0, h: 0, x: 50, y: 50 },
      pop: { on: false, x: 50, y: 50, scale: 100, lift: 18 }
    };
    if (kind === 'news') {
      st.bg = col('gray', 100); st.shadow.on = false;
      st.grad.on = true;
      ['title', 'desc', 'cat', 'date', 'sub', 'num'].forEach((k) => { st.text[k].c = col('white'); });
      st.text.cat.c = col('gold');
    }
    if (kind === 'stat') { st.text.title = txt(rnd(22 * s), 500, 'gray', { al: 'right' }); st.text.pos = 'center'; }
    if (kind === 'partner') { st.text.title = txt(rnd(22 * s), 500, 'gray', { al: 'center' }); st.text.pos = 'bottom'; }
    if (kind === 'band') {
      st.bg = col('grad', 100, 270); st.shadow.on = false;
      st.text.title = txt(rnd(36 * s), 700, 'white'); st.text.num = txt(rnd(40 * s), 900, 'white', { al: 'center' }); st.text.desc = txt(rnd(18 * s), 400, 'white', { al: 'center' });
    }
    if (kind === 'text') { st.bg = col('white', 0); st.shadow.on = false; st.pad = four(0); st.text.pos = 'top'; st.text.title = txt(rnd(40 * s), 700, 'burg'); }
    if (kind === 'image') { st.shadow.on = false; st.bg = col('gray', 100); }
    if (kind === 'shape') { st.bg = col('burg', 100); st.shadow.on = false; }
    if (kind === 'logo') { st.bg = col('white', 0); st.shadow.on = false; st.pad = four(0); st.logo.paint = 'burg'; }
    if (kind === 'header') {
      st.bg = col('grad', 100, 270); st.shadow.on = false; st.pad = four(rnd(W * 0.035));
      st.text.title = txt(rnd(64 * s), 900, 'white'); st.text.sub = txt(rnd(24 * s), 400, 'white'); st.text.date = txt(rnd(24 * s), 500, 'white');
      st.logo.paint = 'white'; st.icon.c = col('white');
    }
    if (kind === 'footer') {
      st.bg = col('white', 0); st.shadow.on = false; st.radius = corners(0); st.pad = four(0);
      st.text.title = txt(rnd(24 * s), 500, 'gray'); st.icon.c = col('burg'); st.icon.size = rnd(30 * s);
      st.border = { on: true, w: Math.max(1, rnd(2 * s)), c: col('gray', 45) };
    }
    return st;
  }
  const KIND_AR = { news: 'خبر', stat: 'إحصائية', partner: 'شراكة', band: 'شريط مميز', text: 'نص', image: 'صورة', shape: 'شكل', logo: 'شعار', header: 'الهيدر', footer: 'التذييل' };
  /* الأقسام التي تُعاد تهيئتها تلقائيًا (بالترتيب من الأعلى) */
  const SECTIONS = ['news', 'band', 'partner', 'stat'];
  const SEC_OF = { news: 'news', band: 'band', partner: 'partner', stat: 'stat' };
  const SAMPLE = 'نص تجريبي';

  function newContent(kind, i) {
    const n = i == null ? '' : ' ' + (i + 1);
    const c = { title: '', desc: '', date: '', cat: '', num: '', sub: '', icon: '', img: '', logo: null, cut: '', stats: [] };
    if (kind === 'news') { c.title = 'عنوان الخبر' + n + ' (' + SAMPLE + ')'; c.desc = 'وصف مختصر للخبر يُستبدل بالنص الفعلي.'; c.cat = ''; }
    if (kind === 'stat') { c.title = 'وصف الإحصائية'; c.num = '0'; c.icon = ['people', 'basket', 'home', 'heart'][(i || 0) % 4]; }
    if (kind === 'partner') { c.title = 'اسم الشريك' + n; }
    if (kind === 'band') { c.title = 'اسم البرنامج (' + SAMPLE + ')'; c.stats = [{ num: '0', label: 'مستفيد' }, { num: '0', label: 'سلة' }, { num: '0', label: 'متطوع' }]; }
    if (kind === 'text') { c.title = 'نص جديد'; }
    if (kind === 'header') { c.title = 'الزاد في شهر'; c.sub = ''; }
    if (kind === 'footer') { c.title = 'Alzaadsa'; c.sub = ''; c.icons = ['x', 'instagram', 'snapchat', 'tiktok', 'youtube']; }
    return c;
  }
  function makeEl(doc, kind, extra) {
    const id = uid(kind[0]);
    const count = doc.design.elements.filter((e) => e.kind === kind).length;
    doc.content[id] = newContent(kind, count);
    const el = Object.assign({ id, kind, name: (KIND_AR[kind] || kind) + ' ' + (count + 1), hidden: false, locked: false, group: '', flow: !!SEC_OF[kind], span: 0, main: false, x: 0, y: 0, w: 300, h: 300, style: baseStyle(kind, doc.page.w) }, extra || {});
    if (kind === 'header' || kind === 'footer') { el.name = KIND_AR[kind]; el.pin = kind === 'header' ? 'top' : 'bottom'; el.flow = false; }
    return el;
  }

  function defaultDoc(opt) {
    opt = opt || {};
    const sz = SIZES[opt.size || 'portrait'];
    const W = sz.w;
    const doc = {
      v: 1, id: opt.id || uid('r'), name: opt.name || '', created: Date.now(), updated: Date.now(),
      page: { size: opt.size || 'portrait', w: W, h: sz.h, autoH: true, bg: col('white'),
        margin: four(rnd(W * RATIOS.margin)), gap: rnd(W * RATIOS.gap), mode: 'grid', cols: 12, safe: false, grid: false, snap: true },
      dates: currentDates(opt.now),
      content: {},
      design: { elements: [], heights: { news: rnd(W * 0.36), main: rnd(W * 0.5), band: rnd(W * 0.2), partner: rnd(W * 0.17), stat: rnd(W * 0.2) } }
    };
    const add = (kind, extra) => { const e = makeEl(doc, kind, extra); doc.design.elements.push(e); return e; };
    add('header');
    add('news', { main: true, name: 'الخبر الرئيسي' });
    for (let i = 0; i < 4; i++) add('news');
    add('band', { name: 'الشريط المميز' });
    for (let i = 0; i < 3; i++) add('partner');
    for (let i = 0; i < 4; i++) add('stat');
    add('footer');
    tidy(doc);
    return doc;
  }

  /* ---------------- التخطيط ---------------- */
  /* تقسيم n بطاقة على صفوف من 3 و2 بلا فراغات (1 تبقى منفردة بعرض كامل) */
  function partition(n, max) {
    max = max || 3; const rows = [];
    if (n <= 0) return rows;
    if (n <= max) return [n];
    let left = n;
    while (left > 0) {
      if (left <= max) { rows.push(left); break; }
      if (max === 3 && left === 4) { rows.push(2, 2); break; }
      if (max === 4 && left === 5) { rows.push(3, 2); break; }
      if (max === 4 && left === 6) { rows.push(3, 3); break; }
      rows.push(max); left -= max;
    }
    return rows;
  }
  const contentBox = (doc) => {
    const m = doc.page.margin; const els = doc.design.elements;
    const hd = els.find((e) => e.kind === 'header' && !e.hidden);
    const top = hd ? hd.y + hd.h + rnd(doc.page.w * RATIOS.headerGap) : m.t;
    return { x: m.l, y: top, w: doc.page.w - m.l - m.r };
  };
  /* إعادة التوزيع: للأقسام فقط. resetH = true يعيد الارتفاعات للافتراضي (زر الترتيب) */
  function reflow(doc, resetH) {
    const P = doc.page, els = doc.design.elements, gap = P.gap, H = doc.design.heights;
    const hd = els.find((e) => e.kind === 'header');
    if (hd) { hd.x = P.margin.l; hd.y = P.margin.t; hd.w = P.w - P.margin.l - P.margin.r; if (resetH || !hd.h || hd.h < 40) hd.h = rnd(P.w * RATIOS.headerH); }
    const box = contentBox(doc);
    let y = box.y;
    SECTIONS.forEach((sec) => {
      const list = els.filter((e) => e.flow && SEC_OF[e.kind] === sec && !e.hidden);
      if (!list.length) return;
      let rows = [];
      const main = sec === 'news' ? list.filter((e) => e.main) : [];
      main.forEach((e) => rows.push([e]));
      const rest = list.filter((e) => !main.includes(e));
      const hasSpan = rest.some((e) => e.span > 0);
      if (hasSpan) {
        /* أعمدة يحددها المستخدم: تعبئة متتالية بـ 12 وحدة */
        let row = [], used = 0;
        rest.forEach((e) => { const s = clamp(e.span || 4, 1, 12); if (used + s > 12 && row.length) { rows.push(row); row = []; used = 0; } row.push(e); used += s; });
        if (row.length) rows.push(row);
      } else {
        const max = sec === 'stat' ? 4 : 3;
        const parts = sec === 'band' ? rest.map(() => 1) : partition(rest.length, max);
        let i = 0; parts.forEach((k) => { rows.push(rest.slice(i, i + k)); i += k; });
      }
      rows.forEach((row) => {
        const units = row.map((e) => (hasSpan && !e.main ? clamp(e.span || 4, 1, 12) : 1));
        const total = units.reduce((a, b) => a + b, 0);
        const free = box.w - gap * (row.length - 1);
        const defH = row[0].main ? H.main : H[sec];
        const rowH = resetH ? defH : Math.max(...row.map((e) => (e.h > 20 && e._placed ? e.h : defH)));
        let x = box.x + box.w; /* من اليمين (RTL) */
        row.forEach((e, i) => {
          const w = i === row.length - 1 ? x - box.x : rnd(free * units[i] / total);
          e.w = w; e.h = rowH; e.x = x - w; e.y = y; e._placed = true; x -= w + gap;
        });
        y += rowH + gap;
      });
    });
    const ft = els.find((e) => e.kind === 'footer');
    const fh = rnd(P.w * RATIOS.footerH);
    if (ft) { ft.x = P.margin.l; ft.w = P.w - P.margin.l - P.margin.r; if (resetH || !ft.h) ft.h = fh; }
    fitHeight(doc);
    return doc;
  }
  /* الارتفاع التلقائي: يتمدد التقرير ويتقلص حسب المحتوى، والتذييل ملتصق بالأسفل */
  function fitHeight(doc) {
    const P = doc.page, els = doc.design.elements;
    const ft = els.find((e) => e.kind === 'footer');
    let bottom = 0;
    els.forEach((e) => { if (e.hidden || e.kind === 'footer') return; bottom = Math.max(bottom, e.y + e.h + ((e.style && e.style.pop && e.style.pop.on) ? 0 : 0)); });
    if (P.autoH) {
      const fh = ft && !ft.hidden ? ft.h + P.gap : 0;
      P.h = Math.max(rnd(P.w * 0.5), Math.ceil(bottom + P.gap + fh + P.margin.b));
    }
    if (ft) ft.y = P.h - P.margin.b - ft.h;
    return P.h;
  }
  function tidy(doc) { doc.design.elements.forEach((e) => { delete e._placed; }); return reflow(doc, true); }

  /* ---------------- الهندسة ---------------- */
  const inter = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  /* تغيير الحجم في الوضع الشبكي: يمنع التداخل بإيقاف الحواف المتحركة عند حافة الجار، ولا يحرك أي بطاقة أخرى */
  function clampNoOverlap(doc, el, r, edges) {
    if (doc.page.mode !== 'grid' || !el.flow) return r;
    const out = Object.assign({}, r);
    doc.design.elements.forEach((o) => {
      if (o === el || o.hidden || !o.flow) return;
      if (!inter(out, o)) return;
      if (edges.includes('l') && o.x + o.w <= el.x + 0.5) out.x = Math.max(out.x, o.x + o.w), out.w = el.x + el.w - out.x;
      else if (edges.includes('r') && o.x >= el.x + el.w - 0.5) out.w = Math.min(out.w, o.x - out.x);
      if (inter(out, o) && edges.includes('t') && o.y + o.h <= el.y + 0.5) { const b = out.y + out.h; out.y = Math.max(out.y, o.y + o.h); out.h = b - out.y; }
      else if (inter(out, o) && edges.includes('b') && o.y >= el.y + el.h - 0.5) out.h = Math.min(out.h, o.y - out.y);
    });
    out.w = Math.max(40, out.w); out.h = Math.max(40, out.h);
    return out;
  }
  function resizeEl(doc, id, r, edges) {
    const el = doc.design.elements.find((e) => e.id === id); if (!el) return null;
    const c = clampNoOverlap(doc, el, r, edges || 'lrtb');
    el.x = rnd(c.x); el.y = rnd(c.y); el.w = rnd(Math.max(40, c.w)); el.h = rnd(Math.max(40, c.h));
    fitHeight(doc);
    return el;
  }
  function moveEl(doc, ids, dx, dy) {
    ids.forEach((id) => { const e = doc.design.elements.find((q) => q.id === id); if (e && !e.locked) { e.x = rnd(e.x + dx); e.y = rnd(e.y + dy); } });
    fitHeight(doc);
  }
  /* الالتقاط الذكي: حواف الصفحة ومنتصفها والهوامش وحواف البطاقات الأخرى ومنتصفاتها وأعمدة الشبكة */
  function snapTargets(doc, skip) {
    const P = doc.page, xs = [0, P.w / 2, P.w, P.margin.l, P.w - P.margin.r], ys = [0, P.h / 2, P.h, P.margin.t, P.h - P.margin.b];
    doc.design.elements.forEach((e) => { if (e.hidden || skip.includes(e.id)) return; xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h); });
    if (P.mode === 'grid') { const b = contentBox(doc), cw = (b.w - P.gap * (P.cols - 1)) / P.cols; for (let i = 0; i <= P.cols; i++) { const x = b.x + i * (cw + P.gap); xs.push(x, x - P.gap); } }
    return { xs, ys };
  }
  function snap(doc, r, skip, th, which) {
    const T = snapTargets(doc, skip), out = Object.assign({}, r), guides = [];
    const best = (cands, vals) => { let b = null; cands.forEach((c, ci) => vals.forEach((v) => { const d = Math.abs(c - v); if (d <= th && (!b || d < b.d)) b = { d, off: v - c, v, ci }; })); return b; };
    which = which || 'move';
    if (which === 'move') {
      const bx = best([r.x, r.x + r.w / 2, r.x + r.w], T.xs); if (bx) { out.x += bx.off; guides.push({ x: bx.v }); }
      const by = best([r.y, r.y + r.h / 2, r.y + r.h], T.ys); if (by) { out.y += by.off; guides.push({ y: by.v }); }
    } else {
      if (which.includes('l')) { const b = best([r.x], T.xs); if (b) { out.x += b.off; out.w -= b.off; guides.push({ x: b.v }); } }
      if (which.includes('r')) { const b = best([r.x + r.w], T.xs); if (b) { out.w += b.off; guides.push({ x: b.v }); } }
      if (which.includes('t')) { const b = best([r.y], T.ys); if (b) { out.y += b.off; out.h -= b.off; guides.push({ y: b.v }); } }
      if (which.includes('b')) { const b = best([r.y + r.h], T.ys); if (b) { out.h += b.off; guides.push({ y: b.v }); } }
    }
    return { r: out, guides };
  }
  function align(doc, ids, how) {
    const els = ids.map((id) => doc.design.elements.find((e) => e.id === id)).filter((e) => e && !e.locked);
    if (!els.length) return;
    const P = doc.page;
    const ref = els.length > 1 ? { x: Math.min(...els.map((e) => e.x)), y: Math.min(...els.map((e) => e.y)), x2: Math.max(...els.map((e) => e.x + e.w)), y2: Math.max(...els.map((e) => e.y + e.h)) } : { x: P.margin.l, y: P.margin.t, x2: P.w - P.margin.r, y2: P.h - P.margin.b };
    els.forEach((e) => {
      if (how === 'right') e.x = ref.x2 - e.w; if (how === 'left') e.x = ref.x; if (how === 'hcenter') e.x = rnd((ref.x + ref.x2 - e.w) / 2);
      if (how === 'top') e.y = ref.y; if (how === 'bottom') e.y = ref.y2 - e.h; if (how === 'vcenter') e.y = rnd((ref.y + ref.y2 - e.h) / 2);
    });
    if ((how === 'hdist' || how === 'vdist') && els.length > 2) {
      const H = how === 'hdist', s = els.slice().sort((a, b) => H ? a.x - b.x : a.y - b.y);
      const span = H ? (s[s.length - 1].x + s[s.length - 1].w - s[0].x) : (s[s.length - 1].y + s[s.length - 1].h - s[0].y);
      const sum = s.reduce((a, e) => a + (H ? e.w : e.h), 0), g = (span - sum) / (s.length - 1);
      let p = H ? s[0].x : s[0].y; s.forEach((e) => { if (H) e.x = rnd(p); else e.y = rnd(p); p += (H ? e.w : e.h) + g; });
    }
    fitHeight(doc);
  }

  /* ---------------- العمليات ---------------- */
  const byId = (doc, id) => doc.design.elements.find((e) => e.id === id);
  function addCard(doc, kind, opt) {
    opt = opt || {};
    const el = makeEl(doc, kind || 'news');
    const els = doc.design.elements;
    /* بعد آخر عنصر من القسم نفسه (قبل التذييل) */
    let at = -1; els.forEach((e, i) => { if (e.kind === el.kind) at = i; });
    if (at < 0) at = els.findIndex((e) => e.kind === 'footer'); else at += 1;
    if (at < 0) at = els.length;
    els.splice(at, 0, el);
    if (el.flow) reflow(doc, false);
    else { const P = doc.page; el.w = rnd(P.w * 0.4); el.h = kind === 'text' ? rnd(P.w * 0.1) : rnd(P.w * 0.3); el.x = rnd((P.w - el.w) / 2); el.y = rnd(opt.y != null ? opt.y : P.h / 2 - el.h / 2); fitHeight(doc); }
    return el;
  }
  function removeEls(doc, ids) {
    doc.design.elements = doc.design.elements.filter((e) => !(ids.includes(e.id) && e.kind !== 'header' && e.kind !== 'footer'));
    ids.forEach((id) => { if (!byId(doc, id)) delete doc.content[id]; });
    reflow(doc, false);
  }
  function duplicate(doc, ids) {
    const out = [];
    ids.forEach((id) => {
      const e = byId(doc, id); if (!e || e.kind === 'header' || e.kind === 'footer') return;
      const n = clone(e); n.id = uid(e.kind[0]); n.name = e.name + ' (نسخة)'; n.main = false; delete n._placed;
      doc.content[n.id] = clone(doc.content[e.id] || {});
      const i = doc.design.elements.indexOf(e); doc.design.elements.splice(i + 1, 0, n);
      if (!n.flow) { n.x += 24; n.y += 24; }
      out.push(n);
    });
    if (out.some((e) => e.flow)) reflow(doc, false); else fitHeight(doc);
    return out;
  }
  /* نسخ/لصق التنسيق: التصميم فقط (الألوان والتدرج والصورة وتأثيراتها والبروز والخطوط والمسافات والزوايا والتأثيرات) بلا نصوص أو صور المحتوى */
  let styleClip = null;
  function copyStyle(doc, id) { const e = byId(doc, id); if (!e) return false; styleClip = { kind: e.kind, style: clone(e.style) }; return true; }
  function pasteStyle(doc, ids) {
    if (!styleClip) return 0; let n = 0;
    ids.forEach((id) => { const e = byId(doc, id); if (!e || e.locked) return; e.style = clone(styleClip.style); n++; });
    return n;
  }
  const hasStyleClip = () => !!styleClip;
  /* ترتيب الطبقات: تقديم/تأخير خطوة، أو نقل لموضع محدد */
  function zorder(doc, ids, dir) {
    const els = doc.design.elements;
    const list = dir > 0 ? ids.slice().reverse() : ids.slice();
    list.forEach((id) => { const i = els.findIndex((e) => e.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= els.length) return; const t = els[i]; els[i] = els[j]; els[j] = t; });
  }
  function moveTo(doc, id, idx) {
    const els = doc.design.elements, i = els.findIndex((e) => e.id === id); if (i < 0) return;
    const [e] = els.splice(i, 1); els.splice(clamp(idx, 0, els.length), 0, e);
  }
  function group(doc, ids) { const g = ids.length > 1 ? uid('g') : ''; ids.forEach((id) => { const e = byId(doc, id); if (e) e.group = g; }); return g; }
  function ungroup(doc, ids) { ids.forEach((id) => { const e = byId(doc, id); if (e) e.group = ''; }); }
  /* تغيير المقاس: تحجيم المسافات والخطوط بنسبة العرض، ثم إعادة التوزيع */
  function setSize(doc, key, w, h) {
    const s0 = doc.page.w; const sz = SIZES[key] || SIZES.custom;
    const W = clamp(rnd(w || sz.w), 300, 6000), Hh = clamp(rnd(h || sz.h), 300, 12000);
    const k = W / s0;
    doc.page.size = key; doc.page.w = W; doc.page.h = Hh;
    if (k !== 1) {
      const sc = (o) => { if (!o || typeof o !== 'object') return; ['t', 'r', 'b', 'l', 'tl', 'tr', 'br', 'bl', 'size', 'blur', 'y', 'gap', 'w'].forEach((p) => { if (typeof o[p] === 'number' && !(p === 'w' && o.size !== undefined && o.c)) o[p] = rnd(o[p] * k); }); };
      const P = doc.page; ['t', 'r', 'b', 'l'].forEach((p) => { P.margin[p] = rnd(P.margin[p] * k); }); P.gap = rnd(P.gap * k);
      Object.keys(doc.design.heights).forEach((p) => { doc.design.heights[p] = rnd(doc.design.heights[p] * k); });
      doc.design.elements.forEach((e) => {
        e.x = rnd(e.x * k); e.y = rnd(e.y * k); e.w = rnd(e.w * k); e.h = rnd(e.h * k);
        const st = e.style; sc(st.radius); sc(st.imgRadius); sc(st.pad); sc(st.margin); sc(st.shadow); sc(st.icon);
        Object.values(st.text).forEach((t) => { if (t && typeof t === 'object' && typeof t.size === 'number') t.size = rnd(t.size * k); });
        if (typeof st.text.gap === 'number') st.text.gap = rnd(st.text.gap * k);
      });
    }
    reflow(doc, false);
    return doc;
  }
  /* استعادة المسافات الأصلية (نسب العينة) للمقاس الحالي */
  function restoreSpacing(doc) {
    const W = doc.page.w; doc.page.margin = four(rnd(W * RATIOS.margin)); doc.page.gap = rnd(W * RATIOS.gap);
    doc.design.elements.forEach((e) => { const b = baseStyle(e.kind, W); e.style.pad = b.pad; e.style.radius = b.radius; e.style.margin = b.margin; });
    return tidy(doc);
  }
  /* إعادة تصميم كاملة مع الإبقاء على المحتوى (فصل المحتوى عن التصميم) */
  function restoreDesign(doc) {
    const fresh = defaultDoc({ size: doc.page.size });
    const keep = doc.content, kept = doc.design.elements;
    fresh.id = doc.id; fresh.name = doc.name; fresh.dates = doc.dates; fresh.created = doc.created;
    /* نعيد ربط المحتوى الموجود ببطاقات القالب الأصلي حسب النوع، وما زاد يُضاف بطاقات جديدة */
    const pools = {}; kept.forEach((e) => { (pools[e.kind] = pools[e.kind] || []).push(e.id); });
    const els = []; fresh.content = {};
    fresh.design.elements.forEach((e) => { const p = pools[e.kind]; const old = p && p.shift(); if (old) { fresh.content[old] = keep[old]; e.id = old; } else fresh.content[e.id] = newContent(e.kind); els.push(e); });
    Object.keys(pools).forEach((k) => (pools[k] || []).forEach((id) => { if (k === 'header' || k === 'footer') return; const e = makeEl(fresh, k); delete fresh.content[e.id]; e.id = id; fresh.content[id] = keep[id]; const at = els.findIndex((q) => q.kind === 'footer'); els.splice(at < 0 ? els.length : at, 0, e); }));
    fresh.design.elements = els; tidy(fresh);
    return fresh;
  }
  function setStyle(doc, id, path, value) {
    const e = byId(doc, id); if (!e) return;
    const ks = path.split('.'); let o = e.style;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = value;
  }
  function setContent(doc, id, key, value) { if (!doc.content[id]) doc.content[id] = newContent('text'); doc.content[id][key] = value; }

  /* ---------------- السجل (تراجع/إعادة) ---------------- */
  function History(limit) {
    const st = { past: [], future: [], limit: limit || 80 };
    return {
      push(doc) { st.past.push(JSON.stringify(doc)); if (st.past.length > st.limit) st.past.shift(); st.future.length = 0; },
      undo(doc) { if (!st.past.length) return null; st.future.push(JSON.stringify(doc)); return JSON.parse(st.past.pop()); },
      redo(doc) { if (!st.future.length) return null; st.past.push(JSON.stringify(doc)); return JSON.parse(st.future.pop()); },
      canUndo: () => st.past.length > 0, canRedo: () => st.future.length > 0, clear() { st.past.length = 0; st.future.length = 0; }
    };
  }

  /* ---------------- JSON ---------------- */
  function validate(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !o.page || !o.design || !Array.isArray(o.design.elements) || !o.content || !o.dates) return false;
    if (!(o.page.w > 0 && o.page.h > 0)) return false;
    return o.design.elements.every((e) => e && typeof e.id === 'string' && typeof e.kind === 'string' && isFinite(e.x) && isFinite(e.y) && e.w > 0 && e.h > 0 && e.style);
  }
  /* ترحيل التقارير المحفوظة: إزالة «قسم الإعلام» من الهيدر و«تصنيف» التجريبية من البطاقات (طُلب حذفهما) */
  function migrate(doc) {
    if (!doc || !doc.content) return doc;
    doc.design.elements.forEach((e) => { const c = doc.content[e.id]; if (!c) return; if (e.kind === 'header' && c.sub === 'قسم الإعلام') c.sub = ''; if (e.kind === 'news' && c.cat === 'تصنيف') c.cat = ''; });
    return doc;
  }
  function exportJSON(doc, blobs) { return JSON.stringify({ app: 'alzad-monthly', ...clone(doc), assets: blobs || {} }); }
  function importJSON(text) {
    let o; try { o = JSON.parse(text); } catch (e) { return null; }
    const assets = o && o.assets || {}; if (o) { delete o.assets; delete o.app; }
    if (!validate(o)) return null;
    return { doc: migrate(o), assets };
  }
  const monthKey = (dt) => dt.g1.y + '-' + String(dt.g1.m).padStart(2, '0');
  function nextMonthDoc(prev) {
    const d = clone(prev); d.id = uid('r'); d.created = Date.now(); d.updated = Date.now();
    const g = d.dates.g1.m === 12 ? { m: 1, y: d.dates.g1.y + 1 } : { m: d.dates.g1.m + 1, y: d.dates.g1.y };
    const h = nextH(d.dates.h1.m, d.dates.h1.y);
    d.dates = syncDates(Object.assign({}, d.dates, { mode: 'single', h1: d.dates.primary === 'g' ? d.dates.h1 : h, g1: g, h2: h, g2: g, manual: false }));
    return d;
  }
  function colorHex(c) { if (!c) return '#FFFFFF'; if (HEX[c.k]) return HEX[c.k]; if (/^#[0-9a-f]{6}$/i.test(c.k)) return c.k.toUpperCase(); if (c.k === 'grad') return '#941A41'; return '#FFFFFF'; }
  const validHex = (s) => { s = String(s || '').trim(); if (/^#?[0-9a-f]{3}$/i.test(s)) { s = s.replace('#', ''); s = s.split('').map((c) => c + c).join(''); } s = s.replace(/^#?/, '#'); return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : null; };

  G.ZadMonthlyCore = {
    FIVE, HEX, HMONTHS, GMONTHS, SIZES, RATIOS, SECTIONS, KIND_AR, SAMPLE, migrate, copyStyle, pasteStyle, hasStyleClip, clamp, clone, uid,
    hijriOf, hijriStart, hijriEnd, syncDates, dateLines, currentDates, rangeText,
    baseStyle, newContent, makeEl, defaultDoc, partition, reflow, tidy, fitHeight, contentBox,
    inter, clampNoOverlap, resizeEl, moveEl, snap, align, byId, addCard, removeEls, duplicate, zorder, moveTo, group, ungroup,
    setSize, restoreSpacing, restoreDesign, setStyle, setContent, History, validate, exportJSON, importJSON, monthKey, nextMonthDoc, colorHex, validHex, col
  };
})(typeof window !== 'undefined' ? window : globalThis);
