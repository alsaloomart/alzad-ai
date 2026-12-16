/**
 * مكتبة الخطابات الجاهزة. كل خطاب حقوله من نصه وحده.
 * الفراغ المنقوط مطلوب وفارغ. الأسماء والكميات والتواريخ والسنوات المكتوبة
 * (التي وسمتها المراجعة «قرار فهد») مطلوبة ومعبأة بالنص الأصلي.
 */
import { contentScopes, staffSeesAll } from './departments.mjs';

const DOTS = '.'.repeat(31);
const EID_DOTS = '.'.repeat(19);
const PROMO = 'تهنئة ترقية/تهن\u064a\u0654ة على ترقية.docx';
const STAFF_FILE = 'طلب دعم/خطاب طلب دعم موظفين ا\u0654و متطوعين.docx';
const HALL_FILE = 'طلب قاعة أو مسرح/خطاب طلب حجز قاعة ا\u0654و مسرح.docx';
const MAMN = 'مأم\u0640\u0640\u0640ن';

const plain = (id, label, find) => ({ id, label, required: true, prefill: find, find, render: (v) => String(v) });
const blank = (id, label, find, render) => ({ id, label, required: true, prefill: '', find, render });
const wrapped = (id, label, find, prefill, render) => ({ id, label, required: true, prefill, find, render });

const addressee = (dots = DOTS) => blank('addressee', 'اسم الجهة أو المخاطب', dots, (v) => String(v));

export const STORED_ONLY = [
  {
    path: 'خطابات الشكر الواردة/مدير جمعية الزاد الخيرية - شكر برنامج معين.pdf',
    reason: 'خطاب وارد من جمعية الساعي على الأرملة، وليس خطابًا صادرًا من الزاد'
  },
  {
    path: 'تهنئة ترقية/مستند.docx',
    reason: 'نسخة معبأة بصياغة مختلفة عن النموذج، والمجلد يعتمد النموذج الفارغ'
  },
  {
    path: 'تهنئة ترقية/مدير المديرية العامة للمرور بمنطقة القصيم ..pdf',
    reason: 'خطاب صادر سابق بصياغة مختلفة، والمجلد يعتمد النموذج الفارغ'
  }
];

