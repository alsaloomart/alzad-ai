/* نواة قالب إعلان وظيفي: الحالة الافتراضية، البنود، السجل، البرومبت، والتحقق. */
(function (root) {
  'use strict';

  const W = 1440, H = 2560;
  const FONT = 'Itf Huwiya Arabic';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const COLORS = {
    green: '#5F8671',
    pill: '#325140',
    navy: '#1E2859',
    orange: '#F8981C',
    item: '#1E2859',
    white: '#FFFFFF',
    boxL: '#F7F7F9',
    boxR: '#F3F5F7',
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
      padT: 28, padR: 28, padB: 28, padL: 28,
      marT: 0, marR: 0, marB: 0, marL: 0,
      radius: 48,
      fill: COLORS.boxL,
      auto: true
    }, over || {});
  }

  function item(text, over) {
    return Object.assign({
      id: uid('it'),
      text: text || '',
      hidden: false,
      style: textStyle(),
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
        item('سعودي الجنسية'),
        item('يحمل رخصة سارية'),
        item('متفرغ'),
        item('لديه القدرة على تحمل السفر')
      ],
      benefits: [
        item('راتب شهري 3000 ريال'),
        item('التسجيل في التأمينات الاجتماعية'),
        item('توفير سكن داخل مقر العمل للعزاب')
      ],
      styles: {
        job: textStyle({ size: 52, weight: 700, color: COLORS.white, align: 'center' }),
        condHead: textStyle({ size: 34, weight: 700, color: COLORS.white, align: 'center' }),
        benHead: textStyle({ size: 34, weight: 700, color: COLORS.white, align: 'center' }),
        email: textStyle({ size: 34, weight: 500, color: COLORS.white, align: 'right', dir: 'ltr' })
      },
      boxes: {
        job: boxStyle({ x: 719, y: 1047, w: 542, h: 120, radius: 28, fill: COLORS.pill, padT: 12, padR: 20, padB: 12, padL: 20, auto: false }),
        conditions: boxStyle({ x: 742, y: 1458, w: 620, h: 598, fill: COLORS.boxR, auto: true }),
        benefits: boxStyle({ x: 88, y: 1458, w: 620, h: 598, fill: COLORS.boxL, auto: true }),
        condHead: boxStyle({ x: 886, y: 1428, w: 332, h: 78, radius: 22, fill: COLORS.navy, auto: false }),
        benHead: boxStyle({ x: 232, y: 1428, w: 332, h: 78, radius: 22, fill: COLORS.navy, auto: false }),
        email: boxStyle({ x: 700, y: 2318, w: 580, h: 70, radius: 0, fill: 'transparent', padT: 0, padR: 0, padB: 0, padL: 0, auto: false }),
        qr: boxStyle({ x: 128, y: 2214, w: 246, h: 246, radius: 36, fill: 'transparent', padT: 10, padR: 10, padB: 10, padL: 10, auto: false })
      },
      bullets: { size: 22, color: COLORS.orange, shape: 'square', gap: 16 },
      gaps: { boxes: 34, headToItems: 36, itemGap: 28 },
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

  function addItem(state, key, text) {
    const it = item(text || (key === 'conditions' ? 'شرط جديد' : 'ميزة جديدة'));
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
    if (hit) { hit.item.style = textStyle(); hit.item.dx = 0; hit.item.dy = 0; }
    if (id === 'job') { state.jobTitle = d.jobTitle; state.showJob = true; }
    if (id === 'email') { state.email = d.email; state.showEmail = true; }
    if (id === 'qr') { state.qr = clone(d.qr); state.showQr = true; }
    if (id === 'conditions') { state.conditions = clone(d.conditions); state.showConditions = true; }
    if (id === 'benefits') { state.benefits = clone(d.benefits); state.showBenefits = true; }
  }

  function clampBox(box) {
    box.w = Math.max(40, Math.min(1440, Math.round(box.w)));
    box.h = Math.max(40, Math.min(2560, Math.round(box.h)));
    box.x = Math.max(0, Math.min(1440 - box.w, Math.round(box.x)));
    box.y = Math.max(0, Math.min(2560 - box.h, Math.round(box.y)));
    return box;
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
    } else if (showC && showB) {
      const gap = state.gaps.boxes;
      const left = Math.min(boxes.benefits.x, boxes.conditions.x);
      const right = Math.max(boxes.benefits.x + boxes.benefits.w, boxes.conditions.x + boxes.conditions.w);
      if (boxes.benefits.auto || boxes.conditions.auto) {
        const w = Math.round((right - left - gap) / 2);
        boxes.benefits.x = left;
        boxes.benefits.w = w;
        boxes.conditions.w = w;
        boxes.conditions.x = left + w + gap;
        boxes.benHead.x = Math.round(boxes.benefits.x + (w - boxes.benHead.w) / 2);
        boxes.condHead.x = Math.round(boxes.conditions.x + (w - boxes.condHead.w) / 2);
      }
    }
    ['conditions', 'benefits'].forEach((key) => {
      if (!boxes[key].auto) return;
      const items = visibleItems(state[key]);
      const headH = boxes[key === 'conditions' ? 'condHead' : 'benHead'].h;
      const need = 36 + headH + state.gaps.headToItems + Math.max(1, items.length) * (42 + state.gaps.itemGap) + 28;
      boxes[key].h = Math.max(598, Math.min(720, need));
    });
    Object.keys(boxes).forEach((key) => clampBox(boxes[key]));
    return boxes;
  }

  function overflow(state) {
    const boxes = layoutBoxes(state);
    const notes = [];
    [['conditions', 'الشروط'], ['benefits', 'المميزات']].forEach(([key, label]) => {
      if (!(key === 'conditions' ? state.showConditions : state.showBenefits)) return;
      const items = visibleItems(state[key]);
      const box = boxes[key];
      const inner = box.h - box.padT - box.padB - state.gaps.headToItems;
      const row = Math.max(36, (items[0] && items[0].style && items[0].style.size) || 36) + state.gaps.itemGap;
      if (items.length * row > inner + 8) notes.push(label);
      items.forEach((it) => {
        if (String(it.text).length > 48) notes.push(label);
      });
    });
    if (state.showJob && String(state.jobTitle || '').length > 22) notes.push('المسمى الوظيفي');
    if (state.showEmail && String(state.email || '').length > 32) notes.push('البريد الإلكتروني');
    return [...new Set(notes)];
  }

  function buildPrompt(state) {
    const cond = visibleItems(state.conditions).map((it) => '- ' + it.text).join('\n') || '- لا يوجد';
    const ben = visibleItems(state.benefits).map((it) => '- ' + it.text).join('\n') || '- لا يوجد';
    const styleLine = (name, st) => name + ': الخط ' + st.font + '، الحجم ' + st.size + '، السماكة ' + st.weight + '، اللون ' + st.color + '، الشفافية ' + st.opacity + '٪، تباعد الحروف ' + st.tracking + '، تباعد الأسطر ' + st.leading + '، المحاذاة ' + st.align + '، الاتجاه ' + st.dir;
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

  const api = {
    W, H, FONT, COLORS, TABS, EMAIL_RE,
    defaultState, clone, visibleItems, emailOk, findItem,
    addItem, removeItem, duplicateItem, moveItem, toggleItem,
    styleTarget, applyStyle, resetElement, layoutBoxes, overflow,
    buildPrompt, History, textStyle, item, uid
  };
  root.ZadThameenJobCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
