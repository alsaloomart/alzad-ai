/* محرر قالب إعلان وظيفي داخل إدارة ثمين. */
(function () {
  'use strict';
  const C = window.ZadThameenJobCore, R = window.ZadThameenJobRender;
  if (!C || !R) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = (d) => '<svg class="zti" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    content: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
    conditions: '<path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/>',
    benefits: '<path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 17l.9-5.1L4.8 8.3l5-.7z"/>',
    type: '<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M8.5 19h7"/>',
    colors: '<path d="M12 3.2a8.8 8.8 0 1 0 0 17.6h1.1a2 2 0 0 0 1.5-3.4 2 2 0 0 1 1.5-3.3H18a2.8 2.8 0 0 0 2.8-2.8A8.8 8.8 0 0 0 12 3.2z"/>',
    space: '<path d="M4 12h16M8 8v8M16 8v8"/>',
    box: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    mailqr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="14" width="6.5" height="6.5" rx="1.2"/><path d="M14 4h6v6"/>',
    vis: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    undo: '<path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.5 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.2"/>',
    more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
    drag: '<circle cx="9" cy="7" r="1"/><circle cx="15" cy="7" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="17" r="1"/><circle cx="15" cy="17" r="1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    save: '<path d="M5 20h14V8.5L15.5 5H5zM8 5v4.5h7M8 20v-6h8v6"/>',
    copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    export: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7M3 3v6h6"/>',
    png: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 15l2.5-3 2 2.2L16 10l4 5"/>',
    jpg: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.4"/><path d="M4 16l5-4 4 3 3-2 4 3"/>',
    pdf: '<path d="M7 3.5h7l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4.5"/>',
    format: '<path d="M4 7V5h16v2M12 5v14M8.5 19h7"/>',
    dup: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    trash: '<path d="M5 7h14M9 7V5h6v2M8 7l.8 12h6.4L16 7"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
    link: '<path d="M9 12h6M8 8H7a4 4 0 0 0 0 8h1M16 8h1a4 4 0 0 1 0 8h-1"/>',
    right: '<path d="M5 7h14M11 12h8M8 17h11"/>',
    center: '<path d="M5 7h14M8 12h8M6 17h12"/>',
    left: '<path d="M5 7h14M5 12h8M5 17h11"/>',
    top: '<path d="M5 5h14M8 10h8M8 15h8"/>',
    middle: '<path d="M8 7h8M5 12h14M8 17h8"/>',
    bottom: '<path d="M8 9h8M8 14h8M5 19h14"/>',
    rtl: '<path d="M19 7H8M19 12H5M19 17h-8M8 5l-3 2 3 2"/>',
    ltr: '<path d="M5 7h11M5 12h14M5 17h8M16 5l3 2-3 2"/>',
    square: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    circle: '<circle cx="12" cy="12" r="6"/>',
    diamond: '<path d="M12 4l8 8-8 8-8-8z"/>',
    one: '<circle cx="12" cy="8" r="3"/><path d="M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19"/>',
    all: '<circle cx="9" cy="8" r="2.4"/><circle cx="16" cy="9" r="2"/><path d="M4 19c.8-2.6 2.4-4 5-4s4.2 1.4 5 4M14 19c.5-1.8 1.6-2.8 3.4-2.8 1.5 0 2.6.8 3.2 2.2"/>',
    auto: '<path d="M4 12a8 8 0 0 1 13.5-5.8M20 12a8 8 0 0 1-13.5 5.8"/><path d="M17 3v4h4M7 21v-4H3"/>',
    manual: '<path d="M4 20l4.5-1.2L19 8.3 15.7 5 5.2 15.5z"/>',
    mail: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M4 8l8 6 8-6"/>',
    zoomOut: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4M8 11h6"/>',
    zoomIn: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4M11 8v6M8 11h6"/>',
    size: '<path d="M5 18V8M5 8l-2 2M5 8l2 2M19 6v10M19 16l-2-2M19 16l2-2M9 12h6"/>',
    weight: '<path d="M7 18V6h5.2a3.2 3.2 0 0 1 0 6.4H7M12.4 12.4H14a3.4 3.4 0 0 1 0 6.8H7"/>',
    job: '<rect x="4" y="7" width="16" height="12" rx="2"/><path d="M9 7V5.5h6V7"/>',
    section: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8M8 14h5"/>'
  };

  let state = C.defaultState();
  let tab = 'content';
  let zoom = 100;
  let fitZoom = 100;
  let userZoom = false;
  let started = false;
  let baseImg = null, qrImg = null, matrix = null;
  let drag = null;
  const hist = C.History(80);
  let root, cv, ctx;
  let typeTimer = 0;
  let typeOpen = false;
  let typeKey = '';
  let qrError = '';
  let emailError = '';
  let draftNote = '';
  let saveTimer = 0;
  let saveSeq = 0;
  let saveChain = Promise.resolve();
  let fontsReady = null;
  let panelScroll = 0;
  let canvasDirty = false;

  const userEmail = () => {
    const s = window.ZadAuth && ZadAuth.session;
    return (s && (s.email || s.name)) || '';
  };
  const snapshot = () => hist.push(state);
  const endType = () => {
    typeOpen = false;
    typeKey = '';
    clearTimeout(typeTimer);
  };
  const beginType = (key) => {
    if (!typeOpen || typeKey !== key) { snapshot(); typeOpen = true; typeKey = key; }
    clearTimeout(typeTimer);
    typeTimer = setTimeout(() => { typeOpen = false; typeKey = ''; }, 700);
  };

  function note(msg) {
    draftNote = msg || '';
    const el = $('#tjDraftNote');
    if (el) { el.hidden = !draftNote; el.textContent = draftNote; }
  }

  function staticHost() {
    return /(^|\.)github\.io$/i.test(location.hostname) || location.protocol === 'file:';
  }

  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveDraft(false); }, 650);
  }

  function saveDraft(explicit) {
    const seq = ++saveSeq;
    const payload = C.clone(state);
    const run = async () => {
      if (seq !== saveSeq) return true;
      let serverOk = false;
      let serverTried = false;
      if (!staticHost()) {
        serverTried = true;
        try {
          const r = await fetch('/api/thameen-job/draft', {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'x-requested-with': 'zad' },
            body: JSON.stringify({ draft: payload, rev: seq })
          });
          if (seq !== saveSeq) return true;
          if (r.ok) serverOk = true;
          else if (explicit && r.status !== 503 && r.status !== 404) {
            note('تعذّر حفظ المسودة على الخادم.');
          }
        } catch (e) {
          if (explicit && !staticHost()) note('تعذّر حفظ المسودة على الخادم.');
        }
      }
      if (seq !== saveSeq) return true;
      try {
        localStorage.setItem(C.draftKey(userEmail()), JSON.stringify(payload));
      } catch (e) {
        if (explicit) note('تعذّر حفظ المسودة. تحقق من مساحة المتصفح.');
        return serverOk;
      }
      if (explicit) {
        if (serverOk || staticHost() || !serverTried) note(serverOk ? 'حُفظت المسودة في حسابك.' : 'حُفظت المسودة على هذا الجهاز.');
        else if (!serverOk) note('حُفظت المسودة على هذا الجهاز. تعذّر حفظها في حسابك.');
      } else if (!explicit) {
        note('');
      }
      return true;
    };
    const pending = saveChain.then(run, run);
    saveChain = pending.catch(() => false);
    return pending;
  }

  async function loadDraft() {
    try {
      const r = await fetch('/api/thameen-job/draft', { credentials: 'same-origin', headers: { Accept: 'application/json', 'x-requested-with': 'zad' } });
      if (r.ok) {
        const body = await r.json();
        if (body && body.draft && body.draft.conditions) { state = C.normalizeFonts(body.draft); return; }
      }
    } catch (e) {}
    try {
      const v = JSON.parse(localStorage.getItem(C.draftKey(userEmail())) || 'null');
      if (v && v.conditions) state = C.normalizeFonts(v);
    } catch (e) {
      note('تعذّر قراءة المسودة المحفوظة.');
    }
  }

  function allowed() {
    const A = window.ZadAuth;
    return !!(A && A.can && A.can('#thameen-job'));
  }

  async function ensureAccess() {
    if (!allowed()) return false;
    try {
      const r = await fetch('/api/thameen-job', { credentials: 'same-origin', headers: { Accept: 'application/json', 'x-requested-with': 'zad' } });
      if (r.status === 401 || r.status === 403) return false;
      if (r.ok) return true;
    } catch (e) {}
    return allowed();
  }

  function ensureFont(id) {
    const font = C.canonFont(id);
    const weights = C.weightsFor(font);
    if (!document.fonts) return Promise.resolve();
    return Promise.all(weights.flatMap((w) => [
      document.fonts.load(w + ' 42px "' + font + '"', 'الشروط سائق'),
      document.fonts.load(w + ' 42px "' + font + '"', 'HR.ALZAAD@ORG.SA')
    ])).catch(() => {});
  }

  function ensureFonts() {
    if (fontsReady) return fontsReady;
    fontsReady = new Promise((resolve) => {
      if (document.querySelector('link[data-tj-fonts]')) { resolve(); return; }
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'assets/thameen-job/fonts.css';
      link.dataset.tjFonts = '1';
      link.onload = () => resolve();
      link.onerror = () => resolve();
      document.head.appendChild(link);
    }).then(() => loadUsedFonts());
    return fontsReady;
  }

  function usedFonts() {
    const ids = new Set([C.FONT]);
    Object.keys(state.styles || {}).forEach((key) => ids.add(C.canonFont(state.styles[key].font)));
    ['conditions', 'benefits'].forEach((key) => (state[key] || []).forEach((it) => ids.add(C.canonFont(it.style && it.style.font))));
    return [...ids];
  }

  function loadUsedFonts() {
    return Promise.all(usedFonts().map((id) => ensureFont(id)));
  }

  function loadImage(src) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
  }

  async function loadBase() {
    try {
      const r = await fetch('/api/thameen-job/artwork', { credentials: 'same-origin', headers: { 'x-requested-with': 'zad' } });
      if (r.ok) {
        const blob = await r.blob();
        baseImg = await loadImage(URL.createObjectURL(blob));
        return;
      }
    } catch (e) {}
    baseImg = await loadImage('assets/thameen-job/base.png');
  }

  async function refreshQr() {
    qrImg = null; matrix = null;
    if (state.qr.image) {
      try { qrImg = await loadImage(state.qr.image); } catch (e) { qrError = 'تعذّر قراءة صورة الباركود.'; }
    } else if (state.qr.link) {
      matrix = R.makeMatrix(state.qr.link);
      if (!matrix) qrError = 'تعذّر توليد الباركود من هذا الرابط.';
    }
  }

  function fitShell() {
    const panel = $('#tjPanel');
    const stage = document.querySelector('.tj-stage');
    const view = document.getElementById('v-thameen-job');
    if (!panel || !stage) return;
    if (window.innerWidth <= 900) {
      panel.style.height = '';
      panel.style.maxHeight = '';
      stage.style.height = '';
      stage.style.maxHeight = '';
      if (view) {
        const top = Math.max(0, view.getBoundingClientRect().top);
        view.style.height = Math.max(320, Math.round(window.innerHeight - top)) + 'px';
      }
      return;
    }
    if (view) view.style.height = '';
    const rawTop = Math.min(panel.getBoundingClientRect().top, stage.getBoundingClientRect().top);
    const top = Math.max(72, rawTop);
    const h = Math.max(280, Math.min(window.innerHeight - 16, Math.round(window.innerHeight - top - 12)));
    panel.style.height = h + 'px';
    panel.style.maxHeight = h + 'px';
    stage.style.height = h + 'px';
    stage.style.maxHeight = h + 'px';
  }

  function fitPreview() {
    fitShell();
    if (!cv || !cv.parentElement) return;
    const vp = cv.parentElement;
    const stage = vp.closest('.tj-stage') || vp;
    const phone = window.innerWidth <= 900;
    vp.style.height = '';
    const availW = Math.max(120, (vp.clientWidth || stage.clientWidth) - 8);
    const availH = Math.max(120, (vp.clientHeight || stage.clientHeight) - 8);
    const scale = Math.min(availW / C.W, availH / C.H);
    fitZoom = Math.max(4, Math.floor(scale * 100));
    if (!userZoom) zoom = fitZoom;
    const shownW = Math.round(C.W * (zoom / 100));
    const shownH = Math.round(C.H * (zoom / 100));
    cv.style.width = shownW + 'px';
    cv.style.height = shownH + 'px';
    cv.style.maxWidth = 'none';
    cv.style.maxHeight = 'none';
    if (!userZoom && (cv.getBoundingClientRect().height > vp.clientHeight + 1 || cv.getBoundingClientRect().width > vp.clientWidth + 1)) {
      const fit = Math.min((vp.clientWidth - 8) / C.W, (vp.clientHeight - 8) / C.H);
      zoom = Math.max(4, Math.floor(fit * 100));
      cv.style.width = Math.round(C.W * (zoom / 100)) + 'px';
      cv.style.height = Math.round(C.H * (zoom / 100)) + 'px';
    }
    if (phone) document.documentElement.style.setProperty('--tj-stage-bottom', Math.round(stage.getBoundingClientRect().bottom) + 'px');
    const zv = $('#tjZv');
    if (zv) zv.textContent = String(zoom);
  }

  function paint() {
    if (!ctx) return;
    const drawn = R.render(ctx, state, { base: baseImg, qrImage: qrImg, matrix, selected: state.selected, handles: true });
    const warn = $('#tjWarn');
    const over = (drawn && drawn.overflow) || [];
    if (warn) {
      warn.hidden = !over.length;
      warn.textContent = over.length ? 'تنبيه: المحتوى يتجاوز المساحة المتاحة في: ' + over.join('، ') + '. لم يُحذف أي نص.' : '';
    }
    const prompt = $('#tjPromptLive');
    if (prompt) prompt.value = C.buildPrompt(state);
    fitPreview();
    requestAnimationFrame(() => fitPreview());
    drawQrThumb();
  }

  function drawQrThumb() {
    const thumb = $('#tjQrThumb');
    if (!thumb) return;
    const tctx = thumb.getContext('2d');
    tctx.clearRect(0, 0, thumb.width, thumb.height);
    tctx.fillStyle = '#fff';
    tctx.fillRect(0, 0, thumb.width, thumb.height);
    if (qrImg) tctx.drawImage(qrImg, 4, 4, thumb.width - 8, thumb.height - 8);
    else if (matrix) {
      const n = matrix.length, quiet = 4, cell = (thumb.width - 8) / (n + quiet * 2);
      tctx.fillStyle = '#111';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (matrix[r][c]) tctx.fillRect(4 + (c + quiet) * cell, 4 + (r + quiet) * cell, cell, cell);
    }
  }

  function elementOptions() {
    const opts = [
      ['job', 'المسمى الوظيفي'], ['conditions', 'صندوق الشروط'], ['benefits', 'صندوق المميزات'],
      ['condHead', 'عنوان الشروط'], ['benHead', 'عنوان المميزات'], ['email', 'البريد الإلكتروني'], ['qr', 'الباركود']
    ];
    state.conditions.forEach((it, i) => opts.push([it.id, 'شرط ' + (i + 1) + ': ' + (it.text || '')]));
    state.benefits.forEach((it, i) => opts.push([it.id, 'ميزة ' + (i + 1) + ': ' + (it.text || '')]));
    return opts.map(([id, lab]) => '<option value="' + esc(id) + '"' + (state.selected === id ? ' selected' : '') + '>' + esc(lab) + '</option>').join('');
  }

  function step(label, value, icon) {
    const id = 'tjS' + Math.random().toString(36).slice(2, 7);
    return '<div class="tj-field"><span>' + I(icon || IC.space) + label + '</span><div class="tj-step"><button type="button" data-step="' + id + '" data-d="-1" aria-label="إنقاص ' + label + '">' + I(IC.minus) + '</button><input id="' + id + '" type="text" inputmode="numeric" value="' + value + '"><button type="button" data-step="' + id + '" data-d="1" aria-label="زيادة ' + label + '">' + I(IC.plus) + '</button></div></div>';
  }

  function bindSteps(scope, map) {
    scope.querySelectorAll('.tj-step').forEach((row) => {
      const inp = row.querySelector('input');
      const conf = map[inp.id];
      if (!conf) return;
      const apply = (n) => {
        n = Math.max(conf.min, Math.min(conf.max, Math.round(Number(n) || 0)));
        inp.value = n;
        snapshot(); conf.set(n); C.clampStateBoxes(state); paint(); queueSave();
      };
      row.querySelectorAll('button').forEach((b) => { b.onclick = () => apply(Number(inp.value) + Number(b.dataset.d) * (conf.step || 1)); });
      inp.onchange = () => apply(inp.value);
    });
  }

  function toggle(label, checked, attrs, icon) {
    return '<label class="tgl tj-tgl"><input type="checkbox" ' + attrs + (checked ? ' checked' : '') + '><span class="knob" aria-hidden="true"></span><span class="tj-tgl-lab">' + I(icon || IC.vis) + '<b>' + label + '</b></span></label>';
  }

  function itemList(key) {
    const add = key === 'conditions' ? 'إضافة شرط' : 'إضافة ميزة';
    const show = key === 'conditions' ? state.showConditions : state.showBenefits;
    return toggle('إظهار القسم', show, 'data-sec="' + key + '"', IC.section) +
      state[key].map((it, i) => '<div class="tj-row' + (it.hidden ? ' is-off' : '') + '" data-key="' + key + '" data-i="' + i + '" data-id="' + it.id + '">' +
        '<button type="button" class="tj-ib" data-drag aria-label="سحب لإعادة الترتيب">' + I(IC.drag) + '</button>' +
        '<input type="text" value="' + esc(it.text) + '" data-text="' + it.id + '" aria-label="نص البند">' +
        '<button type="button" class="tj-ib" data-hide="' + it.id + '" aria-label="' + (it.hidden ? 'إظهار البند' : 'إخفاء البند') + '">' + I(it.hidden ? IC.eyeoff : IC.eye) + '</button>' +
        '<div class="tj-menu"><button type="button" class="tj-ib" data-more="' + it.id + '" aria-label="المزيد">' + I(IC.more) + '</button></div></div>').join('') +
      '<button type="button" class="btn tj-add" data-add="' + key + '">' + I(IC.plus) + '<span>' + add + '</span></button>';
  }

  function weightOptions(font, current) {
    return C.weightsFor(font).map((w) => '<option value="' + w + '"' + (Number(current) === w ? ' selected' : '') + '>' + w + '</option>').join('');
  }

  function seg(id, items, current) {
    return '<div class="tj-seg" id="' + id + '">' + items.map((it) => '<button type="button" data-a="' + it[0] + '" aria-pressed="' + (current === it[0]) + '">' + I(it[2]) + '<span>' + it[1] + '</span></button>').join('') + '</div>';
  }

  function typePanel() {
    const head = '<div class="tj-field"><span>' + I(IC.box) + 'العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>';
    if (state.selected === 'qr') {
      return head + '<p class="dlnote">الباركود لا يحتوي نصًا. اضبط موضعه وأبعاده وهوامشه من تبويبي التباعد والأبعاد.</p>';
    }
    const st = C.styleTarget(state, state.selected);
    if (!st) return head + '<p class="dlnote">اختر عنصرًا نصيًا لضبط خطه.</p>';
    const hit = C.findItem(state, state.selected);
    const section = state.selected === 'conditions' || state.selected === 'benefits';
    const font = C.canonFont(st.font || C.FONT);
    return head +
      (hit ? '<div class="tj-seg" id="tjApply"><button type="button" data-all="0" aria-pressed="' + (!state.applyAll) + '">' + I(IC.one) + '<span>هذا البند</span></button><button type="button" data-all="1" aria-pressed="' + (!!state.applyAll) + '">' + I(IC.all) + '<span>جميع بنود القسم</span></button></div>' : '') +
      (section ? '<p class="dlnote">التنسيق هنا يُطبَّق على جميع بنود هذا القسم.</p>' : '') +
      '<label class="tj-field"><span>' + I(IC.type) + 'نوع الخط</span><select id="tjFont">' + C.FONTS.map((f) => '<option value="' + f.id + '"' + (font === f.id ? ' selected' : '') + '>' + f.label + '</option>').join('') + '</select></label>' +
      step('حجم الخط', st.size, IC.size) +
      '<label class="tj-field"><span>' + I(IC.weight) + 'سماكة الخط</span><select id="tjWeight">' + weightOptions(font, st.weight) + '</select></label>' +
      '<div class="cpick"><span class="cpl">' + I(IC.colors) + 'لون النص</span><div class="cdots" id="tjTypeCol" role="radiogroup" aria-label="لون النص"></div></div>' +
      step('شفافية النص', st.opacity, IC.vis) +
      step('تباعد الحروف', st.tracking, IC.space) +
      step('تباعد الأسطر', Math.round(st.leading * 100), IC.space) +
      (state.selected === 'condHead' || state.selected === 'benHead' || state.selected === 'email' ? '' : step('تباعد الفقرات والبنود', st.para, IC.space)) +
      '<div class="tj-field"><span>' + I(IC.right) + 'محاذاة النص</span>' + seg('tjAlign', [['right', 'يمين', IC.right], ['center', 'وسط', IC.center], ['left', 'يسار', IC.left]], st.align) + '</div>' +
      '<div class="tj-field"><span>' + I(IC.middle) + 'المحاذاة العمودية</span>' + seg('tjValign', [['top', 'أعلى', IC.top], ['middle', 'وسط', IC.middle], ['bottom', 'أسفل', IC.bottom]], st.valign) + '</div>' +
      '<div class="tj-field"><span>' + I(IC.rtl) + 'اتجاه الكتابة</span>' + seg('tjDir', [['rtl', 'يمين إلى يسار', IC.rtl], ['ltr', 'يسار إلى يمين', IC.ltr]], st.dir) + '</div>';
  }

  function colorPanel() {
    const st = C.styleTarget(state, state.selected);
    const box = state.boxes[state.selected];
    const hit = C.findItem(state, state.selected);
    return '<div class="tj-field"><span>' + I(IC.box) + 'العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? '<div class="tj-seg" id="tjApply"><button type="button" data-all="0" aria-pressed="' + (!state.applyAll) + '">' + I(IC.one) + '<span>هذا البند</span></button><button type="button" data-all="1" aria-pressed="' + (!!state.applyAll) + '">' + I(IC.all) + '<span>جميع بنود القسم</span></button></div>' : '') +
      (st ? '<div class="cpick"><span class="cpl">' + I(IC.colors) + 'لون النص</span><div class="cdots" id="tjTextCol" role="radiogroup" aria-label="لون النص"></div></div>' : '') +
      (box && box.fill && box.fill !== 'transparent' ? '<div class="cpick"><span class="cpl">' + I(IC.box) + 'لون الصندوق</span><div class="cdots" id="tjBoxCol" role="radiogroup" aria-label="لون الصندوق"></div></div>' : '') +
      (activeSection() ? '<div class="cpick"><span class="cpl">' + I(IC.square) + 'لون النقاط</span><div class="cdots" id="tjDotCol" role="radiogroup" aria-label="لون النقاط"></div></div>' : '') +
      '<p class="dlnote">ألوان الهوية المقفلة في الخلفية والشعار والعنوان التسويقي لا تُعدَّل.</p>';
  }

  function activeBox() {
    if (state.boxes[state.selected]) return state.boxes[state.selected];
    const hit = C.findItem(state, state.selected);
    return hit ? state.boxes[hit.key] : state.boxes.job;
  }

  function activeSection() {
    return C.sectionOf(state, state.selected);
  }

  function spacePanel() {
    const hit = C.findItem(state, state.selected);
    const box = activeBox();
    const key = activeSection();
    const section = key ? state.sections[key] : null;
    return '<div class="tj-field"><span>' + I(IC.box) + 'العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? step('إزاحة البند أفقيًا', hit.item.dx || 0, IC.space) + step('إزاحة البند عموديًا', hit.item.dy || 0, IC.space) : '') +
      step('هامش داخلي أعلى', box.padT, IC.box) +
      step('هامش داخلي يمين', box.padR, IC.box) +
      step('هامش داخلي أسفل', box.padB, IC.box) +
      step('هامش داخلي يسار', box.padL, IC.box) +
      step('هامش خارجي أعلى', box.marT, IC.box) +
      step('هامش خارجي يمين', box.marR, IC.box) +
      step('هامش خارجي أسفل', box.marB, IC.box) +
      step('هامش خارجي يسار', box.marL, IC.box) +
      step('المسافة بين الصندوقين', state.gaps.boxes, IC.space) +
      (section ? step('المسافة بين العنوان والبنود', section.headToItems, IC.space) +
        step('المسافة بين البنود', section.itemGap, IC.space) +
        step('المسافة بين النقطة والنص', section.bullets.gap, IC.space) +
        step('حجم النقاط', section.bullets.size, IC.square) +
        '<div class="tj-field"><span>' + I(IC.square) + 'شكل النقاط</span>' + seg('tjShape', [['square', 'مربع', IC.square], ['circle', 'دائرة', IC.circle], ['diamond', 'معيّن', IC.diamond]], section.bullets.shape) + '</div>' : '<p class="dlnote">اختر صندوق الشروط أو المميزات أو أحد بنودهما لضبط نقاط ذلك القسم ومسافاته.</p>');
  }

  function shownBox() {
    const id = state.boxes[state.selected] ? state.selected : (C.findItem(state, state.selected) || {}).key;
    if (!id || !ctx) return activeBox();
    const laid = R.laidOut(state, ctx);
    return laid[id] || activeBox();
  }

  function boxPanel() {
    const hit = C.findItem(state, state.selected);
    const stored = activeBox();
    const box = shownBox() || stored;
    const canAuto = !hit;
    return '<div class="tj-field"><span>' + I(IC.box) + 'العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? step('إزاحة البند أفقيًا', hit.item.dx || 0, IC.space) + step('إزاحة البند عموديًا', hit.item.dy || 0, IC.space) : '') +
      (canAuto ? '<div class="tj-seg" id="tjAuto"><button type="button" data-a="1" aria-pressed="' + (!!stored.auto) + '">' + I(IC.auto) + '<span>أبعاد تلقائية</span></button><button type="button" data-a="0" aria-pressed="' + (!stored.auto) + '">' + I(IC.manual) + '<span>أبعاد يدوية</span></button></div>' : '') +
      step('الموضع أفقيًا', box.x, IC.box) +
      step('الموضع عموديًا', box.y, IC.box) +
      step('العرض', box.w, IC.box) +
      step('الارتفاع', box.h, IC.box) +
      '<p class="dlnote">يمكن سحب العنصر وتغيير أبعاده من المعاينة بالماوس أو اللمس.</p>';
  }

  function bodyHtml() {
    if (tab === 'content') {
      return '<label class="tj-field"><span>' + I(IC.content) + 'المسمى الوظيفي</span><textarea id="tjJob" rows="1">' + esc(state.jobTitle) + '</textarea></label>' +
        toggle('إظهار المسمى الوظيفي', state.showJob, 'id="tjShowJob"', IC.job) +
        '<button type="button" class="btn" id="tjRestore">' + I(IC.reset) + '<span>استعادة الإعدادات الافتراضية</span></button>';
    }
    if (tab === 'conditions') return itemList('conditions');
    if (tab === 'benefits') return itemList('benefits');
    if (tab === 'type') return typePanel();
    if (tab === 'colors') return colorPanel();
    if (tab === 'space') return spacePanel();
    if (tab === 'box') return boxPanel();
    if (tab === 'mailqr') {
      const bad = state.email && !C.emailOk(state.email);
      const hasQr = !!(state.qr.image || state.qr.link);
      return '<label class="tj-field"><span>' + I(IC.mail) + 'البريد الإلكتروني</span><input id="tjEmail" type="email" dir="ltr" value="' + esc(state.email) + '"></label>' +
        (bad ? '<p class="tj-err" id="tjEmailErr">صيغة البريد الإلكتروني غير صحيحة.</p>' : '') +
        toggle('إظهار البريد الإلكتروني', state.showEmail, 'id="tjShowEmail"', IC.mail) +
        '<div class="tj-field"><span>' + I(IC.mailqr) + 'الباركود</span><div class="tj-seg"><button type="button" class="btn" id="tjQrUp">' + I(IC.upload) + '<span>رفع صورة</span></button><button type="button" class="btn" id="tjQrMake">' + I(IC.link) + '<span>توليد من رابط</span></button></div>' +
        '<input id="tjQrFile" type="file" accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg" hidden>' +
        '<input id="tjQrLink" type="url" dir="ltr" placeholder="https://" value="' + esc(state.qr.link) + '"></div>' +
        (qrError ? '<p class="tj-err" id="tjQrErr">' + esc(qrError) + '</p>' : '') +
        (hasQr ? '<div class="tj-qrprev"><canvas id="tjQrThumb" width="96" height="96" aria-label="معاينة الباركود"></canvas><div><button type="button" class="btn" id="tjQrReplace">' + I(IC.upload) + '<span>استبدال الباركود</span></button><button type="button" class="btn" id="tjQrClear">' + I(IC.trash) + '<span>حذف الباركود</span></button></div></div>' : '') +
        toggle('إظهار الباركود', state.showQr, 'id="tjShowQr"', IC.mailqr);
    }
    return ['showJob', 'showConditions', 'showBenefits', 'showEmail', 'showQr'].map((k) => {
      const lab = { showJob: 'المسمى الوظيفي', showConditions: 'قسم الشروط', showBenefits: 'قسم المميزات', showEmail: 'البريد الإلكتروني', showQr: 'الباركود' }[k];
      const icon = { showJob: IC.job, showConditions: IC.conditions, showBenefits: IC.benefits, showEmail: IC.mail, showQr: IC.mailqr }[k];
      return toggle(lab, state[k], 'data-vis="' + k + '"', icon);
    }).join('') + state.conditions.map((it) => toggle('شرط: ' + esc(it.text), !it.hidden, 'data-item="' + it.id + '"', IC.conditions)).join('') +
      state.benefits.map((it) => toggle('ميزة: ' + esc(it.text), !it.hidden, 'data-item="' + it.id + '"', IC.benefits)).join('');
  }

  function fillColors(id, current, onPick) {
    const g = document.getElementById(id);
    if (!g || !window.ZadColorFX) return;
    const extras = [
      ['#325140', 'أخضر داكن ثمين'], ['#5F8671', 'أخضر ثمين'], ['#1E2859', 'كحلي ثمين'],
      ['#F8981C', 'برتقالي ثمين'], ['#B71F25', 'أحمر ثمين'], ['#7C87A1', 'رصاصي ثمين'], ['#FFFFFF', 'أبيض']
    ];
    g.innerHTML = extras.map(([hex, lab]) => '<button type="button" class="cdot sm" data-c="' + hex + '" role="radio" aria-checked="' + (current === hex) + '"><i style="background:' + hex + '"></i><span>' + lab + '</span></button>').join('');
    ZadColorFX.upgrade(g, { onChange: (st) => { if (st.mode === 'grad') onPick('grad', st); else onPick(st.hex || st.key, st); } });
  }

  function bindBody() {
    const body = $('#tjBody');
    const sel = $('#tjSel');
    if (sel) sel.onchange = () => { state.selected = sel.value; renderPanel(); paint(); };
    const reset = $('#tjResetEl');
    if (reset) reset.onclick = () => { snapshot(); C.resetElement(state, state.selected); renderPanel(); paint(); queueSave(); };
    const job = $('#tjJob');
    if (job) {
      growJob(job);
      job.oninput = () => { beginType('job'); state.jobTitle = job.value; growJob(job); paint(); queueSave(); };
    }
    const sj = $('#tjShowJob');
    if (sj) sj.onchange = () => { snapshot(); state.showJob = sj.checked; paint(); queueSave(); };
    const restore = $('#tjRestore');
    if (restore) restore.onclick = () => { snapshot(); state = C.defaultState(); refreshQr().then(() => { renderPanel(); paint(); queueSave(); }); };
    body.querySelectorAll('[data-sec]').forEach((el) => { el.onchange = () => { snapshot(); if (el.dataset.sec === 'conditions') state.showConditions = el.checked; else state.showBenefits = el.checked; paint(); queueSave(); }; });
    body.querySelectorAll('[data-text]').forEach((el) => { el.oninput = () => { beginType(el.dataset.text); const hit = C.findItem(state, el.dataset.text); if (hit) hit.item.text = el.value; paint(); queueSave(); }; });
    body.querySelectorAll('[data-hide]').forEach((el) => { el.onclick = () => { snapshot(); C.toggleItem(state, el.dataset.hide); renderPanel(); paint(); queueSave(); }; });
    body.querySelectorAll('[data-add]').forEach((el) => { el.onclick = () => { snapshot(); C.addItem(state, el.dataset.add); renderPanel(); paint(); queueSave(); }; });
    body.querySelectorAll('[data-more]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        const pop = openPop(el, '<button type="button" data-fmt="1">' + I(IC.format) + '<span>تنسيق</span></button><button type="button" data-dup="1">' + I(IC.dup) + '<span>تكرار</span></button><button type="button" data-del="1">' + I(IC.trash) + '<span>حذف</span></button>');
        const fmt = pop.querySelector('[data-fmt]');
        const dup = pop.querySelector('[data-dup]');
        const del = pop.querySelector('[data-del]');
        if (fmt) fmt.onclick = () => { closePops(); state.selected = el.dataset.more; tab = 'type'; renderPanel(); paint(); };
        if (dup) dup.onclick = () => { closePops(); snapshot(); C.duplicateItem(state, el.dataset.more); renderPanel(); paint(); queueSave(); };
        if (del) del.onclick = () => { closePops(); snapshot(); C.removeItem(state, el.dataset.more); renderPanel(); paint(); queueSave(); };
      };
    });
    bindDrag(body);
    const email = $('#tjEmail');
    if (email) email.oninput = () => {
      beginType('email');
      state.email = email.value;
      const bad = state.email && !C.emailOk(state.email);
      let err = $('#tjEmailErr');
      if (bad && !err) email.insertAdjacentHTML('afterend', '<p class="tj-err" id="tjEmailErr">صيغة البريد الإلكتروني غير صحيحة.</p>');
      if (!bad && err) err.remove();
      paint();
      queueSave();
    };
    const se = $('#tjShowEmail'); if (se) se.onchange = () => { snapshot(); state.showEmail = se.checked; paint(); queueSave(); };
    const sq = $('#tjShowQr'); if (sq) sq.onchange = () => { snapshot(); state.showQr = sq.checked; paint(); queueSave(); };
    const up = $('#tjQrUp'); const file = $('#tjQrFile');
    if (up && file) up.onclick = () => file.click();
    if (file) file.onchange = () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const ok = /image\/(png|jpeg|svg\+xml)/.test(f.type) || /\.(png|jpe?g|svg)$/i.test(f.name);
      if (!ok) { qrError = 'صيغة الملف غير مدعومة. ارفع صورة PNG أو JPG أو SVG.'; showQrError(); return; }
      const rd = new FileReader();
      rd.onload = () => {
        shrinkQr(String(rd.result), f.type).then((image) => {
          snapshot(); qrError = '';
          state.qr.image = image; state.qr.name = f.name; state.qr.mode = 'image'; state.qr.link = '';
          return refreshQr();
        }).then(() => { renderPanel(); paint(); queueSave(); }).catch(() => { qrError = 'تعذّر تجهيز صورة الباركود.'; showQrError(); });
      };
      rd.onerror = () => { qrError = 'تعذّر قراءة الملف.'; showQrError(); };
      rd.readAsDataURL(f);
    };
    const make = $('#tjQrMake');
    if (make) make.onclick = () => {
      const link = (($('#tjQrLink') || {}).value || '').trim();
      if (!/^https?:\/\/\S+/i.test(link)) { qrError = 'أدخل رابطًا يبدأ بـ https:// أو http://.'; showQrError(); return; }
      snapshot(); qrError = '';
      state.qr.link = link; state.qr.image = ''; state.qr.mode = 'link';
      refreshQr().then(() => { renderPanel(); paint(); queueSave(); });
    };
    const repl = $('#tjQrReplace');
    if (repl && file) repl.onclick = () => file.click();
    const clr = $('#tjQrClear');
    if (clr) clr.onclick = () => { snapshot(); qrError = ''; state.qr = { mode: '', link: '', image: '', name: '' }; refreshQr().then(() => { renderPanel(); paint(); queueSave(); }); };
    body.querySelectorAll('[data-vis]').forEach((el) => { el.onchange = () => { snapshot(); state[el.dataset.vis] = el.checked; paint(); queueSave(); }; });
    body.querySelectorAll('[data-item]').forEach((el) => { el.onchange = () => { const hit = C.findItem(state, el.dataset.item); if (hit) { snapshot(); hit.item.hidden = !el.checked; paint(); queueSave(); } }; });
    const font = $('#tjFont');
    if (font) font.onchange = () => {
      snapshot();
      const weights = C.weightsFor(font.value);
      const st = C.styleTarget(state, state.selected) || {};
      const weight = C.nearestWeight(font.value, st.weight);
      C.applyStyle(state, state.selected, { font: font.value, weight }, state.applyAll || state.selected === 'conditions' || state.selected === 'benefits');
      ensureFont(font.value).then(() => { renderPanel(); paint(); queueSave(); });
    };
    const weight = $('#tjWeight');
    if (weight) weight.onchange = () => { snapshot(); C.applyStyle(state, state.selected, { weight: Number(weight.value) }, state.applyAll); paint(); queueSave(); };
    const apply = $('#tjApply');
    if (apply) apply.querySelectorAll('button').forEach((b) => { b.onclick = () => { state.applyAll = b.dataset.all === '1'; renderPanel(); }; });
    const align = $('#tjAlign'); if (align) align.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { align: b.dataset.a }, state.applyAll); renderPanel(); paint(); queueSave(); }; });
    const valign = $('#tjValign'); if (valign) valign.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { valign: b.dataset.a }, state.applyAll); renderPanel(); paint(); queueSave(); }; });
    const dir = $('#tjDir'); if (dir) dir.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { dir: b.dataset.a }, state.applyAll); renderPanel(); paint(); queueSave(); }; });
    const shape = $('#tjShape');
    if (shape) shape.querySelectorAll('button').forEach((b) => { b.onclick = () => { const key = activeSection(); if (!key) return; snapshot(); state.sections[key].bullets.shape = b.dataset.a; renderPanel(); paint(); queueSave(); }; });
    const auto = $('#tjAuto');
    if (auto) auto.querySelectorAll('button').forEach((b) => { b.onclick = () => {
      const id = state.boxes[state.selected] ? state.selected : null;
      if (!id) return;
      snapshot();
      if (b.dataset.a !== '1') adoptLaidOut(id);
      state.boxes[id].auto = b.dataset.a === '1';
      renderPanel(); paint(); queueSave();
    }; });

    const st = C.styleTarget(state, state.selected);
    const hitItem = C.findItem(state, state.selected);
    const box = activeBox();
    const sectionKey = activeSection();
    const map = {};
    body.querySelectorAll('.tj-step input').forEach((inp) => {
      const label = inp.closest('.tj-field').querySelector('span').textContent;
      map[inp.id] = { id: inp.id, min: 0, max: 2560, step: 1, set: () => {} };
      if (label === 'حجم الخط' && st) Object.assign(map[inp.id], { min: 12, max: 120, set: (n) => C.applyStyle(state, state.selected, { size: n }, state.applyAll) });
      if (label === 'شفافية النص' && st) Object.assign(map[inp.id], { min: 0, max: 100, set: (n) => C.applyStyle(state, state.selected, { opacity: n }, state.applyAll) });
      if (label === 'تباعد الحروف' && st) Object.assign(map[inp.id], { min: 0, max: 12, set: (n) => C.applyStyle(state, state.selected, { tracking: n }, state.applyAll) });
      if (label === 'تباعد الأسطر' && st) Object.assign(map[inp.id], { min: 80, max: 200, set: (n) => C.applyStyle(state, state.selected, { leading: n / 100 }, state.applyAll) });
      if (label === 'تباعد الفقرات والبنود' && st) Object.assign(map[inp.id], { min: 0, max: 40, set: (n) => C.applyStyle(state, state.selected, { para: n }, state.applyAll) });
      if (label.indexOf('هامش داخلي') === 0) {
        const key = { 'هامش داخلي أعلى': 'padT', 'هامش داخلي يمين': 'padR', 'هامش داخلي أسفل': 'padB', 'هامش داخلي يسار': 'padL' }[label];
        Object.assign(map[inp.id], { min: 0, max: 80, set: (n) => { box[key] = n; } });
      }
      if (label.indexOf('هامش خارجي') === 0) {
        const key = { 'هامش خارجي أعلى': 'marT', 'هامش خارجي يمين': 'marR', 'هامش خارجي أسفل': 'marB', 'هامش خارجي يسار': 'marL' }[label];
        Object.assign(map[inp.id], { min: 0, max: 80, set: (n) => { box[key] = n; } });
      }
      if (label === 'إزاحة البند أفقيًا' && hitItem) Object.assign(map[inp.id], { min: -80, max: 80, set: (n) => { hitItem.item.dx = n; } });
      if (label === 'إزاحة البند عموديًا' && hitItem) Object.assign(map[inp.id], { min: -80, max: 80, set: (n) => { hitItem.item.dy = n; } });
      if (label === 'المسافة بين الصندوقين') Object.assign(map[inp.id], { min: 8, max: 80, set: (n) => {
        state.gaps.boxes = n;
        state.boxes.benefits.x = Math.round(state.boxes.conditions.x - n - state.boxes.benefits.w);
        state.boxes.benHead.x = Math.round(state.boxes.benefits.x + (state.boxes.benefits.w - state.boxes.benHead.w) / 2);
      } });
      if (label === 'المسافة بين العنوان والبنود' && sectionKey) Object.assign(map[inp.id], { min: 8, max: 220, set: (n) => { state.sections[sectionKey].headToItems = n; } });
      if (label === 'المسافة بين البنود' && sectionKey) Object.assign(map[inp.id], { min: 4, max: 160, set: (n) => { state.sections[sectionKey].itemGap = n; } });
      if (label === 'المسافة بين النقطة والنص' && sectionKey) Object.assign(map[inp.id], { min: 4, max: 40, set: (n) => { state.sections[sectionKey].bullets.gap = n; } });
      if (label === 'حجم النقاط' && sectionKey) Object.assign(map[inp.id], { min: 8, max: 40, set: (n) => { state.sections[sectionKey].bullets.size = n; } });
      if (label === 'الموضع أفقيًا') Object.assign(map[inp.id], { min: 0, max: 1440, set: (n) => { const target = activeBox(); moveBox(target, n - ((target.marL || 0) - (target.marR || 0)), target.y); } });
      if (label === 'الموضع عموديًا') Object.assign(map[inp.id], { min: 0, max: 2560, set: (n) => { const target = activeBox(); moveBox(target, target.x, n - ((target.marT || 0) - (target.marB || 0))); } });
      if (label === 'العرض') Object.assign(map[inp.id], { min: 40, max: 1440, set: (n) => { const target = editableBox(box); const laid = shownBox() || target; resizeBox(target, n, laid.h, 'w'); } });
      if (label === 'الارتفاع') Object.assign(map[inp.id], { min: 40, max: 1600, set: (n) => { const target = editableBox(box); const laid = shownBox() || target; resizeBox(target, laid.w, n, 'h'); } });
    });
    bindSteps(body, map);

    const pickColor = (hex, stPick) => {
      snapshot();
      if (hex === 'grad') C.applyStyle(state, state.selected, { colorGrad: { ang: stPick.ang, span: stPick.span } }, state.applyAll);
      else C.applyStyle(state, state.selected, { color: hex, colorGrad: null }, state.applyAll);
      paint(); queueSave();
    };
    if (tab === 'type') fillColors('tjTypeCol', st ? st.color : '#1E2859', pickColor);
    if (tab === 'colors') {
      fillColors('tjTextCol', st ? st.color : '#1E2859', pickColor);
      fillColors('tjBoxCol', box.fill, (hex, stPick) => { snapshot(); if (hex === 'grad') box.fillGrad = { ang: stPick.ang, span: stPick.span }; else { box.fill = hex; box.fillGrad = null; } paint(); queueSave(); });
      const key = activeSection();
      if (key) fillColors('tjDotCol', state.sections[key].bullets.color, (hex, stPick) => { snapshot(); const b = state.sections[key].bullets; if (hex === 'grad') b.colorGrad = { ang: stPick.ang, span: stPick.span }; else { b.color = hex; b.colorGrad = null; } paint(); queueSave(); });
    }
  }

  function showQrError() {
    const body = $('#tjBody');
    if (!body) return;
    let err = $('#tjQrErr');
    if (!qrError) { if (err) err.remove(); return; }
    if (!err) {
      const link = $('#tjQrLink');
      if (link) link.insertAdjacentHTML('afterend', '<p class="tj-err" id="tjQrErr"></p>');
      err = $('#tjQrErr');
    }
    if (err) err.textContent = qrError;
  }

  function shrinkQr(dataUrl, type) {
    if (type === 'image/svg+xml' || /\.svg$/i.test(dataUrl.slice(0, 40))) return Promise.resolve(dataUrl);
    return loadImage(dataUrl).then((img) => {
      const max = 720;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      if (scale === 1 && dataUrl.length < 900000) return dataUrl;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    });
  }

  function adoptLaidOut(id) {
    const box = state.boxes[id];
    if (!box || !ctx) return box;
    const laid = R.laidOut(state, ctx)[id];
    if (!laid) return box;
    box.w = laid.w;
    box.h = laid.h;
    box.x = Math.round(laid.x - ((box.marL || 0) - (box.marR || 0)));
    box.y = Math.round(laid.y - ((box.marT || 0) - (box.marB || 0)));
    return box;
  }

  function growJob(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(44, el.scrollHeight) + 'px';
  }

  function editableBox(box) {
    const id = Object.keys(state.boxes).find((key) => state.boxes[key] === box);
    if (id && box.auto) {
      adoptLaidOut(id);
      box.auto = false;
    }
    return box;
  }

  function moveBox(box, x, y) {
    const id = Object.keys(state.boxes).find((k) => state.boxes[k] === box);
    const dx = Math.round(x) - box.x;
    const dy = Math.round(y) - box.y;
    box.x = Math.round(x);
    box.y = Math.round(y);
    if (id === 'conditions' || id === 'benefits') {
      const head = state.boxes[id === 'conditions' ? 'condHead' : 'benHead'];
      head.x += dx;
      head.y += dy;
    }
    C.clampStateBoxes(state);
  }

  function resizeBox(box, w, h, axis) {
    const qr = state.boxes.qr === box || state.selected === 'qr';
    if (qr) {
      const ratio = box.h / Math.max(1, box.w);
      if (axis === 'w') { box.w = w; box.h = Math.round(w * ratio); }
      else { box.h = h; box.w = Math.round(h / ratio); }
    } else {
      box.w = w;
      box.h = h;
    }
    box.auto = false;
    C.clampBox(box);
  }

  function bindDrag(body) {
    body.querySelectorAll('[data-drag]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        const row = handle.closest('.tj-row');
        if (!row) return;
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        const rows = [...body.querySelectorAll('.tj-row[data-key="' + row.dataset.key + '"]')];
        drag = {
          key: row.dataset.key,
          from: Number(row.dataset.i),
          row,
          y: e.clientY,
          slots: rows.map((r) => {
            const b = r.getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, mid: (b.top + b.bottom) / 2 };
          })
        };
        row.classList.add('is-drag');
      });
      handle.addEventListener('pointermove', (e) => {
        if (!drag) return;
        let target = 0;
        let best = Infinity;
        drag.slots.forEach((slot, i) => {
          const dist = Math.abs(e.clientY - slot.mid);
          if (dist < best) { best = dist; target = i; }
        });
        drag.to = target;
        const rows = [...body.querySelectorAll('.tj-row[data-key="' + drag.key + '"]')];
        rows.forEach((row, i) => row.classList.toggle('is-drop', i === target));
        drag.row.style.transform = 'translateY(' + (e.clientY - drag.y) + 'px)';
      });
      const end = () => {
        if (!drag) return;
        const to = drag.to == null ? drag.from : drag.to;
        drag.row.style.transform = '';
        drag.row.classList.remove('is-drag');
        body.querySelectorAll('.is-drop').forEach((r) => r.classList.remove('is-drop'));
        if (to !== drag.from) {
          snapshot();
          C.moveItem(state, drag.key, drag.from, to);
          drag = null;
          renderPanel(); paint(); queueSave();
          return;
        }
        drag = null;
      };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
  }

  function renderPanel(resetScroll) {
    const body = $('#tjBody');
    if (resetScroll) panelScroll = 0;
    else if (body) panelScroll = body.scrollTop;
    $('#tjTabs').innerHTML = C.TABS.map((t) => '<button type="button" class="tj-tab" role="tab" data-tab="' + t.id + '" aria-selected="' + (tab === t.id) + '">' + I(IC[t.id]) + '<span>' + t.label + '</span></button>').join('');
    $('#tjTabs').querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; renderPanel(true); const on = $('#tjTabs [aria-selected="true"]'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }; });
    $('#tjBody').innerHTML = bodyHtml();
    bindBody();
    if (window.ZadBtnIcons) ZadBtnIcons.decorate($('#tjBody'));
    if ($('#tjBody')) $('#tjBody').scrollTop = panelScroll;
    growJob($('#tjJob'));
    drawQrThumb();
  }

  function canvasPoint(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (C.W / r.width), y: (ev.clientY - r.top) * (C.H / r.height) };
  }

  function bindCanvas() {
    let mode = null, start = null, orig = null, corner = '', moved = false, snapped = false;
    const nearCorner = (box, p) => {
      const rect = cv.getBoundingClientRect();
      const scale = rect.width / C.W;
      const hitR = Math.min(22 / Math.max(0.08, scale), Math.min(box.w, box.h) / 4);
      const pts = [['nw', box.x, box.y], ['ne', box.x + box.w, box.y], ['sw', box.x, box.y + box.h], ['se', box.x + box.w, box.y + box.h]];
      let best = '';
      let bestD = hitR;
      pts.forEach(([name, x, y]) => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d <= bestD) { bestD = d; best = name; }
      });
      return best;
    };
    const down = (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const p = canvasPoint(ev);
      const laid = R.laidOut(state, ctx);
      const current = state.boxes[state.selected];
      const laidBox = current ? (laid[state.selected] || current) : null;
      corner = laidBox ? nearCorner(laidBox, p) : '';
      moved = false;
      snapped = false;
      canvasDirty = false;
      if (corner && current) {
        mode = 'resize'; start = p; orig = { x: current.x, y: current.y, w: current.w, h: current.h, id: state.selected, auto: !!current.auto };
        cv.setPointerCapture(ev.pointerId);
        ev.preventDefault();
        return;
      }
      const id = R.hitTest(state, p.x, p.y, ctx);
      if (!id) return;
      state.selected = id;
      const item = C.findItem(state, id);
      const box = state.boxes[id] || (item && state.boxes[item.key]);
      mode = item ? 'item' : 'move'; start = p;
      orig = item ? { dx: item.item.dx || 0, dy: item.item.dy || 0, id: item.item.id } : (box ? { x: box.x, y: box.y, w: box.w, h: box.h, id, hx: box.x, hy: box.y, auto: !!box.auto } : null);
      if (orig && (orig.id === 'conditions' || orig.id === 'benefits')) {
        const head = state.boxes[orig.id === 'conditions' ? 'condHead' : 'benHead'];
        orig.hx = head.x; orig.hy = head.y;
      }
      cv.setPointerCapture(ev.pointerId);
      paint();
      if (['type', 'colors', 'space', 'box'].includes(tab)) renderPanel();
      ev.preventDefault();
    };
    const move = (ev) => {
      if (!mode || !orig) return;
      const p = canvasPoint(ev);
      if (Math.hypot(p.x - start.x, p.y - start.y) < 3) return;
      if (!snapped) { snapshot(); snapped = true; }
      moved = true;
      canvasDirty = true;
      if (mode === 'resize' && orig.auto) {
        const adopted = adoptLaidOut(orig.id);
        if (adopted) {
          adopted.auto = false;
          orig.x = adopted.x; orig.y = adopted.y; orig.w = adopted.w; orig.h = adopted.h;
          orig.auto = false;
        }
      }
      if (mode === 'item') {
        const item = C.findItem(state, orig.id);
        if (!item) return;
        item.item.dx = Math.round(orig.dx + (p.x - start.x));
        item.item.dy = Math.round(orig.dy + (p.y - start.y));
        paint();
        return;
      }
      const box = state.boxes[orig.id];
      if (!box) return;
      if (mode === 'resize') {
        const dx = p.x - start.x, dy = p.y - start.y;
        if (orig.id === 'qr') {
          const outward = corner === 'se' ? (dx + dy) / 2 : corner === 'nw' ? (-dx - dy) / 2 : corner === 'ne' ? (dx - dy) / 2 : (-dx + dy) / 2;
          const ratio = orig.h / Math.max(1, orig.w);
          const nextW = Math.max(40, Math.round(orig.w + outward));
          box.w = nextW;
          box.h = Math.max(40, Math.round(nextW * ratio));
          if (corner.includes('w')) box.x = Math.round(orig.x + orig.w - box.w);
          if (corner.includes('n')) box.y = Math.round(orig.y + orig.h - box.h);
        } else {
          if (corner.includes('e')) box.w = Math.max(40, Math.round(orig.w + dx));
          if (corner.includes('s')) box.h = Math.max(40, Math.round(orig.h + dy));
          if (corner.includes('w')) { box.w = Math.max(40, Math.round(orig.w - dx)); box.x = Math.round(orig.x + dx); }
          if (corner.includes('n')) { box.h = Math.max(40, Math.round(orig.h - dy)); box.y = Math.round(orig.y + dy); }
        }
        box.auto = false;
        if (box.y + box.h > C.FOOTER_TOP - 8 && (orig.id === 'conditions' || orig.id === 'benefits')) box.h = Math.max(40, C.FOOTER_TOP - 8 - box.y);
      } else {
        const nx = Math.round(orig.x + (p.x - start.x));
        const ny = Math.round(orig.y + (p.y - start.y));
        box.x = nx;
        box.y = ny;
        if (orig.id === 'conditions' || orig.id === 'benefits') {
          const head = state.boxes[orig.id === 'conditions' ? 'condHead' : 'benHead'];
          head.x = Math.round(orig.hx + (nx - orig.x));
          head.y = Math.round(orig.hy + (ny - orig.y));
        }
      }
      C.clampStateBoxes(state);
      if (mode === 'resize' && (orig.id === 'conditions' || orig.id === 'benefits')) {
        box.auto = false;
      }
      if (orig.id === 'conditions' || orig.id === 'benefits') {
        state.gaps.boxes = Math.max(8, Math.round(state.boxes.conditions.x - (state.boxes.benefits.x + state.boxes.benefits.w)));
      }
      paint();
    };
    const up = () => {
      if (canvasDirty) {
        queueSave();
        if (tab === 'box' || tab === 'space') renderPanel();
      }
      mode = null;
      canvasDirty = false;
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('touchmove', (ev) => { if (mode) ev.preventDefault(); }, { passive: false });
  }

  function loadPdf() {
    if (window.jspdf) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'assets/thameen-job/vendor/jspdf.umd.min.js';
      s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }

  async function downloadBlob(blob, filename) {
    if (window.ZadDownloadBlob) { await ZadDownloadBlob(blob, filename); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function exportFile(kind) {
    await ensureFonts();
    await loadUsedFonts();
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await refreshQr();
    const out = document.createElement('canvas');
    out.width = C.W; out.height = C.H;
    R.render(out.getContext('2d'), state, { base: baseImg, qrImage: qrImg, matrix });
    if (kind === 'png') {
      const blob = await new Promise((ok) => out.toBlob(ok, 'image/png'));
      await downloadBlob(blob, 'thameen-job.png');
      return blob;
    }
    if (kind === 'jpg') {
      const blob = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.95));
      await downloadBlob(blob, 'thameen-job.jpg');
      return blob;
    }
    if (kind === 'pdf') {
      await loadPdf();
      const pdf = new jspdf.jsPDF({ orientation: 'portrait', unit: 'px', format: [1440, 2560], compress: true });
      pdf.addImage(out.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 1440, 2560);
      const blob = pdf.output('blob');
      await downloadBlob(blob, 'thameen-job.pdf');
      return blob;
    }
  }

  function closePops() {
    document.querySelectorAll('.tj-pop').forEach((p) => p.remove());
  }

  function openPop(anchor, html) {
    closePops();
    const pop = document.createElement('div');
    pop.className = 'tj-pop tj-pop-float';
    pop.setAttribute('dir', 'rtl');
    pop.innerHTML = html;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    const panel = document.getElementById('tjPanel');
    const bounds = panel ? panel.getBoundingClientRect() : { left: 8, right: window.innerWidth - 8, top: 8, bottom: window.innerHeight - 8 };
    const minL = Math.max(8, bounds.left + 8);
    const maxL = Math.min(window.innerWidth - pw - 8, bounds.right - pw - 8);
    let left = Math.min(maxL, Math.max(minL, r.right - pw));
    const roomBelow = bounds.bottom - r.bottom - 8;
    let top = roomBelow >= ph ? r.bottom + 8 : r.top - ph - 8;
    const minT = Math.max(8, bounds.top + 8);
    const maxT = Math.min(window.innerHeight - ph - 8, bounds.bottom - ph - 8);
    top = Math.min(maxT, Math.max(minT, top));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    return pop;
  }

  function shell() {
    root.innerHTML = '<div class="tj-app" id="tjApp">' +
      '<div class="tj-wrap">' +
      '<div class="tj-stage">' +
      '<div class="tj-toolbar"><div class="tj-tools"><button type="button" class="btn" id="tjUndo">' + I(IC.undo) + '<span>تراجع</span></button><button type="button" class="btn" id="tjRedo">' + I(IC.redo) + '<span>إعادة</span></button></div>' +
      '<div class="tj-zoom"><button type="button" class="btn" id="tjZm" aria-label="تصغير المعاينة">' + I(IC.zoomOut) + '</button><b id="tjZv">100</b><button type="button" class="btn" id="tjZp" aria-label="تكبير المعاينة">' + I(IC.zoomIn) + '</button></div></div>' +
      '<p class="tj-warn" id="tjWarn" hidden></p>' +
      '<p class="tj-warn" id="tjDraftNote" hidden></p>' +
      '<div class="tj-vp"><canvas class="tj-cv" id="tjCv" width="1440" height="2560" aria-label="معاينة إعلان وظيفي"></canvas></div></div>' +
      '<div class="tj-panel" id="tjPanel"><div class="tj-tabs" id="tjTabs" role="tablist"></div><div class="tj-body" id="tjBody"></div>' +
      '<div class="tj-foot"><button type="button" class="btn pri" id="tjExport">' + I(IC.export) + '<span>تصدير</span></button>' +
      '<button type="button" class="btn tj-desk" id="tjSave">' + I(IC.save) + '<span>حفظ المسودة</span></button>' +
      '<button type="button" class="btn tj-desk" id="tjCopy">' + I(IC.copy) + '<span>نسخ البرومبت</span></button>' +
      '<button type="button" class="btn tj-more" id="tjMore" aria-label="المزيد">' + I(IC.more) + '</button></div>' +
      '<textarea id="tjPromptLive" hidden></textarea></div></div></div>';
    cv = $('#tjCv'); ctx = cv.getContext('2d');
    $('#tjUndo').onclick = () => { endType(); state = C.normalizeFonts(hist.undo(state)); refreshQr().then(() => { renderPanel(); paint(); queueSave(); }); };
    $('#tjRedo').onclick = () => { endType(); state = C.normalizeFonts(hist.redo(state)); refreshQr().then(() => { renderPanel(); paint(); queueSave(); }); };
    $('#tjZm').onclick = () => { userZoom = true; zoom = Math.max(4, zoom - 10); paint(); };
    $('#tjZp').onclick = () => { userZoom = true; zoom = Math.min(180, zoom + 10); paint(); };
    $('#tjSave').onclick = async () => { clearTimeout(saveTimer); const ok = await saveDraft(true); const span = $('#tjSave span'); if (span) { span.textContent = ok ? 'حُفظت المسودة' : 'تعذّر الحفظ'; setTimeout(() => { if (span) span.textContent = 'حفظ المسودة'; }, 1400); } };
    const copyPrompt = async (btn) => {
      const t = C.buildPrompt(state);
      try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
      const span = btn && btn.querySelector('span');
      if (span) { const prev = span.textContent; span.textContent = 'تم النسخ'; setTimeout(() => { span.textContent = prev; }, 1400); }
      else note('تم نسخ البرومبت.');
    };
    $('#tjCopy').onclick = () => copyPrompt($('#tjCopy'));
    $('#tjExport').onclick = (ev) => {
      ev.stopPropagation();
      const pop = openPop($('#tjExport'), '<button type="button" data-x="png">' + I(IC.png) + '<span>PNG</span></button><button type="button" data-x="jpg">' + I(IC.jpg) + '<span>JPG</span></button><button type="button" data-x="pdf">' + I(IC.pdf) + '<span>PDF</span></button>');
      pop.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { closePops(); exportFile(b.dataset.x); }; });
    };
    $('#tjMore').onclick = (ev) => {
      ev.stopPropagation();
      const pop = openPop($('#tjMore'), '<button type="button" id="tjSaveM">' + I(IC.save) + '<span>حفظ المسودة</span></button><button type="button" id="tjCopyM">' + I(IC.copy) + '<span>نسخ البرومبت</span></button>');
      pop.querySelector('#tjSaveM').onclick = () => { closePops(); $('#tjSave').click(); };
      pop.querySelector('#tjCopyM').onclick = async () => { closePops(); await copyPrompt(null); note('تم نسخ البرومبت.'); };
    };
    document.addEventListener('pointerdown', (ev) => {
      if (!ev.target.closest('.tj-pop') && !ev.target.closest('#tjExport') && !ev.target.closest('#tjMore') && !ev.target.closest('[data-more]')) closePops();
    });
    bindCanvas();
    renderPanel();
    window.addEventListener('resize', () => { userZoom = false; paint(); });
  }

  async function init() {
    root = document.getElementById('tjRoot');
    if (!root) return;
    if (!allowed()) {
      root.innerHTML = '<div class="tj-denied"><p>هذا القالب متاح للموارد البشرية ومدير ثمين ومدير النظام فقط.</p></div>';
      return;
    }
    const ok = await ensureAccess();
    if (!ok) {
      root.innerHTML = '<div class="tj-denied"><p>لا تملك صلاحية فتح قالب إعلان وظيفي.</p></div>';
      return;
    }
    if (!started) {
      await loadDraft();
      if (!state.sections) state = Object.assign(C.defaultState(), state, { sections: C.defaultState().sections });
      document.body.classList.add('tj-job-open');
      shell();
      started = true;
    } else {
      document.body.classList.add('tj-job-open');
    }
    if (!window.qrcode) {
      await new Promise((ok) => { const s = document.createElement('script'); s.src = 'assets/thameen-job/qrcode-generator.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
    }
    await loadBase();
    await ensureFonts();
    await loadUsedFonts();
    await refreshQr();
    userZoom = false;
    zoom = 100;
    paint();
    requestAnimationFrame(() => { userZoom = false; paint(); });
  }

  window.ZadThameenJob = {
    init,
    getState: () => state,
    setState: (s) => { state = C.normalizeFonts(s); refreshQr().then(() => { if ($('#tjBody')) renderPanel(); paint(); }); },
    exportFile, paint, fitPreview
  };
  const boot = () => {
    if (location.hash === '#thameen-job') init();
    else document.body.classList.remove('tj-job-open');
  };
  window.addEventListener('hashchange', boot);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