export const LETTERS = {
  annual: {
    id: 'annual',
    title: 'خطاب مرافقة التقرير السنوي',
    file: 'التقرير السنوي/التقرير السنوي.docx',
    letterhead: 'official',
    fields: [plain('year', 'سنة التقرير', '2025')]
  },
  assembly: {
    id: 'assembly',
    title: 'رسالة دعوة للجمعية العمومية',
    file: 'العمومية/رسالة دعوة ( العمومية ).docx',
    letterhead: 'plain',
    fields: [plain('link', 'رابط نموذج طلب العضوية', '[رابط نموذج طلب العضوية الإلكتروني]')]
  },
  promotion: {
    id: 'promotion',
    title: 'تهنئة على ترقية',
    file: PROMO,
    letterhead: 'source',
    fields: [
      addressee(),
      plain('rank', 'المرتبة أو الرتبة', 'المرتبة الثانية عشر')
    ]
  },
  visit: {
    id: 'visit',
    title: 'دعوة زيارة جمعية الزاد',
    file: 'دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx',
    letterhead: 'source',
    fields: [addressee()]
  },
  'thanks-gift': {
    id: 'thanks-gift',
    title: 'شكر على إهداء التقرير السنوي',
    file: 'شكر إهداء/خطاب شكر على اهداء التقرير السنوي.docx',
    letterhead: 'source',
    fields: [
      addressee(),
      plain('year', 'سنة التقرير المُهدى', '2022')
    ]
  },
  'thanks-attend': {
    id: 'thanks-attend',
    title: 'شكر على الحضور',
    file: 'شكر حضور/خطاب شكر على الحضور.docx',
    letterhead: 'source',
    fields: [
      addressee(),
      blank('event', 'اسم الفعالية أو اللقاء', 'إنجاح ........ والذي', (v) => `إنجاح ${v} والذي`),
      blank('when', 'تاريخ الإقامة', 'يوم .........../................/........../ حيث', (v) => `يوم ${v} حيث`)
    ]
  },
  'support-appliances': {
    id: 'support-appliances',
    title: 'شكر على دعم الأجهزة الكهربائية',
    file: 'شكر دعم/خطاب شكر دعم.docx',
    paragraphs: [0, 27],
    letterhead: 'source',
    fields: [
      plain('name', 'اسم المخاطب', 'عبد السلام بن صالح الراجحي'),
      plain('program', 'البرنامج أو المشروع', 'برامج الجمعية الخيرية'),
      plain('qty', 'الكمية', '180'),
      plain('kind', 'نوع الدعم', 'جهازا من الأجهزة الكهربائية')
    ]
  },
  'support-baskets': {
    id: 'support-baskets',
    title: 'شكر على دعم السلال الغذائية',
    file: 'شكر دعم/خطاب شكر دعم.docx',
    paragraphs: [27, 53],
    letterhead: 'source',
    fields: [
      plain('name', 'اسم المخاطب', 'عبد السلام بن صالح الراجحي'),
      plain('program', 'البرنامج أو المشروع', 'برامج السلال الغذائية'),
      plain('qty', 'الكمية', '١٣٠٠'),
      plain('kind', 'نوع الدعم', 'سلة غذائية')
    ]
  },
  'support-chicken': {
    id: 'support-chicken',
    title: 'شكر على دعم كراتين الدجاج',
    file: 'شكر دعم/خطاب شكر دعم.docx',
    paragraphs: [53, 83],
    letterhead: 'source',
    fields: [
      plain('name', 'اسم الجهة', 'شركة دواجن الوطنية'),
      plain('program', 'البرنامج أو المشروع', 'برامج الجمعية الخيرية'),
      plain('qty', 'الكمية', '250'),
      plain('kind', 'نوع الدعم', 'كرتون من الدجاج')
    ]
  },
  'support-report': {
    id: 'support-report',
    title: 'شكر على دعم مشروع مع إهداء تقرير',
    file: 'شكر دعم/خطاب شكر مع اهداء تقرير.docx',
    letterhead: 'source',
    fields: [
      addressee(),
      plain('project', 'اسم المشروع', MAMN),
      plain('families', 'عدد الأسر المستفيدة', '143')
    ]
  },
  'thanks-event': {
    id: 'thanks-event',
    title: 'شكر على دعوة الحفل',
    file: 'شكر دعوة حفل/خطاب شكر على دعوة الحفل.docx',
    letterhead: 'source',
    fields: [addressee()]
  },
  'thanks-partner': {
    id: 'thanks-partner',
    title: 'شكر شريك',
    file: 'شكر شريك/شكر شريك.docx',
    letterhead: 'source',
    fields: [
      addressee(),
      plain('year', 'سنة الشراكة', '2023')
    ]
  },
  'request-project': {
    id: 'request-project',
    title: 'طلب دعم مشروع',
    file: 'طلب دعم/خطاب طلب دعم مشروع.docx',
    letterhead: 'source',
    fields: [
      addressee(),
      plain('project', 'اسم المشروع', 'معرض الملابس والأقمشة'),
      plain('when', 'موعد التدشين', 'منتصف شهر شوال من تاريخ (20) حتى تاريخ (30) شوال'),
      plain('items', 'الأصناف المطلوبة', 'أشمغة رجالية مقاس (55) بعدد (400) + أشمغة رجالية بمقاس (58) بعدد (400)')
    ]
  },
  'request-staff': {
    id: 'request-staff',
    title: 'طلب دعم لتكريم الموظفين',
    file: STAFF_FILE,
    paragraphs: [0, 37],
    letterhead: 'source',
    fields: [
      addressee(),
      blank('count', 'عدد الموظفين', 'عددهم (..)', (v) => `عددهم (${v})`),
      blank('phone', 'رقم التواصل', 'للتواصل (......)', (v) => `للتواصل (${v})`)
    ]
  },
  'request-eid': {
    id: 'request-eid',
    title: 'طلب هدايا لمبادرة هدية العيد',
    file: STAFF_FILE,
    paragraphs: [37, 48],
    letterhead: 'source',
    fields: [
      addressee(EID_DOTS),
      wrapped('count', 'العدد', '(80)', '80', (v) => `(${v})`),
      plain('initiative', 'اسم المبادرة', 'هدية العيد'),
      blank('phone', 'رقم التواصل', 'للتواصل (.....)', (v) => `للتواصل (${v})`)
    ]
  },
  'request-hall': {
    id: 'request-hall',
    title: 'طلب حجز قاعة أو مسرح',
    file: HALL_FILE,
    letterhead: 'source',
    fields: [
      addressee(),
      plain('place', 'نوع الطلب', 'قاعة'),
      plain('event', 'نوع الفعالية', 'لقاء تعريفي عن حملة رمضانية'),
      plain('title', 'عنوان الفعالية', 'أنفعهم للناس'),
      plain('day', 'اليوم', 'الثلاثاء'),
      plain('date', 'التاريخ', '27/2/2024'),
      plain('start', 'وقت البداية', '4:00م'),
      plain('end', 'وقت النهاية', '7:30م')
    ]
  }
};

