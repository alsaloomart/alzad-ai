/* نواة قالب إعلان وظيفي: الحالة الافتراضية، البنود، السجل، البرومبت، والتحقق. */
(function (root) {
  'use strict';

  const W = 1440, H = 2560;
  const FONT = 'Alexandria';
  const FOOTER_TOP = 2167;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const FONTS = [
    { id: 'Alexandria', label: 'Alexandria', weights: [300, 400, 500, 600, 700, 800, 900] },
    { id: 'Tajawal', label: 'Tajawal', weights: [300, 400, 500, 700, 800, 900] },
    { id: 'Cairo', label: 'Cairo', weights: [300, 400, 500, 600, 700, 800, 900] },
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
      itemGap: 70,
      bullets: { size: 20, color: COLORS.orange, shape: 'square', gap: 16 }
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
        item('سعودي الجنسية', { style: textStyle({ size: 31, weight: 600 }) }),
        item('يحمل رخصة سارية', { style: textStyle({ size: 31, weight: 600 }) }),
        item('متفرغ', { style: textStyle({ size: 31, weight: 600 }) }),
        item('لديه القدرة على تحمل السفر', { style: textStyle({ size: 31, weight: 600 }) })
      ],
      benefits: [
        item('راتب شهري 3000 ريال', { style: textStyle({ size: 31, weight: 600 }) }),
        item('التسجيل في التأمينات الاجتماعية', { style: textStyle({ size: 31, weight: 600 }) }),
        item('توفير سكن داخل مقر العمل للعزاب', { style: textStyle({ size: 31, weight: 600 }) })
      ],
      styles: {
        job: textStyle({ size: 50, weight: 500, color: COLORS.white, align: 'center' }),
        condHead: textStyle({ size: 45, weight: 600, color: COLORS.white, align: 'center' }),
        benHead: textStyle({ size: 45, weight: 600, color: COLORS.white, align: 'center' }),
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
    const it = item(text || (key === 'conditions' ? 'شرط جديد' : 'ميزة جديدة'));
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

  function styleTarget(state, id) {
    if (!id) id = state.selected;
    if (state.styles[id]) return state.styles[id];
    const hit = findItem(state, id);
    return hit ? hit.item.style : null;
  }

  function applyStyle(state, id, patch, all) {
    const hit = findItem(state, id);
    if (hit && all) {
      state[hit.key].forEach((it) => Object.assign(it.style, patch));
      return;
    }
    const st = styleTarget(state, id);
    if (st) Object.assign(st, patch);
  }

  function resetElement(state, id) {
    const d = defaultState();
    if (state.styles[id]) state.styles[id] = clone(d.styles[id]);
    if (state.boxes[id]) state.boxes[id] = clone(d.boxes[id]);
    const hit = findItem(state, id);
    if (hit) {
      hit.item.style = textStyle({ size: 31, weight: 600 });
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
    box.w = Math.max(40, Math.min(1440, Math.round(box.w)));
    box.h = Math.max(40, Math.min(2560, Math.round(box.h)));
    box.x = Math.max(0, Math.min(1440 - box.w, Math.round(box.x)));
    box.y = Math.max(0, Math.min(2560 - box.h, Math.round(box.y)));
    return box;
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

  function itemRowHeight(it, box, section) {
    const st = it.style || textStyle();
    const inner = Math.max(40, box.w - box.padL - box.padR - (section.bullets.size || 18) - (section.bullets.gap || 16));
    const lines = estimateLines(it.text, st.size || 32, inner);
    const leading = (st.leading || 1.25) * (st.size || 32);
    return Math.ceil(lines * leading + (st.para || 0));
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
    Object.keys(boxes).forEach((key) => clampBox(boxes[key]));
    return boxes;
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
      if (y > box.y + box.h - box.padB + 2 || box.y + box.h > FOOTER_TOP - 8) notes.push(label);
    });
    if (state.showJob && String(state.jobTitle || '').length > 22) notes.push('المسمى الوظيفي');
    if (state.showEmail && String(state.email || '').length > 28) notes.push('البريد الإلكتروني');
    return [...new Set(notes)];
  }

  function buildPrompt(state) {
    const cond = visibleItems(state.conditions).map((it) => '- ' + it.text).join('\n') || '- لا يوجد';
    const ben = visibleItems(state.benefits).map((it) => '- ' + it.text).join('\n') || '- لا يوجد';
    const styleLine = (name, st) => name + ': الخط ' + st.font + '، الحجم ' + st.size + '، السماكة ' + st.weight + '، اللون ' + st.color + '، الشفافية ' + st.opacity + '٪، تباعد الحروف ' + st.tracking + '، تباعد الأسطر ' + st.leading + '، تباعد الفقرة ' + (st.para || 0) + '، المحاذاة ' + st.align + '، الاتجاه ' + st.dir;
    const lines = [
      'صمّم إعلانًا وظيفيًا لمشروع ثمين وفق التصميم المرجعي المرفق، مع المحافظة الكاملة على الهوية البصرية.',
      'المقاس: 1440×2560 بنسبة 9:16.',
      'المسمى الوظيفي: ' + (state.showJob ? state.jobTitle : 'مخفي'),
      'الشروط الظاهرة فقط:',
      cond,
      'المميزات الظاهرة فقط:',
      ben
    ];
    if (state.showEmail) lines.push('البريد الإلكتروني: ' + state.email);
    else lines.push('البريد الإلكتروني: مخفي، لا ترسمه.');
    if (state.showQr && (state.qr.link || state.qr.image)) {
      lines.push('ضع الباركود الأصلي كما هو داخل المربع المستدير الفارغ أسفل يسار التصميم، دون إعادة رسمه أو تغيير محتواه.');
      if (state.qr.link) lines.push('رابط الباركود: ' + state.qr.link);
    } else {
      lines.push('الباركود مخفي: أبقِ المربع المستدير فارغًا كما في الأصل، ولا تخترع باركودًا.');
    }
    lines.push('إعدادات التنسيق الحالية:');
    lines.push(styleLine('المسمى الوظيفي', state.styles.job));
    lines.push(styleLine('عنوان الشروط', state.styles.condHead));
    lines.push(styleLine('عنوان المميزات', state.styles.benHead));
    lines.push(styleLine('البريد الإلكتروني', state.styles.email));
    visibleItems(state.conditions).forEach((it, i) => lines.push(styleLine('شرط ' + (i + 1), it.style)));
    visibleItems(state.benefits).forEach((it, i) => lines.push(styleLine('ميزة ' + (i + 1), it.style)));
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
    const hit = FONTS.find((f) => f.id === font);
    return hit ? hit.weights.slice() : [400, 700];
  }

  const api = {
    W, H, FONT, FONTS, COLORS, TABS, EMAIL_RE, FOOTER_TOP,
    defaultState, clone, visibleItems, emailOk, findItem, sectionOf,
    addItem, removeItem, duplicateItem, moveItem, toggleItem,
    styleTarget, applyStyle, resetElement, layoutBoxes, overflow,
    buildPrompt, History, textStyle, item, uid, draftKey, weightsFor,
    itemRowHeight, estimateLines
  };
  root.ZadThameenJobCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
