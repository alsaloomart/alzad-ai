/* محرر قالب إعلان وظيفي داخل إدارة ثمين. */
(function () {
  'use strict';
  const C = window.ZadThameenJobCore, R = window.ZadThameenJobRender;
  if (!C || !R) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    content: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
    conditions: '<path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/>',
    benefits: '<path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 17l.9-5.1L4.8 8.3l5-.7z"/>',
    type: '<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M8.5 19h7"/>',
    colors: '<path d="M12 3.2a8.8 8.8 0 1 0 0 17.6h1.1a2 2 0 0 0 1.5-3.4 2 2 0 0 1 1.5-3.3H18a2.8 2.8 0 0 0 2.8-2.8A8.8 8.8 0 0 0 12 3.2z"/>',
    space: '<path d="M4 4h16v16H4zM8 8h8v8H8z"/>',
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
    save: '<path d="M5 20h14V8.5L15.5 5H5zM8 5v4.5h7M8 20v-6h8v6"/>',
    copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    export: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7M3 3v6h6"/>'
  };

  const DRAFT = 'zad-thameen-job-draft-v1';
  let state = C.defaultState();
  let tab = 'content';
  let zoom = 100;
  let started = false;
  let baseImg = null, qrImg = null, matrix = null;
  let drag = null;
  const hist = C.History(80);
  let root, cv, ctx;

  const snapshot = () => hist.push(state);
  const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) {} };
  const loadDraft = () => { try { const v = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (v && v.conditions) state = v; } catch (e) {} };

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
      try { qrImg = await loadImage(state.qr.image); } catch (e) {}
    } else if (state.qr.link) {
      matrix = R.makeMatrix(state.qr.link);
    }
  }

  function paint() {
    if (!ctx) return;
    const over = C.overflow(state);
    const warn = $('#tjWarn');
    if (warn) {
      warn.hidden = !over.length;
      warn.textContent = over.length ? 'تنبيه: المحتوى يتجاوز المساحة المتاحة في: ' + over.join('، ') + '. لم يُحذف أي نص.' : '';
    }
    const drawn = R.render(ctx, state, { base: baseImg, qrImage: qrImg, matrix, selected: state.selected, handles: true });
    if (warn && drawn && drawn.overflow && drawn.overflow.length) {
      warn.hidden = false;
      warn.textContent = 'تنبيه: المحتوى يتجاوز المساحة المتاحة في: ' + drawn.overflow.join('، ') + '. لم يُحذف أي نص.';
    }
    const prompt = $('#tjPromptLive');
    if (prompt) prompt.value = C.buildPrompt(state);
    if (window.innerWidth <= 900) {
      cv.style.width = 'auto';
      cv.style.height = 'auto';
      cv.style.maxWidth = '100%';
      cv.style.maxHeight = '34vh';
      cv.style.marginInline = 'auto';
    } else {
      cv.style.maxWidth = '';
      cv.style.maxHeight = '';
      cv.style.width = Math.round(cv.parentElement.clientWidth * zoom / 100) + 'px';
    }
  }

  function selectedLabel(id) {
    const map = { job: 'المسمى الوظيفي', conditions: 'صندوق الشروط', benefits: 'صندوق المميزات', condHead: 'عنوان الشروط', benHead: 'عنوان المميزات', email: 'البريد الإلكتروني', qr: 'الباركود' };
    if (map[id]) return map[id];
    const hit = C.findItem(state, id);
    return hit ? hit.item.text || 'بند' : 'المسمى الوظيفي';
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

  function step(label, value, min, max, on) {
    const id = 'tjS' + Math.random().toString(36).slice(2, 7);
    return '<div class="tj-field"><span>' + label + '</span><div class="tj-step"><button type="button" data-step="' + id + '" data-d="-1" aria-label="إنقاص ' + label + '">−</button><input id="' + id + '" type="text" inputmode="numeric" value="' + value + '"><button type="button" data-step="' + id + '" data-d="1" aria-label="زيادة ' + label + '">+</button></div></div>';
  }

  function bindSteps(scope, map) {
    scope.querySelectorAll('[data-step]').forEach((btn) => {
      btn.onclick = () => {
        const inp = scope.querySelector('#' + btn.dataset.step);
        const conf = map[btn.dataset.step] || Object.values(map).find((x) => x.id === btn.dataset.step);
      };
    });
    Object.keys(map).forEach((key) => {
      const conf = map[key];
      const inp = scope.querySelector('#' + conf.id) || [...scope.querySelectorAll('.tj-step input')].find((el) => el.previousElementSibling && el.previousElementSibling.dataset);
    });
    scope.querySelectorAll('.tj-step').forEach((row) => {
      const inp = row.querySelector('input');
      const conf = map[inp.id];
      if (!conf) return;
      const apply = (n) => {
        n = Math.max(conf.min, Math.min(conf.max, Math.round(Number(n) || 0)));
        inp.value = n;
        snapshot(); conf.set(n); paint(); saveDraft();
      };
      row.querySelectorAll('button').forEach((b) => { b.onclick = () => apply(Number(inp.value) + Number(b.dataset.d) * (conf.step || 1)); });
      inp.onchange = () => apply(inp.value);
    });
  }

  function itemList(key) {
    const title = key === 'conditions' ? 'إظهار القسم' : 'إظهار القسم';
    const add = key === 'conditions' ? 'إضافة شرط' : 'إضافة ميزة';
    const show = key === 'conditions' ? state.showConditions : state.showBenefits;
    return '<label class="tj-switch"><span>' + title + '</span><input type="checkbox" data-sec="' + key + '"' + (show ? ' checked' : '') + '></label>' +
      state[key].map((it, i) => '<div class="tj-row' + (it.hidden ? ' is-off' : '') + '" draggable="true" data-key="' + key + '" data-i="' + i + '" data-id="' + it.id + '">' +
        '<button type="button" class="tj-ib" data-drag aria-label="سحب لإعادة الترتيب">' + I(IC.drag) + '</button>' +
        '<input type="text" value="' + esc(it.text) + '" data-text="' + it.id + '" aria-label="نص البند">' +
        '<button type="button" class="tj-ib" data-hide="' + it.id + '" aria-label="' + (it.hidden ? 'إظهار البند' : 'إخفاء البند') + '">' + I(it.hidden ? IC.eyeoff : IC.eye) + '</button>' +
        '<div class="tj-menu"><button type="button" class="tj-ib" data-more="' + it.id + '" aria-label="المزيد">' + I(IC.more) + '</button></div></div>').join('') +
      '<button type="button" class="btn tj-add" data-add="' + key + '">' + I(IC.plus) + '<span>' + add + '</span></button>';
  }

  function typePanel() {
    const st = C.styleTarget(state, state.selected) || state.styles.job;
    const hit = C.findItem(state, state.selected);
    return '<div class="tj-field"><span>العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? '<div class="tj-seg" id="tjApply"><button type="button" data-all="0" aria-pressed="' + (!state.applyAll) + '">هذا البند</button><button type="button" data-all="1" aria-pressed="' + (!!state.applyAll) + '">جميع بنود القسم</button></div>' : '') +
      '<label class="tj-field"><span>نوع الخط</span><select id="tjFont"><option>Itf Huwiya Arabic</option></select></label>' +
      step('حجم الخط', st.size, 12, 120) +
      '<label class="tj-field"><span>سماكة الخط</span><select id="tjWeight"><option value="300">خفيف</option><option value="400">عادي</option><option value="500">متوسط</option><option value="700">عريض</option><option value="900">عريض جدًا</option></select></label>' +
      step('شفافية النص', st.opacity, 0, 100) +
      step('تباعد الحروف', st.tracking, 0, 12) +
      step('تباعد الأسطر', Math.round(st.leading * 100), 80, 200) +
      step('تباعد الفقرات والبنود', st.para, 0, 40) +
      '<div class="tj-field"><span>محاذاة النص</span><div class="tj-seg" id="tjAlign"><button type="button" data-a="right">يمين</button><button type="button" data-a="center">وسط</button><button type="button" data-a="left">يسار</button></div></div>' +
      '<div class="tj-field"><span>المحاذاة العمودية</span><div class="tj-seg" id="tjValign"><button type="button" data-a="top">أعلى</button><button type="button" data-a="middle">وسط</button><button type="button" data-a="bottom">أسفل</button></div></div>' +
      '<div class="tj-field"><span>اتجاه الكتابة</span><div class="tj-seg" id="tjDir"><button type="button" data-a="rtl">يمين إلى يسار</button><button type="button" data-a="ltr">يسار إلى يمين</button></div></div>';
  }

  function colorPanel() {
    const st = C.styleTarget(state, state.selected);
    const box = state.boxes[state.selected];
    return '<div class="tj-field"><span>العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (st ? '<div class="cpick"><span class="cpl">لون النص</span><div class="cdots" id="tjTextCol" role="radiogroup" aria-label="لون النص"></div></div>' : '') +
      (box && box.fill && box.fill !== 'transparent' ? '<div class="cpick"><span class="cpl">لون الصندوق</span><div class="cdots" id="tjBoxCol" role="radiogroup" aria-label="لون الصندوق"></div></div>' : '') +
      '<div class="cpick"><span class="cpl">لون النقاط</span><div class="cdots" id="tjDotCol" role="radiogroup" aria-label="لون النقاط"></div></div>' +
      '<p class="dlnote">ألوان الهوية المقفلة في الخلفية والشعار والعنوان التسويقي لا تُعدَّل.</p>';
  }

  function activeBox() {
    if (state.boxes[state.selected]) return state.boxes[state.selected];
    const hit = C.findItem(state, state.selected);
    return hit ? state.boxes[hit.key] : state.boxes.job;
  }

  function spacePanel() {
    const hit = C.findItem(state, state.selected);
    const box = activeBox();
    return '<div class="tj-field"><span>العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? step('إزاحة البند أفقيًا', hit.item.dx || 0, -80, 80) + step('إزاحة البند عموديًا', hit.item.dy || 0, -80, 80) : '') +
      step('هامش داخلي أعلى', box.padT, 0, 80) +
      step('هامش داخلي يمين', box.padR, 0, 80) +
      step('هامش داخلي أسفل', box.padB, 0, 80) +
      step('هامش داخلي يسار', box.padL, 0, 80) +
      step('هامش خارجي أعلى', box.marT, 0, 80) +
      step('هامش خارجي يمين', box.marR, 0, 80) +
      step('هامش خارجي أسفل', box.marB, 0, 80) +
      step('هامش خارجي يسار', box.marL, 0, 80) +
      step('المسافة بين الصندوقين', state.gaps.boxes, 8, 80) +
      step('المسافة بين العنوان والبنود', state.gaps.headToItems, 8, 80) +
      step('المسافة بين النقطة والنص', state.bullets.gap, 4, 40) +
      step('حجم النقاط', state.bullets.size, 8, 40) +
      '<div class="tj-field"><span>شكل النقاط</span><div class="tj-seg" id="tjShape"><button type="button" data-a="square">مربع</button><button type="button" data-a="circle">دائرة</button><button type="button" data-a="diamond">معيّن</button></div></div>';
  }

  function boxPanel() {
    const hit = C.findItem(state, state.selected);
    const box = activeBox();
    return '<div class="tj-field"><span>العنصر المحدد</span><select id="tjSel">' + elementOptions() + '</select></div>' +
      '<button type="button" class="btn" id="tjResetEl">' + I(IC.reset) + '<span>إعادة ضبط العنصر</span></button>' +
      (hit ? step('إزاحة البند أفقيًا', hit.item.dx || 0, -80, 80) + step('إزاحة البند عموديًا', hit.item.dy || 0, -80, 80) : '') +
      '<div class="tj-seg" id="tjAuto"><button type="button" data-a="1" aria-pressed="' + (!!box.auto) + '">أبعاد تلقائية</button><button type="button" data-a="0" aria-pressed="' + (!box.auto) + '">أبعاد يدوية</button></div>' +
      step('الموضع أفقيًا', box.x, 0, 1440) +
      step('الموضع عموديًا', box.y, 0, 2560) +
      step('العرض', box.w, 40, 1440) +
      step('الارتفاع', box.h, 40, 1200) +
      '<p class="dlnote">يمكن سحب العنصر وتغيير أبعاده من المعاينة بالماوس أو اللمس.</p>';
  }

  function bodyHtml() {
    if (tab === 'content') {
      return '<label class="tj-field"><span>المسمى الوظيفي</span><input id="tjJob" type="text" value="' + esc(state.jobTitle) + '"></label>' +
        '<label class="tj-switch"><span>إظهار المسمى الوظيفي</span><input id="tjShowJob" type="checkbox"' + (state.showJob ? ' checked' : '') + '></label>' +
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
      return '<label class="tj-field"><span>البريد الإلكتروني</span><input id="tjEmail" type="email" dir="ltr" value="' + esc(state.email) + '"></label>' +
        (bad ? '<p class="tj-err">صيغة البريد الإلكتروني غير صحيحة.</p>' : '') +
        '<label class="tj-switch"><span>إظهار البريد الإلكتروني</span><input id="tjShowEmail" type="checkbox"' + (state.showEmail ? ' checked' : '') + '></label>' +
        '<div class="tj-field"><span>الباركود</span><div class="tj-seg"><button type="button" class="btn" id="tjQrUp">' + I('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>') + '<span>رفع صورة</span></button><button type="button" class="btn" id="tjQrMake">' + I(IC.mailqr) + '<span>توليد من رابط</span></button></div>' +
        '<input id="tjQrFile" type="file" accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg" hidden>' +
        '<input id="tjQrLink" type="url" dir="ltr" placeholder="https://" value="' + esc(state.qr.link) + '"></div>' +
        (state.qr.image || state.qr.link ? '<p class="dlnote">المعاينة ظاهرة في التصميم.</p><button type="button" class="btn" id="tjQrReplace">استبدال الباركود</button><button type="button" class="btn" id="tjQrClear">حذف الباركود</button>' : '') +
        '<label class="tj-switch"><span>إظهار الباركود</span><input id="tjShowQr" type="checkbox"' + (state.showQr ? ' checked' : '') + '></label>';
    }
    return ['showJob', 'showConditions', 'showBenefits', 'showEmail', 'showQr'].map((k) => {
      const lab = { showJob: 'المسمى الوظيفي', showConditions: 'قسم الشروط', showBenefits: 'قسم المميزات', showEmail: 'البريد الإلكتروني', showQr: 'الباركود' }[k];
      return '<label class="tj-switch"><span>' + lab + '</span><input type="checkbox" data-vis="' + k + '"' + (state[k] ? ' checked' : '') + '></label>';
    }).join('') + state.conditions.map((it) => '<label class="tj-switch"><span>شرط: ' + esc(it.text) + '</span><input type="checkbox" data-item="' + it.id + '"' + (!it.hidden ? ' checked' : '') + '></label>').join('') +
      state.benefits.map((it) => '<label class="tj-switch"><span>ميزة: ' + esc(it.text) + '</span><input type="checkbox" data-item="' + it.id + '"' + (!it.hidden ? ' checked' : '') + '></label>').join('');
  }

  function fillColors(id, current, onPick) {
    const g = document.getElementById(id);
    if (!g || !window.ZadColorFX) return;
    const extras = [
      ['#325140', 'أخضر داكن ثمين'], ['#5F8671', 'أخضر ثمين'], ['#1E2859', 'كحلي ثمين'],
      ['#F8981C', 'برتقالي ثمين'], ['#B71F25', 'أحمر ثمين'], ['#7C87A1', 'رصاصي ثمين']
    ];
    g.innerHTML = extras.map(([hex, lab]) => '<button type="button" class="cdot sm" data-c="' + hex + '" role="radio" aria-checked="' + (current === hex) + '"><i style="background:' + hex + '"></i><span>' + lab + '</span></button>').join('');
    ZadColorFX.upgrade(g, { onChange: (st) => { if (st.mode === 'grad') onPick('grad', st); else onPick(st.hex || st.key, st); } });
  }

  function bindBody() {
    const body = $('#tjBody');
    const sel = $('#tjSel');
    if (sel) sel.onchange = () => { state.selected = sel.value; renderPanel(); paint(); };
    const reset = $('#tjResetEl');
    if (reset) reset.onclick = () => { snapshot(); C.resetElement(state, state.selected); renderPanel(); paint(); saveDraft(); };
    const job = $('#tjJob');
    if (job) job.oninput = () => { state.jobTitle = job.value; paint(); saveDraft(); };
    const sj = $('#tjShowJob');
    if (sj) sj.onchange = () => { snapshot(); state.showJob = sj.checked; paint(); saveDraft(); };
    const restore = $('#tjRestore');
    if (restore) restore.onclick = () => { snapshot(); state = C.defaultState(); refreshQr().then(() => { renderPanel(); paint(); saveDraft(); }); };
    body.querySelectorAll('[data-sec]').forEach((el) => { el.onchange = () => { snapshot(); if (el.dataset.sec === 'conditions') state.showConditions = el.checked; else state.showBenefits = el.checked; paint(); saveDraft(); }; });
    body.querySelectorAll('[data-text]').forEach((el) => { el.oninput = () => { const hit = C.findItem(state, el.dataset.text); if (hit) hit.item.text = el.value; paint(); saveDraft(); }; });
    body.querySelectorAll('[data-hide]').forEach((el) => { el.onclick = () => { snapshot(); C.toggleItem(state, el.dataset.hide); renderPanel(); paint(); saveDraft(); }; });
    body.querySelectorAll('[data-add]').forEach((el) => { el.onclick = () => { snapshot(); C.addItem(state, el.dataset.add); renderPanel(); paint(); saveDraft(); }; });
    body.querySelectorAll('[data-more]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        body.querySelectorAll('.tj-pop').forEach((p) => p.remove());
        const pop = document.createElement('div');
        pop.className = 'tj-pop';
        pop.innerHTML = '<button type="button" data-fmt>تنسيق</button><button type="button" data-dup>تكرار</button><button type="button" data-del>حذف</button>';
        el.parentElement.appendChild(pop);
        pop.querySelector('[data-fmt]').onclick = () => { state.selected = el.dataset.more; tab = 'type'; renderPanel(); paint(); };
        pop.querySelector('[data-dup]').onclick = () => { snapshot(); C.duplicateItem(state, el.dataset.more); renderPanel(); paint(); saveDraft(); };
        pop.querySelector('[data-del]').onclick = () => { snapshot(); C.removeItem(state, el.dataset.more); renderPanel(); paint(); saveDraft(); };
      };
    });
    bindDrag(body);
    const email = $('#tjEmail');
    if (email) email.oninput = () => { state.email = email.value; renderPanel(); paint(); saveDraft(); };
    const se = $('#tjShowEmail'); if (se) se.onchange = () => { snapshot(); state.showEmail = se.checked; paint(); saveDraft(); };
    const sq = $('#tjShowQr'); if (sq) sq.onchange = () => { snapshot(); state.showQr = sq.checked; paint(); saveDraft(); };
    const up = $('#tjQrUp'); const file = $('#tjQrFile');
    if (up && file) up.onclick = () => file.click();
    if (file) file.onchange = () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const ok = /image\/(png|jpeg|svg\+xml)/.test(f.type) || /\.(png|jpe?g|svg)$/i.test(f.name);
      if (!ok) return;
      const rd = new FileReader();
      rd.onload = () => { snapshot(); state.qr.image = String(rd.result); state.qr.name = f.name; state.qr.mode = 'image'; refreshQr().then(() => { renderPanel(); paint(); saveDraft(); }); };
      rd.readAsDataURL(f);
    };
    const make = $('#tjQrMake');
    if (make) make.onclick = () => {
      const link = ($('#tjQrLink') || {}).value || '';
      if (!/^https?:\/\//i.test(link)) return;
      snapshot(); state.qr.link = link; state.qr.image = ''; state.qr.mode = 'link';
      refreshQr().then(() => { renderPanel(); paint(); saveDraft(); });
    };
    const repl = $('#tjQrReplace');
    if (repl && file) repl.onclick = () => file.click();
    const clr = $('#tjQrClear');
    if (clr) clr.onclick = () => { snapshot(); state.qr = { mode: '', link: '', image: '', name: '' }; refreshQr().then(() => { renderPanel(); paint(); saveDraft(); }); };
    body.querySelectorAll('[data-vis]').forEach((el) => { el.onchange = () => { snapshot(); state[el.dataset.vis] = el.checked; paint(); saveDraft(); }; });
    body.querySelectorAll('[data-item]').forEach((el) => { el.onchange = () => { const hit = C.findItem(state, el.dataset.item); if (hit) { snapshot(); hit.item.hidden = !el.checked; paint(); saveDraft(); } }; });
    const font = $('#tjFont'); if (font) font.onchange = () => { snapshot(); C.applyStyle(state, state.selected, { font: font.value }, state.applyAll); paint(); };
    const weight = $('#tjWeight');
    if (weight) { weight.value = String((C.styleTarget(state, state.selected) || {}).weight || 700); weight.onchange = () => { snapshot(); C.applyStyle(state, state.selected, { weight: Number(weight.value) }, state.applyAll); paint(); }; }
    const apply = $('#tjApply');
    if (apply) apply.querySelectorAll('button').forEach((b) => { b.onclick = () => { state.applyAll = b.dataset.all === '1'; renderPanel(); }; });
    const align = $('#tjAlign'); if (align) align.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { align: b.dataset.a }, state.applyAll); paint(); }; });
    const valign = $('#tjValign'); if (valign) valign.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { valign: b.dataset.a }, state.applyAll); paint(); }; });
    const dir = $('#tjDir'); if (dir) dir.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); C.applyStyle(state, state.selected, { dir: b.dataset.a }, state.applyAll); paint(); }; });
    const shape = $('#tjShape'); if (shape) shape.querySelectorAll('button').forEach((b) => { b.onclick = () => { snapshot(); state.bullets.shape = b.dataset.a; paint(); saveDraft(); }; });
    const auto = $('#tjAuto');
    if (auto) auto.querySelectorAll('button').forEach((b) => { b.onclick = () => { const box = state.boxes[state.selected]; if (box) { snapshot(); box.auto = b.dataset.a === '1'; renderPanel(); paint(); } }; });

    const st = C.styleTarget(state, state.selected);
    const hitItem = C.findItem(state, state.selected);
    const box = activeBox();
    const map = {};
    body.querySelectorAll('.tj-step input').forEach((inp, idx) => {
      const label = inp.closest('.tj-field').querySelector('span').textContent;
      map[inp.id] = { id: inp.id, min: 0, max: 2560, step: 1, set: () => {} };
      if (label === 'حجم الخط' && st) Object.assign(map[inp.id], { min: 12, max: 120, set: (n) => C.applyStyle(state, state.selected, { size: n }, state.applyAll) });
      if (label === 'شفافية النص' && st) Object.assign(map[inp.id], { min: 0, max: 100, set: (n) => C.applyStyle(state, state.selected, { opacity: n }, state.applyAll) });
      if (label === 'تباعد الحروف' && st) Object.assign(map[inp.id], { min: 0, max: 12, set: (n) => C.applyStyle(state, state.selected, { tracking: n }, state.applyAll) });
      if (label === 'تباعد الأسطر' && st) Object.assign(map[inp.id], { min: 80, max: 200, set: (n) => C.applyStyle(state, state.selected, { leading: n / 100 }, state.applyAll) });
      if (label === 'تباعد الفقرات والبنود' && st) Object.assign(map[inp.id], { min: 0, max: 40, set: (n) => { C.applyStyle(state, state.selected, { para: n }, state.applyAll); state.gaps.itemGap = n || state.gaps.itemGap; } });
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
      if (label === 'المسافة بين الصندوقين') Object.assign(map[inp.id], { min: 8, max: 80, set: (n) => { state.gaps.boxes = n; } });
      if (label === 'المسافة بين العنوان والبنود') Object.assign(map[inp.id], { min: 8, max: 80, set: (n) => { state.gaps.headToItems = n; } });
      if (label === 'المسافة بين النقطة والنص') Object.assign(map[inp.id], { min: 4, max: 40, set: (n) => { state.bullets.gap = n; } });
      if (label === 'حجم النقاط') Object.assign(map[inp.id], { min: 8, max: 40, set: (n) => { state.bullets.size = n; } });
      if (label === 'الموضع أفقيًا') Object.assign(map[inp.id], { min: 0, max: 1440, set: (n) => { box.x = n; box.auto = false; } });
      if (label === 'الموضع عموديًا') Object.assign(map[inp.id], { min: 0, max: 2560, set: (n) => { box.y = n; } });
      if (label === 'العرض') Object.assign(map[inp.id], { min: 40, max: 1440, set: (n) => { box.w = n; if (state.selected === 'qr') box.h = n; box.auto = false; } });
      if (label === 'الارتفاع') Object.assign(map[inp.id], { min: 40, max: 1200, set: (n) => { box.h = n; if (state.selected === 'qr') box.w = n; box.auto = false; } });
    });
    bindSteps(body, map);

    if (tab === 'colors') {
      const cur = st ? st.color : '#1E2859';
      fillColors('tjTextCol', cur, (hex, stPick) => { snapshot(); if (hex === 'grad') C.applyStyle(state, state.selected, { colorGrad: { ang: stPick.ang, span: stPick.span } }, state.applyAll); else C.applyStyle(state, state.selected, { color: hex, colorGrad: null }, state.applyAll); paint(); saveDraft(); });
      fillColors('tjBoxCol', box.fill, (hex, stPick) => { if (!state.boxes[state.selected] && !C.findItem(state, state.selected)) return; snapshot(); if (hex === 'grad') box.fillGrad = { ang: stPick.ang, span: stPick.span }; else { box.fill = hex; box.fillGrad = null; } paint(); saveDraft(); });
      fillColors('tjDotCol', state.bullets.color, (hex, stPick) => { snapshot(); if (hex === 'grad') state.bullets.colorGrad = { ang: stPick.ang, span: stPick.span }; else { state.bullets.color = hex; state.bullets.colorGrad = null; } paint(); saveDraft(); });
    }
  }

  function bindDrag(body) {
    body.querySelectorAll('.tj-row').forEach((row) => {
      row.ondragstart = (e) => { drag = { key: row.dataset.key, i: Number(row.dataset.i) }; e.dataTransfer.setData('text/plain', row.dataset.id); };
      row.ondragover = (e) => e.preventDefault();
      row.ondrop = (e) => {
        e.preventDefault();
        if (!drag) return;
        snapshot();
        C.moveItem(state, drag.key, drag.i, Number(row.dataset.i));
        drag = null; renderPanel(); paint(); saveDraft();
      };
      let sy = 0, from = -1;
      row.addEventListener('touchstart', (e) => { from = Number(row.dataset.i); sy = e.touches[0].clientY; }, { passive: true });
      row.addEventListener('touchend', (e) => {
        const dy = (e.changedTouches[0].clientY - sy);
        if (Math.abs(dy) < 28) return;
        const to = Math.max(0, Math.min(state[row.dataset.key].length - 1, from + (dy > 0 ? 1 : -1)));
        snapshot(); C.moveItem(state, row.dataset.key, from, to); renderPanel(); paint(); saveDraft();
      });
    });
  }

  function renderPanel() {
    $('#tjTabs').innerHTML = C.TABS.map((t) => '<button type="button" class="tj-tab" role="tab" data-tab="' + t.id + '" aria-selected="' + (tab === t.id) + '">' + I(IC[t.id]) + '<span>' + t.label + '</span></button>').join('');
    $('#tjTabs').querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; renderPanel(); const on = $('#tjTabs [aria-selected="true"]'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }; });
    $('#tjBody').innerHTML = bodyHtml();
    bindBody();
    if (window.ZadBtnIcons) ZadBtnIcons.decorate($('#tjBody'));
    $('#tjBody').querySelectorAll('.tj-field > span, .tj-switch > span').forEach((lab) => {
      if (lab.querySelector('svg')) return;
      lab.insertAdjacentHTML('afterbegin', I(IC.type));
    });
  }

  function canvasPoint(ev) {
    const r = cv.getBoundingClientRect();
    const src = ev.touches ? ev.touches[0] : ev;
    return { x: (src.clientX - r.left) * (C.W / r.width), y: (src.clientY - r.top) * (C.H / r.height) };
  }

  function bindCanvas() {
    let mode = null, start = null, orig = null, corner = '';
    const nearCorner = (box, p) => {
      const pts = [['nw', box.x, box.y], ['ne', box.x + box.w, box.y], ['sw', box.x, box.y + box.h], ['se', box.x + box.w, box.y + box.h]];
      const hit = pts.find(([, x, y]) => Math.hypot(p.x - x, p.y - y) < 28);
      return hit ? hit[0] : '';
    };
    const down = (ev) => {
      const p = canvasPoint(ev);
      const current = state.boxes[state.selected];
      corner = current ? nearCorner(C.layoutBoxes(state)[state.selected] || current, p) : '';
      if (corner && current) {
        mode = 'resize'; start = p; orig = { x: current.x, y: current.y, w: current.w, h: current.h, id: state.selected };
        snapshot();
        return;
      }
      const id = R.hitTest(state, p.x, p.y);
      if (!id) return;
      state.selected = id;
      const item = C.findItem(state, id);
      const box = state.boxes[id] || (item && state.boxes[item.key]);
      mode = item ? 'item' : 'move'; start = p;
      orig = item ? { dx: item.item.dx || 0, dy: item.item.dy || 0, id: item.item.id } : (box ? { x: box.x, y: box.y, w: box.w, h: box.h, id } : null);
      snapshot(); paint();
      if (['type', 'colors', 'space', 'box'].includes(tab)) renderPanel();
    };
    const move = (ev) => {
      if (!mode || !orig) return;
      const p = canvasPoint(ev);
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
        if (corner.includes('e')) box.w = Math.max(40, Math.round(orig.w + dx));
        if (corner.includes('s')) box.h = Math.max(40, Math.round(orig.h + dy));
        if (corner.includes('w')) { box.w = Math.max(40, Math.round(orig.w - dx)); box.x = Math.round(orig.x + dx); }
        if (corner.includes('n')) { box.h = Math.max(40, Math.round(orig.h - dy)); box.y = Math.round(orig.y + dy); }
        if (orig.id === 'qr') { const s = Math.max(box.w, box.h); box.w = s; box.h = s; }
      } else {
        box.x = Math.round(orig.x + (p.x - start.x));
        box.y = Math.round(orig.y + (p.y - start.y));
      }
      box.auto = false;
      paint();
    };
    const up = () => { mode = null; saveDraft(); };
    cv.addEventListener('mousedown', down);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    cv.addEventListener('touchstart', down, { passive: true });
    cv.addEventListener('touchmove', (e) => { if (mode) e.preventDefault(); move(e); }, { passive: false });
    cv.addEventListener('touchend', up);
  }

  async function exportFile(kind) {
    const out = document.createElement('canvas');
    out.width = C.W; out.height = C.H;
    R.render(out.getContext('2d'), state, { base: baseImg, qrImage: qrImg, matrix });
    if (kind === 'png') {
      if (window.ZadDownloadCanvas) return ZadDownloadCanvas(out, 'thameen-job.png');
      const blob = await new Promise((ok) => out.toBlob(ok, 'image/png'));
      if (window.ZadDownloadBlob) return ZadDownloadBlob(blob, 'thameen-job.png');
      return;
    }
    if (kind === 'jpg') {
      const blob = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.95));
      if (window.ZadDownloadBlob) return ZadDownloadBlob(blob, 'thameen-job.jpg');
    }
    if (kind === 'pdf') {
      await new Promise((ok, no) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const pdf = new jspdf.jsPDF({ orientation: 'portrait', unit: 'px', format: [1440, 2560], compress: true });
      pdf.addImage(out.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 1440, 2560);
      const blob = pdf.output('blob');
      if (window.ZadDownloadBlob) return ZadDownloadBlob(blob, 'thameen-job.pdf');
    }
  }

  function shell() {
    root.innerHTML = '<div class="tj-app" id="tjApp">' +
      '<div class="tj-wrap">' +
      '<div class="tj-stage">' +
      '<div class="tj-toolbar"><div class="tj-tools"><button type="button" class="btn" id="tjUndo">' + I(IC.undo) + '<span>تراجع</span></button><button type="button" class="btn" id="tjRedo">' + I(IC.redo) + '<span>إعادة</span></button></div>' +
      '<div class="tj-zoom"><button type="button" class="btn" id="tjZm" aria-label="تصغير المعاينة">−</button><b id="tjZv">100</b><button type="button" class="btn" id="tjZp" aria-label="تكبير المعاينة">+</button></div></div>' +
      '<p class="tj-warn" id="tjWarn" hidden></p>' +
      '<div class="tj-vp"><canvas class="tj-cv" id="tjCv" width="1440" height="2560" aria-label="معاينة إعلان وظيفي"></canvas></div></div>' +
      '<div class="tj-panel"><div class="tj-tabs" id="tjTabs" role="tablist"></div><div class="tj-body" id="tjBody"></div>' +
      '<div class="tj-foot"><button type="button" class="btn pri" id="tjExport">' + I(IC.export) + '<span>تصدير</span></button>' +
      '<button type="button" class="btn tj-desk" id="tjSave">' + I(IC.save) + '<span>حفظ المسودة</span></button>' +
      '<button type="button" class="btn tj-desk" id="tjCopy">' + I(IC.copy) + '<span>نسخ البرومبت</span></button>' +
      '<button type="button" class="btn tj-more" id="tjMore" aria-label="المزيد">' + I(IC.more) + '</button></div>' +
      '<textarea id="tjPromptLive" hidden></textarea></div></div></div>';
    cv = $('#tjCv'); ctx = cv.getContext('2d');
    $('#tjUndo').onclick = () => { state = hist.undo(state); refreshQr().then(() => { renderPanel(); paint(); }); };
    $('#tjRedo').onclick = () => { state = hist.redo(state); refreshQr().then(() => { renderPanel(); paint(); }); };
    $('#tjZm').onclick = () => { zoom = Math.max(40, zoom - 10); $('#tjZv').textContent = String(zoom); paint(); };
    $('#tjZp').onclick = () => { zoom = Math.min(180, zoom + 10); $('#tjZv').textContent = String(zoom); paint(); };
    $('#tjSave').onclick = () => { saveDraft(); $('#tjSave').querySelector('span').textContent = 'حُفظت المسودة'; setTimeout(() => { const s = $('#tjSave span'); if (s) s.textContent = 'حفظ المسودة'; }, 1200); };
    $('#tjCopy').onclick = async () => { const t = C.buildPrompt(state); try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } };
    $('#tjExport').onclick = () => {
      document.querySelectorAll('.tj-pop').forEach((p) => p.remove());
      const pop = document.createElement('div');
      pop.className = 'tj-pop';
      pop.innerHTML = '<button type="button" data-x="png">PNG</button><button type="button" data-x="jpg">JPG</button><button type="button" data-x="pdf">PDF</button>';
      $('#tjExport').parentElement.appendChild(pop);
      pop.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { pop.remove(); exportFile(b.dataset.x); }; });
    };
    $('#tjMore').onclick = () => {
      const pop = document.createElement('div');
      pop.className = 'tj-pop';
      pop.innerHTML = '<button type="button" id="tjSaveM">حفظ المسودة</button><button type="button" id="tjCopyM">نسخ البرومبت</button>';
      $('#tjMore').parentElement.appendChild(pop);
      pop.querySelector('#tjSaveM').onclick = () => $('#tjSave').click();
      pop.querySelector('#tjCopyM').onclick = () => $('#tjCopy').click();
    };
    bindCanvas();
    renderPanel();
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
      loadDraft();
      shell();
      started = true;
    }
    if (!window.qrcode) {
      await new Promise((ok) => { const s = document.createElement('script'); s.src = 'assets/thameen-job/qrcode-generator.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
    }
    await loadBase();
    try { await document.fonts.load('700 52px "Itf Huwiya Arabic"'); await document.fonts.load('500 34px "Itf Huwiya Arabic"'); } catch (e) {}
    await refreshQr();
    paint();
  }

  window.ZadThameenJob = { init, getState: () => state, setState: (s) => { state = s; paint(); }, exportFile, paint };
  const boot = () => { if (location.hash === '#thameen-job') init(); };
  window.addEventListener('hashchange', boot);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
