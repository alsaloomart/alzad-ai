/* نواة قالب إعلان وظيفي: الحالة الافتراضية، البنود، السجل، البرومبت، والتحقق. */
(function (root) {
  'use strict';

  const W = 1440, H = 2560;
  const FONT = 'TJ Alexandria';
  const FOOTER_TOP = 2167;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const FONT_ALIAS = {
    Alexandria: 'TJ Alexandria',
    Tajawal: 'TJ Tajawal',
    Cairo: 'TJ Cairo'
  };
  const FONTS = [
    { id: 'TJ Alexandria', label: 'Alexandria', weights: [300, 400, 500, 600, 700, 800, 900] },
    { id: 'TJ Tajawal', label: 'Tajawal', weights: [300, 400, 500, 700, 800, 900] },
    { id: 'TJ Cairo', label: 'Cairo', weights: [300, 400, 500, 600, 700, 800, 900] },
    { id: 'Itf Huwiya Arabic', label: 'Itf Huwiya Arabic', weights: [300, 400, 500, 700, 900] }
  ];

  const COLORS = {
    green: '#5F8671',
    pill: '#325140',
    navy: '#1E2859',
    orange: '#F8981C',
    item: '#1E2859',
    white: '#FFFFFF',
    boxL: '#F7F8FA',
    boxR: '#F4F6F8',
    zadBurg: '#951A41',
    zadGold: '#E6B022',
    zadGray: '#928888',
    thOrange: '#F8981C',
    thGreen: '#5F8671',
    thRed: '#B71F25',
    thNavy: '#1E2859',
    thGray: '#7C87A1'
  };

  const TABS = [
    { id: 'content', label: 'المحتوى' },
    { id: 'conditions', label: 'الشروط' },
    { id: 'benefits', label: 'المميزات' },
    { id: 'type', label: 'التايبوغرافي' },
    { id: 'colors', label: 'الألوان' },
    { id: 'space', label: 'التباعد والهوامش' },
    { id: 'box', label: 'الأبعاد والمواضع' },
    { id: 'mailqr', label: 'البريد الإلكتروني والباركود' },
    { id: 'vis', label: 'الإظهار والإخفاء' }
  ];

  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 9);
  }

  function textStyle(over) {
    return Object.assign({
      font: FONT,
      size: 36,
      weight: 700,
      color: COLORS.item,
      opacity: 100,
      tracking: 0,
      leading: 1.25,
      para: 0,
      align: 'right',
      valign: 'middle',
      dir: 'rtl'
    }, over || {});
  }

  function boxStyle(over) {
    return Object.assign({
      x: 0, y: 0, w: 100, h: 100,
      padT: 28, padR: 28, padB: 28, padL: 22,
      marT: 0, marR: 0, marB: 0, marL: 0,
      radius: 42,
      fill: COLORS.boxL,
      auto: true
    }, over || {});
  }

  function sectionStyle(over) {
    return Object.assign({
      headToItems: 108,
      itemGap: 53,
      bullets: { size: 22, color: COLORS.orange, shape: 'square', gap: 16 }
    }, over || {});
  }

  function item(text, over) {
    return Object.assign({
      id: uid('it'),
      text: text || '',
      hidden: false,
      style: textStyle({ size: 31, weight: 600 }),
      dx: 0,
      dy: 0
    }, over || {});
  }

  function defaultState() {
    return {
      jobTitle: 'سائق',
      showJob: true,
      showConditions: true,
      showBenefits: true,
      showEmail: true,
      showQr: true,
      email: 'HR.ALZAAD@ORG.SA',
      qr: { mode: '', link: '', image: '', name: '' },
      conditions: [
        item('سعودي الجنسية', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) }),
        item('يحمل رخصة سارية', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) }),
        item('متفرغ', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) }),
        item('لديه القدرة على تحمل السفر', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) })
      ],
      benefits: [
        item('راتب شهري 3000 ريال', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) }),
        item('التسجيل في التأمينات الاجتماعية', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) }),
        item('توفير سكن داخل مقر العمل للعزاب', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) })
      ],
      styles: {
        job: textStyle({ size: 50, weight: 500, color: COLORS.white, align: 'center' }),
        condHead: textStyle({ size: 46, weight: 600, color: COLORS.white, align: 'center' }),
        benHead: textStyle({ size: 46, weight: 600, color: COLORS.white, align: 'center' }),
        email: textStyle({ size: 50, weight: 400, color: COLORS.white, align: 'right', dir: 'ltr' })
      },
      boxes: {
        job: boxStyle({ x: 719, y: 1047, w: 542, h: 120, radius: 28, fill: COLORS.pill, padT: 12, padR: 20, padB: 12, padL: 20, auto: false }),
        conditions: boxStyle({ x: 742, y: 1458, w: 620, h: 598, fill: COLORS.boxR, padR: 44, auto: true }),
        benefits: boxStyle({ x: 88, y: 1458, w: 620, h: 598, fill: COLORS.boxL, padR: 44, auto: true }),
        condHead: boxStyle({ x: 886, y: 1428, w: 332, h: 82, radius: 22, fill: COLORS.navy, padT: 8, padR: 12, padB: 8, padL: 12, auto: false }),
        benHead: boxStyle({ x: 232, y: 1428, w: 332, h: 82, radius: 22, fill: COLORS.navy, padT: 8, padR: 12, padB: 8, padL: 12, auto: false }),
        email: boxStyle({ x: 690, y: 2334, w: 590, h: 78, radius: 0, fill: 'transparent', padT: 0, padR: 0, padB: 0, padL: 0, auto: false }),
        qr: boxStyle({ x: 128, y: 2210, w: 247, h: 236, radius: 36, fill: 'transparent', padT: 14, padR: 14, padB: 14, padL: 14, auto: false })
      },
      sections: {
        conditions: sectionStyle(),
        benefits: sectionStyle()
      },
      gaps: { boxes: 34 },
      selected: 'job',
      applyAll: false
    };
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function visibleItems(list) {
    return (list || []).filter((it) => it && !it.hidden && String(it.text || '').trim());
  }

  function emailOk(v) {
    const s = String(v || '').trim();
    return !s || EMAIL_RE.test(s);
  }

  function findItem(state, id) {
    for (const key of ['conditions', 'benefits']) {
      const i = state[key].findIndex((it) => it.id === id);
      if (i >= 0) return { key, i, item: state[key][i] };
    }
    return null;
  }

  function sectionOf(state, id) {
    if (id === 'conditions' || id === 'condHead') return 'conditions';
    if (id === 'benefits' || id === 'benHead') return 'benefits';
    const hit = findItem(state, id);
    return hit ? hit.key : null;
  }

  function addItem(state, key, text) {
    const sample = state[key][0];
    const it = item(text || (key === 'conditions' ? 'شرط جديد' : 'ميزة جديدة'), { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) });
    if (sample && sample.style) it.style = clone(sample.style);
    state[key].push(it);
    return it;
  }

  function removeItem(state, id) {
    const hit = findItem(state, id);
    if (!hit) return null;
    const [removed] = state[hit.key].splice(hit.i, 1);
    return { key: hit.key, index: hit.i, item: removed };
  }

  function duplicateItem(state, id) {
    const hit = findItem(state, id);
    if (!hit) return null;
    const copy = clone(hit.item);
    copy.id = uid('it');
    state[hit.key].splice(hit.i + 1, 0, copy);
    return copy;
  }

  function moveItem(state, key, from, to) {
    const list = state[key];
    if (!list || from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return false;
    const [it] = list.splice(from, 1);
    list.splice(to, 0, it);
    return true;
  }

  function toggleItem(state, id) {
    const hit = findItem(state, id);
    if (!hit) return null;
    hit.item.hidden = !hit.item.hidden;
    return hit.item;
  }

  function canonFont(id) {
    return FONT_ALIAS[id] || id || FONT;
  }

  function nearestWeight(font, current) {
    const weights = weightsFor(canonFont(font));
    const want = Number(current) || 400;
    if (weights.includes(want)) return want;
    return weights.reduce((best, w) => Math.abs(w - want) < Math.abs(best - want) ? w : best, weights[0]);
  }

  function styleTarget(state, id) {
    if (!id) id = state.selected;
    if (id === 'qr') return null;
    if (state.styles[id]) return state.styles[id];
    if (id === 'conditions' || id === 'benefits') {
      const first = (state[id] || []).find((it) => it && it.style) || null;
      return first ? first.style : null;
    }
    const hit = findItem(state, id);
    return hit ? hit.item.style : null;
  }

  function applyStyle(state, id, patch, all) {
    if (!id) id = state.selected;
    if (id === 'qr') return;
    if (patch) {
      patch = Object.assign({}, patch);
      delete patch.color;
      delete patch.colorGrad;
      if (patch.font) patch.font = canonFont(patch.font);
    }
    if (id === 'conditions' || id === 'benefits') {
      state[id].forEach((it) => Object.assign(it.style, patch));
      return;
    }
    const hit = findItem(state, id);
    if (hit && all) {
      state[hit.key].forEach((it) => Object.assign(it.style, patch));
      return;
    }
    const st = styleTarget(state, id);
    if (st) Object.assign(st, patch);
  }

  function lockTextColors(state) {
    const d = defaultState();
    if (!state || !state.styles) return state;
    Object.keys(d.styles).forEach((key) => {
      if (!state.styles[key]) state.styles[key] = clone(d.styles[key]);
      state.styles[key].color = d.styles[key].color;
      state.styles[key].colorGrad = null;
    });
    ['conditions', 'benefits'].forEach((key) => {
      (state[key] || []).forEach((it) => {
        if (!it.style) it.style = textStyle({ size: 31, weight: 600, leading: 1.48 });
        it.style.color = COLORS.item;
        it.style.colorGrad = null;
      });
    });
    return state;
  }

  function normalizeFonts(state) {
    const walk = (st) => { if (st && st.font) st.font = canonFont(st.font); };
    if (!state || !state.styles) return state;
    Object.keys(state.styles).forEach((k) => walk(state.styles[k]));
    ['conditions', 'benefits'].forEach((key) => (state[key] || []).forEach((it) => walk(it && it.style)));
    return lockTextColors(state);
  }

  function asBool(v, fallback) {
    return typeof v === 'boolean' ? v : fallback;
  }

  function asText(v, fallback) {
    return typeof v === 'string' ? v : fallback;
  }

  function asNum(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function mergeGrad(raw) {
    if (raw == null) return raw === null ? null : undefined;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    return { ang: asNum(raw.ang, 0), span: asNum(raw.span, 58) };
  }

  function mergeStyle(raw, fallback) {
    const st = textStyle(fallback);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return st;
    if (typeof raw.font === 'string' && raw.font) st.font = canonFont(raw.font);
    st.size = asNum(raw.size, st.size);
    st.weight = asNum(raw.weight, st.weight);
    if (typeof raw.color === 'string') st.color = raw.color;
    st.opacity = asNum(raw.opacity, st.opacity);
    st.tracking = asNum(raw.tracking, st.tracking);
    st.leading = asNum(raw.leading, st.leading);
    st.para = asNum(raw.para, st.para);
    if (typeof raw.align === 'string') st.align = raw.align;
    if (typeof raw.valign === 'string') st.valign = raw.valign;
    if (typeof raw.dir === 'string') st.dir = raw.dir;
    if (Object.prototype.hasOwnProperty.call(raw, 'colorGrad')) {
      const grad = mergeGrad(raw.colorGrad);
      if (grad !== undefined) st.colorGrad = grad;
    }
    return st;
  }

  function mergeBox(raw, fallback) {
    const box = boxStyle(fallback);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return box;
    ['x', 'y', 'w', 'h', 'padT', 'padR', 'padB', 'padL', 'marT', 'marR', 'marB', 'marL', 'radius'].forEach((k) => {
      box[k] = asNum(raw[k], box[k]);
    });
    if (typeof raw.fill === 'string') box.fill = raw.fill;
    box.auto = asBool(raw.auto, box.auto);
    if (Object.prototype.hasOwnProperty.call(raw, 'fillGrad')) {
      const grad = mergeGrad(raw.fillGrad);
      if (grad !== undefined) box.fillGrad = grad;
    }
    return clampBox(box);
  }

  function mergeSection(raw, fallback) {
    const section = sectionStyle(fallback);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return section;
    section.headToItems = asNum(raw.headToItems, section.headToItems);
    section.itemGap = asNum(raw.itemGap, section.itemGap);
    const bullets = raw.bullets && typeof raw.bullets === 'object' && !Array.isArray(raw.bullets) ? raw.bullets : {};
    section.bullets.size = asNum(bullets.size, section.bullets.size);
    if (typeof bullets.color === 'string') section.bullets.color = bullets.color;
    if (typeof bullets.shape === 'string') section.bullets.shape = bullets.shape;
    section.bullets.gap = asNum(bullets.gap, section.bullets.gap);
    if (Object.prototype.hasOwnProperty.call(bullets, 'colorGrad')) {
      const grad = mergeGrad(bullets.colorGrad);
      if (grad !== undefined) section.bullets.colorGrad = grad;
    }
    return section;
  }

  function mergeItem(raw) {
    const base = item('', { style: textStyle({ size: 31, weight: 600, leading: 1.48 }) });
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    if (typeof raw.id === 'string' && raw.id) base.id = raw.id;
    base.text = asText(raw.text, '');
    base.hidden = !!raw.hidden;
    base.style = mergeStyle(raw.style, { size: 31, weight: 600, leading: 1.48 });
    base.dx = asNum(raw.dx, 0);
    base.dy = asNum(raw.dy, 0);
    return base;
  }

  /** يطبّع مسودة محفوظة بشكل ناقص أو تالف إلى حالة صالحة. التعقيد O(k) لعدد البنود والمفاتيح k. */
  function normalizeDraft(raw) {
    const d = defaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return normalizeFonts(d);
    d.jobTitle = asText(raw.jobTitle, d.jobTitle);
    d.email = asText(raw.email, d.email);
    d.showJob = asBool(raw.showJob, d.showJob);
    d.showConditions = asBool(raw.showConditions, d.showConditions);
    d.showBenefits = asBool(raw.showBenefits, d.showBenefits);
    d.showEmail = asBool(raw.showEmail, d.showEmail);
    d.showQr = asBool(raw.showQr, d.showQr);
    d.applyAll = asBool(raw.applyAll, d.applyAll);
    if (typeof raw.selected === 'string' && raw.selected) d.selected = raw.selected;
    const qr = raw.qr && typeof raw.qr === 'object' && !Array.isArray(raw.qr) ? raw.qr : {};
    d.qr = {
      mode: asText(qr.mode, ''),
      link: asText(qr.link, ''),
      image: asText(qr.image, ''),
      name: asText(qr.name, '')
    };
    if (Array.isArray(raw.conditions)) d.conditions = raw.conditions.map(mergeItem);
    if (Array.isArray(raw.benefits)) d.benefits = raw.benefits.map(mergeItem);
    const styles = raw.styles && typeof raw.styles === 'object' && !Array.isArray(raw.styles) ? raw.styles : {};
    Object.keys(d.styles).forEach((key) => { d.styles[key] = mergeStyle(styles[key], d.styles[key]); });
    const boxes = raw.boxes && typeof raw.boxes === 'object' && !Array.isArray(raw.boxes) ? raw.boxes : {};
    Object.keys(d.boxes).forEach((key) => { d.boxes[key] = mergeBox(boxes[key], d.boxes[key]); });
    const sections = raw.sections && typeof raw.sections === 'object' && !Array.isArray(raw.sections) ? raw.sections : {};
    d.sections.conditions = mergeSection(sections.conditions, d.sections.conditions);
    d.sections.benefits = mergeSection(sections.benefits, d.sections.benefits);
    const gaps = raw.gaps && typeof raw.gaps === 'object' ? raw.gaps : {};
    d.gaps.boxes = asNum(gaps.boxes, d.gaps.boxes);
    const walk = (st) => { if (st && st.font) st.font = canonFont(st.font); };
    Object.keys(d.styles).forEach((k) => walk(d.styles[k]));
    ['conditions', 'benefits'].forEach((key) => (d[key] || []).forEach((it) => walk(it && it.style)));
    return d;
  }

  function resetElement(state, id) {
    const d = defaultState();
    if (state.styles[id]) state.styles[id] = clone(d.styles[id]);
    if (state.boxes[id]) state.boxes[id] = clone(d.boxes[id]);
    const hit = findItem(state, id);
    if (hit) {
      hit.item.style = textStyle({ size: 31, weight: 600, leading: 1.48 });
      hit.item.dx = 0;
      hit.item.dy = 0;
    }
    const key = sectionOf(state, id);
    if (key && (id === key || id === 'condHead' || id === 'benHead')) {
      state.sections[key] = clone(d.sections[key]);
      state.boxes[key] = clone(d.boxes[key]);
      const head = key === 'conditions' ? 'condHead' : 'benHead';
      state.boxes[head] = clone(d.boxes[head]);
      state.styles[head] = clone(d.styles[head]);
    }
    if (id === 'job') state.showJob = true;
    if (id === 'email') state.showEmail = true;
    if (id === 'qr') state.showQr = true;
    if (id === 'conditions') state.showConditions = true;
    if (id === 'benefits') state.showBenefits = true;
  }

  function clampBox(box) {
    box.w = Math.max(40, Math.min(1440, Math.round(Number(box.w) || 40)));
    box.h = Math.max(40, Math.min(2560, Math.round(Number(box.h) || 40)));
    box.x = Math.max(0, Math.min(1440 - box.w, Math.round(Number(box.x) || 0)));
    box.y = Math.max(0, Math.min(2560 - box.h, Math.round(Number(box.y) || 0)));
    return box;
  }

  function clampStateBoxes(state) {
    Object.keys(state.boxes || {}).forEach((key) => clampBox(state.boxes[key]));
    return state;
  }

  function estimateLines(text, size, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return 1;
    const charW = Math.max(8, size * 0.52);
    let lines = 1, used = 0;
    words.forEach((word) => {
      const w = word.length * charW;
      if (used && used + charW + w > maxW) { lines += 1; used = w; }
      else used += (used ? charW : 0) + w;
    });
    return lines;
  }

  function itemLeading(st) {
    return (st.leading || 1.25) * (st.size || 32);
  }

  function itemRowHeight(it, box, section, lineCount) {
    const st = it.style || textStyle();
    const inner = Math.max(40, box.w - box.padL - box.padR - (section.bullets.size || 18) - (section.bullets.gap || 16));
    const lines = lineCount || estimateLines(it.text, st.size || 32, inner);
    const block = lines * itemLeading(st);
    return Math.ceil(Math.max(block, (section.bullets.size || 18) + 8) + 10 + (st.para || 0));
  }

  function fitGap(gap, rowsH, count, room) {
    const gaps = Math.max(0, count - 1);
    if (!gaps) return gap;
    if (rowsH + gap * gaps <= room) return gap;
    const fitted = Math.floor((room - rowsH) / gaps);
    const floor = Math.min(Math.max(0, gap), 8);
    return Math.max(floor, Math.min(gap, fitted));
  }

  function sectionNeed(state, key, box) {
    const section = state.sections[key];
    const items = visibleItems(state[key]);
    const headH = state.boxes[key === 'conditions' ? 'condHead' : 'benHead'].h;
    let rows = 0;
    items.forEach((it, i) => {
      rows += itemRowHeight(it, box, section);
      if (i) rows += section.itemGap;
    });
    return box.padT + headH * 0.35 + section.headToItems + Math.max(rows, 48) + box.padB;
  }

  function layoutBoxes(state) {
    const boxes = clone(state.boxes);
    Object.keys(boxes).forEach((key) => {
      const box = boxes[key];
      box.x += box.marL - box.marR;
      box.y += box.marT - box.marB;
    });
    const showC = state.showConditions;
    const showB = state.showBenefits;
    if (showC && !showB) {
      const a = boxes.conditions, b = boxes.benefits;
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x + a.w, b.x + b.w);
      boxes.conditions.x = left;
      boxes.conditions.w = right - left;
      boxes.condHead.x = Math.round(left + (right - left - boxes.condHead.w) / 2);
    } else if (showB && !showC) {
      const a = boxes.conditions, b = boxes.benefits;
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x + a.w, b.x + b.w);
      boxes.benefits.x = left;
      boxes.benefits.w = right - left;
      boxes.benHead.x = Math.round(left + (right - left - boxes.benHead.w) / 2);
    }
    ['conditions', 'benefits'].forEach((key) => {
      if (!boxes[key].auto) return;
      const need = sectionNeed(state, key, boxes[key]);
      const maxH = Math.max(120, FOOTER_TOP - 18 - boxes[key].y);
      boxes[key].h = Math.min(maxH, Math.max(598, Math.round(need)));
    });
    ['job', 'condHead', 'benHead', 'email', 'qr'].forEach((key) => {
      const box = boxes[key];
      if (!box || !box.auto) return;
      const d = defaultState().boxes[key];
      if (key === 'qr') {
        box.w = d.w;
        box.h = d.h;
      }
    });
    Object.keys(boxes).forEach((key) => clampBox(boxes[key]));
    return boxes;
  }

  function fitTextBox(box, textW, textH) {
    if (!box || !box.auto) return box;
    box.w = Math.max(40, Math.ceil(textW + (box.padL || 0) + (box.padR || 0)));
    box.h = Math.max(40, Math.ceil(textH + (box.padT || 0) + (box.padB || 0)));
    return clampBox(box);
  }

  function overflow(state) {
    const boxes = layoutBoxes(state);
    const notes = [];
    [['conditions', 'الشروط'], ['benefits', 'المميزات']].forEach(([key, label]) => {
      if (!(key === 'conditions' ? state.showConditions : state.showBenefits)) return;
      const box = boxes[key];
      const section = state.sections[key];
      const items = visibleItems(state[key]);
      const top = box.y + box.padT + section.headToItems;
      let y = top;
      items.forEach((it, i) => {
        y += itemRowHeight(it, box, section);
        if (i < items.length - 1) y += section.itemGap;
      });
      const room = box.h - box.padT - box.padB - section.headToItems;
      const rowsH = items.reduce((sum, it) => sum + itemRowHeight(it, box, section), 0);
      const gap = fitGap(section.itemGap, rowsH, items.length, room);
      const used = rowsH + gap * Math.max(0, items.length - 1);
      if (used > room + 2 || box.y + box.h > FOOTER_TOP - 8) notes.push(label);
    });
    return [...new Set(notes)];
  }

  function buildPrompt(state) {
    const boxes = layoutBoxes(state);
    const fontName = (id) => {
      const hit = FONTS.find((f) => f.id === canonFont(id));
      return hit ? hit.label : id;
    };
    const colorText = (st) => st.colorGrad ? ('تدرج بزاوية ' + (st.colorGrad.ang || 0) + ' وامتداد ' + (st.colorGrad.span == null ? 58 : st.colorGrad.span) + '٪') : st.color;
    const styleLine = (name, st) => name + ': الخط ' + fontName(st.font) + '، الحجم ' + st.size + '، السماكة ' + st.weight + '، اللون ' + colorText(st) + '، الشفافية ' + st.opacity + '٪، تباعد الحروف ' + st.tracking + '، تباعد الأسطر ' + st.leading + '، تباعد الفقرة ' + (st.para || 0) + '، المحاذاة ' + st.align + '، المحاذاة العمودية ' + (st.valign || 'middle') + '، الاتجاه ' + st.dir;
    const boxLine = (name, box) => name + ': الموضع ' + box.x + '×' + box.y + '، العرض ' + box.w + '، الارتفاع ' + box.h + '، الهوامش الداخلية ' + box.padT + '/' + box.padR + '/' + box.padB + '/' + box.padL + '، الهوامش الخارجية ' + box.marT + '/' + box.marR + '/' + box.marB + '/' + box.marL;
    const lines = [
      'صمّم إعلانًا وظيفيًا لمشروع ثمين وفق التصميم المرجعي المرفق، مع المحافظة الكاملة على الهوية البصرية.',
      'المقاس: 1440×2560 بنسبة 9:16.'
    ];
    if (state.showJob) {
      lines.push('المسمى الوظيفي: ' + state.jobTitle);
      lines.push(boxLine('المسمى الوظيفي', boxes.job));
    }
    if (state.showConditions) {
      lines.push('الشروط الظاهرة فقط:');
      lines.push(visibleItems(state.conditions).map((it) => '- ' + it.text).join('\n') || '- لا يوجد');
    }
    if (state.showBenefits) {
      lines.push('المميزات الظاهرة فقط:');
      lines.push(visibleItems(state.benefits).map((it) => '- ' + it.text).join('\n') || '- لا يوجد');
    }
    if (state.showEmail) lines.push('البريد الإلكتروني: ' + state.email);
    if (state.showQr && (state.qr.link || state.qr.image)) {
      lines.push('ضع الباركود الأصلي كما هو داخل المربع المستدير الفارغ أسفل يسار التصميم، دون إعادة رسمه أو تغيير محتواه.');
      if (state.qr.link) lines.push('رابط الباركود: ' + state.qr.link);
    } else if (!state.showQr) {
      lines.push('الباركود مخفي: أبقِ المربع المستدير فارغًا كما في الأصل، ولا تخترع باركودًا.');
    }
    lines.push('إعدادات التنسيق الحالية:');
    if (state.showJob) lines.push(styleLine('المسمى الوظيفي', state.styles.job));
    if (state.showConditions) {
      lines.push(styleLine('عنوان الشروط', state.styles.condHead));
      visibleItems(state.conditions).forEach((it, i) => lines.push(styleLine('شرط ' + (i + 1), it.style)));
      lines.push('تباعد الشروط: بين العنوان والبنود ' + state.sections.conditions.headToItems + '، بين البنود ' + state.sections.conditions.itemGap + '، حجم النقاط ' + state.sections.conditions.bullets.size + '، لون النقاط ' + (state.sections.conditions.bullets.colorGrad ? 'متدرج' : state.sections.conditions.bullets.color) + '، شكل النقاط ' + state.sections.conditions.bullets.shape + '، المسافة بين النقطة والنص ' + state.sections.conditions.bullets.gap);
      lines.push(boxLine('صندوق الشروط', boxes.conditions));
    }
    if (state.showBenefits) {
      lines.push(styleLine('عنوان المميزات', state.styles.benHead));
      visibleItems(state.benefits).forEach((it, i) => lines.push(styleLine('ميزة ' + (i + 1), it.style)));
      lines.push('تباعد المميزات: بين العنوان والبنود ' + state.sections.benefits.headToItems + '، بين البنود ' + state.sections.benefits.itemGap + '، حجم النقاط ' + state.sections.benefits.bullets.size + '، لون النقاط ' + (state.sections.benefits.bullets.colorGrad ? 'متدرج' : state.sections.benefits.bullets.color) + '، شكل النقاط ' + state.sections.benefits.bullets.shape + '، المسافة بين النقطة والنص ' + state.sections.benefits.bullets.gap);
      lines.push(boxLine('صندوق المميزات', boxes.benefits));
    }
    if (state.showEmail) {
      lines.push(styleLine('البريد الإلكتروني', state.styles.email));
      lines.push(boxLine('البريد الإلكتروني', boxes.email));
    }
    if (state.showQr) lines.push(boxLine('الباركود', boxes.qr));
    lines.push('المسافة بين الصندوقين: ' + state.gaps.boxes);
    lines.push('حافظ على العناصر الثابتة كما في الأصل: شعار ثمين، عنوان «إعلان وظيفي»، العبارة «مقعدٌ شاغر لطموحٍ لا يعرف الحدود»، عبارة «فرصة وظيفية بمسمى»، عبارة «يسعدنا استقبال طلبك»، صورة الكرسي، الخلفية، الزخارف، وألوان الهوية.');
    lines.push('لا تضف أي عناصر أو نصوص غير المدخلة أعلاه.');
    lines.push('التزم بالتصميم المرجعي ولا تغيّر هويته البصرية.');
    return lines.join('\n');
  }

  function History(limit) {
    const past = [], future = [];
    return {
      push(state) {
        past.push(clone(state));
        if (past.length > (limit || 60)) past.shift();
        future.length = 0;
      },
      undo(state) {
        if (!past.length) return state;
        future.push(clone(state));
        return past.pop();
      },
      redo(state) {
        if (!future.length) return state;
        past.push(clone(state));
        return future.pop();
      },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0
    };
  }

  function draftKey(email) {
    const who = String(email || '').trim().toLowerCase() || 'local';
    return 'zad-thameen-job-draft:' + who;
  }

  function weightsFor(font) {
    const id = canonFont(font);
    const hit = FONTS.find((f) => f.id === id);
    return hit ? hit.weights.slice() : [400, 700];
  }

  const api = {
    W, H, FONT, FONTS, COLORS, TABS, EMAIL_RE, FOOTER_TOP,
    defaultState, clone, visibleItems, emailOk, findItem, sectionOf,
    addItem, removeItem, duplicateItem, moveItem, toggleItem,
    styleTarget, applyStyle, resetElement, layoutBoxes, overflow,
    buildPrompt, History, textStyle, item, uid, draftKey, weightsFor,
    itemRowHeight, estimateLines, canonFont, nearestWeight, normalizeFonts, normalizeDraft, lockTextColors,
    clampBox, clampStateBoxes, fitTextBox, fitGap, itemLeading
  };
  root.ZadThameenJobCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
