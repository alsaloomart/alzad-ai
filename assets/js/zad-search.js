/*
 * ZadSearch — محرك البحث المحلي للمساعد الذكي لجمعية الزاد.
 * يعمل في المتصفح (window.ZadSearch) وفي Node (module.exports) للاختبار.
 * لا يتصل بأي خدمة خارجية؛ يرتّب مدخلات قاعدة المعرفة فقط.
 *
 * التعقيد: لكل سؤال O(N·K) حيث N عدد المدخلات وK متوسط كلماتها المفتاحية.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZadSearch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* تطبيع الحروف العربية والأرقام وعلامات الترقيم العربية */
  function normAr(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ـ/g, '')
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u060C\u061B\u061F\u066A-\u066D\u06D4]/g, ' ')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* توحيد «ما هي/ما هو» لمطابقة العبارات فقط (لا يُستخدم في بقية الواجهة) */
  function phraseNorm(s) {
    return normAr(s).replace(/(^| )ما (هي|هو)(?= |$)/g, '$1ما$2');
  }

  /* كلمات لا تحمل موضوعًا (أدوات استفهام وأفعال طلب وحروف) */
  const STOP = new Set([
    'ما', 'ماهي', 'ماهو', 'هي', 'هو', 'من', 'في', 'عن', 'على', 'علي', 'الى', 'الي', 'او', 'و', 'ثم', 'يا', 'هل',
    'كم', 'كيف', 'لماذا', 'متي', 'اين', 'وين', 'فين', 'وش', 'ايش', 'شو', 'ماذا', 'مين',
    'ابي', 'ابغي', 'ابغا', 'ابغى', 'اريد', 'احتاج', 'ودي', 'لو', 'سمحت', 'ممكن', 'عطني', 'اعطني', 'لي', 'لنا',
    'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'مع', 'بين', 'كل', 'اي', 'عند', 'لدي', 'لديكم', 'عندكم',
    'the', 'a', 'of', 'and', 'to', 'is'
  ]);

  /* مرادفات تُضاف إلى جذر الكلمة (بعد التجريد) */
  const SYN = {
    'وين': ['مقر', 'عنوان', 'موقع'],
    'اين': ['مقر', 'عنوان', 'موقع'],
    'مقر': ['عنوان', 'موقع'],
    'عنوان': ['مقر'],
    'جوال': ['هاتف', 'رقم', 'تواصل'],
    'هاتف': ['جوال', 'رقم', 'تواصل'],
    'اتصال': ['تواصل', 'هاتف'],
    'تواصل': ['اتصال', 'هاتف'],
    'رقم': [],
    'ترخيص': ['تصريح'],
    'تصريح': ['ترخيص'],
    'شعار': ['لوجو', 'logo'],
    'لوجو': ['شعار'],
    'تغريده': ['تويت', 'منشور'],
    'تويتر': ['اكس'],
    'رييس': ['رئيس'],
    'اسم': ['مسمي']
  };

  /* تجريد خفيف: أدوات التعريف والعطف والجر واللواحق الشائعة. يعيد مجموعة صيغ للكلمة. */
  function variants(w) {
    const out = new Set();
    if (!w) return out;
    out.add(w);
    let x = w;
    if (x.length > 3 && /^[وفب]/.test(x) && !/^(وش|وين|بريده|ب$)/.test(x)) {
      const y = x.slice(1);
      if (y.length >= 3) { out.add(y); x = y; }
    }
    if (x.length > 4 && /^(بال|كال|فال|وال)/.test(x)) { x = x.slice(3); out.add(x); }
    else if (x.length > 3 && /^لل/.test(x)) { x = x.slice(2); out.add(x); }
    if (x.length > 3 && /^ال/.test(x)) { x = x.slice(2); out.add(x); }
    if (x.length > 4 && /(ها|هم|كم|نا|ات|ون|ين)$/.test(x)) out.add(x.slice(0, -2));
    if (x.length > 3 && /[ه]$/.test(x)) out.add(x.slice(0, -1));
    return out;
  }

  /* كلمات الموضوع في نص: [{w, forms:Set}] بلا كلمات التوقف */
  function tokens(text, keepStop) {
    const n = typeof text === 'string' ? text : normAr(text);
    const list = [];
    n.split(' ').forEach((w) => {
      if (!w) return;
      if (!keepStop && STOP.has(w)) {
        if (SYN[w] && SYN[w].length) list.push({ w, forms: new Set(SYN[w]), weak: true });
        return;
      }
      if (!keepStop && w.length < 2) return;
      const forms = variants(w);
      Array.from(forms).forEach((f) => (SYN[f] || []).forEach((s) => forms.add(s)));
      list.push({ w, forms });
    });
    return list;
  }

  function formSet(text) {
    const set = new Set();
    tokens(normAr(text)).forEach((t) => t.forms.forEach((f) => { if (f.length >= 2) set.add(f); }));
    return set;
  }

  function overlaps(tok, set) {
    for (const f of tok.forms) if (f.length >= 2 && set.has(f)) return true;
    return false;
  }

  /* كاش لكل مدخل (العنوان والكلمات المفتاحية والجواب مطبّعة) */
  const CACHE = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function prep(entry) {
    if (CACHE && CACHE.has(entry)) return CACHE.get(entry);
    const titleN = phraseNorm(entry.title);
    const kws = (entry.keywords || []).map((k) => phraseNorm(k)).filter(Boolean);
    const p = {
      titleN,
      titleWords: titleN ? titleN.split(' ').filter((w) => !STOP.has(w)).length : 0,
      titleSet: formSet(entry.title),
      kws,
      kwSet: formSet((entry.keywords || []).join(' ')),
      ansSet: formSet(String(entry.answer || '').slice(0, 1500))
    };
    if (CACHE) CACHE.set(entry, p);
    return p;
  }

  function containsPhrase(hay, needle) {
    if (!needle) return false;
    return (' ' + hay + ' ').indexOf(' ' + needle + ' ') >= 0 || (needle.length >= 5 && hay.indexOf(needle) >= 0);
  }

  /*
   * درجة المدخل:
   * 1) العبارة الكاملة للعنوان/الكلمة المفتاحية داخل السؤال (كما كان)، مع تخفيف العناوين ذات الكلمة الواحدة
   *    حتى لا يتفوّق عنوان قصير مثل «تواصل» على «بيانات التواصل».
   * 2) الاتجاه المعاكس: السؤال (بلا كلمات توقف) داخل العنوان أو الكلمة المفتاحية.
   * 3) تطابق الكلمات بعد التجريد والمرادفات: العنوان، الكلمات المفتاحية، ثم الجواب.
   * 4) مكافأة التغطية: نسبة كلمات السؤال التي وجدت مطابقًا.
   */
  function scoreEntry(entry, qn, qTokens) {
    const p = prep(entry);
    const qt = qTokens || tokens(qn);
    let score = 0;

    if (p.titleN && containsPhrase(qn, p.titleN)) {
      const exact = qt.length > 0 && qt.length === p.titleWords;
      score += (p.titleWords >= 2 || exact) ? 14 + p.titleN.length : 4;
    }
    p.kws.forEach((kn) => {
      if (!containsPhrase(qn, kn)) return;
      const words = kn.split(' ').filter(Boolean).length;
      score += (words >= 2 ? 10 : 3) + kn.length * 0.45;
    });

    const qCore = qt.map((t) => t.w).join(' ');
    if (qCore && qCore.length >= 4 && qt.length >= 1) {
      if (p.titleN && p.titleN !== qCore && containsPhrase(p.titleN, qCore)) score += 6 + qt.length * 2;
      else if (p.kws.some((k) => k !== qCore && containsPhrase(k, qCore))) score += 5 + qt.length * 2;
    }

    let hit = 0;
    qt.forEach((t) => {
      let s = 0;
      if (overlaps(t, p.titleSet)) s = 3.5;
      else if (overlaps(t, p.kwSet)) s = 3;
      else if (overlaps(t, p.ansSet)) s = 0.8;
      if (s >= 3) hit += 1;
      else if (s > 0) hit += 0.35;
      score += s;
    });
    if (qt.length) score += (hit / qt.length) * 6 * Math.min(1, qt.length / 2);
    return Math.round(score * 100) / 100;
  }

  function rank(list, query, threshold) {
    const qn = phraseNorm(query);
    if (!qn) return [];
    const qt = tokens(qn);
    const min = threshold == null ? 3 : threshold;
    return (list || [])
      .map((e) => ({ e, s: scoreEntry(e, qn, qt) }))
      .filter((x) => x.s >= min)
      .sort((a, b) => b.s - a.s);
  }

  /* مدخل حقائق الجمعية من associationInfo (الاسم، المقر، الترخيص، التواصل) */
  function infoEntries(info) {
    if (!info || typeof info !== 'object' || !info.name) return [];
    const lines = [];
    lines.push('الاسم الرسمي: ' + info.name + (info.shortName && info.shortName !== info.name ? ' (' + info.shortName + ')' : '') + '.');
    if (info.headquarters) lines.push('المقر: ' + info.headquarters + (info.region ? '، ' + info.region : '') + '.');
    if (info.licenseNumber) lines.push('رقم الترخيص: ' + info.licenseNumber + (info.supervisor ? '، تحت إشراف ' + info.supervisor : '') + '.');
    if (info.websiteLabel || info.website) lines.push('الموقع الرسمي: ' + (info.websiteLabel || info.website));
    if (info.phone) lines.push('الهاتف: ' + info.phone);
    const links = [{ label: 'عن الجمعية', url: '#about', action: 'section' }];
    if (info.website) links.push({ label: 'الموقع الرسمي', url: info.website, action: 'external' });
    return [{
      id: 'association-info',
      category: 'about',
      scope: 'general',
      title: 'اسم الجمعية ومقرها وترخيصها',
      keywords: [
        'اسم الجمعيه', 'مسمي الجمعيه', 'مقر الجمعيه', 'عنوان الجمعيه', 'موقع الجمعيه', 'مقرها', 'المقر', 'العنوان',
        'ماهي جمعيه الزاد', 'ماهي الجمعيه', 'تعريف الجمعيه', 'رقم الترخيص', 'الجهه المشرفه', 'منطقه العمل',
        info.name, info.shortName
      ].filter(Boolean),
      answer: lines.join('\n'),
      links
    }];
  }

  return { normAr, phraseNorm, tokens, scoreEntry, rank, infoEntries, _variants: variants };
});