export const FOLDERS = [
  { id: 'annual', name: 'التقرير السنوي', letters: ['annual'] },
  { id: 'assembly', name: 'العمومية', letters: ['assembly'] },
  { id: 'promotion', name: 'تهنئة ترقية', letters: ['promotion'] },
  { id: 'incoming', name: 'خطابات الشكر الواردة', letters: [], stored: true },
  { id: 'visit', name: 'دعوة زيارة', letters: ['visit'] },
  { id: 'thanks-gift', name: 'شكر إهداء', letters: ['thanks-gift'] },
  { id: 'thanks-attend', name: 'شكر حضور', letters: ['thanks-attend'] },
  { id: 'thanks-support', name: 'شكر دعم', letters: ['support-appliances', 'support-baskets', 'support-chicken', 'support-report'] },
  { id: 'thanks-event', name: 'شكر دعوة حفل', letters: ['thanks-event'] },
  { id: 'thanks-partner', name: 'شكر شريك', letters: ['thanks-partner'] },
  { id: 'request-support', name: 'طلب دعم', letters: ['request-project', 'request-staff', 'request-eid'] },
  { id: 'request-hall', name: 'طلب قاعة أو مسرح', letters: ['request-hall'] }
];

export const DONOR = 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx';
export const LETTERHEAD_DOC = 'letters/letterhead.docx';

/** قرارات افتراضية بانتظار فهد، مذكورة في طلب السحب. */
export const DECISIONS = [
  'أنواع الخطابات هي مجلدات المكتبة الاثنا عشر. إذا حوى المجلد أكثر من خطاب مختلف تُعرض تلك الخطابات اختيارًا ثانيًا. نُسخ السلال الغذائية المكررة في «خطاب شكر دعم.docx» لا تُعرض.',
  'مجلد «خطابات الشكر الواردة» محفوظ في المستودع ولا يُعرض، لأنه خطاب وارد من جمعية أخرى.',
  'مجلد الترقية يعرض النموذج «تهنئة على ترقية» فقط. «مستند.docx» وملف PDF الصادر السابق محفوظان ولا يُعرضان.',
  'الفراغ المنقوط حقل مطلوب ويبدأ فارغًا. الأسماء والكميات والتواريخ والسنوات المكتوبة من خطابات سابقة، التي وسمتها المراجعة «قرار فهد»، حقول مطلوبة معبأة بالنص الأصلي.',
  'لا يُضاف «رقم الخطاب» ولا «التاريخ» إلى أي خطاب، لأن نص ملفات وورد ليس فيه موضع طبيعي لهما. الختم موجود فقط في ملف PDF غير المعروض.',
  'توقيع كل خطاب يبقى كما في مصدره، ولا يصبح حقلًا.',
  'الخطابات التي تحمل الورق الرسمي أصلًا تُترك خلفيتها كما هي حتى لا يتغير مقاس A4. ملف الورق الرسمي المرسل مقاسه Letter، والفرق البصري عن خلفية الخطابات ضئيل.',
  '«التقرير السنوي» بلا ترويسة في مصدره، فيُوضع على خلفية الورق الرسمي بمقاس صفحته دون تحريك فقراته.',
  '«رسالة العمومية» تبقى بلا ورق رسمي: متنها مطوية من أربع صفحات، والخلفية تزاحم العنوان والتذييل.',
  'التحية المكررة في «دعوة زيارة» وحرف «ى» في أول رسالة العمومية يبقيان كما هما.',
  'وصف مشروع الملابس، ووصف جهة الشوكولاتة في خطاب هدية العيد، وصيغة المخاطبة وعبارة الدعاء في خطابات شكر الدعم، تبقى ثابتة كما كُتبت في كل خطاب، لأنها ليست اسمًا ولا كمية ولا تاريخًا ولا سنة.'
];

export function offeredLetters() {
  return FOLDERS.flatMap((f) => f.letters.map((id) => LETTERS[id]));
}

export function letterById(id) {
  return LETTERS[id] || null;
}

export function canUseLetters(staff) {
  if (!staff || staff.isActive === false) return false;
  if (staffSeesAll(staff)) return true;
  const scopes = contentScopes(staff.departments);
  return scopes !== '*' && scopes.has('sec-secretary');
}

export function readValues(letter, raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const values = {};
  for (const field of letter.fields) {
    const v = src[field.id];
    values[field.id] = typeof v === 'string' ? v : '';
  }
  return values;
}

export function missingFields(letter, values) {
  const miss = [];
  for (const field of letter.fields) {
    if (!field.required) continue;
    if (!String(values[field.id] ?? '').trim()) miss.push(field.label);
  }
  return miss;
}

export function replacementPairs(letter, values) {
  return letter.fields.map((field) => [field.find, field.render(String(values[field.id]))]);
}

export function publicCatalog() {
  return {
    title: 'مكتبة الخطابات الجاهزة',
    folders: FOLDERS.filter((f) => f.letters.length).map((f) => ({
      id: f.id,
      name: f.name,
      letters: f.letters.map((id) => {
        const letter = LETTERS[id];
        return {
          id: letter.id,
          title: letter.title,
          letterhead: letter.letterhead,
          fields: letter.fields.map((field) => ({
            id: field.id,
            label: field.label,
            required: true,
            prefill: field.prefill
          }))
        };
      })
    }))
  };
}
