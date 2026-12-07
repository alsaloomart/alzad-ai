/* «الزاد في شهر» — محرر التقرير الشهري لقسم الإعلام (واجهة المحرر). يعتمد على ZadMonthlyCore وZadMonthlyRender وZadColorFX وLgTint وZadPhotoFX من المنصة. */
(function () {
  'use strict';
  const C = window.ZadMonthlyCore, RD = window.ZadMonthlyRender;
  if (!C || !RD) return;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toLatin = (s) => String(s == null ? '' : s).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x6F0));
  /* ---------- أيقونات الواجهة (خطية 18px، سماكة 1.75) ---------- */
  const IP = Object.assign({}, RD.ICONS, {
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', text: 'M5 6.5V5h14v1.5M12 5v14M9 19h6',
    shape: 'M4.5 4.5h7v7h-7zM17 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM12 20l3.5-6 3.5 6h-7zM4.5 14.5h7v5.5h-7z',
    logo: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8 14.5c1.5-3.8 3-5.6 4.5-5.6 1.2 0 1.8.9 1.8 2s-.7 2-1.8 2.6M15.5 15.5h.01',
    undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
    more: 'M5.5 12h.01M12 12h.01M18.5 12h.01', export: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14', upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14',
    layers: 'M12 3.5l8.5 4.5L12 12.5 3.5 8 12 3.5zM3.5 12L12 16.5 20.5 12M3.5 16L12 20.5 20.5 16',
    pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z', tidy: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    size: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    eyeoff: 'M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.5 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2',
    lock: 'M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5V12a1.5 1.5 0 0 1 1.5-1.5zM8 10.5V7.5a4 4 0 0 1 8 0v3',
    unlock: 'M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5V12a1.5 1.5 0 0 1 1.5-1.5zM8 10.5V7.5a4 4 0 0 1 7.7-1.5',
    brush: 'M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08', brush2: 'M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z', paste: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M9 2h6v4H9z',
    dup: 'M8.5 8.5h10.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8.5 19zM5 15.5V5a1.5 1.5 0 0 1 1.5-1.5H16',
    trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5', up: 'M12 19V5M6.5 10.5L12 5l5.5 5.5', down: 'M12 5v14M6.5 13.5L12 19l5.5-5.5',
    group: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h4v7', ungroup: 'M4 4h6v6H4zM14 14h6v6h-6z', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
    palette: 'M12 3.2a8.8 8.8 0 1 0 0 17.6h1.1a2 2 0 0 0 1.5-3.4 2 2 0 0 1 1.5-3.3H18a2.8 2.8 0 0 0 2.8-2.8A8.8 8.8 0 0 0 12 3.2zM8 10.2h.01M11.2 7.4h.01M15.4 8.2h.01',
    layout: 'M4 4h16v16H4zM4 10h16M10 10v10', spacing: 'M4 4h16v16H4zM8.5 8.5h7v7h-7z', fx: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
    page: 'M6.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM13.5 3.5v4h4', grid: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16',
    safe: 'M4 4h16v16H4zM7.5 7.5h9v9h-9z', guides: 'M12 3v18M3 12h18', folder: 'M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z',
    json: 'M8 4.5c-2 0-2.5 1-2.5 3v1.5c0 1.5-.8 2.5-2 3 1.2.5 2 1.5 2 3V16.5c0 2 .5 3 2.5 3M16 4.5c2 0 2.5 1 2.5 3v1.5c0 1.5.8 2.5 2 3-1.2.5-2 1.5-2 3v1.5c0 2-.5 3-2.5 3',
    rotate: 'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6', link: 'M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1-1',
    unlink: 'M10 14a4 4 0 0 0 5.7 0l.8-.8M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7M17.5 13l1-1a4 4 0 0 0-5.7-5.7l-1 1M4 4l16 16',
    drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c.8-4.2 3.6-6.5 7.5-6.5s6.7 2.3 7.5 6.5',
    wand: 'M4 20L15 9M14 4v3M12.5 5.5h3M19 9v3M17.5 10.5h3M18 3.5v2M17 4.5h2', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
    contrast: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17', drop: 'M12 3C8 7.8 6 10.9 6 14a6 6 0 1 0 12 0c0-3.1-2-6.2-6-11z',
    zoom: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M8.5 11h5M11 8.5v5', move: 'M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5',
    weight: 'M7 19V5h6a3.5 3.5 0 0 1 0 7H7M7 12h7a3.5 3.5 0 0 1 0 7H7', alignR: 'M20 6H8M20 10H4M20 14H10M20 18H6', alignC: 'M18 6H6M20 10H4M17 14H7M19 18H5', alignL: 'M4 6h12M4 10h16M4 14h10M4 18h14',
    lineh: 'M10 6h10M10 12h10M10 18h10M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2', ls: 'M4 18l4-12 4 12M5.5 14h5M15 12h6M19 10l2 2-2 2M17 10l-2 2 2 2',
    tag: 'M3.5 12.5V4.5h8l9 9-8 8-9-9zM8 8h.01', hash: 'M9 4L7 20M17 4l-2 16M4 9h16M3 15h16', subtitle: 'M4 7h16M4 12h10M4 17h13',
    desc: 'M4 6h16M4 10h16M4 14h16M4 18h9', title: 'M5 6.5V5h14v1.5M12 5v14M9 19h6', opacity: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17M12 7h6M12 11h8.4M12 15h8M12 19h4',
    border: 'M4.5 4.5h15v15h-15z', shadow: 'M4 4h12v12H4zM8 20h12V8', blur: 'M12 3C8 7.8 6 10.9 6 14a6 6 0 1 0 12 0c0-3.1-2-6.2-6-11zM9 14a3 3 0 0 0 3 3',
    reset: 'M3 12a9 9 0 1 0 3-6.7M3 3v6h6', corner: 'M4 20V10a6 6 0 0 1 6-6h10', pad: 'M4 4h16v16H4zM8 8h8v8H8zM12 4v4M12 16v4M4 12h4M16 12h4',
    margin: 'M7 7h10v10H7zM3 3v18M21 3v18', w: 'M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3', h: 'M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3',
    xy: 'M4 20h16M4 20V4M8 16l4-4 3 3 5-5', cols: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16', star2: RD.ICONS.star, focus: 'M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    fit: 'M4 4h16v16H4zM8 9l-2 3 2 3M16 9l2 3-2 3', crop: 'M6 2.5V18h15.5M2.5 6H18v15.5', save: 'M5 20h14V8.5L15.5 5H5zM8 5v4.5h7M8 20v-6h8v6',
    note: 'M12 8v5M12 16h.01M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', aR: 'M20 4v16M16 8H6v8h10', aL: 'M4 4v16M8 8h10v8H8', aT: 'M4 4h16M8 8v10h8V8', aB: 'M4 20h16M8 16V6h8v10',
    aHC: 'M12 3v18M7 7h10v4H7zM5 13h14v4H5z', aVC: 'M3 12h18M7 5h4v14H7zM13 7h4v10h-4z', dH: 'M4 4v16M20 4v16M10 8h4v8h-4z', dV: 'M4 4h16M4 20h16M8 10h8v4H8z',
    month: 'M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5zM3.5 10h17M8 3.5v4M16 3.5v4M8 14h2M14 14h2M8 17h2',
    social: 'M18 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.2 10.8l7.6-4.5M8.2 13.2l7.6 4.5',
    sel: 'M4 4l6.5 16 2.3-6.7L19.5 11z'
  });
  const I = (k, cls) => '<svg class="mo-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (IP[k] || IP.note) + '"/></svg>';
  const KIND_ICON = { news: 'image', stat: 'chart', partner: 'hands', band: 'star', text: 'text', image: 'image', shape: 'shape', logo: 'logo', header: 'page', footer: 'social' };
  const IS_IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /* ---------- الحالة ---------- */
  let doc = null, sel = [], started = false, tab = null, sheet = 'closed', layersOpen = false;
  const hist = C.History(80);
  const A = new Map();
  const view = { zoom: 1, fit: 1, scale: 1 };
  let root, vp, pageEl, cv, ov, panel, layersEl, saveT = 0, drawRaf = 0, lastKey = '', lastT = 0;

  /* ---------- التخزين المحلي IndexedDB ---------- */
  const DB = (() => {
    let p = null;
    const open = () => p || (p = new Promise((ok, no) => { const r = indexedDB.open('zad-monthly', 1); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('reports')) d.createObjectStore('reports', { keyPath: 'id' }); if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const tx = (store, mode, fn) => open().then((d) => new Promise((ok, no) => { const t = d.transaction(store, mode); const q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }));
    return {
      put: (d) => tx('reports', 'readwrite', (s) => s.put({ id: d.id, name: d.name || '', month: C.monthKey(d.dates), updated: Date.now(), doc: d })),
      get: (id) => tx('reports', 'readonly', (s) => s.get(id)), all: () => tx('reports', 'readonly', (s) => s.getAll()),
      del: (id) => tx('reports', 'readwrite', (s) => s.delete(id)),
      putBlob: (k, b) => tx('blobs', 'readwrite', (s) => s.put(b, k)), getBlob: (k) => tx('blobs', 'readonly', (s) => s.get(k))
    };
  })();
  const CUR = 'zadMonthlyCurrent', RECENT = 'zadMonthlyRecentColors';

  /* ---------- الأصول: الشعارات والصور ---------- */
  const imgFromUrl = (u) => new Promise((ok, no) => { const m = new Image(); m.decoding = 'async'; m.onload = () => ok(m); m.onerror = () => no(new Error('img')); m.src = u; });
  const pending = new Set();
  function need(key) {
    if (!key || A.has(key) || pending.has(key)) return;
    pending.add(key);
    let pr;
    if (key === 'asset:white' || key === 'asset:official') {
      pr = Promise.all([imgFromUrl('assets/logo/logo-white-tight.svg'), imgFromUrl(key === 'asset:white' ? 'assets/logo/logo-white-tight.svg' : 'assets/logo/logo-official-tight.svg')]).then(([m, o]) => { A.set(key, m); A.set(key + '#orig', o); });
    } else if (key.startsWith('lib:')) {
      const [, id, v] = key.split(':');
      pr = (typeof LgTint !== 'undefined' ? LgTint.load(id, v || '') : Promise.reject(new Error('no-lib'))).then((src) => { A.set(key, LgTint.render(src, '#FFFFFF')); A.set(key + '#orig', src.canvas); });
    } else if (key.startsWith('b:')) {
      pr = DB.getBlob(key).then((b) => { if (!b) throw new Error('missing'); const u = URL.createObjectURL(b); return imgFromUrl(u).then((m) => { A.set(key, m); }); });
    } else pr = Promise.resolve();
    pr.catch(() => {}).finally(() => { pending.delete(key); draw(); });
  }
  function needAll() {
    need('asset:white'); need('asset:official');
    Object.values(doc.content).forEach((c) => { if (!c) return; need(c.img); need(c.cut); if (c.logo && c.logo.src) need(c.logo.src); });
  }
  async function storeImage(file, maxSide, keepAlpha) {
    const u = URL.createObjectURL(file); const m = await imgFromUrl(u); URL.revokeObjectURL(u);
    const k = Math.min(1, (maxSide || 2400) / Math.max(m.naturalWidth, m.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(m.naturalWidth * k); c.height = Math.round(m.naturalHeight * k);
    c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
    const png = keepAlpha || /png|webp|svg/.test(file.type);
    const blob = await new Promise((r) => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.92));
    const key = 'b:' + C.uid('i'); await DB.putBlob(key, blob);
    const img = await imgFromUrl(URL.createObjectURL(blob)); A.set(key, img);
    return { key, canvas: c };
  }
  async function storeCanvas(c) { const blob = await new Promise((r) => c.toBlob(r, 'image/png')); const key = 'b:' + C.uid('c'); await DB.putBlob(key, blob); A.set(key, await imgFromUrl(URL.createObjectURL(blob))); return key; }

  /* ---------- التعديل والسجل والحفظ ---------- */
  const elOf = (id) => C.byId(doc, id);
  const selEls = () => sel.map(elOf).filter(Boolean);
  /* key: لدمج تغييرات السحب/المنزلق المتتالية في خطوة تراجع واحدة */
  function change(fn, key, opt) {
    const now = Date.now();
    if (!key || key !== lastKey || now - lastT > 900) hist.push(doc);
    lastKey = key || ''; lastT = now;
    fn();
    doc.updated = Date.now();
    draw(); scheduleSave();
    if (!opt || opt.panel !== false) refreshPanel(opt && opt.full); paintLayers(); paintTools();
  }
  function scheduleSave() { clearTimeout(saveT); setSaved('…'); saveT = setTimeout(save, 450); }
  async function save() { try { await DB.put(doc); localStorage.setItem(CUR, doc.id); setSaved('حُفظ'); } catch (e) { setSaved('تعذّر الحفظ'); } }
  function setSaved(t) { const s = $('#moSaved'); if (s) { s.textContent = t; s.dataset.on = t === 'حُفظ' ? '1' : ''; } }
  function undo() { const d = hist.undo(doc); if (d) { doc = d; sel = sel.filter((id) => elOf(id)); afterLoad(); scheduleSave(); } }
  function redo() { const d = hist.redo(doc); if (d) { doc = d; sel = sel.filter((id) => elOf(id)); afterLoad(); scheduleSave(); } }
  function afterLoad() { needAll(); fit(); draw(); refreshPanel(true); paintLayers(); paintTools(); paintChip(); }

  /* ---------- الرسم ---------- */
  function draw() { if (drawRaf) return; drawRaf = requestAnimationFrame(() => { drawRaf = 0; drawNow(); }); }
  function drawNow() {
    if (!doc || !cv) return;
    const P = doc.page, s = view.scale;
    let dpr = Math.min(3, window.devicePixelRatio || 1);
    const maxPx = IS_IOS ? 12e6 : 30e6; while (P.w * s * dpr * P.h * s * dpr > maxPx && dpr > 0.5) dpr *= 0.8;
    const W = Math.round(P.w * s * dpr), H = Math.round(P.h * s * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    pageEl.style.setProperty('--cw', Math.round(P.w * s) + 'px'); pageEl.style.setProperty('--ch', Math.round(P.h * s) + 'px');
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.setTransform(W / P.w, 0, 0, H / P.h, 0, 0);
    RD.render(x, doc, A, { scale: s * dpr });
    paintOverlay();
  }
  function fit() {
    if (!vp || !doc) return;
    const w = vp.clientWidth - 24; view.fit = Math.max(0.05, w / doc.page.w);
    view.scale = view.fit * view.zoom; draw(); paintZoom();
  }
  function setZoom(z, ax, ay) {
    const old = view.scale; view.zoom = C.clamp(z, 0.25, 6); view.scale = view.fit * view.zoom;
    if (ax != null) { const k = view.scale / old; vp.scrollLeft = (vp.scrollLeft + ax) * k - ax; vp.scrollTop = (vp.scrollTop + ay) * k - ay; }
    drawNow(); paintZoom();
  }
  function paintZoom() { const z = $('#moZoomV'); if (z) z.textContent = Math.round(view.zoom * 100) + '%'; }

  /* ---------- الطبقة العلوية: التحديد والمقابض والأدلة ---------- */
  let guides = [], readout = null;
  function paintOverlay() {
    if (!ov) return;
    const s = view.scale, P = doc.page; let h = '';
    if (P.safe) { const m = P.margin; h += '<div class="mo-safe" style="right:' + m.r * s + 'px;left:' + m.l * s + 'px;top:' + m.t * s + 'px;bottom:' + m.b * s + 'px"></div>'; }
    if (P.grid) { const b = C.contentBox(doc), cw = (b.w - P.gap * (P.cols - 1)) / P.cols; for (let i = 0; i < P.cols; i++) h += '<div class="mo-col" style="left:' + (b.x + i * (cw + P.gap)) * s + 'px;width:' + cw * s + 'px"></div>'; }
    guides.forEach((g) => { h += g.x != null ? '<div class="mo-guide v" style="left:' + g.x * s + 'px"></div>' : '<div class="mo-guide h" style="top:' + g.y * s + 'px"></div>'; });
    const els = selEls();
    els.forEach((e) => { h += '<div class="mo-selbox' + (e.locked ? ' locked' : '') + '" style="left:' + e.x * s + 'px;top:' + e.y * s + 'px;width:' + e.w * s + 'px;height:' + e.h * s + 'px"></div>'; });
    if (els.length === 1 && !els[0].locked) {
      const e = els[0]; const hs = e.kind === 'header' || e.kind === 'footer' ? ['s'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
      hs.forEach((k) => { const X = (k.includes('w') ? e.x : k.includes('e') ? e.x + e.w : e.x + e.w / 2) * s, Y = (k.includes('n') ? e.y : k.includes('s') ? e.y + e.h : e.y + e.h / 2) * s; h += '<div class="mo-hdl" data-h="' + k + '" style="left:' + X + 'px;top:' + Y + 'px" role="presentation"></div>'; });
      h += '<div class="mo-tag" style="left:' + e.x * s + 'px;top:' + (e.y * s) + 'px">' + esc(e.name) + '</div>';
      if (e.kind !== 'header' && e.kind !== 'footer') {
        const by = Math.min(P.h * s - 40, (e.y + e.h) * s + 8), bx = (e.x + e.w) * s;
        h += '<div class="mo-qbar" style="left:' + bx + 'px;top:' + by + 'px">' +
          '<button type="button" class="mo-qb" data-q="dup" title="تكرار" aria-label="تكرار">' + I('dup') + '<span>تكرار</span></button>' +
          '<button type="button" class="mo-qb" data-q="cstyle" title="نسخ التنسيق" aria-label="نسخ التنسيق">' + I('brush') + '<span>نسخ التنسيق</span></button>' +
          '<button type="button" class="mo-qb" data-q="pstyle" title="لصق التنسيق" aria-label="لصق التنسيق"' + (C.hasStyleClip() ? '' : ' disabled') + '>' + I('paste') + '<span>لصق التنسيق</span></button></div>';
      }
    }
    if (readout) h += '<div class="mo-read" style="left:' + readout.x * s + 'px;top:' + readout.y * s + 'px" dir="ltr">' + esc(readout.t) + '</div>';
    /* بلاطة «+» المنقطة بعد آخر بطاقة خبر (واجهة فقط، لا تُصدَّر) */
    const news = doc.design.elements.filter((e) => e.kind === 'news' && !e.hidden);
    const last = news.length ? news.reduce((a, b) => (b.y + b.h > a.y + a.h || (b.y + b.h === a.y + a.h && b.x < a.x) ? b : a)) : null;
    const ty = last ? last.y + last.h + P.gap / 2 : C.contentBox(doc).y;
    h += '<button type="button" class="mo-addtile" id="moAddTile" style="top:' + ty * s + 'px" aria-label="إضافة بطاقة خبر" title="إضافة بطاقة خبر">' + I('plus') + '<span>إضافة خبر</span></button>';
    ov.innerHTML = h;
  }

  /* ---------- التفاعل على اللوحة (ماوس ولمس وقلم) ---------- */
  const ptrs = new Map(); let gest = null, pressT = 0, tapInfo = { t: 0, id: '' };
  function docPt(ev) { const r = pageEl.getBoundingClientRect(); return { x: (ev.clientX - r.left) / view.scale, y: (ev.clientY - r.top) / view.scale }; }
  function hit(p) {
    const els = doc.design.elements;
    for (let i = els.length - 1; i >= 0; i--) { const e = els[i]; if (e.hidden) continue; const b = RD.bounds(e); if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return e; }
    return null;
  }
  const groupIds = (e) => (e.group ? doc.design.elements.filter((q) => q.group === e.group).map((q) => q.id) : [e.id]);
  function select(ids, add) {
    const prev = sel.join();
    if (add) { ids.forEach((id) => { const i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); }); } else sel = ids.slice();
    if (sel.join() !== prev) { tab = defaultTab(); refreshPanel(true); paintLayers(); paintTools(); }
    paintOverlay();
    if (sel.length && sheetMode() && sheet === 'closed') setSheet('half');
  }
  function onOvDown(ev) { const qb = ev.target.closest('.mo-qb'); if (qb) { ev.preventDefault(); ev.stopPropagation(); if (!qb.disabled) quick(qb.dataset.q); } }
  function onDown(ev) {
    if (ev.target.closest('#moAddTile')) return;

    pageEl.setPointerCapture && pageEl.setPointerCapture(ev.pointerId);
    ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gest = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: view.zoom }; clearTimeout(pressT); return; }
    if (ptrs.size > 2) return;
    const p = docPt(ev), touch = ev.pointerType === 'touch';
    const hd = ev.target.closest('.mo-hdl');
    if (hd && sel.length === 1) { const e = elOf(sel[0]); gest = { type: 'resize', h: hd.dataset.h, id: e.id, p0: p, r0: { x: e.x, y: e.y, w: e.w, h: e.h }, moved: false }; ev.preventDefault(); return; }
    const e = hit(p);
    if (e) {
      const ids = groupIds(e), already = sel.includes(e.id);
      if (touch && !already) { gest = { type: 'tap', id: e.id, c0: { x: ev.clientX, y: ev.clientY }, s0: { l: vp.scrollLeft, t: vp.scrollTop }, moved: false };
        pressT = setTimeout(() => { if (gest && gest.type === 'tap' && !gest.moved) { select(groupIds(e)); ctxMenu(ev.clientX, ev.clientY); gest = null; } }, 550); return; }
      if (!already) select(ids, ev.shiftKey || ev.metaKey || ev.ctrlKey); else if (ev.shiftKey || ev.metaKey || ev.ctrlKey) { select(ids, true); return; }
      const movable = !((e.kind === 'header' || e.kind === 'footer') && doc.page.mode === 'grid');
      gest = { type: movable ? 'move' : 'none', id: e.id, p0: p, start: sel.map((id) => { const q = elOf(id); return { id, x: q.x, y: q.y }; }), moved: false };
      if (touch) pressT = setTimeout(() => { if (gest && !gest.moved) { ctxMenu(ev.clientX, ev.clientY); gest = null; } }, 550);
      ev.preventDefault();
    } else {
      gest = { type: touch ? 'pan' : 'blank', c0: { x: ev.clientX, y: ev.clientY }, s0: { l: vp.scrollLeft, t: vp.scrollTop }, moved: false };
    }
  }
  function onMove(ev) {
    if (!ptrs.has(ev.pointerId)) return;
    ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (!gest) return;
    if (gest.type === 'pinch' && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; const r = vp.getBoundingClientRect(); setZoom(gest.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gest.d0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return; }
    if (gest.type === 'pan' || gest.type === 'tap' || gest.type === 'blank') {
      const dx = ev.clientX - gest.c0.x, dy = ev.clientY - gest.c0.y;
      if (Math.hypot(dx, dy) > 8) { gest.moved = true; clearTimeout(pressT); }
      if (gest.moved && (gest.type === 'pan' || gest.type === 'tap')) { vp.scrollLeft = gest.s0.l - dx; vp.scrollTop = gest.s0.t - dy; }
      return;
    }
    const p = docPt(ev); const dx = p.x - gest.p0.x, dy = p.y - gest.p0.y;
    if (!gest.moved && Math.hypot(dx, dy) * view.scale < 4) return;
    if (!gest.moved) { gest.moved = true; clearTimeout(pressT); hist.push(doc); lastKey = ''; }
    const th = 8 / view.scale;
    if (gest.type === 'move') {
      const lead = gest.start[0], e0 = elOf(lead.id);
      let r = { x: lead.x + dx, y: lead.y + dy, w: e0.w, h: e0.h };
      if (doc.page.snap !== false) { const sn = C.snap(doc, r, sel, th, 'move'); r = sn.r; guides = sn.guides; }
      const ox = r.x - lead.x, oy = r.y - lead.y;
      gest.start.forEach((s0) => { const q = elOf(s0.id); if (q && !q.locked) { q.x = Math.round(s0.x + ox); q.y = Math.round(s0.y + oy); } });
      readout = { x: r.x, y: r.y - 34 / view.scale, t: 'X ' + Math.round(r.x) + '  Y ' + Math.round(r.y) };
      drawNow();
    } else if (gest.type === 'resize') {
      const e = elOf(gest.id), r0 = gest.r0, h = gest.h; let r = Object.assign({}, r0);
      if (h.includes('e')) r.w = r0.w + dx; if (h.includes('s')) r.h = r0.h + dy;
      if (h.includes('w')) { r.x = r0.x + dx; r.w = r0.w - dx; } if (h.includes('n')) { r.y = r0.y + dy; r.h = r0.h - dy; }
      const lockAR = ev.shiftKey || (e.kind === 'logo' && e.style.logo.lock !== false);
      if (lockAR && h.length === 2) { const k = Math.max(r.w / r0.w, r.h / r0.h); r.w = r0.w * k; r.h = r0.h * k; if (h.includes('w')) r.x = r0.x + r0.w - r.w; if (h.includes('n')) r.y = r0.y + r0.h - r.h; }
      const edges = (h.includes('w') ? 'l' : '') + (h.includes('e') ? 'r' : '') + (h.includes('n') ? 't' : '') + (h.includes('s') ? 'b' : '');
      if (doc.page.snap !== false && !lockAR) { const sn = C.snap(doc, r, [e.id], th, edges); r = sn.r; guides = sn.guides; }
      r.w = Math.max(40, r.w); r.h = Math.max(40, r.h);
      e.x = r0.x; e.y = r0.y; e.w = r0.w; e.h = r0.h;
      C.resizeEl(doc, e.id, r, edges);
      readout = { x: e.x, y: e.y - 34 / view.scale, t: Math.round(e.w) + ' × ' + Math.round(e.h) };
      drawNow();
    }
  }
  function onUp(ev) {
    ptrs.delete(ev.pointerId); clearTimeout(pressT);
    if (!gest) return;
    const g = gest; if (ptrs.size === 0) gest = null;
    if (g.type === 'pinch') { if (ptrs.size < 2) gest = null; return; }
    if (g.type === 'tap' && !g.moved) { select(groupIds(elOf(g.id))); dbl(g.id); return; }
    if (g.type === 'blank' && !g.moved) { select([]); return; }
    if ((g.type === 'move' || g.type === 'none') && !g.moved) { dbl(g.id); return; }
    if (g.type === 'move' && g.moved) {
      /* الوضع الشبكي: الإفلات فوق بطاقة أخرى يبدّل مكانيهما فقط، والتداخل يعيد البطاقة لمكانها */
      const e = elOf(g.id);
      if (doc.page.mode === 'grid' && e.flow && sel.length === 1) {
        const c = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
        const tgt = doc.design.elements.find((o) => o !== e && o.flow && !o.hidden && !o.locked && c.x >= o.x && c.x <= o.x + o.w && c.y >= o.y && c.y <= o.y + o.h);
        const s0 = g.start[0];
        if (tgt) { const tr = { x: tgt.x, y: tgt.y, w: tgt.w, h: tgt.h }; tgt.x = s0.x; tgt.y = s0.y; tgt.w = e.w; tgt.h = e.h; e.x = tr.x; e.y = tr.y; e.w = tr.w; e.h = tr.h; const els = doc.design.elements, i = els.indexOf(e), j = els.indexOf(tgt); els[i] = tgt; els[j] = e; }
        else if (doc.design.elements.some((o) => o !== e && o.flow && !o.hidden && C.inter(e, o))) { e.x = s0.x; e.y = s0.y; }
      }
      C.fitHeight(doc);
    }
    guides = []; readout = null;
    if (g.moved) { doc.updated = Date.now(); draw(); scheduleSave(); refreshPanel(); paintTools(); }
  }
  function dbl(id) {
    const now = Date.now();
    if (tapInfo.id === id && now - tapInfo.t < 380) { const e = elOf(id); openTab(e.kind === 'image' ? 'image' : (tabsFor(e).includes('text') ? 'text' : tabsFor(e)[0])); setTimeout(() => { const f = $('#moPanel [data-b^="c:"]'); if (f) f.focus(); }, 30); tapInfo = { t: 0, id: '' }; return; }
    tapInfo = { t: now, id };
  }

  /* ---------- عمليات عامة ---------- */
  function addNews() { change(() => { const e = C.addCard(doc, 'news'); sel = [e.id]; tab = 'layout'; }, '', { full: true }); scrollToSel(); if (sheetMode()) setSheet('half'); toast('أُضيفت بطاقة خبر جديدة ومحددة الآن.'); }
  function addKind(kind) { change(() => { const e = C.addCard(doc, kind, { y: centerY() }); sel = [e.id]; tab = defaultTab(); }, '', { full: true }); scrollToSel(); if (sheetMode()) setSheet('half'); }
  function centerY() { return (vp.scrollTop + vp.clientHeight / 2) / view.scale - doc.page.w * 0.1; }
  function del() { const ids = sel.filter((id) => { const e = elOf(id); return e && e.kind !== 'header' && e.kind !== 'footer'; }); if (!ids.length) return; change(() => { C.removeEls(doc, ids); sel = []; tab = null; }, '', { full: true }); }
  function quick(a) {
    if (!sel.length) return;
    if (a === 'dup') dup();
    else if (a === 'cstyle') { C.copyStyle(doc, sel[0]); toast('نُسخ تنسيق «' + (C.byId(doc, sel[0]) || {}).name + '»'); paintOverlay(); }
    else if (a === 'pstyle') { if (!C.hasStyleClip()) return; change(() => C.pasteStyle(doc, sel), '', { full: true }); toast('لُصق التنسيق'); }
  }
  function dup() { if (!sel.length) return; change(() => { const n = C.duplicate(doc, sel); sel = n.map((e) => e.id); }, '', { full: true }); }
  function tidy() { change(() => { C.tidy(doc); }, '', { full: true }); toast('رُتّبت البطاقات حسب عددها الحالي.'); }
  function scrollToSel() {
    const e = selEls()[0]; if (!e || !vp) return;
    const top = e.y * view.scale, bottom = (e.y + e.h) * view.scale, visH = vp.clientHeight - (sheetMode() && sheet !== 'closed' ? sheetH() : 0);
    if (top < vp.scrollTop || bottom > vp.scrollTop + visH) vp.scrollTo({ top: Math.max(0, top - 24), behavior: 'smooth' });
  }

  /* ---------- لوحة الخصائص ---------- */
  const TABS = { text: ['النص', 'text'], color: ['اللون', 'palette'], image: ['الصورة', 'image'], layout: ['التخطيط', 'layout'], spacing: ['المسافات والزوايا', 'spacing'], fx: ['التأثيرات', 'fx'] };
  const PTABS = { psize: ['المقاس', 'size'], pbg: ['الخلفية', 'palette'], pspace: ['المسافات', 'spacing'], pgrid: ['الشبكة', 'grid'] };
  function tabsFor(e) {
    if (!e) return Object.keys(PTABS);
    const k = e.kind, t = [];
    if (!['image', 'shape', 'logo'].includes(k)) t.push('text');
    t.push('color');
    if (['news', 'image', 'partner', 'band', 'header', 'logo', 'shape'].includes(k)) t.push('image');
    t.push('layout', 'spacing', 'fx');
    return t;
  }
  function defaultTab() { const e = selEls()[0]; if (!e) return null; if (e.kind === 'image' || e.kind === 'logo') return 'image'; return tabsFor(e).includes('text') ? 'text' : 'color'; }
  function openTab(t) { tab = t; refreshPanel(true); if (sheetMode() && sheet === 'closed') setSheet('half'); }
  const TEXT_PARTS = { news: ['title', 'desc', 'cat', 'date', 'num', 'sub'], stat: ['num', 'title'], partner: ['title'], band: ['title', 'num', 'desc'], text: ['title', 'desc'], header: ['title', 'date'], footer: ['title'] };
  const PART_AR = { title: 'العنوان', desc: 'الوصف', cat: 'التصنيف', date: 'التاريخ', num: 'الرقم', sub: 'سطر فرعي' };
  const PART_AR_K = { band: { num: 'أرقام الشريط', desc: 'تسميات الأرقام' }, header: { sub: 'اسم القسم', date: 'سطر التاريخ' }, footer: { title: 'الحساب والهاتف' } };
  const partAr = (k, p) => (PART_AR_K[k] && PART_AR_K[k][p]) || PART_AR[p];
  let textPart = 'title', advText = false;

  /* قراءة/كتابة القيم المربوطة: s: نمط · c: محتوى · e: خاصية العنصر · p: الصفحة */
  function getB(b) {
    const [kind, path] = [b.slice(0, 1), b.slice(2)];
    const src = kind === 'p' ? doc.page : kind === 'c' ? (doc.content[sel[0]] || {}) : kind === 'e' ? elOf(sel[0]) : (elOf(sel[0]) || {}).style;
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), src);
  }
  function setPath(o, path, v) { const ks = path.split('.'); for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
  /* الربط بالمحدد فقط: لا يمس أي بطاقة غير محددة */
  function setB(b, v, key, opt) {
    const kind = b.slice(0, 1), path = b.slice(2);
    change(() => {
      if (kind === 'p') {
        if (path.startsWith('margin.') && doc.page.margin.link && path !== 'margin.link') ['t', 'r', 'b', 'l'].forEach((s) => { doc.page.margin[s] = v; }); else setPath(doc.page, path, v);
        if (/^(margin|gap|autoH)/.test(path)) C.reflow(doc, false); else C.fitHeight(doc);
        return;
      }
      selEls().forEach((e) => {
        if (kind === 'c') { C.setContent(doc, e.id, path, v); return; }
        if (kind === 'e') {
          if (['x', 'y', 'w', 'h'].includes(path)) { const r = { x: e.x, y: e.y, w: e.w, h: e.h }; r[path] = v; C.resizeEl(doc, e.id, r, path === 'w' ? 'l' : path === 'h' ? 'b' : 'lrtb'); if (path === 'x' || path === 'y') { e[path] = Math.round(v); C.fitHeight(doc); } }
          else e[path] = v;
          return;
        }
        /* حقول مرتبطة (الهوامش والزوايا) */
        const m = /^(pad|margin|radius|imgRadius)\.(t|r|b|l|tl|tr|br|bl)$/.exec(path);
        if (m && e.style[m[1]].link) { Object.keys(e.style[m[1]]).forEach((s) => { if (s !== 'link') e.style[m[1]][s] = v; }); }
        else C.setStyle(doc, e.id, path, v);
      });
    }, key || b, opt || { panel: false });
  }

  /* ---------- مكوّنات الحقول ---------- */
  const sec = (title, icon, body, cls) => '<section class="mo-sec' + (cls ? ' ' + cls : '') + '"><h4 class="zad-hframe mo-h">' + I(icon) + '<span>' + esc(title) + '</span></h4>' + body + '</section>';
  const num = (v) => (v == null || isNaN(v) ? '' : String(Math.round(v * 10) / 10));
  function stepper(label, icon, b, min, max, step, unit) {
    const v = getB(b);
    return '<div class="mo-field mo-stepf"><span class="mo-lab">' + I(icon) + '<span>' + esc(label) + '</span></span><div class="mo-step" data-step="' + b + '" data-min="' + min + '" data-max="' + max + '" data-s="' + (step || 1) + '"><button type="button" data-d="-1" aria-label="إنقاص ' + esc(label) + '">' + I('minus') + '</button><input type="text" inputmode="decimal" dir="ltr" lang="en" value="' + num(v) + '" aria-label="' + esc(label) + '"' + (unit ? ' data-unit="' + unit + '"' : '') + '><button type="button" data-d="1" aria-label="زيادة ' + esc(label) + '">' + I('plus') + '</button></div></div>';
  }
  function slider(label, icon, b, min, max, step, unit) {
    const v = getB(b);
    return '<div class="mo-field mo-slf"><span class="mo-lab">' + I(icon) + '<span>' + esc(label) + '</span></span><div class="mo-sl"><input type="range" data-range="' + b + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + num(v) + '" aria-label="' + esc(label) + '"><input type="text" class="mo-n" inputmode="decimal" dir="ltr" lang="en" data-num="' + b + '" data-min="' + min + '" data-max="' + max + '" value="' + num(v) + '" aria-label="' + esc(label) + ' (رقم)">' + (unit ? '<i class="mo-u">' + unit + '</i>' : '') + '</div></div>';
  }
  function toggle(label, icon, b) { const v = !!getB(b); return '<label class="mo-tgl"><input type="checkbox" data-tgl="' + b + '"' + (v ? ' checked' : '') + '><span class="mo-knob" aria-hidden="true"></span>' + I(icon) + '<span>' + esc(label) + '</span></label>'; }
  function seg(label, icon, b, opts) { const v = getB(b); return '<div class="mo-field"><span class="mo-lab">' + I(icon) + '<span>' + esc(label) + '</span></span><div class="mo-seg" role="radiogroup" aria-label="' + esc(label) + '">' + opts.map(([val, t, ic]) => '<button type="button" role="radio" data-seg="' + b + '" data-v="' + esc(val) + '" aria-checked="' + (String(v) === String(val)) + '">' + (ic ? I(ic) : '') + '<span>' + esc(t) + '</span></button>').join('') + '</div></div>'; }
  function field(label, icon, b, multi, ph) {
    const v = getB(b);
    return '<label class="mo-field mo-tf"><span class="mo-lab">' + I(icon) + '<span>' + esc(label) + '</span></span>' + (multi ? '<textarea rows="3" data-b="' + b + '" placeholder="' + esc(ph || '') + '">' + esc(v || '') + '</textarea>' : '<input type="text" data-b="' + b + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '">') + '</label>';
  }
  function linkBtn(b) { const on = !!getB(b); return '<button type="button" class="mo-link" data-tgl-btn="' + b + '" aria-pressed="' + on + '" title="' + (on ? 'فك الربط' : 'ربط الجهات') + '" aria-label="' + (on ? 'فك ربط الجهات' : 'ربط الجهات') + '">' + I(on ? 'link' : 'unlink') + '<span>' + (on ? 'مرتبطة' : 'مستقلة') + '</span></button>'; }
  /* منتقي الألوان: ألوان الزاد الخمسة (عبر ZadColorFX) + لون مخصص + الألوان المخصصة الأخيرة */
  const SW = { grad: ['متدرج الزاد', 'linear-gradient(270deg,#941A41 0%,#C4693D 100%)'], burg: ['عنابي الزاد', '#951A41'], gold: ['أصفر الزاد', '#E6B022'], gray: ['رصاصي الزاد', '#928888'], white: ['أبيض', '#FFFFFF'], orig: ['الأصل', 'conic-gradient(#951A41 0 50%,#E6B022 0 75%,#928888 0)'] };
  const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]').filter((h) => C.validHex(h)).slice(0, 6); } catch (e) { return []; } };
  function colorPicker(label, icon, b, opt) {
    opt = opt || {};
    const keys = opt.keys || (window.ZadColorFX ? ZadColorFX.FIVE.map((f) => f[0]) : C.FIVE);
    const v = getB(b) || {}; const k = opt.flat ? v : v.k;
    if (window.ZadColorFX && SW.grad) SW.grad[1] = ZadColorFX.cssGradient ? 'linear-gradient(270deg,#941A41 0%,#C4693D 100%)' : SW.grad[1];
    const btn = (key, name, css) => '<button type="button" class="cdot sm" role="radio" data-col="' + b + '" data-k="' + esc(key) + '" aria-checked="' + (k === key) + '" title="' + esc(name) + '" aria-label="' + esc(name) + '"><i style="background:' + css + '"></i><span>' + esc(name) + '</span></button>';
    let h = keys.map((key) => btn(key, SW[key][0], SW[key][1])).join('');
    const isCustom = typeof k === 'string' && k[0] === '#';
    h += '<button type="button" class="cdot sm mo-custom" data-custom="' + b + '" aria-checked="' + isCustom + '" title="لون مخصص" aria-label="لون مخصص"><i style="background:' + (isCustom ? k : 'conic-gradient(from 90deg,#951A41,#E6B022,#928888,#FFFFFF,#951A41)') + '"></i><span>لون مخصص</span></button>';
    const rec = recent().filter((hx) => hx !== k);
    if (rec.length) h += rec.map((hx) => btn(hx, hx, hx)).join('');
    let extra = '';
    const ang = opt.flat ? getB(b.replace(/\.paint$/, '.ang')) : v.ang;
    if (k === 'grad') {
      const ab = opt.flat ? b.replace(/\.paint$/, '.ang') : b + '.ang';
      extra += '<div class="mo-rot">' + slider('دوران التدرج', 'rotate', ab, 0, 360, 1, '°') + '<button type="button" class="mo-btn sm" data-rot45="' + ab + '">' + I('rotate') + '<span>تدوير 45°</span></button></div>';
      void ang;
    }
    if (opt.op) extra += slider('الشفافية', 'opacity', b + '.op', 0, 100, 5, '%');
    return '<div class="mo-field mo-cp"><span class="mo-lab">' + I(icon) + '<span>' + esc(label) + '</span></span><div class="cdots sm" role="radiogroup" aria-label="' + esc(label) + '">' + h + '</div>' + extra + '</div>';
  }
  const ICON_OPTS = () => '<option value="">بلا أيقونة</option>' + Object.keys(RD.ICON_AR).map((k) => '<option value="' + k + '">' + esc(RD.ICON_AR[k]) + '</option>').join('');

  /* ---------- محتوى التبويبات ---------- */
  function pane(t, e) {
    const k = e.kind;
    if (t === 'text') {
      let h = '';
      const F = { news: [['title', 'عنوان الخبر', 'title', 1], ['desc', 'وصف الخبر', 'desc', 1], ['cat', 'التصنيف', 'tag'], ['date', 'تاريخ الخبر', 'calendar'], ['num', 'رقم أو إحصائية (اختياري)', 'hash'], ['sub', 'سطر فرعي (اختياري)', 'subtitle']],
        stat: [['num', 'الرقم', 'hash'], ['title', 'الوصف', 'title']], partner: [['title', 'اسم الشريك', 'title']], band: [['title', 'اسم البرنامج', 'title']],
        text: [['title', 'النص', 'title', 1], ['desc', 'نص إضافي', 'desc', 1]], header: [['title', 'عنوان التقرير', 'title']], footer: [['title', 'الحساب', 'social'], ['sub', 'رقم الهاتف', 'phone']] }[k] || [];
      h += sec('المحتوى', 'text', F.map(([key, lab, ic, multi]) => field(lab, ic, 'c:' + key, multi)).join('') +
        (['news', 'stat'].includes(k) ? '<label class="mo-field"><span class="mo-lab">' + I('star') + '<span>الأيقونة (اختياري)</span></span><select data-b="c:icon">' + ICON_OPTS().replace('value="' + ((doc.content[e.id] || {}).icon || '') + '"', 'value="' + ((doc.content[e.id] || {}).icon || '') + '" selected') + '</select></label>' : '') +
        (k === 'band' ? bandStats(e) : '') + (k === 'footer' ? footerIcons(e) : '') + (k === 'header' ? '<button type="button" class="mo-btn" data-act="dates">' + I('calendar') + '<span>تعديل التاريخ</span></button>' : ''));
      const parts = TEXT_PARTS[k] || ['title']; if (!parts.includes(textPart)) textPart = parts[0];
      const p = 's:text.' + textPart;
      h += sec('تنسيق النص', 'weight',
        (parts.length > 1 ? '<div class="mo-seg mo-parts" role="radiogroup" aria-label="العنصر النصي">' + parts.map((q) => '<button type="button" role="radio" data-part="' + q + '" aria-checked="' + (q === textPart) + '">' + I(q === 'num' ? 'hash' : q === 'date' ? 'calendar' : q === 'cat' ? 'tag' : q === 'desc' ? 'desc' : q === 'sub' ? 'subtitle' : 'title') + '<span>' + esc(partAr(k, q)) + '</span></button>').join('') + '</div>' : '') +
        toggle('إظهار ' + partAr(k, textPart), 'eye', p + '.show') +
        stepper('الحجم', 'text', p + '.size', 6, 400, 1) +
        seg('الوزن', 'weight', p + '.w', [[300, 'خفيف'], [400, 'عادي'], [500, 'متوسط'], [700, 'عريض'], [900, 'أسود']]) +
        seg('المحاذاة', 'alignR', p + '.al', [['right', 'يمين', 'alignR'], ['center', 'وسط', 'alignC'], ['left', 'يسار', 'alignL']]) +
        stepper('تباعد الأسطر', 'lineh', p + '.lh', 80, 250, 5, '%') +
        colorPicker('لون ' + partAr(k, textPart), 'palette', p + '.c', { op: true }) +
        (k !== 'footer' && k !== 'header' ? seg('موضع النص في البطاقة', 'layout', 's:text.pos', [['top', 'أعلى'], ['center', 'وسط'], ['bottom', 'أسفل']]) + stepper('المسافة بين النصوص', 'spacing', 's:text.gap', 0, 200, 1) : '') +
        '<details class="mo-more"' + (advText ? ' open' : '') + '><summary>' + I('more') + '<span>المزيد</span></summary>' + stepper('تباعد الأحرف', 'ls', p + '.ls', -10, 60, 1) + '</details>');
      return h;
    }
    if (t === 'color') {
      return sec('لون البطاقة', 'palette', colorPicker(k === 'header' ? 'لون الهيدر' : k === 'footer' ? 'الخلفية' : 'الخلفية', 'palette', 's:bg', { op: true }) + slider('شفافية العنصر', 'opacity', 's:op', 0, 100, 5, '%')) +
        sec('الحد', 'border', toggle(k === 'footer' ? 'الخط العلوي' : 'إظهار الحد', 'border', 's:border.on') + (e.style.border.on ? stepper('سماكة الحد', 'border', 's:border.w', 1, 40, 1) + colorPicker('لون الحد', 'palette', 's:border.c', { op: true }) : '')) +
        (['stat', 'footer', 'header', 'news'].includes(k) ? sec('لون الأيقونات', 'star', colorPicker('لون الأيقونة', 'palette', 's:icon.c', { op: false }) + stepper('حجم الأيقونة', 'size', 's:icon.size', 8, 300, 1)) : '');
    }
    if (t === 'image') {
      const ct = doc.content[e.id] || {}; let h = '';
      if (['news', 'image'].includes(k) || ct.img) {
        h += sec('الصورة', 'image',
          '<div class="mo-row"><label class="mo-btn">' + I('upload') + '<span>' + (ct.img ? 'استبدال الصورة' : 'رفع صورة') + '</span><input type="file" accept="image/*" data-file="img" hidden></label>' + (ct.img ? '<button type="button" class="mo-btn" data-act="rmimg">' + I('trash') + '<span>إزالة الصورة</span></button>' : '') + '</div>' +
          seg('طريقة العرض', 'fit', 's:img.fit', [['cover', 'ملء'], ['contain', 'احتواء']]) +
          slider('التكبير', 'zoom', 's:img.zoom', 100, 400, 5, '%') + slider('نقطة التركيز أفقيًا', 'focus', 's:img.px', 0, 100, 1, '%') + slider('نقطة التركيز رأسيًا', 'focus', 's:img.py', 0, 100, 1, '%') +
          slider('دوران الصورة', 'rotate', 's:img.rot', -180, 180, 1, '°') + slider('مساحة الصورة من البطاقة', 'crop', 's:img.area', 10, 100, 5, '%') +
          slider('السطوع', 'sun', 's:img.br', -100, 100, 5) + slider('التباين', 'contrast', 's:img.ct', -100, 100, 5) + slider('التشبع', 'drop', 's:img.sat', -100, 100, 5));
        const g = 's:grad.';
        h += sec('تدرج فوق الصورة', 'blur', toggle('تفعيل التدرج', 'blur', g + 'on') + (e.style.grad.on ?
          seg('النوع', 'blur', g + 'type', [['linear', 'خطي'], ['radial', 'دائري']]) +
          (e.style.grad.type !== 'radial' ? seg('الموضع', 'layout', g + 'pos', [['bottom', 'أسفل'], ['top', 'أعلى'], ['right', 'يمين'], ['left', 'يسار'], ['full', 'كامل']]) : '') +
          (e.style.grad.pos === 'full' && e.style.grad.type !== 'radial' ? slider('زاوية التدرج', 'rotate', g + 'ang', 0, 360, 1, '°') : '') +
          colorPicker('لون البداية', 'palette', g + 'c1', { op: true }) + colorPicker('لون النهاية', 'palette', g + 'c2', { op: true }) +
          slider('امتداد التدرج', 'w', g + 'extent', 5, 100, 1, '%') + slider('النعومة', 'blur', g + 'soft', 0, 100, 1, '%') : ''));
        h += sec('بروز الشخص فوق الإطار', 'person', toggle('تفعيل البروز', 'person', 's:pop.on') + (e.style.pop.on ?
          '<p class="mo-hint">' + (ct.cut ? 'طبقة الشخص جاهزة.' : 'ارفع صورة PNG شفافة للشخص، أو افصله تلقائيًا من صورة البطاقة.') + '</p><div class="mo-row"><label class="mo-btn">' + I('upload') + '<span>رفع PNG شفاف</span><input type="file" accept="image/png,image/webp" data-file="cut" hidden></label>' + (ct.img ? '<button type="button" class="mo-btn" data-act="autocut"' + (cutting ? ' disabled aria-busy="true"' : '') + '>' + (cutting ? '<i class="mo-spin" aria-hidden="true"></i>' : I('wand')) + '<span>' + (cutting ? 'جارٍ التفريغ…' : 'تفريغ الصورة') + '</span></button>' : '') + '</div>' +
          slider('مقدار البروز فوق الإطار', 'up', 's:pop.lift', 0, 60, 1, '%') + slider('موضع الشخص أفقيًا', 'w', 's:pop.x', 0, 100, 1, '%') + slider('موضع الشخص رأسيًا', 'h', 's:pop.y', 0, 100, 1, '%') + slider('حجم الشخص', 'zoom', 's:pop.scale', 30, 300, 5, '%') : ''));
      }
      if (['news', 'partner', 'band', 'header', 'logo', 'image', 'shape'].includes(k)) {
        const hasLogo = !!(ct.logo && ct.logo.src) || k === 'header';
        const lg = e.style.logo;
        h += sec('الشعار', 'logo', '<div class="mo-row"><button type="button" class="mo-btn" data-act="logolib">' + I('logo') + '<span>' + (hasLogo ? 'تغيير الشعار' : 'إضافة شعار من المكتبة') + '</span></button>' + (ct.logo && k !== 'header' ? '<button type="button" class="mo-btn" data-act="rmlogo">' + I('trash') + '<span>إزالة الشعار</span></button>' : '') + '</div>' +
          (hasLogo ? colorPicker('لون الشعار', 'palette', 's:logo.paint', { keys: ['orig', 'grad', 'burg', 'gray', 'white'], flat: true }) +
            (['news', 'band'].includes(k) ? toggle('الشعار بدل العنوان', 'logo', 's:logo.replace') : '') +
            toggle('تثبيت النسبة', 'lock', 's:logo.lock') +
            (lg.lock !== false ? stepper('حجم الشعار', 'zoom', 's:logo.size', 5, 400, 5, '%') : stepper('عرض الشعار', 'w', 's:logo.w', 10, 4000, 5) + stepper('ارتفاع الشعار', 'h', 's:logo.h', 10, 4000, 5)) +
            (['logo', 'partner', 'image', 'shape'].includes(k) ? slider('موضع الشعار أفقيًا', 'w', 's:logo.x', 0, 100, 1, '%') + slider('موضع الشعار رأسيًا', 'h', 's:logo.y', 0, 100, 1, '%') : '') +
            '<details class="mo-more"><summary>' + I('more') + '<span>متقدم</span></summary>' + slider('دوران الشعار', 'rotate', 's:logo.rot', -180, 180, 1, '°') + '</details>' : ''));
      }
      return h;
    }
    if (t === 'layout') {
      const flow = e.flow;
      return sec('الحجم والموضع', 'layout', stepper('العرض', 'w', 'e:w', 40, 6000, 1) + stepper('الارتفاع', 'h', 'e:h', 40, 12000, 1) + stepper('الموضع X', 'xy', 'e:x', -3000, 6000, 1) + stepper('الموضع Y', 'xy', 'e:y', -3000, 12000, 1) + slider('الدوران', 'rotate', 's:rot', -180, 180, 1, '°')) +
        (C.SECTIONS.includes(k) ? sec('الشبكة', 'cols', toggle('ضمن الشبكة', 'grid', 'e:flow') + (flow ? stepper('عدد الأعمدة (0 = تلقائي)', 'cols', 'e:span', 0, 12, 1) + (k === 'news' ? toggle('خبر رئيسي بعرض كامل', 'star', 'e:main') : '') + '<p class="mo-hint">' + I('note') + '<span>يُطبَّق تغيير الأعمدة عند الضغط على «ترتيب تلقائي»، فلا تتحرك البطاقات الأخرى أثناء التعديل.</span></p>' : '')) : '') +
        sec('المحاذاة مع الصفحة', 'aHC', '<div class="mo-grid6">' + [['right', 'يمين', 'aR'], ['hcenter', 'وسط أفقي', 'aHC'], ['left', 'يسار', 'aL'], ['top', 'أعلى', 'aT'], ['vcenter', 'وسط رأسي', 'aVC'], ['bottom', 'أسفل', 'aB']].map(([v, t2, ic]) => '<button type="button" class="mo-btn sm" data-align="' + v + '" title="' + t2 + '">' + I(ic) + '<span>' + t2 + '</span></button>').join('') + '</div>');
    }
    if (t === 'spacing') {
      const four = (b, lab, ic) => sec(lab, ic, linkBtn('s:' + b + '.link') + (getB('s:' + b + '.link') ? slider('كل الجهات', ic, 's:' + b + '.t', 0, 300, 1) : slider('أعلى', 'aT', 's:' + b + '.t', 0, 300, 1) + slider('يمين', 'aR', 's:' + b + '.r', 0, 300, 1) + slider('أسفل', 'aB', 's:' + b + '.b', 0, 300, 1) + slider('يسار', 'aL', 's:' + b + '.l', 0, 300, 1)));
      const cor = (b, lab) => sec(lab, 'corner', linkBtn('s:' + b + '.link') + (getB('s:' + b + '.link') ? slider('كل الزوايا', 'corner', 's:' + b + '.tl', 0, 400, 1) : slider('أعلى يمين', 'corner', 's:' + b + '.tr', 0, 400, 1) + slider('أعلى يسار', 'corner', 's:' + b + '.tl', 0, 400, 1) + slider('أسفل يمين', 'corner', 's:' + b + '.br', 0, 400, 1) + slider('أسفل يسار', 'corner', 's:' + b + '.bl', 0, 400, 1)));
      return four('pad', 'الهوامش الداخلية', 'pad') + four('margin', 'الهوامش الخارجية', 'margin') + cor('radius', 'زوايا البطاقة') + ((['news', 'image'].includes(k) || (doc.content[e.id] || {}).img) && (e.style.img.area || 100) < 100 ? cor('imgRadius', 'زوايا الصورة') : '');
    }
    if (t === 'fx') {
      return sec('الظل', 'shadow', toggle('إظهار الظل', 'shadow', 's:shadow.on') + (e.style.shadow.on ? slider('نعومة الظل', 'blur', 's:shadow.blur', 0, 120, 1) + slider('إزاحة الظل', 'down', 's:shadow.y', -60, 60, 1) + slider('قوة الظل', 'opacity', 's:shadow.op', 0, 100, 5, '%') : '')) +
        sec('التمويه', 'blur', slider('التمويه', 'blur', 's:blur', 0, 40, 1) + (RD.FILTER_OK ? '' : '<p class="mo-hint">' + I('note') + '<span>التمويه غير مدعوم في متصفح هذا الجهاز ويظهر في التصدير من المتصفحات الأخرى.</span></p>')) +
        sec('استعادة', 'reset', '<button type="button" class="mo-btn" data-act="resetstyle">' + I('reset') + '<span>استعادة إعدادات هذه البطاقة الافتراضية</span></button>');
    }
    return '';
  }
  function bandStats(e) {
    const st = (doc.content[e.id] || {}).stats || [];
    return '<div class="mo-field"><span class="mo-lab">' + I('chart') + '<span>أرقام الشريط</span></span>' + st.map((s, i) => '<div class="mo-row mo-statrow"><input type="text" dir="auto" data-stat="' + i + '" data-sk="num" value="' + esc(s.num) + '" aria-label="الرقم ' + (i + 1) + '" placeholder="الرقم"><input type="text" data-stat="' + i + '" data-sk="label" value="' + esc(s.label) + '" aria-label="التسمية ' + (i + 1) + '" placeholder="التسمية"><button type="button" class="mo-ib" data-statdel="' + i + '" aria-label="حذف الرقم ' + (i + 1) + '">' + I('trash') + '</button></div>').join('') + '<button type="button" class="mo-btn sm" data-act="statadd">' + I('plus') + '<span>إضافة رقم</span></button></div>';
  }
  function footerIcons(e) {
    const on = (doc.content[e.id] || {}).icons || [];
    const AR = { x: 'X', instagram: 'إنستقرام', snapchat: 'سناب شات', tiktok: 'تيك توك', youtube: 'يوتيوب', whatsapp: 'واتساب' };
    return '<div class="mo-field"><span class="mo-lab">' + I('social') + '<span>أيقونات الحسابات</span></span><div class="mo-chips">' + RD.SOCIAL.map((k) => '<button type="button" class="mo-chipb" data-soc="' + k + '" aria-pressed="' + on.includes(k) + '">' + I(k) + '<span>' + AR[k] + '</span></button>').join('') + '</div></div>';
  }
  function pagePane(t) {
    if (t === 'psize') {
      return sec('مقاس التصميم', 'size', '<div class="mo-field"><span class="mo-lab">' + I('size') + '<span>المقاس</span></span><select data-size>' + Object.entries(C.SIZES).map(([k, s]) => '<option value="' + k + '"' + (doc.page.size === k ? ' selected' : '') + '>' + esc(s.ar) + '</option>').join('') + '</select></div>' +
        stepper('العرض', 'w', 'p:w', 300, 6000, 10) + (doc.page.autoH ? '' : stepper('الارتفاع', 'h', 'p:h', 300, 12000, 10)) + toggle('ارتفاع تلقائي حسب المحتوى', 'h', 'p:autoH') +
        '<p class="mo-hint">' + I('note') + '<span>الارتفاع الحالي ' + doc.page.h + ' بكسل.</span></p>') +
        sec('التاريخ', 'calendar', '<button type="button" class="mo-btn" data-act="dates">' + I('calendar') + '<span>' + esc(C.dateLines(doc.dates).join(' / ')) + '</span></button>');
    }
    if (t === 'pbg') return sec('خلفية الصفحة', 'palette', colorPicker('لون الخلفية', 'palette', 'p:bg', { op: true }));
    if (t === 'pspace') {
      const m = doc.page.margin.link;
      return sec('هوامش التقرير', 'margin', linkBtn('p:margin.link') + (m ? slider('كل الجهات', 'margin', 'p:margin.t', 0, 400, 1) : slider('أعلى', 'aT', 'p:margin.t', 0, 400, 1) + slider('يمين', 'aR', 'p:margin.r', 0, 400, 1) + slider('أسفل', 'aB', 'p:margin.b', 0, 400, 1) + slider('يسار', 'aL', 'p:margin.l', 0, 400, 1)) + slider('المسافة بين البطاقات', 'spacing', 'p:gap', 0, 200, 1)) +
        sec('استعادة', 'reset', '<button type="button" class="mo-btn" data-act="restorespace">' + I('reset') + '<span>استعادة المسافات الأصلية</span></button>');
    }
    if (t === 'pgrid') {
      return sec('التخطيط', 'grid', seg('الوضع', 'grid', 'p:mode', [['grid', 'شبكي', 'grid'], ['free', 'حر', 'move']]) + stepper('أعمدة الشبكة', 'cols', 'p:cols', 1, 24, 1) +
        toggle('الالتقاط الذكي وخطوط المحاذاة', 'guides', 'p:snap') + toggle('إظهار الشبكة', 'grid', 'p:grid') + toggle('إظهار المساحات الآمنة', 'safe', 'p:safe') +
        '<button type="button" class="mo-btn" data-act="tidy">' + I('tidy') + '<span>ترتيب تلقائي حسب عدد البطاقات</span></button>');
    }
    return '';
  }
  function refreshPanel(full) {
    if (!panel || !doc) return;
    if (!full && panel.contains(document.activeElement) && document.activeElement.matches('input[type=text],textarea')) { syncValues(); return; }
    const e = sel.length ? elOf(sel[0]) : null;
    const tabs = tabsFor(e);
    const T = e ? TABS : PTABS;
    if (tab && !tabs.includes(tab)) tab = null;
    if (!e && !tab && !sheetMode()) tab = 'psize';
    const name = e ? (sel.length > 1 ? sel.length + ' عناصر محددة' : e.name) : 'الصفحة';
    const head = '<div class="mo-phead"><h3 class="zad-hframe mo-pname">' + I(e ? KIND_ICON[e.kind] : 'page') + '<span>' + esc(name) + '</span></h3>' + (e ? '<button type="button" class="mo-ib" data-act="desel" aria-label="إلغاء التحديد" title="إلغاء التحديد">' + I('close') + '</button>' : '') + '</div>';
    const canDup = e && e.kind !== 'header' && e.kind !== 'footer';
    const qaH = canDup ? '<div class="mo-pqa">' +
      '<button type="button" class="mo-btn" data-q="dup">' + I('dup') + '<span>تكرار</span></button>' +
      '<button type="button" class="mo-btn" data-q="cstyle">' + I('brush') + '<span>نسخ التنسيق</span></button>' +
      '<button type="button" class="mo-btn" data-q="pstyle"' + (C.hasStyleClip() ? '' : ' disabled') + '>' + I('paste') + '<span>لصق التنسيق</span></button></div>' : '';
    const tabsH = '<div class="mo-tabs" role="tablist" aria-label="الخصائص">' + tabs.map((t) => '<button type="button" role="tab" data-tab="' + t + '" aria-selected="' + (t === tab) + '">' + I(T[t][1]) + '<span>' + esc(T[t][0]) + '</span></button>').join('') + '</div>';
    const body = tab ? '<div class="mo-pbody" role="tabpanel">' + (e ? pane(tab, e) : pagePane(tab)) + '</div>' : (e ? '' : '<div class="mo-pbody"><p class="mo-hint">' + I('note') + '<span>اختر بطاقة لتعديلها، أو افتح أحد تبويبات الصفحة.</span></p></div>');
    const sc = panel.querySelector('.mo-pscroll'); const st = sc ? sc.scrollTop : 0;
    panel.innerHTML = '<div class="mo-grab" aria-hidden="true"><i></i></div>' + head + qaH + tabsH + '<div class="mo-pscroll">' + body + '</div>';
    const sc2 = panel.querySelector('.mo-pscroll'); if (sc2 && !full) sc2.scrollTop = st;
  }
  function syncValues() {
    $$('[data-range]', panel).forEach((r) => { if (r !== document.activeElement) r.value = num(getB(r.dataset.range)); });
    $$('[data-num]', panel).forEach((r) => { if (r !== document.activeElement) r.value = num(getB(r.dataset.num)); });
    $$('.mo-step', panel).forEach((s) => { const i = s.querySelector('input'); if (i !== document.activeElement) i.value = num(getB(s.dataset.step)); });
  }

  /* ---------- أحداث اللوحة (تفويض) ---------- */
  function clampN(v, el) { const mn = +el.dataset.min, mx = +el.dataset.max; v = parseFloat(toLatin(v)); if (isNaN(v)) return null; return C.clamp(v, isNaN(mn) ? -1e9 : mn, isNaN(mx) ? 1e9 : mx); }
  function bindPanel() {
    panel.addEventListener('click', (ev) => {
      const t = ev.target.closest('button'); if (!t || !panel.contains(t)) return;
      if (t.dataset.tab) { tab = tab === t.dataset.tab && !sheetMode() ? null : t.dataset.tab; refreshPanel(true); if (sheetMode() && sheet === 'closed') setSheet('half'); return; }
      if (t.dataset.part) { textPart = t.dataset.part; refreshPanel(); return; }
      if (t.dataset.q) { quick(t.dataset.q); refreshPanel(); return; }
      if (t.dataset.d) { const s = t.closest('.mo-step'); const v = (+getB(s.dataset.step) || 0) + (+t.dataset.d) * (+s.dataset.s || 1); const c = clampN(v, s); if (c != null) { setB(s.dataset.step, c, s.dataset.step); syncValues(); } return; }
      if (t.dataset.seg) { let v = t.dataset.v; if (/^\d+$/.test(v)) v = +v; setB(t.dataset.seg, v, '', { panel: true }); return; }
      if (t.dataset.col) { const b = t.dataset.col; colorSet(b, t.dataset.k); return; }
      if (t.dataset.custom) { customColor(t.dataset.custom); return; }
      if (t.dataset.rot45) { const b = t.dataset.rot45; setB(b, ((+getB(b) || 0) + 45) % 360, '', { panel: false }); syncValues(); return; }
      if (t.dataset.tglBtn) { setB(t.dataset.tglBtn, !getB(t.dataset.tglBtn), '', { panel: true, full: false }); return; }
      if (t.dataset.align) { change(() => C.align(doc, sel, t.dataset.align)); return; }
      if (t.dataset.soc) { const id = sel[0], c = doc.content[id]; const set = new Set(c.icons || []); set.has(t.dataset.soc) ? set.delete(t.dataset.soc) : set.add(t.dataset.soc); change(() => { c.icons = RD.SOCIAL.filter((k) => set.has(k)); }, '', { panel: true }); return; }
      if (t.dataset.statdel != null) { const c = doc.content[sel[0]]; change(() => { c.stats.splice(+t.dataset.statdel, 1); }, '', { panel: true, full: true }); return; }
      const act = t.dataset.act; if (act) actions(act);
    });
    panel.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.range) { setB(t.dataset.range, +t.value, t.dataset.range); const n = t.parentElement.querySelector('[data-num]'); if (n) n.value = t.value; return; }
      if (t.dataset.b && (t.tagName === 'TEXTAREA' || t.type === 'text')) { setB(t.dataset.b, t.value, t.dataset.b); return; }
      if (t.dataset.stat != null) { const c = doc.content[sel[0]]; change(() => { c.stats[+t.dataset.stat][t.dataset.sk] = t.value; }, 'stat' + t.dataset.stat + t.dataset.sk, { panel: false }); }
    });
    panel.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.tgl) { setB(t.dataset.tgl, t.checked, '', { panel: true }); if (t.dataset.tgl === 'e:flow' || t.dataset.tgl === 'e:main') {} return; }
      if (t.dataset.num) { const c = clampN(t.value, t); if (c != null) { setB(t.dataset.num, c, ''); syncValues(); } return; }
      if (t.closest('.mo-step') && t.tagName === 'INPUT') { const s = t.closest('.mo-step'); const c = clampN(t.value, s); if (c != null) { setB(s.dataset.step, c, ''); } syncValues(); return; }
      if (t.matches('select[data-b]')) { setB(t.dataset.b, t.value, '', { panel: false }); return; }
      if (t.matches('select[data-size]')) { const k = t.value; change(() => C.setSize(doc, k, C.SIZES[k].w, C.SIZES[k].h), '', { full: true }); fit(); return; }
      if (t.dataset.file) { const f = t.files && t.files[0]; t.value = ''; if (f) onFile(t.dataset.file, f); }
    });
    panel.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('.mo-step input,[data-num]')) ev.target.dispatchEvent(new Event('change', { bubbles: true })); });
  }
  function colorSet(b, k) {
    const flat = /\.paint$/.test(b);
    if (flat) { setB(b, k, '', { panel: true }); return; }
    const cur = getB(b) || {}; setB(b, Object.assign({}, cur, { k }), '', { panel: true });
  }
  async function onFile(kind, f) {
    const id = sel[0]; if (!id) return;
    toast('جارٍ تجهيز الصورة…');
    try {
      if (kind === 'img') { const r = await storeImage(f, 2400); change(() => { C.setContent(doc, id, 'img', r.key); const c = doc.content[id]; if (c.cutSame) { c.cut = ''; c.cutSame = false; } }, '', { panel: true, full: true }); }
      if (kind === 'cut') { const r = await storeImage(f, 2000, true); change(() => { C.setContent(doc, id, 'cut', r.key); C.setContent(doc, id, 'cutSame', false); }, '', { panel: true, full: true }); }
      toast('');
    } catch (e) { toast('تعذّر قراءة الصورة.'); }
  }
  /* فصل الشخص تلقائيًا: نفس محرك المنصة ZadPhotoFX.segment (PNG شفاف ← MediaPipe ← مطابقة الحواف) */
  let cutting = false;
  async function autoCut() {
    const id = sel[0], c = doc.content[id], img = c && c.img && A.get(c.img); if (!img) return;
    if (!window.ZadPhotoFX) { toast('التفريغ التلقائي غير متاح. ارفع PNG شفافًا بدلًا منه.'); return; }
    cutting = true; refreshPanel(); toast('جارٍ تفريغ الصورة (فصل الشخص عن الخلفية)…');
    try {
      const cv0 = document.createElement('canvas'); cv0.width = img.naturalWidth || img.width; cv0.height = img.naturalHeight || img.height; cv0.getContext('2d').drawImage(img, 0, 0);
      const r = await ZadPhotoFX.segment(cv0); if (!r || !r.cut) throw new Error('no_cut');
      const key = await storeCanvas(r.cut);
      /* الصورة الأصلية تبقى في c.img، والتفريغ خطوة واحدة في سجل التراجع */
      change(() => { c.cut = key; c.cutSame = true; const e = C.byId(doc, id); if (e && e.style.pop) e.style.pop.on = true; }, '', { panel: true, full: true });
      toast(r.engine === 'builtin-matting' ? 'تم التفريغ بمحرك المنصة الاحتياطي. إن لم تكن النتيجة دقيقة ارفع PNG شفافًا.' : 'تم تفريغ الصورة.');
    } catch (e) { toast('تعذّر التفريغ. ارفع PNG شفافًا للشخص بدلًا منه.'); }
    cutting = false; refreshPanel();
  }
  function actions(act) {
    const e = selEls()[0];
    if (act === 'desel') select([]);
    else if (act === 'dates') openDates();
    else if (act === 'tidy') tidy();
    else if (act === 'restorespace') confirmDlg('استعادة المسافات الأصلية؟', 'تعود الهوامش والمسافات والزوايا إلى قيم القالب الأصلي لهذا المقاس، ويبقى المحتوى كما هو.', 'استعادة', () => change(() => C.restoreSpacing(doc), '', { full: true }));
    else if (act === 'rmimg' && e) change(() => { const c = doc.content[e.id]; c.img = ''; if (c.cutSame) { c.cut = ''; c.cutSame = false; } }, '', { full: true });
    else if (act === 'autocut') autoCut();
    else if (act === 'logolib') openLogoLib();
    else if (act === 'rmlogo' && e) change(() => { doc.content[e.id].logo = null; }, '', { full: true });
    else if (act === 'statadd' && e) change(() => { doc.content[e.id].stats.push({ num: '0', label: 'تسمية' }); }, '', { full: true });
    else if (act === 'resetstyle' && e) change(() => { e.style = C.baseStyle(e.kind, doc.page.w); }, '', { full: true });
  }

  /* ---------- لوحة الطبقات ---------- */
  function paintLayers() {
    const box = $('#moLayerList'); if (!box || !doc) return;
    const els = doc.design.elements.slice().reverse();
    box.innerHTML = els.map((e) => '<li class="mo-layer' + (sel.includes(e.id) ? ' on' : '') + (e.hidden ? ' off' : '') + '" data-id="' + e.id + '"><button type="button" class="mo-ib mo-dragh" data-ldrag="' + e.id + '" aria-label="سحب لإعادة الترتيب" title="سحب لإعادة الترتيب">' + I('drag') + '</button><button type="button" class="mo-lname" data-lsel="' + e.id + '">' + I(KIND_ICON[e.kind]) + '<span>' + esc(e.name) + '</span>' + (e.group ? '<i class="mo-gtag">' + I('group') + '</i>' : '') + '</button><button type="button" class="mo-ib" data-lren="' + e.id + '" aria-label="إعادة تسمية" title="إعادة تسمية">' + I('pen') + '</button><button type="button" class="mo-ib" data-lhide="' + e.id + '" aria-label="' + (e.hidden ? 'إظهار' : 'إخفاء') + '" title="' + (e.hidden ? 'إظهار' : 'إخفاء') + '">' + I(e.hidden ? 'eyeoff' : 'eye') + '</button><button type="button" class="mo-ib" data-llock="' + e.id + '" aria-label="' + (e.locked ? 'فتح القفل' : 'قفل') + '" title="' + (e.locked ? 'فتح القفل' : 'قفل') + '">' + I(e.locked ? 'lock' : 'unlock') + '</button></li>').join('');
  }
  function bindLayers(host) {
    host.addEventListener('click', (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.lsel) { const e = elOf(t.dataset.lsel); select(ev.shiftKey || ev.ctrlKey || ev.metaKey || multiMode ? [e.id] : groupIds(e), ev.shiftKey || ev.ctrlKey || ev.metaKey || multiMode); scrollToSel(); return; }
      if (t.dataset.lhide) { const e = elOf(t.dataset.lhide); change(() => { e.hidden = !e.hidden; C.fitHeight(doc); }); return; }
      if (t.dataset.llock) { const e = elOf(t.dataset.llock); change(() => { e.locked = !e.locked; }); return; }
      if (t.dataset.lren) { const e = elOf(t.dataset.lren); const li = t.closest('li'); const nm = li.querySelector('.mo-lname'); nm.outerHTML = '<input class="mo-lrin" type="text" value="' + esc(e.name) + '" aria-label="اسم الطبقة">'; const inp = li.querySelector('.mo-lrin'); inp.focus(); inp.select(); const done = () => { const v = inp.value.trim(); if (v && v !== e.name) change(() => { e.name = v; }, '', { full: true }); else paintLayers(); }; inp.addEventListener('blur', done, { once: true }); inp.addEventListener('keydown', (k) => { if (k.key === 'Enter') inp.blur(); if (k.key === 'Escape') { inp.value = e.name; inp.blur(); } }); return; }
      const a = t.dataset.lact; if (!a) return;
      if (a === 'multi') { multiMode = !multiMode; t.setAttribute('aria-pressed', String(multiMode)); return; }
      if (!sel.length) return;
      if (a === 'dup') dup(); else if (a === 'del') del(); else if (a === 'fwd') change(() => C.zorder(doc, sel, 1)); else if (a === 'back') change(() => C.zorder(doc, sel, -1));
      else if (a === 'group') change(() => C.group(doc, sel)); else if (a === 'ungroup') change(() => C.ungroup(doc, sel));
    });
    /* السحب لإعادة الترتيب (مؤشر موحد للماوس واللمس) */
    host.addEventListener('pointerdown', (ev) => {
      const h = ev.target.closest('[data-ldrag]'); if (!h) return; ev.preventDefault();
      const li = h.closest('li'), list = li.parentElement, id = h.dataset.ldrag; li.classList.add('drag');
      const mv = (e2) => { const over = document.elementFromPoint(e2.clientX, e2.clientY); const o = over && over.closest('li.mo-layer'); $$('li.mo-layer', list).forEach((q) => q.classList.toggle('over', q === o && q !== li)); };
      const up = (e2) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); li.classList.remove('drag');
        const over = document.elementFromPoint(e2.clientX, e2.clientY); const o = over && over.closest('li.mo-layer'); $$('li.mo-layer', list).forEach((q) => q.classList.remove('over'));
        if (o && o !== li) { const tgt = o.dataset.id; change(() => { const els = doc.design.elements; const ti = els.findIndex((q) => q.id === tgt); C.moveTo(doc, id, ti); }); }
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
  }
  let multiMode = false;
  function layersHTML() {
    return '<div class="mo-lhead"><h3 class="zad-hframe mo-h">' + I('layers') + '<span>الطبقات</span></h3><button type="button" class="mo-ib mo-lclose" data-act2="layers" aria-label="إغلاق الطبقات">' + I('close') + '</button></div><ul class="mo-llist" id="moLayerList"></ul>' +
      '<div class="mo-lacts"><button type="button" class="mo-ib" data-lact="multi" aria-pressed="false" title="تحديد متعدد" aria-label="تحديد متعدد">' + I('sel') + '</button><button type="button" class="mo-ib" data-lact="dup" title="تكرار" aria-label="تكرار">' + I('dup') + '</button><button type="button" class="mo-ib" data-lact="fwd" title="تقديم" aria-label="تقديم">' + I('up') + '</button><button type="button" class="mo-ib" data-lact="back" title="تأخير" aria-label="تأخير">' + I('down') + '</button><button type="button" class="mo-ib" data-lact="group" title="تجميع" aria-label="تجميع">' + I('group') + '</button><button type="button" class="mo-ib" data-lact="ungroup" title="فك التجميع" aria-label="فك التجميع">' + I('ungroup') + '</button><button type="button" class="mo-ib" data-lact="del" title="حذف" aria-label="حذف">' + I('trash') + '</button></div>';
  }

  /* ---------- شريط الأدوات ---------- */
  const tb = (act, icon, label, cls, extra) => '<button type="button" class="mo-tb' + (cls ? ' ' + cls : '') + '" data-tb="' + act + '" title="' + esc(label) + '" aria-label="' + esc(label) + '"' + (extra || '') + '>' + I(icon) + '<span>' + esc(label) + '</span></button>';
  function toolbarHTML() {
    return '<div class="mo-toolbar" role="toolbar" aria-label="أدوات المحرر">' +
      tb('add', 'plus', 'بطاقة خبر', 'mo-add') + tb('text', 'text', 'نص', 'd') + tb('image', 'image', 'صورة', 'd') + tb('logo', 'logo', 'شعار', 'd') + tb('elements', 'shape', 'عناصر', 'd', ' aria-haspopup="menu"') +
      '<i class="mo-sep d"></i>' + tb('undo', 'undo', 'تراجع', 'ic') + tb('redo', 'redo', 'إعادة', 'ic') + '<i class="mo-sep d"></i>' +
      '<div class="mo-zoom d" role="group" aria-label="التكبير">' + tb('zout', 'minus', 'تصغير العرض', 'ic') + '<button type="button" class="mo-zv" id="moZoomV" data-tb="zfit" title="ملاءمة العرض">100%</button>' + tb('zin', 'plus', 'تكبير العرض', 'ic') + '</div>' +
      tb('tidy', 'tidy', 'ترتيب تلقائي', 'd') + tb('layers', 'layers', 'الطبقات', 'ic mo-lbtn') + tb('more', 'more', 'المزيد', 'ic', ' aria-haspopup="menu"') +
      '<span class="mo-saved" id="moSaved" aria-live="polite"></span>' + tb('export', 'export', 'تصدير', 'mo-exp') + '</div>';
  }
  function paintTools() {
    const u = $('[data-tb="undo"]', root), r = $('[data-tb="redo"]', root);
    if (u) u.disabled = !hist.canUndo(); if (r) r.disabled = !hist.canRedo();
  }
  function bindToolbar() {
    root.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-tb],[data-act2],#moAddTile'); if (!t || !root.contains(t)) return;
      if (t.id === 'moAddTile') { addNews(); return; }
      const a = t.dataset.tb || t.dataset.act2;
      if (a === 'add') addNews(); else if (a === 'text') addKind('text'); else if (a === 'image') addKind('image'); else if (a === 'logo') openLogoLib(true);
      else if (a === 'elements') menu(t, [['stat', 'chart', 'بطاقة إحصائية'], ['partner', 'hands', 'بطاقة شراكة'], ['band', 'star', 'شريط مميز'], ['shape', 'shape', 'شكل'], ['logoel', 'logo', 'شعار حر']], (k) => (k === 'logoel' ? openLogoLib(true) : addKind(k)));
      else if (a === 'undo') undo(); else if (a === 'redo') redo();
      else if (a === 'zin') setZoom(view.zoom * 1.25); else if (a === 'zout') setZoom(view.zoom / 1.25); else if (a === 'zfit') { view.zoom = 1; fit(); }
      else if (a === 'tidy') tidy(); else if (a === 'layers') toggleLayers(); else if (a === 'export') openExport(); else if (a === 'more') moreMenu(t);
      else if (a === 'pen') openHeader(); else if (a === 'chip') openDates();
    });
  }
  function moreMenu(anchor) {
    const items = [];
    const small = window.innerWidth <= 719;
    if (small) items.push(['text', 'text', 'إضافة نص'], ['image', 'image', 'إضافة صورة'], ['logo', 'logo', 'إضافة شعار'], ['elements', 'shape', 'عناصر أخرى'], ['tidy', 'tidy', 'ترتيب تلقائي'], ['zin', 'zoom', 'تكبير العرض'], ['zfit', 'fit', 'ملاءمة العرض']);
    items.push(['dup', 'dup', 'تكرار المحدد'], ['del', 'trash', 'حذف المحدد'], ['lock', 'lock', 'قفل/فتح المحدد'], ['align', 'aHC', 'محاذاة وتوزيع'], ['gridg', 'grid', 'الشبكة والأدلة'], ['reports', 'folder', 'التقارير الشهرية'], ['jsonout', 'json', 'تصدير المشروع JSON'], ['jsonin', 'upload', 'استيراد مشروع JSON'], ['restore', 'reset', 'استعادة القالب الأصلي']);
    menu(anchor, items, (k) => {
      if (k === 'text' || k === 'image') addKind(k); else if (k === 'logo') openLogoLib(true); else if (k === 'elements') menu(anchor, [['stat', 'chart', 'بطاقة إحصائية'], ['partner', 'hands', 'بطاقة شراكة'], ['band', 'star', 'شريط مميز'], ['shape', 'shape', 'شكل']], addKind);
      else if (k === 'tidy') tidy(); else if (k === 'zin') setZoom(view.zoom * 1.25); else if (k === 'zfit') { view.zoom = 1; fit(); }
      else if (k === 'dup') dup(); else if (k === 'del') del(); else if (k === 'lock') { if (sel.length) change(() => selEls().forEach((e) => { e.locked = !e.locked; })); }
      else if (k === 'align') alignDlg(); else if (k === 'gridg') gridDlg(); else if (k === 'reports') openReports();
      else if (k === 'jsonout') exportJSON(); else if (k === 'jsonin') importJSONPick();
      else if (k === 'restore') confirmDlg('استعادة القالب الأصلي؟', 'يعود التصميم إلى القالب الأصلي (التوزيع والألوان والمسافات)، ويبقى محتوى الأخبار والتاريخ كما هو. يمكنك التراجع بعدها.', 'استعادة', () => change(() => { doc = C.restoreDesign(doc); sel = []; }, '', { full: true }));
    });
  }
  /* قائمة منبثقة بسيطة بأسلوب المنصة */
  function menu(anchor, items, cb) {
    closeMenu();
    const m = document.createElement('div'); m.className = 'mo-menu'; m.setAttribute('role', 'menu'); m.id = 'moMenu';
    m.innerHTML = items.map(([k, ic, t]) => '<button type="button" role="menuitem" data-m="' + k + '">' + I(ic) + '<span>' + esc(t) + '</span></button>').join('');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, bottom: anchor.y, top: anchor.y };
    const mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)) + 'px';
    m.style.top = (r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6) + 'px';
    m.addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (!b) return; closeMenu(); cb(b.dataset.m); });
    setTimeout(() => { document.addEventListener('pointerdown', outside, true); }, 0);
    const f = m.querySelector('button'); if (f) f.focus();
    m.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { closeMenu(); anchor.focus && anchor.focus(); } });
  }
  function outside(ev) { const m = $('#moMenu'); if (m && !m.contains(ev.target)) closeMenu(); }
  function closeMenu() { const m = $('#moMenu'); if (m) m.remove(); document.removeEventListener('pointerdown', outside, true); }
  function ctxMenu(x, y) { menu({ x, y, getBoundingClientRect: () => ({ left: x, right: x + 100, top: y, bottom: y }) }, [['dup', 'dup', 'تكرار'], ['del', 'trash', 'حذف'], ['fwd', 'up', 'تقديم'], ['back', 'down', 'تأخير']], (k) => { if (k === 'dup') dup(); else if (k === 'del') del(); else if (k === 'fwd') change(() => C.zorder(doc, sel, 1)); else change(() => C.zorder(doc, sel, -1)); }); }

  /* ---------- النوافذ ---------- */
  let lastFocus = null;
  function dialog(id, title, icon, body, opt) {
    opt = opt || {};
    closeDlg(id);
    lastFocus = document.activeElement;
    const d = document.createElement('div'); d.className = 'mo-dlgwrap' + (opt.full ? ' full' : ''); d.id = id;
    d.innerHTML = '<div class="mo-dlg" role="dialog" aria-modal="true" aria-labelledby="' + id + 'T"><div class="mo-dhead"><h3 class="zad-hframe mo-h" id="' + id + 'T">' + I(icon) + '<span>' + esc(title) + '</span></h3><button type="button" class="mo-ib" data-close aria-label="إغلاق">' + I('close') + '</button></div><div class="mo-dbody">' + body + '</div>' + (opt.foot ? '<div class="mo-dfoot">' + opt.foot + '</div>' : '') + '</div>';
    document.body.appendChild(d); document.body.classList.add('mo-modal');
    d.addEventListener('click', (ev) => { if (ev.target === d || ev.target.closest('[data-close]')) closeDlg(id); });
    d.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); closeDlg(id); }
      if (ev.key === 'Tab') { const f = $$('button,input,select,textarea,a[href]', d).filter((q) => !q.disabled && q.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (ev.shiftKey && document.activeElement === a) { z.focus(); ev.preventDefault(); } else if (!ev.shiftKey && document.activeElement === z) { a.focus(); ev.preventDefault(); } }
    });
    setTimeout(() => { const f = d.querySelector('[data-autofocus]') || d.querySelector('.mo-dbody button,.mo-dbody input'); if (f) f.focus(); }, 20);
    return d;
  }
  function closeDlg(id) { const d = document.getElementById(id); if (d) { d.remove(); if (!$('.mo-dlgwrap')) document.body.classList.remove('mo-modal'); if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus(); } }
  function confirmDlg(q, hint, yes, cb) {
    const d = dialog('moCfm', q, 'note', '<p class="mo-hint">' + esc(hint) + '</p>', { foot: '<button type="button" class="mo-btn" data-close>' + I('close') + '<span>إلغاء</span></button><button type="button" class="mo-btn pri" data-yes data-autofocus>' + I('check') + '<span>' + esc(yes) + '</span></button>' });
    d.querySelector('[data-yes]').onclick = () => { closeDlg('moCfm'); cb(); };
  }
  let toastT = 0;
  function toast(t) { const el = $('#moToast'); if (!el) return; el.textContent = t || ''; el.hidden = !t; clearTimeout(toastT); if (t) toastT = setTimeout(() => { el.hidden = true; }, 3200); }

  /* لون مخصص: منتقي ألوان + كود HEX، ويتذكر آخر الألوان */
  function customColor(b) {
    const flat = /\.paint$/.test(b); const cur = flat ? getB(b) : (getB(b) || {}).k; const v0 = typeof cur === 'string' && cur[0] === '#' ? cur : '#951A41';
    const d = dialog('moCustom', 'لون مخصص', 'palette', '<div class="mo-custom-b"><input type="color" id="moCcol" value="' + v0.toLowerCase() + '" aria-label="منتقي الألوان"><label class="mo-field mo-tf"><span class="mo-lab">' + I('hash') + '<span>كود اللون HEX</span></span><input type="text" id="moChex" dir="ltr" lang="en" value="' + v0 + '" maxlength="7" data-autofocus></label></div>' +
      (recent().length ? '<div class="mo-field"><span class="mo-lab">' + I('palette') + '<span>الألوان الأخيرة</span></span><div class="cdots sm">' + recent().map((h) => '<button type="button" class="cdot sm" data-rc="' + h + '" title="' + h + '" aria-label="' + h + '"><i style="background:' + h + '"></i><span dir="ltr">' + h + '</span></button>').join('') + '</div></div>' : '') + '<p class="mo-hint" id="moCerr" hidden>أدخل كودًا صحيحًا مثل #1F2120</p>',
    { foot: '<button type="button" class="mo-btn" data-close>' + I('close') + '<span>إلغاء</span></button><button type="button" class="mo-btn pri" data-apply>' + I('check') + '<span>تطبيق</span></button>' });
    const col = $('#moCcol', d), hex = $('#moChex', d);
    col.oninput = () => { hex.value = col.value.toUpperCase(); };
    hex.oninput = () => { const h = C.validHex(hex.value); $('#moCerr', d).hidden = !!h; if (h) col.value = h.toLowerCase(); };
    d.addEventListener('click', (ev) => { const r = ev.target.closest('[data-rc]'); if (r) { hex.value = r.dataset.rc; col.value = r.dataset.rc.toLowerCase(); } });
    d.querySelector('[data-apply]').onclick = () => {
      const h = C.validHex(hex.value); if (!h) { $('#moCerr', d).hidden = false; return; }
      const list = [h].concat(recent().filter((x) => x !== h)).slice(0, 6); try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch (e) {}
      closeDlg('moCustom'); colorSet(b, h); refreshPanel();
    };
  }

  /* ---------- نافذة التاريخ (الأولوية الأولى) ---------- */
  let dState = null;
  function openDates() {
    hist.push(doc); lastKey = 'dates'; lastT = Date.now();
    dState = { tab: doc.dates.primary === 'g' ? 'g' : 'h', end: 1 };
    dialog('moDates', 'تعديل التاريخ', 'calendar', '<div id="moDatesB"></div>', { full: window.innerWidth <= 719, foot: '<button type="button" class="mo-btn" data-dnow>' + I('month') + '<span>الشهر الحالي</span></button><button type="button" class="mo-btn pri" data-close data-autofocus>' + I('check') + '<span>تم</span></button>' });
    const d = $('#moDates');
    paintDates();
    d.addEventListener('click', (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      const D = doc.dates;
      const upd = (fn) => { fn(D); doc.dates = C.syncDates(doc.dates); doc.updated = Date.now(); draw(); scheduleSave(); paintDates(); paintChip(); refreshPanel(); };
      if (t.dataset.dtab) { dState.tab = t.dataset.dtab; upd((x) => { x.primary = dState.tab; }); }
      else if (t.dataset.dmode) upd((x) => { x.mode = t.dataset.dmode; dState.end = 1; });
      else if (t.dataset.dend) { dState.end = +t.dataset.dend; paintDates(); }
      else if (t.dataset.dm) upd((x) => { const k = (dState.tab === 'g' ? 'g' : 'h') + (dState.end === 2 && x.mode === 'range' ? 2 : 1); x[k] = { m: +t.dataset.dm, y: x[k].y }; });
      else if (t.dataset.dy) upd((x) => { const k = (dState.tab === 'g' ? 'g' : 'h') + (dState.end === 2 && x.mode === 'range' ? 2 : 1); x[k] = { m: x[k].m, y: x[k].y + (+t.dataset.dy) }; });
      else if (t.dataset.dshow) upd((x) => { x.show = t.dataset.dshow; });
      else if (t.dataset.dsep) upd((x) => { x.sep = t.dataset.dsep; });
      else if (t.dataset.dmanual != null) upd((x) => { x.manual = !x.manual; if (x.manual && !x.hText) { const l = C.dateLines(Object.assign({}, x, { manual: false, show: 'both', sep: 'nl' })); x.hText = l[0]; x.gText = l[1]; } });
      else if (t.hasAttribute('data-dnow')) upd((x) => { const c = C.currentDates(); Object.assign(x, { mode: 'single', h1: c.h1, h2: c.h2, g1: c.g1, g2: c.g2, manual: false }); });
    });
    d.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.dtext) { doc.dates[t.dataset.dtext] = t.value; draw(); scheduleSave(); paintChip(); const p = $('#moDprev', d); if (p) p.textContent = C.dateLines(doc.dates).join(' / '); } });
  }
  function paintDates() {
    const box = $('#moDatesB'); if (!box) return;
    const D = doc.dates, g = dState.tab === 'g', names = g ? C.GMONTHS : C.HMONTHS;
    const k = (g ? 'g' : 'h') + (D.mode === 'range' && dState.end === 2 ? 2 : 1); const cur = D[k];
    box.innerHTML =
      '<div class="mo-seg mo-dtabs" role="tablist" aria-label="نوع التقويم"><button type="button" role="tab" data-dtab="h" aria-selected="' + !g + '">' + I('month') + '<span>هجري</span></button><button type="button" role="tab" data-dtab="g" aria-selected="' + g + '">' + I('calendar') + '<span>ميلادي</span></button></div>' +
      '<div class="mo-seg" role="radiogroup" aria-label="المدة"><button type="button" role="radio" data-dmode="single" aria-checked="' + (D.mode !== 'range') + '">' + I('calendar') + '<span>شهر واحد</span></button><button type="button" role="radio" data-dmode="range" aria-checked="' + (D.mode === 'range') + '">' + I('w') + '<span>من – إلى</span></button></div>' +
      (D.mode === 'range' ? '<div class="mo-seg" role="radiogroup" aria-label="الطرف"><button type="button" role="radio" data-dend="1" aria-checked="' + (dState.end === 1) + '"><span>من: ' + esc(names[D[(g ? 'g' : 'h') + 1].m - 1] + ' ' + D[(g ? 'g' : 'h') + 1].y) + '</span></button><button type="button" role="radio" data-dend="2" aria-checked="' + (dState.end === 2) + '"><span>إلى: ' + esc(names[D[(g ? 'g' : 'h') + 2].m - 1] + ' ' + D[(g ? 'g' : 'h') + 2].y) + '</span></button></div>' : '') +
      '<div class="mo-months" role="radiogroup" aria-label="الشهر">' + names.map((n, i) => '<button type="button" role="radio" data-dm="' + (i + 1) + '" aria-checked="' + (cur.m === i + 1) + '">' + esc(n) + '</button>').join('') + '</div>' +
      '<div class="mo-field mo-stepf"><span class="mo-lab">' + I('calendar') + '<span>السنة</span></span><div class="mo-step"><button type="button" data-dy="-1" aria-label="السنة السابقة">' + I('minus') + '</button><input type="text" readonly dir="ltr" lang="en" value="' + cur.y + '" aria-label="السنة"><button type="button" data-dy="1" aria-label="السنة التالية">' + I('plus') + '</button></div></div>' +
      '<div class="mo-dprev"><span class="mo-lab">' + I('eye') + '<span>المعاينة (التحويل بتقويم أم القرى)</span></span><b id="moDprev">' + esc(C.dateLines(D).join(' / ')) + '</b></div>' +
      '<button type="button" class="mo-linkbtn" data-dmanual aria-pressed="' + !!D.manual + '">' + I('pen') + '<span>' + (D.manual ? 'إلغاء التعديل اليدوي' : 'تعديل يدوي') + '</span></button>' +
      (D.manual ? '<label class="mo-field mo-tf"><span class="mo-lab">' + I('month') + '<span>السطر الهجري</span></span><input type="text" data-dtext="hText" value="' + esc(D.hText) + '"></label><label class="mo-field mo-tf"><span class="mo-lab">' + I('calendar') + '<span>السطر الميلادي</span></span><input type="text" data-dtext="gText" value="' + esc(D.gText) + '"></label>' : '') +
      '<div class="mo-field"><span class="mo-lab">' + I('eye') + '<span>العرض</span></span><div class="mo-seg" role="radiogroup" aria-label="العرض">' + [['both', 'الاثنان'], ['h', 'هجري فقط'], ['g', 'ميلادي فقط']].map(([v, t]) => '<button type="button" role="radio" data-dshow="' + v + '" aria-checked="' + (D.show === v) + '"><span>' + t + '</span></button>').join('') + '</div></div>' +
      (D.show === 'both' ? '<div class="mo-field"><span class="mo-lab">' + I('guides') + '<span>الفاصل</span></span><div class="mo-seg" role="radiogroup" aria-label="الفاصل">' + [['dot', '·'], ['bar', '|'], ['nl', 'سطران']].map(([v, t]) => '<button type="button" role="radio" data-dsep="' + v + '" aria-checked="' + (D.sep === v) + '"><span>' + t + '</span></button>').join('') + '</div></div>' : '');
  }
  function paintChip() { const c = $('#moChipT'); if (c && doc) c.textContent = C.dateLines(Object.assign({}, doc.dates, { sep: doc.dates.sep === 'nl' ? 'dot' : doc.dates.sep })).join(' '); }

  /* ---------- نافذة الهيدر (قلم العنوان) ---------- */
  function openHeader() {
    const hd = doc.design.elements.find((e) => e.kind === 'header'); if (!hd) return;
    sel = [hd.id]; tab = 'text'; refreshPanel(true); paintOverlay(); paintLayers();
    hist.push(doc); lastKey = 'hdr'; lastT = Date.now();
    const d = dialog('moHdr', 'تعديل هيدر التصميم', 'pen', '<div id="moHdrB"></div>', { foot: '<button type="button" class="mo-btn pri" data-close data-autofocus>' + I('check') + '<span>تم</span></button>' });
    const paint = () => {
      const b = $('#moHdrB'); if (!b) return;
      b.innerHTML = field('عنوان التقرير', 'title', 'c:title') +
        '<button type="button" class="mo-btn" data-act="dates">' + I('calendar') + '<span>التاريخ: ' + esc(C.dateLines(doc.dates).join(' / ')) + '</span></button>' +
        stepper('حجم العنوان', 'text', 's:text.title.size', 10, 300, 1) + stepper('حجم التاريخ', 'calendar', 's:text.date.size', 8, 200, 1) +
        colorPicker('لون الهيدر', 'palette', 's:bg', { op: false }) + colorPicker('لون الشعار', 'logo', 's:logo.paint', { keys: ['orig', 'grad', 'burg', 'gray', 'white'], flat: true }) +
        stepper('حجم الشعار', 'zoom', 's:logo.size', 20, 250, 5, '%') + toggle('رسم التقويم بجانب التاريخ', 'calendar', 's:cal') + stepper('ارتفاع الهيدر', 'h', 'e:h', 60, 1200, 2);
    };
    paint();
    /* نفس منطق لوحة الخصائص (المحدد هو الهيدر) */
    d.addEventListener('click', (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.d) { const s = t.closest('.mo-step'); const c = clampN((+getB(s.dataset.step) || 0) + (+t.dataset.d) * (+s.dataset.s || 1), s); if (c != null) { setB(s.dataset.step, c, s.dataset.step); if (s.dataset.step === 'e:h') { C.reflow(doc, false); draw(); } paint(); } }
      else if (t.dataset.col) { colorSet(t.dataset.col, t.dataset.k); paint(); }
      else if (t.dataset.custom) customColor(t.dataset.custom);
      else if (t.dataset.rot45) { setB(t.dataset.rot45, ((+getB(t.dataset.rot45) || 0) + 45) % 360); paint(); }
      else if (t.dataset.act === 'dates') openDates();
    });
    d.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.b) setB(t.dataset.b, t.value, t.dataset.b); if (t.dataset.range) setB(t.dataset.range, +t.value, t.dataset.range); });
    d.addEventListener('change', (ev) => { const t = ev.target; if (t.dataset.tgl) { setB(t.dataset.tgl, t.checked); paint(); } if (t.closest('.mo-step') && t.tagName === 'INPUT') { const s = t.closest('.mo-step'); const c = clampN(t.value, s); if (c != null) { setB(s.dataset.step, c); if (s.dataset.step === 'e:h') { C.reflow(doc, false); draw(); } } paint(); } });
  }

  /* ---------- مكتبة الشعارات (نفس مصدر مكتبة الشعارات في المنصة) ---------- */
  async function openLogoLib(asElement) {
    const target = !asElement && sel.length === 1 ? elOf(sel[0]) : (asElement === true ? null : (sel.length === 1 ? elOf(sel[0]) : null));
    const into = target && target.kind !== 'footer' ? target : null;
    const d = dialog('moLogos', 'مكتبة الشعارات', 'logo', '<p class="mo-hint">' + (into ? 'اضغط على شعار لإضافته إلى «' + esc(into.name) + '».' : 'اضغط على شعار لإضافته إلى التصميم.') + '</p><div class="mo-logos" id="moLogoGrid"><button type="button" class="mo-logo" data-lg="asset:official"><img alt="" src="assets/logo/logo-official-tight.svg"><span>شعار جمعية الزاد (الرسمي)</span></button><button type="button" class="mo-logo dark" data-lg="asset:white"><img alt="" src="assets/logo/logo-white-tight.svg"><span>شعار جمعية الزاد (أبيض)</span></button></div><p class="mo-hint" id="moLogoMsg">جارٍ تحميل مكتبة الشعارات…</p>');
    try {
      const r = await fetch('/api/logos', { credentials: 'same-origin', headers: { 'x-requested-with': 'zad' } });
      const j = r.ok ? await r.json() : { logos: [] };
      const rows = (j.logos || []).filter((a) => a && !a.archivedAt);
      $('#moLogoGrid', d).insertAdjacentHTML('beforeend', rows.map((a) => '<button type="button" class="mo-logo" data-lg="lib:' + esc(a.id) + ':' + esc(a.versionId || '') + '"><img alt="" loading="lazy" src="/api/logos/' + encodeURIComponent(a.id) + '/file' + (a.versionId ? '?v=' + encodeURIComponent(a.versionId) : '') + '"><span>' + esc(a.title) + '</span></button>').join(''));
      $('#moLogoMsg', d).textContent = rows.length ? '' : 'لا توجد شعارات إضافية في المكتبة لهذا الحساب.';
    } catch (e) { const m = $('#moLogoMsg', d); if (m) m.textContent = 'تعذّر تحميل مكتبة الشعارات. الشعار الرسمي متاح.'; }
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-lg]'); if (!b) return;
      const src = b.dataset.lg; need(src); closeDlg('moLogos');
      change(() => {
        if (into) { doc.content[into.id].logo = { src }; if (into.kind === 'news' || into.kind === 'band') into.style.logo.replace = true; if (into.style.logo.paint === undefined) into.style.logo.paint = 'white'; if (src === 'asset:official' && into.kind !== 'header') into.style.logo.paint = 'orig'; }
        else { const e = C.addCard(doc, 'logo', { y: centerY() }); doc.content[e.id].logo = { src }; e.style.logo.paint = src === 'asset:official' ? 'orig' : 'burg'; e.h = Math.round(e.w * 0.63); sel = [e.id]; tab = 'image'; }
      }, '', { full: true });
    });
  }

  /* ---------- التصدير ---------- */
  let ex = { fmt: 'png', q: '2', scope: 'all' };
  function openExport() {
    if (!sel.length && ex.scope === 'one') ex.scope = 'all';
    const d = dialog('moExport', 'تصدير التصميم', 'export', '<div id="moExB"></div>', { foot: '<button type="button" class="mo-btn" data-close>' + I('close') + '<span>إلغاء</span></button><button type="button" class="mo-btn pri" data-go data-autofocus>' + I('export') + '<span>تصدير</span></button>' });
    const paint = () => {
      const b = $('#moExB'); if (!b) return;
      const sg = (k, opts) => '<div class="mo-seg" role="radiogroup">' + opts.map(([v, t, ic]) => '<button type="button" role="radio" data-ex="' + k + '" data-v="' + v + '" aria-checked="' + (ex[k] === v) + '"' + (k === 'scope' && v === 'one' && !sel.length ? ' disabled' : '') + '>' + (ic ? I(ic) : '') + '<span>' + t + '</span></button>').join('') + '</div>';
      b.innerHTML = '<div class="mo-field"><span class="mo-lab">' + I('size') + '<span>المقاس</span></span><select data-exsize>' + Object.entries(C.SIZES).map(([k, s]) => '<option value="' + k + '"' + (doc.page.size === k ? ' selected' : '') + '>' + esc(s.ar) + '</option>').join('') + '</select></div>' +
        '<p class="mo-hint">' + I('note') + '<span>المقاس الحالي ' + doc.page.w + '×' + doc.page.h + (doc.page.autoH ? ' (ارتفاع تلقائي)' : '') + '. تغيير المقاس يعيد توزيع البطاقات.</span></p>' +
        '<div class="mo-field"><span class="mo-lab">' + I('page') + '<span>الصيغة</span></span>' + sg('fmt', [['png', 'PNG'], ['jpg', 'JPG'], ['pdf', 'PDF'], ['json', 'JSON']]) + '</div>' +
        (ex.fmt !== 'json' ? '<div class="mo-field"><span class="mo-lab">' + I('zoom') + '<span>الجودة</span></span>' + sg('q', [['1', 'الأصلية 1x'], ['2', 'مضاعفة 2x'], ['3', '3x'], ['dpi', '300 DPI']]) + '</div>' +
          '<div class="mo-field"><span class="mo-lab">' + I('layers') + '<span>النطاق</span></span>' + sg('scope', [['all', 'التقرير كاملًا', 'page'], ['one', 'البطاقة المحددة فقط', 'image']]) + '</div>' : '') +
        '<p class="mo-hint" id="moExMsg" aria-live="polite"></p>';
    };
    paint();
    d.addEventListener('click', async (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.ex) { ex[t.dataset.ex] = t.dataset.v; paint(); return; }
      if (t.hasAttribute('data-go')) { t.disabled = true; const m = $('#moExMsg'); if (m) m.textContent = 'جارٍ التصدير…'; try { await doExport(); if (m) m.textContent = 'تم التصدير.'; setTimeout(() => closeDlg('moExport'), 700); } catch (e) { if (m) m.textContent = 'تعذّر التصدير: ' + (e && e.message || ''); t.disabled = false; } }
    });
    d.addEventListener('change', (ev) => { const t = ev.target; if (t.dataset.exsize != null) { const k = t.value; change(() => C.setSize(doc, k, C.SIZES[k].w, C.SIZES[k].h), '', { full: true }); fit(); paint(); } });
  }
  function scaleOf() { if (ex.q === 'dpi') return doc.page.size === 'a4' ? 2 : 300 / 96; return +ex.q || 1; }
  /* رسم بدقة التصدير بلا مقابض أو أدلة؛ للبطاقة الواحدة يُقص مستطيلها (مع البروز) */
  async function renderExport(scale, onlyIds) {
    await fontsReady();
    await Promise.all([...pending].map(() => new Promise((r) => setTimeout(r, 300))));
    const P = doc.page; let box = { x: 0, y: 0, w: P.w, h: P.h };
    if (onlyIds) { const bs = onlyIds.map((id) => RD.bounds(elOf(id))); const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)); box = { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 }; }
    let s = scale; const lim = IS_IOS ? 16e6 : 120e6; let capped = false;
    while (box.w * s * box.h * s > lim) { s *= 0.9; capped = true; }
    const c = document.createElement('canvas'); c.width = Math.round(box.w * s); c.height = Math.round(box.h * s);
    const x = c.getContext('2d'); x.setTransform(s, 0, 0, s, -box.x * s, -box.y * s);
    RD.render(x, doc, A, { scale: s, only: onlyIds || null });
    return { canvas: c, capped, scale: s };
  }
  const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  /* 300 DPI: إضافة pHYs لملف PNG وكثافة JFIF لملف JPG */
  async function withDpi(blob, type, dpi) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (type === 'png') {
      const ppm = Math.round(dpi / 0.0254); const ch = new Uint8Array(21); const dv = new DataView(ch.buffer);
      dv.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, crc(ch.subarray(4, 17)));
      const out = new Uint8Array(b.length + 21); out.set(b.subarray(0, 33)); out.set(ch, 33); out.set(b.subarray(33), 54); return new Blob([out], { type: 'image/png' });
    }
    if (b[2] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A) { b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 255; b[16] = dpi >> 8; b[17] = dpi & 255; }
    return new Blob([b], { type: 'image/jpeg' });
  }
  function fileName(ext, part) { const m = C.monthKey(doc.dates); return 'الزاد-في-شهر-' + m + (part ? '-' + part.replace(/[\\/:*?"<>|]/g, '').slice(0, 30) : '') + '.' + ext; }
  function download(blob, name) {
    const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  const loadPDF = () => (window.jspdf ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل مكتبة PDF')); document.head.appendChild(s); }));
  async function doExport() {
    if (ex.fmt === 'json') return exportJSON();
    const only = ex.scope === 'one' && sel.length ? sel.slice() : null;
    const part = only ? elOf(only[0]).name : '';
    const r = await renderExport(scaleOf(), only);
    if (r.capped) toast('خُفضت الدقة إلى الحد الأقصى الذي يسمح به هذا الجهاز.');
    if (ex.fmt === 'png') { let b = await new Promise((ok) => r.canvas.toBlob(ok, 'image/png')); if (ex.q === 'dpi') b = await withDpi(b, 'png', 300); download(b, fileName('png', part)); }
    else if (ex.fmt === 'jpg') { const c = document.createElement('canvas'); c.width = r.canvas.width; c.height = r.canvas.height; const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(r.canvas, 0, 0); let b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); if (ex.q === 'dpi') b = await withDpi(b, 'jpg', 300); download(b, fileName('jpg', part)); }
    else if (ex.fmt === 'pdf') {
      await loadPDF();
      const W = r.canvas.width / r.scale, H = r.canvas.height / r.scale; const a4 = doc.page.size === 'a4' && !only;
      const pw = a4 ? 595.28 : W * 0.75, ph = a4 ? 841.89 : H * 0.75;
      const pdf = new window.jspdf.jsPDF({ orientation: pw > ph ? 'landscape' : 'portrait', unit: 'pt', format: [pw, ph], compress: true });
      const c = document.createElement('canvas'); c.width = r.canvas.width; c.height = r.canvas.height; const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(r.canvas, 0, 0);
      pdf.addImage(c.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, pw, ph);
      download(pdf.output('blob'), fileName('pdf', part));
    }
  }
  async function blobsAsData() {
    const keys = new Set(); Object.values(doc.content).forEach((c) => { if (!c) return; if (c.img) keys.add(c.img); if (c.cut) keys.add(c.cut); });
    const out = {};
    for (const k of keys) { const b = await DB.getBlob(k); if (b) out[k] = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }
    return out;
  }
  async function exportJSON() { const j = C.exportJSON(doc, await blobsAsData()); download(new Blob([j], { type: 'application/json' }), fileName('json')); }
  function importJSONPick() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
    i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; const r = C.importJSON(await f.text()); if (!r) { toast('الملف ليس مشروع «الزاد في شهر» صالحًا.'); return; } await loadImported(r); toast('تم استيراد المشروع.'); };
    i.click();
  }
  async function loadImported(r) {
    for (const [k, v] of Object.entries(r.assets || {})) { try { const b = await (await fetch(v)).blob(); await DB.putBlob(k, b); A.delete(k); } catch (e) {} }
    hist.push(doc); doc = r.doc; sel = []; tab = null; afterLoad(); await save();
  }

  /* ---------- التقارير الشهرية ---------- */
  async function openReports() {
    const rows = (await DB.all().catch(() => [])).sort((a, b) => b.updated - a.updated);
    const d = dialog('moReports', 'التقارير الشهرية', 'folder', '<div class="mo-row"><button type="button" class="mo-btn pri" data-rnew>' + I('plus') + '<span>تقرير جديد لهذا الشهر</span></button><button type="button" class="mo-btn" data-rdup>' + I('dup') + '<span>تكرار تقرير الشهر السابق</span></button></div>' +
      '<ul class="mo-rlist">' + rows.map((r) => '<li><button type="button" class="mo-rbtn' + (r.id === doc.id ? ' on' : '') + '" data-ropen="' + esc(r.id) + '">' + I('page') + '<span>' + esc(C.dateLines(Object.assign({}, r.doc.dates, { sep: 'dot', show: 'both' })).join(' ')) + '</span><small dir="ltr">' + new Date(r.updated).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) + '</small></button></li>').join('') + '</ul>');
    d.addEventListener('click', async (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-rnew')) { await save(); const n = C.defaultDoc({}); doc = n; hist.clear(); sel = []; afterLoad(); await save(); closeDlg('moReports'); toast('بدأ تقرير جديد لهذا الشهر.'); }
      else if (t.hasAttribute('data-rdup')) { await save(); const last = rows[0] ? rows[0].doc : doc; doc = C.nextMonthDoc(last); hist.clear(); sel = []; afterLoad(); await save(); closeDlg('moReports'); toast('نُسخ تقرير الشهر السابق للشهر التالي.'); }
      else if (t.dataset.ropen) { await save(); const r = await DB.get(t.dataset.ropen); if (r) { doc = r.doc; hist.clear(); sel = []; afterLoad(); localStorage.setItem(CUR, doc.id); } closeDlg('moReports'); }
    });
  }
  function alignDlg() {
    const d = dialog('moAlign', 'محاذاة وتوزيع', 'aHC', '<p class="mo-hint">' + (sel.length > 1 ? 'تُحاذى العناصر المحددة فيما بينها.' : 'عنصر واحد يُحاذى مع هوامش الصفحة.') + '</p><div class="mo-grid6">' + [['right', 'يمين', 'aR'], ['hcenter', 'وسط أفقي', 'aHC'], ['left', 'يسار', 'aL'], ['top', 'أعلى', 'aT'], ['vcenter', 'وسط رأسي', 'aVC'], ['bottom', 'أسفل', 'aB'], ['hdist', 'توزيع أفقي', 'dH'], ['vdist', 'توزيع رأسي', 'dV']].map(([v, t, ic]) => '<button type="button" class="mo-btn sm" data-al="' + v + '"' + (!sel.length || (v.endsWith('dist') && sel.length < 3) ? ' disabled' : '') + '>' + I(ic) + '<span>' + t + '</span></button>').join('') + '</div>');
    d.addEventListener('click', (ev) => { const b = ev.target.closest('[data-al]'); if (b) change(() => C.align(doc, sel, b.dataset.al)); });
  }
  function gridDlg() {
    const d = dialog('moGrid', 'الشبكة والأدلة', 'grid', '<div id="moGridB"></div>');
    const paint = () => { const s = sel; sel = []; $('#moGridB').innerHTML = pagePane('pgrid'); sel = s; };
    paint();
    d.addEventListener('change', (ev) => { const t = ev.target; if (t.dataset.tgl) { const s = sel; sel = []; setB(t.dataset.tgl, t.checked); sel = s; paintOverlay(); } });
    d.addEventListener('click', (ev) => { const t = ev.target.closest('button'); if (!t) return; const s = sel; if (t.dataset.seg) { sel = []; setB(t.dataset.seg, t.dataset.v); sel = s; paint(); } else if (t.dataset.d) { const st = t.closest('.mo-step'); sel = []; const c = clampN((+getB(st.dataset.step) || 0) + (+t.dataset.d), st); if (c != null) setB(st.dataset.step, c); sel = s; paint(); paintOverlay(); } else if (t.dataset.act === 'tidy') tidy(); });
  }

  /* ---------- اللوحة السفلية (الجوال والآيباد العمودي) ---------- */
  const sheetMode = () => window.innerWidth <= 1024 && !(window.innerWidth >= 1025);
  const sheetH = () => (panel ? panel.getBoundingClientRect().height : 0);
  function setSheet(s) {
    sheet = s; if (panel) panel.dataset.sheet = s; root.dataset.sheet = s;
    if (s !== 'closed' && sheetMode()) {
      /* تثبيت اللوحة أعلى الشاشة ليبقى العنصر المحدد ظاهرًا فوق اللوحة السفلية */
      const st = $('.mo-stage', root), hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr-h')) || 64;
      if (st) { const top = st.getBoundingClientRect().top + window.scrollY - hdr - 4; if (window.scrollY < top - 2) window.scrollTo({ top, behavior: 'smooth' }); }
      setTimeout(scrollToSel, 320);
    }
  }
  function bindSheet() {
    let y0 = null, h0 = 0, moved = false;
    panel.addEventListener('pointerdown', (ev) => { if (!sheetMode() || !ev.target.closest('.mo-grab,.mo-phead')) return; if (ev.target.closest('button')) return; y0 = ev.clientY; h0 = sheetH(); moved = false; panel.setPointerCapture(ev.pointerId); panel.classList.add('dragging'); });
    panel.addEventListener('pointermove', (ev) => { if (y0 == null) return; const dy = ev.clientY - y0; if (Math.abs(dy) > 6) moved = true; panel.style.height = Math.max(64, Math.min(window.innerHeight * 0.92, h0 - dy)) + 'px'; });
    const end = (ev) => {
      if (y0 == null) return; const dy = ev.clientY - y0; y0 = null; panel.classList.remove('dragging'); panel.style.height = '';
      if (!moved) { setSheet(sheet === 'closed' ? 'half' : sheet === 'half' ? 'full' : 'half'); return; }
      const order = ['closed', 'half', 'full']; let i = order.indexOf(sheet); i = dy < -40 ? Math.min(2, i + 1) : dy > 40 ? Math.max(0, i - 1) : i; setSheet(order[i]);
    };
    panel.addEventListener('pointerup', end); panel.addEventListener('pointercancel', end);
  }
  function toggleLayers() { layersOpen = !layersOpen; root.dataset.layers = layersOpen ? 'open' : ''; if (layersOpen) paintLayers(); setTimeout(fit, 220); }

  /* ---------- الخطوط ---------- */
  let fontsP = null;
  function fontsReady() { if (fontsP) return fontsP; fontsP = Promise.all([300, 400, 500, 700, 900].map((w) => document.fonts ? document.fonts.load(w + ' 40px "Itf Huwiya Arabic"', 'الزاد في شهر 2026') : null)).catch(() => {}); return fontsP; }

  /* ---------- البناء ---------- */
  function build() {
    const view0 = document.getElementById('v-monthly'); if (!view0) return false;
    let h2 = view0.querySelector('h2');
    if (!h2) { h2 = document.createElement('h2'); h2.textContent = 'الزاد في شهر'; view0.prepend(h2); }
    h2.classList.add('mo-title');
    /* قلم تعديل هيدر التصميم: ملاصق لنهاية نص العنوان */
    if (!h2.querySelector('.mo-hpen')) h2.insertAdjacentHTML('beforeend', '<button type="button" class="mo-hpen" data-tb="pen" aria-label="تعديل هيدر التصميم" title="تعديل هيدر التصميم">' + I('pen') + '</button>');
    root = document.getElementById('moApp'); if (!root) { root = document.createElement('div'); root.id = 'moApp'; view0.appendChild(root); }
    root.className = 'mo-app';
    root.innerHTML = '<button type="button" class="mo-chip" data-tb="chip" aria-label="تعديل التاريخ">' + I('calendar') + '<span id="moChipT"></span>' + I('pen', 'mo-chipen') + '</button>' +
      '<div class="cewrap mo-wrap"><div class="cestage mo-stage">' + toolbarHTML() + '<div class="mo-vp" id="moVp"><div class="mo-page" id="moPage"><canvas class="mo-cv" id="moCv" aria-label="معاينة تقرير الزاد في شهر"></canvas><div class="mo-ov" id="moOv"></div></div></div></div>' +
      '<aside class="mo-layers" id="moLayers" aria-label="الطبقات">' + layersHTML() + '</aside>' +
      '<div class="cectl mo-panel" id="moPanel" data-sheet="closed" aria-label="الخصائص"></div></div><div class="mo-toast" id="moToast" role="status" hidden></div>';
    vp = $('#moVp'); pageEl = $('#moPage'); cv = $('#moCv'); ov = $('#moOv'); panel = $('#moPanel'); layersEl = $('#moLayers');
    pageEl.addEventListener('pointerdown', onDown); ov.addEventListener('pointerdown', onOvDown); pageEl.addEventListener('pointermove', onMove); pageEl.addEventListener('pointerup', onUp); pageEl.addEventListener('pointercancel', onUp);
    vp.addEventListener('wheel', (ev) => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); const r = vp.getBoundingClientRect(); setZoom(view.zoom * (ev.deltaY < 0 ? 1.1 : 0.9), ev.clientX - r.left, ev.clientY - r.top); } }, { passive: false });
    layersEl.addEventListener('click', (ev) => { if (!layersOpen && window.innerWidth > 1024 && !ev.target.closest('button')) toggleLayers(); });
    bindPanel(); bindLayers(layersEl); bindToolbar(); bindSheet();
    view0.addEventListener('click', (ev) => { const t = ev.target.closest('[data-tb="pen"]'); if (t && !root.contains(t)) openHeader(); });
    document.addEventListener('keydown', onKey);
    if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(vp); else window.addEventListener('resize', fit);
    window.addEventListener('resize', () => { if (!sheetMode()) { panel.dataset.sheet = ''; } else if (!panel.dataset.sheet) setSheet(sheet); });
    if (window.ZadStickyPreview) ZadStickyPreview.apply(view0);
    if (window.ZadTitleIcons && ZadTitleIcons.decorate) { try { ZadTitleIcons.decorate(root); } catch (e) {} }
    layersOpen = window.innerWidth >= 1367; root.dataset.layers = layersOpen ? 'open' : '';
    return true;
  }
  function onKey(ev) {
    if (location.hash !== '#monthly' || $('.mo-dlgwrap')) return;
    const t = ev.target; if (t && t.matches && t.matches('input,textarea,select,[contenteditable]')) return;
    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); }
    else if (mod && ev.key.toLowerCase() === 'y') { ev.preventDefault(); redo(); }
    else if (mod && ev.key.toLowerCase() === 'd') { ev.preventDefault(); dup(); }
    else if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel.length) { ev.preventDefault(); del(); }
    else if (ev.key === 'Escape' && sel.length) select([]);
    else if (sel.length && ev.key.startsWith('Arrow')) { ev.preventDefault(); const s = ev.shiftKey ? 10 : 1; const dx = ev.key === 'ArrowLeft' ? -s : ev.key === 'ArrowRight' ? s : 0, dy = ev.key === 'ArrowUp' ? -s : ev.key === 'ArrowDown' ? s : 0; change(() => C.moveEl(doc, sel, dx, dy), 'nudge', { panel: false }); syncValues(); }
  }
  async function init() {
    if (started) { fit(); return; }
    if (!build()) return; started = true;
    let d = null;
    try { const id = localStorage.getItem(CUR); if (id) { const r = await DB.get(id); if (r && C.validate(r.doc)) d = C.migrate(r.doc); } } catch (e) {}
    doc = d || C.defaultDoc({});
    needAll(); paintChip(); setSheet('closed'); if (!sheetMode()) panel.dataset.sheet = '';
    refreshPanel(true); paintLayers(); paintTools(); fit();
    fontsReady().then(() => draw());
    if (!d) save();
  }
  /* لا يُبنى المحرر إلا بعد أن يسمح الموجّه بفتح الصفحة (قسم الإعلام وقواعد المنصة المعتادة) */
  const allowed = () => { const v = document.getElementById('v-monthly'); return !!v && !v.hidden && (!window.ZadAuth || !ZadAuth.session || ZadAuth.can('#monthly')); };
  let waitT = 0;
  function maybe() {
    clearTimeout(waitT); let n = 0;
    const tick = () => { if (location.hash !== '#monthly') return; if (allowed() && window.ZadAuth && ZadAuth.session) { requestAnimationFrame(init); return; } if (++n < 50) waitT = setTimeout(tick, 120); };
    tick();
  }
  window.addEventListener('hashchange', maybe);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybe); else maybe();
  /* واجهة للاختبار والتشخيص */
  window.ZadMonthly = { init, get doc() { return doc; }, get sel() { return sel.slice(); }, select: (ids) => select(ids), addNews, tidy, undo, redo, renderExport, setZoom, openDates, openHeader, openExport, openLogoLib, setSheet, save, load: async (id) => { const r = await DB.get(id); if (r) { doc = r.doc; afterLoad(); } }, change, exportJSONText: async () => C.exportJSON(doc, await blobsAsData()), importText: async (t) => { const r = C.importJSON(t); if (!r) return false; await loadImported(r); return true; } };
})();
