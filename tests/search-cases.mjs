/* 30 سؤالًا عربيًا واقعيًا مع المدخلات المقبولة في أعلى ثلاث نتائج (من دراسة 4 ديسمبر 2026). */
export const CASES = [
  ['اسم الجمعية ومقرها', ['association-info', 'about']],
  ['وين مقر الجمعية', ['association-info', 'about']],
  ['ما هو رقم الترخيص', ['about', 'association-info']],
  ['رؤية الجمعية ورسالتها', ['about']],
  ['من نحن', ['about']],
  ['ما هي جمعية الزاد', ['about', 'association-info']],
  ['رقم التواصل', ['contact'], { first: true }],
  ['وش رقم الجوال', ['contact']],
  ['حساب الإنستقرام', ['contact']],
  ['أبي خط الزاد', ['font']],
  ['الشعار الرسمي', ['logo', 'lguide']],
  ['استخدم الشعار', ['lguide', 'logo']],
  ['بطاقة تعزية', ['condo']],
  ['شهادة شكر وتقدير', ['cert']],
  ['تهنئة مولود', ['newborn-sec-hr']],
  ['عودا حميدا', ['welcome-back-sec-media', 'welcome-back-sec-hr', 'pr-welcome-back']],
  ['برومبت تهيئة الوكيل', ['prompt']],
  ['التقرير السنوي 2025', ['report-2025']],
  ['من هو رئيس مجلس الإدارة', ['report-2025']],
  ['معرض رداء', ['prog-ridaa']],
  ['كفالة أسرة شهرية', ['prog-monthly-sponsorship']],
  ['برنامج تمكين الخريجين', ['prog-tamkeen-grads']],
  ['الخطة التشغيلية 2026', ['plan-'], { prefix: true }],
  ['وش الخطة التشغيلية', ['plan-'], { prefix: true }],
  ['الحقيبة التعريفية', ['plan-6/1-A1']],
  ['اكتب تغريدة زيارة', ['tweets-guide-media', 'tweets-guide-volunteer', 'tweets-guide-community']],
  ['قالب خطاب رسمي', ['letters-guide']],
  ['ألوان الهوية', ['colors']],
  ['ترخيص 2272', ['about', 'association-info']],
  ['حي الفايزية', ['about', 'association-info']]
];

/* أسئلة جوابها محتوى للموظفين فقط: لا يراها الزائر (قوالب الأقسام، الخطة التشغيلية، الخطابات، التغريدات) */
export const STAFF_ONLY_QUERIES = new Set([
  'بطاقة تعزية', 'شهادة شكر وتقدير', 'تهنئة مولود', 'عودا حميدا', 'الخطة التشغيلية 2026',
  'وش الخطة التشغيلية', 'الحقيبة التعريفية', 'اكتب تغريدة زيارة', 'قالب خطاب رسمي'
]);

/* أسئلة لا يجب أن تطابق شيئًا (ضبط الضجيج) */
export const NEGATIVE = ['كم سعر الذهب اليوم', 'طقس الرياض غدا', 'نتيجة مباراة الهلال'];

/* بناء قائمة البحث كما في index.html (مدخلات + حقائق الجمعية + قوالب الإدارات + مشاريع الخطة) */
export function buildList(kb, ZadSearch) {
  const out = [];
  (kb.entries || []).forEach((e) => { if (e && e.enabled !== false) out.push(e); });
  ZadSearch.infoEntries(kb.associationInfo).forEach((e) => out.push(e));
  const blocks = kb.departmentTemplates || {};
  Object.keys(blocks).forEach((id) => {
    if (id.charAt(0) === '_') return;
    ((blocks[id] || {}).templates || []).forEach((t, i) => {
      if (!t || t.enabled === false) return;
      out.push({ id: t.id || id + '-tpl-' + i, scope: t.scope || id, title: t.title || '', keywords: t.keywords || [], answer: t.answer || '' });
    });
  });
  const plan = kb.operationalPlan;
  if (plan && plan.enabled !== false) {
    const kw = ['الخطة التشغيلية', 'خطة المشاريع', 'الخطة التشغيلية للمشاريع', 'مشاريع الخطة التشغيلية', 'الخطه التشغيليه'];
    (plan.projects || []).filter((p) => p && p.name && p.enabled !== false).forEach((p) => {
      out.push({ id: 'plan-' + (p.id || p.name), category: 'operational-plan', scope: p.scope || 'general', title: p.name,
        keywords: [].concat(p.keywords || [], [p.name], kw), answer: [p.name, p.description, p.outputs].filter(Boolean).join('\n') });
    });
    out.push({ id: 'plan-summary', category: 'operational-plan', title: plan.title || 'الخطة التشغيلية للمشاريع', keywords: kw, answer: plan.summary || '' });
  }
  return out;
}

export function judge(hits, expected, opts) {
  const ids = hits.slice(0, opts && opts.first ? 1 : 3).map((h) => h.e.id);
  return ids.some((id) => expected.some((x) => (opts && opts.prefix ? id.startsWith(x) : id === x)));
}
