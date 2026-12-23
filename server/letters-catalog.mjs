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

const plain = (id, label, find, extra) => ({ id, label, required: true, prefill: find, find, render: (v) => String(v), ...(extra || {}) });
const blank = (id, label, find, render) => ({ id, label, required: true, prefill: '', find, render });
const wrapped = (id, label, find, prefill, render, extra) => ({ id, label, required: true, prefill, find, render, ...(extra || {}) });
const slot = (id, label, afterLabel) => ({ id, label, required: true, prefill: '', afterLabel, render: (v) => String(v) });
const N = 'نمذجة/';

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
  },
  {
    path: 'نمذجة/مستند.docx',
    reason: 'ملف بلا نص في نمذجة الخطابات، ولا يُخترع له محتوى'
  },
  {
    path: 'نمذجة/خطاب تهنئة.docx',
    reason: 'نسخة مطابقة بايتًا لملف تهنئة على ترقية، ومحفوظة دون عرض مكرر'
  },
  {
    path: 'نمذجة/خطاب اهداء التقويم الهجري.docx',
    reason: 'اسم الملف تقويم هجري، وبايتاته ونصه مطابقان لشكر شريك، ولم تُغيَّر الصياغة لتطابق الاسم'
  },
  {
    path: 'نمذجة/خطاب شكر للشركاء الجمعية.docx',
    reason: 'نصه الظاهر مطابق لشكر شريك وبايتاته مختلفة، ومحفوظ دون عرض مكرر'
  },
  {
    path: 'نمذجة/خطاب طلب دعم موظفين أو متطوعين.docx',
    reason: 'نصه الظاهر مطابق لملف طلب دعم الموظفين، وبايتاته مختلفة، ومحفوظ دون عرض مكرر'
  },
  {
    path: 'نمذجة/خطاب شكر مع اهداء تقرير.docx',
    reason: 'مطابق بايتًا للنسخة المعروضة في شكر دعم'
  },
  {
    path: 'نمذجة/خطاب طلب حجز قاعة أو مسرح.docx',
    reason: 'مطابق بايتًا للنسخة المعروضة'
  },
  {
    path: 'نمذجة/خطاب طلب دعم مشروع.docx',
    reason: 'مطابق بايتًا للنسخة المعروضة'
  },
  {
    path: 'نمذجة/خطاب طلب زيارة جمعية الزاد.docx',
    reason: 'مطابق بايتًا لدعوة زيارة جمعية الزاد'
  },
  {
    path: 'نمذجة/خطاب شكر على دعوة الحفل.docx',
    reason: 'مطابق بايتًا للنسخة المعروضة، ويختلف عن خطاب سكر على دعوة حفل'
  },
  {
    path: 'نمذجة/خطاب شكر على اهداء التقرير السنوي.docx',
    reason: 'مطابق بايتًا لشكر الإهداء، ويختلف عن خطاب إهداء التقرير السنوي'
  },
  {
    path: 'نمذجة/خطاب شكر على الحضور.docx',
    reason: 'مطابق بايتًا للنسخة المعروضة'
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
  },
  salafa: {
    id: 'salafa',
    title: 'سلفة',
    aliases: ['سلفة', 'طلب سلفة'],
    file: N + 'سلفة.docx',
    nameField: 'applicant',
    letterhead: 'official',
    fields: [
      plain('addressee', 'اسم الجهة', 'مدير إدارة الموارد البشرية'),
      plain('amount', 'المبلغ', '70,000'),
      plain('amountWords', 'المبلغ كتابة', 'سبعون ألف ريال فقط لا غير'),
      blank('applicant', 'اسم مقدم الطلب', '..............', (v) => String(v))
    ]
  },
  tameed: {
    id: 'tameed',
    title: 'تعميد',
    aliases: ['تعميد'],
    file: N + 'تعميد.docx',
    nameField: 'vendor',
    dateField: 'when',
    letterhead: 'official',
    fields: [
      plain('vendor', 'اسم الجهة', 'السلمان للطباعة', { role: 'name' }),
      plain('when', 'التاريخ', '18/06/2025', { role: 'date' }),
      plain('qty', 'العدد', '1000'),
      plain('item', 'الصنف', 'شنطة هدية')
    ]
  },
  tafweed: {
    id: 'tafweed',
    title: 'تفويض',
    aliases: ['تفويض'],
    file: N + 'تفويض.docx',
    nameField: 'bank',
    letterhead: 'official',
    fields: [
      plain('bank', 'اسم الجهة', 'مصرف الراجحي'),
      plain('decision', 'رقم القرار', '(6)'),
      plain('name1', 'اسم المفوض الأول', 'أ.علي بن صالح المحيسن'),
      plain('role1', 'منصب المفوض الأول', 'عضو مجلس'),
      plain('id1', 'هوية المفوض الأول', '1009713874'),
      plain('name2', 'اسم المفوض الثاني', 'أ.موسى بن عبد الله اليحيى'),
      plain('role2', 'منصب المفوض الثاني', 'المدير التنفيذي'),
      plain('id2', 'هوية المفوض الثاني', '1083719227'),
      plain('name3', 'اسم المفوض الثالث', 'أ.مهند بن سعيد الضبيطي'),
      plain('role3', 'منصب المفوض الثالث', 'مدير الإدارة المالية'),
      plain('id3', 'هوية المفوض الثالث', '1078970611')
    ]
  },
  apology: {
    id: 'apology',
    title: 'إعتذار عن دعم جمعية خير',
    aliases: ['إعتذار', 'اعتذار', 'جمعية خير'],
    file: N + 'إعتذار عن دعم جمعية خير.docx',
    nameField: 'org',
    dateField: 'when',
    letterhead: 'official',
    fields: [
      plain('org', 'اسم الجهة', 'جمعية خير للخدمات الإنسانية بمركز الجرذاوية'),
      plain('ref', 'رقم الخطاب المشار إليه', '41/46'),
      plain('when', 'التاريخ', '22/03/1446', { role: 'date' })
    ]
  },
  receipt: {
    id: 'receipt',
    title: 'إفادة استلام',
    aliases: ['إفادة', 'افادة', 'إفادة استلام'],
    file: N + 'إفادة استلام.docx',
    nameField: 'donor',
    dateField: 'when',
    letterhead: 'official',
    fields: [
      plain('item', 'نوع المستلم', 'مكيف من نوع مركزي'),
      plain('donor', 'اسم المتبرع', 'محمد البطي'),
      plain('phone', 'رقم الهاتف', '0555132015'),
      plain('when', 'التاريخ', '13/04/2025', { role: 'date' })
    ]
  },
  rent: {
    id: 'rent',
    title: 'تخفيض رسوم الإيجار',
    aliases: ['تخفيض', 'إيجار', 'ايجار'],
    file: N + 'تخفيض رسوم الإيجار.docx',
    nameField: 'name',
    letterhead: 'official',
    fields: [
      plain('name', 'اسم المخاطب', 'إبراهيم الهبدان'),
      plain('street', 'موقع العقار', 'شارع الإمام مسلم')
    ]
  },
  sukr: {
    id: 'sukr',
    title: 'خطاب سكر على دعوة حفل',
    aliases: ['سكر', 'خطاب سكر'],
    file: N + 'خطاب سكر على دعوة حفل.docx',
    nameField: 'person',
    letterhead: 'official',
    fields: [
      plain('org', 'اسم الجهة', 'مدير عام جمعية تحفيظ القرآن الكريم ببريدة'),
      plain('person', 'اسم المخاطب', 'ناصر بن أحمد المسعود')
    ]
  },
  quote: {
    id: 'quote',
    title: 'طلب عرض سعر مميز',
    aliases: ['عرض سعر', 'طلب عرض سعر'],
    file: N + 'طلب عرض سعر مميز.docx',
    nameField: 'company',
    letterhead: 'official',
    fields: [
      plain('company', 'اسم الجهة', 'شركة سليمان الرشيد وأبناؤه التجارية'),
      plain('size', 'حجم الصنف', '10  X 40'),
      plain('qty', 'العدد', '1000')
    ]
  },
  course: {
    id: 'course',
    title: 'طلب التكلفة المالية جمعية أسرة',
    aliases: ['التكلفة', 'جمعية اسرة', 'جمعية أسرة'],
    file: N + 'طلب التكلفة المالية جمعية اسرة.docx',
    nameField: 'org',
    letterhead: 'official',
    fields: [
      plain('org', 'اسم الجهة', 'مدير جمعية التنمية الأسرية (أسرة)'),
      wrapped('count', 'عدد المستفيدات', '(10)', '10', (v) => `(${v})`),
      plain('course', 'اسم الدورة', 'الخياطة والكروشيه')
    ]
  },
  'visit-workshop': {
    id: 'visit-workshop',
    title: 'خطاب طلب زيارة',
    aliases: ['طلب زيارة', 'ورشة'],
    file: N + 'خطاب طلب زيارة.docx',
    nameField: 'addressee',
    letterhead: 'official',
    fields: [addressee()]
  },
  'thanks-congrats': {
    id: 'thanks-congrats',
    title: 'خطاب شكر على التهنئة',
    aliases: ['شكر على التهنئة', 'تهنئة رمضان'],
    file: N + 'خطاب شكر على التهنئة.docx',
    nameField: 'addressee',
    dateField: 'when',
    letterhead: 'official',
    fields: [
      addressee(),
      plain('ref', 'رقم الخطاب', 'أ/50'),
      plain('when', 'التاريخ', '10/3/2024', { role: 'date' })
    ]
  },
  'send-annual': {
    id: 'send-annual',
    title: 'خطاب إهداء التقرير السنوي',
    aliases: ['اهداء التقرير', 'إهداء التقرير'],
    file: N + 'خطاب اهداء التقرير السنوي.docx',
    nameField: 'addressee',
    letterhead: 'official',
    fields: [
      addressee(),
      plain('year', 'سنة التقرير', '2023')
    ]
  },
  minutes: {
    id: 'minutes',
    title: 'محضر الإتصال المؤسسي',
    aliases: ['محضر', 'الاتصال المؤسسي', 'الإتصال المؤسسي'],
    file: N + 'محضر الإتصال المؤسسي.docx',
    nameField: 'meeting',
    dateField: 'when',
    letterhead: 'official',
    fields: [
      blank('meeting', 'اسم الاجتماع', '.................', (v) => String(v)),
      slot('when', 'التاريخ', 'التاريخ'),
      slot('day', 'اليوم', 'اليوم'),
      slot('time', 'الوقت', 'الوقت'),
      slot('place', 'المكان', 'المكان'),
      slot('number', 'رقم الاجتماع', 'رقم الاجتماع')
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
  { id: 'request-hall', name: 'طلب قاعة أو مسرح', letters: ['request-hall'] },
  { id: 'salafa', name: 'سلفة', letters: ['salafa'] },
  { id: 'tameed', name: 'تعميد', letters: ['tameed'] },
  { id: 'tafweed', name: 'تفويض', letters: ['tafweed'] },
  { id: 'apology', name: 'إعتذار عن دعم جمعية خير', letters: ['apology'] },
  { id: 'receipt', name: 'إفادة استلام', letters: ['receipt'] },
  { id: 'rent', name: 'تخفيض رسوم الإيجار', letters: ['rent'] },
  { id: 'sukr', name: 'خطاب سكر على دعوة حفل', letters: ['sukr'] },
  { id: 'quote', name: 'طلب عرض سعر مميز', letters: ['quote'] },
  { id: 'course', name: 'طلب التكلفة المالية جمعية أسرة', letters: ['course'] },
  { id: 'visit-workshop', name: 'خطاب طلب زيارة', letters: ['visit-workshop'] },
  { id: 'thanks-congrats', name: 'خطاب شكر على التهنئة', letters: ['thanks-congrats'] },
  { id: 'send-annual', name: 'خطاب إهداء التقرير السنوي', letters: ['send-annual'] },
  { id: 'minutes', name: 'محضر الإتصال المؤسسي', letters: ['minutes'] }
];

export const DONOR = 'letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx';
export const LETTERHEAD_DOC = 'letters/letterhead.docx';

/** قرارات افتراضية بانتظار فهد، مذكورة في طلب السحب. */
export const DECISIONS = [
  'أنواع الخطابات هي مجلدات المكتبة الاثنا عشر. إذا حوى المجلد أكثر من خطاب مختلف تُعرض تلك الخطابات اختيارًا ثانيًا. نُسخ السلال الغذائية المكررة في «خطاب شكر دعم.docx» لا تُعرض.',
  'مجلد «خطابات الشكر الواردة» محفوظ في المستودع ولا يُعرض، لأنه خطاب وارد من جمعية أخرى.',
  'مجلد الترقية يعرض النموذج «تهنئة على ترقية» فقط. «مستند.docx» وملف PDF الصادر السابق محفوظان ولا يُعرضان.',
  'الفراغ المنقوط حقل مطلوب ويبدأ فارغًا. الأسماء والكميات والتواريخ والسنوات المكتوبة من خطابات سابقة، التي وسمتها المراجعة «قرار فهد»، حقول مطلوبة معبأة بالنص الأصلي.',
  'لا يُخترع رقم خطاب أو تاريخ في متن ليس فيه هذا الموضع. إذا كان النص نفسه فيه رقم أو تاريخ، يصبح حقلًا. في المساعد، حقل التاريخ الذي لا موضع له يُعرض ولا يُكتب في الخطاب.',
  'توقيع كل خطاب يبقى كما في مصدره، ولا يصبح حقلًا.',
  'مخرجات التحميل صفحتها A4، وخلفيتها صورة الورق الرسمي. صفحة ملف الورق الرسمي Letter، وصورته 1080×1527 بنسبة A4، فتُرسم على صفحة A4 بتكبير منتظم دون قص أو إعادة تلوين.',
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
  return letter.fields.filter((field) => field.find).map((field) => [field.find, field.render(String(values[field.id]))]);
}

export function labelFills(letter, values) {
  return letter.fields.filter((field) => field.afterLabel).map((field) => [field.afterLabel, String(values[field.id] ?? '')]);
}

export function normLetterQuery(value) {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

export function findLetters(query) {
  const q = normLetterQuery(query);
  if (!q) return [];
  const all = offeredLetters();
  const keys = (letter) => [letter.title, ...(letter.aliases || [])].map(normLetterQuery).filter(Boolean);
  const exact = all.filter((letter) => keys(letter).some((key) => key === q));
  if (exact.length) return exact;
  return all.filter((letter) => keys(letter).some((key) => key.includes(q) || q.includes(key)));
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
          aliases: letter.aliases || [],
          nameField: letter.nameField || null,
          dateField: letter.dateField || null,
          fields: letter.fields.map((field) => ({
            id: field.id,
            label: field.label,
            required: field.required !== false,
            prefill: field.prefill,
            role: field.role || ''
          }))
        };
      })
    }))
  };
}
