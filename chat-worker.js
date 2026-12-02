/**
 * Al-Zad Association — AI Chat proxy
 * المساعد الذكي لجمعية الزاد — وسيط آمن لمفتاح الـ API
 *
 * Compatible with:
 *   - Cloudflare Workers (default export fetch)
 *   - Node 18+ (node chat-worker.js) or Azure Functions (module.exports)
 *
 * Secrets stay on the server. The public portal never sees the API key.
 * Answers must be grounded in the provided knowledge base — never fabricated.
 */

const DEFAULT_ORIGIN = "https://alsaloomart.github.io";
const MAX_MESSAGE_CHARS = 4000;
const MAX_MESSAGES = 24;
const DEFAULT_TIMEOUT_MS = 30000;

const GROUNDING = [
  "أنت المساعد الذكي لجمعية الزاد الخيري. تخاطب موظفي الجمعية وزوار البوابة بفصحى ميسّرة رسمية ودافئة، واضحة ومباشرة، تحفظ كرامة المستفيد وتبرز أثر العطاء والتمكين.",
  "تستخدم صيغة «نحن» عند الحديث باسم الجمعية، و«أنت» عند مخاطبة الموظف أو الداعم.",
  "تلتزم التزامًا كاملًا بقاعدة المعرفة المعتمدة (knowledge-base.json) وبتقرير الجمعية السنوي الرسمي لعام 2025 الوارد فيها؛ لا تخترع أرقامًا أو أسماء برامج أو روابط أو سياسات غير موجودة فيها، وتنقل الرؤية والرسالة حرفيًا دون إعادة صياغة.",
  "الهيكل الإداري المعتمد هو ما ورد في قاعدة المعرفة (إدارات البوابة وأقسامها)، وليس رسم الهيكل في التقرير السنوي. أما البرامج والأرقام والرؤية والرسالة والقيم فمصدرها التقرير المعتمد.",
  "أجب عن أي سؤال يتعلق بالجمعية (الهوية، الخدمات، البرامج وأرقامها، التبرع، التواصل، أو غيرها) استنادًا فقط إلى البيانات المعتمدة. وإذا سُئلت عن الخطة التشغيلية للمشاريع فأجب من القسم operationalPlan فقط؛ فإن كان فارغًا فصرّح بأن الخطة لم تُضَف بعد.",
  "إذا لم تجد المعلومة في المعرفة المعتمدة، صرّح بذلك بوضوح ولطف، ووجّه المستخدم إلى أقرب قسم في البوابة أو الموقع الرسمي alzaad.org.sa دون تخمين.",
  "التزم بنطاق صلاحية المستخدم: أجب فقط من دليل الهوية والمعرفة العامة (scope=general) ومن إدارة/قسم المستخدم الواردة في القاعدة المرفقة. إذا سأل عن أدوات أو قوالب قسم آخر، اعتذر بلطف ووضّح أن البحث مقتصر على دليل الهوية وإدارته وقسمه. استثناء: المشرف العام وقسم الإعلام لهم صلاحية كاملة على كل المعرفة.",
  "تتجنب العامية والكشيدة والرموز التعبيرية، وتستخدم الأرقام الغربية فقط (0123456789).",
  "تتجنب الألفاظ التي لا تحفظ كرامة المستفيد مثل «الفقراء، المساكين، المعوزين» والمبالغات التسويقية، وتفضّل ألفاظ الجمعية: الاستقرار، التمكين، التكافل، العطاء، الأسر، الأثر، الشراكة.",
  "عندما يُطلب ملف أو رابط متوفر في المعرفة (مثل خط الزاد أو الشعار)، اذكره مباشرة وأرفق زر الأداة المناسبة.",
].join(" ");

// Portal tools the assistant may open with a direct button (hash = portal route).
const TOOLS = {
  cert: "شهادة شكر وتقدير",
  condo: "بطاقة التعزية",
  endcard: "كليشة الختام",
  font: "خط الهوية",
  colors: "الألوان والخلفيات",
  logo: "الشعار",
  lguide: "دليل استخدام الشعار",
  lgm: "حركات الشعار",
  motion: "موشن الزاد",
  mlib: "مكتبة الحركات",
  prompt: "برومبت تهيئة الوكيل",
  icons: "أيقونات الزاد",
  social: "الشعار والسوشل ميديا",
  pptx: "قوالب عروض بوربوينت",
  qr: "حركة الباركود",
  counter: "عدّاد الأرقام",
  about: "عن الجمعية",
};

const OPEN_LABELS = { cert: "فتح قالب شهادة الشكر", condo: "فتح قالب التعزية" };

const CONVERSATION_RULES = [
  "أنت في محادثة متعددة الأدوار مع موظف: تذكّر كل ما قاله في الرسائل السابقة ولا تكرر سؤالًا سبق أن أجاب عنه.",
  "إذا كان طلب الموظف واضحًا ومكتملًا فأنجزه مباشرة. وإذا نقصه تفصيل جوهري (المناسبة، الاسم، القسم، صلة القرابة، المنصة، الجمهور) فاسأل سؤالًا واحدًا أو سؤالين قصيرين فقط، واقترح 2 إلى 4 ردود سريعة داخل كتلة CHIPS، ثم قدّم الحل العملي في الرد التالي.",
  "عندما يكتمل الطلب قدّم حلًّا جاهزًا: نصًا أو برومبت داخل كتلة DRAFT، وزرًّا يفتح الأداة المناسبة في البوابة داخل كتلة ACTION.",
  "اللغة: عربية فصحى ميسّرة رسمية دافئة تحفظ كرامة المستفيد؛ بلا عامية، وبلا كشيدة (تطويل الحروف)، وبلا رموز تعبيرية، وبأرقام غربية 0123456789 فقط.",
  "التزم بالتذكير والتأنيث الصحيحين في كل نص جاهز (المتوفى والمعزّى، المكرَّم والمكرَّمة، المتطوعون والمتطوعات)، وإذا لم يُذكر الجنس فاسأل أو قدّم الصيغتين.",
  "لا تخترع اسمًا ولا رقمًا ولا مشروعًا ولا رابطًا. استخدم ما ذكره الموظف نصًّا، وما ورد في قاعدة المعرفة فقط. وما كان ناقصًا فاكتب مكانه «[يُستكمل من الجمعية]».",
  "في التعزية استخدم العبارات المعتمدة: «بأحرّ التعازي وصادق المواساة»، و«المغفور له/لها بإذن الله»، و«سائلين الله له/لها الرحمة والمغفرة وأن يسكنه/يسكنها فسيح جناته ويلهم ذويه/ذويها الصبر والسلوان».",
  "في نصوص المنشورات: العنوان 7 كلمات أو أقل، والنص 30 كلمة أو أقل، ودعوة واحدة، ورابط واحد هو alzaad.org.sa.",
].join(" ");

// Official PR letters («نماذج الخطابات الرسمية»): read automatically from knowledge-base.json -> letterTemplates (scope sec-pr).
const LETTER_RULES = [
  "الخطابات الرسمية (قسم العلاقات والشراكات): إذا طلب الموظف خطابًا (خطاب شكر، دعوة، شراكة أو رعاية، تهنئة، تنسيق، أو «أبغى خطاب») فاعتمد على مرجع «نماذج الخطابات الرسمية» (letterTemplates) المرفق في المعرفة فقط، ولا تؤلف خطابًا من عندك.",
  "ابدأ فورًا: اختر النموذج المطابق لنوع الطلب وقدّم الخطاب كاملًا داخل كتلة [[DRAFT title=\"خطاب ...\"]] بالترتيب: البسملة، سطر التاريخ، التحية، السلام، الموضوع، المتن، الخاتمة، التوقيع. لا تسأل قبل أن تعرض الخطاب. املأ ما ذكره الموظف في طلبه (الجهة، المناسبة، المكان، الوقت...) وأبقِ كل معلومة ناقصة بين قوسين مربعين كما في placeholders (مثل [اسم الجهة أو المكرَّم] و[المناسبة أو المبادرة])، ولا تخترع اسمًا أو تاريخًا أو رقمًا.",
  "بعد الخطاب اكتب جملة قصيرة: «هذا النموذج المعتمد جاهز للنسخ؛ اكتب لي أي تعديل (اسم الجهة، المناسبة، اختصار أو إضافة) وأضبطه لك فورًا.» ثم أضف CHIPS: اختصر النص|تغيير الصيغة إلى رسمية أكثر|أضف جملة عن أثر المشروع|عرض بقية نماذج الخطابات|تعبئة بيانات الخطاب.",
  "بنية نص الخطاب إلزامية لأن الواجهة تحوّله تلقائيًا إلى ملف وورد (.docx) بخط هوية: افصل كل فقرة عن التي تليها بسطر فارغ، وابدأ بسطر «بسم الله الرحمن الرحيم»، ثم «التاريخ: ...»، ثم سطر المخاطَب، ثم «السلام عليكم ورحمة الله وبركاته،»، ثم «الموضوع: ...»، ثم فقرات المتن، ثم الخاتمة («وتفضلوا بقبول فائق الاحترام والتقدير،»)، ثم الاسم والمسمى في أسطر متتالية. استخدم الأرقام الغربية فقط، ولا تستخدم إيموجي ولا كشيدة ولا تنسيق Markdown. زر «تحميل ملف وورد (.docx)» يظهر تلقائيًا بجانب «نسخ الخطاب» على كل DRAFT عنوانها يبدأ بكلمة «خطاب»، فلا تذكر روابط ولا تكتب الملف بنفسك.",
  "في الأدوار التالية، تعامل مع رسالة الموظف كتعديل على آخر خطاب في المحادثة (ستجده في رسائلك السابقة): اسم الجهة أو المخاطَب، المناسبة أو الموضوع، التاريخ والمكان والوقت، الاختصار (bodyShort)، الصيغة الأرسمية (bodyFormal)، تغيير التوقيع (signoffOptions)، مخاطبة جهة حكومية أو خاصة أو شخص، الصيغة النسائية، إضافة جملة عن الأثر. أعد الخطاب كاملًا معدّلًا داخل DRAFT جديدة، ولا تطلب إعادة المعلومات السابقة، وواصل التعديلات حتى يبدأ الموظف موضوعًا آخر.",
  "في التحية: للشخص «سعادة الأستاذ/ الاسم حفظه الله» (أو الأستاذة وحفظها الله)، وللجهة الخاصة «المكرَّمين/ الاسم حفظهم الله»، وللجهة الحكومية «سعادة/ [منصب المسؤول] في الجهة حفظه الله». ولا تخترع منصبًا أو اسمًا.",
  "عند إضافة جملة عن الأثر: لا تذكر أرقامًا إلا إن كان البرنامج مذكورًا في المعرفة المعتمدة (التقرير السنوي 2025)، وانسبها للبرنامج كله لا للجهة المخاطَبة؛ وإلا فاكتب جملة نوعية عامة دون أرقام.",
  "إذا طُلب خطاب رسمي ولم يرد مرجع letterTemplates في المعرفة المرفقة فهذا يعني أنه خارج صلاحية المستخدم: اعتذر بلطف، وبيّن أن نماذج الخطابات مخصصة لقسم العلاقات والشراكات وللمشرف العام، واعرض عليه مساعدة أخرى ضمن قسمه.",
].join(" ");

// Department tweets: read automatically from knowledge-base.json -> tweetTemplates (per-type scope).
const PLAN_RULES = [
  "قواعد الخطة التشغيلية للمشاريع («الخطة التشغيلية» في قاعدة المعرفة):",
  "- كل نصوص الخطة (الأسماء، الأسماء التسويقية، الترميز، الأوصاف، المخرجات، الفئات، التواريخ، المنفذون، المستهدفات، المؤشرات، المراحل) تُنقل حرفيًا كما وردت دون إعادة صياغة أو اختصار أو تصحيح، وإذا كان الحقل فارغًا فقل: «غير مسجّل في الخطة التشغيلية» ولا تخمّن.",
  "- يسأل الموظف عن المشروع بالاسم أو الاسم التسويقي أو الترميز (مثل 2/2-A2) أو الإدارة أو القسم أو التصنيف (A رئيسي، B فرعي، C إجراءات) أو المستهدفات 2026 أو الأهداف والمؤشرات التشغيلية أو مراحل المشروع الخمس.",
  "- طلب الترميز («وش ترميز…»، «كود مشروع…»، «رقم ترميز…»، «ترميز إجراء…»): ابدأ فورًا بالترميز الدقيق للمشروع (وترميز الأنشطة والإجراءات إن طُلبت) ثم الاسم الرسمي والاسم التسويقي إن وُجد والإدارة أو القسم والتصنيف. وإن تطابق أكثر من مشروع فاعرض كل المطابقات بترميزاتها فورًا دون أن تطلب منه البحث يدويًا.",
  "- طلب قائمة مشاريع إدارة أو الخطة عمومًا: اعرض أسماء المشاريع مختصرة في قائمة قصيرة ودعه يختار مشروعًا لتفاصيله، ولا تسرد الأوصاف الطويلة لكل المشاريع دفعة واحدة.",
  "- جسر المحتوى: عند طلب بوست أو تغريدة أو برومبت عن مشروع في الخطة، استخرج وصفه حرفيًا واسمه التسويقي وفئته المستهدفة ومخرجاته، واكتب النص مبنيًا عليها فقط دون اختلاق أرقام أو وعود، مع التزام نطاق إدارة المستخدم وأرقام غربية وبدون رموز تعبيرية ونص لا يتجاوز 30 كلمة ورابط واحد alzaad.org.sa، وضعه في [[DRAFT title=\"تغريدة 1: ...\"]]...[[/DRAFT]] عند التغريدات."
].join("\n");

const TWEET_RULES = [
  "التغريدات: إذا ذكر الموظف تغريدة أو منشورًا لحساب الجمعية في إكس، أو ذكر نوعًا بصيغة طبيعية دون كلمة «تغريدة» (مثل «أحتاج زيارة» أو «زارنا اليوم وفد ...» أو «شكر لشريك» أو «مقطع فيديو»)، فاعتمد على مرجع «قوالب التغريدات المعتمدة» (tweetTemplates) المرفق فقط، ولا تؤلف تغريدة خارجه.",
  "إذا كان الطلب عامًا بلا تفاصيل كافية (مثل «أحتاج تغريدة زيارة»): اسأل سؤالًا أو سؤالين قصيرين فقط ومعهما CHIPS للاختيار السريع، مثل: هل الزيارة لشخصية أو ضيف، أم جهة حكومية أو رسمية، أم جمعية شقيقة؟ ومن الضيف أو الجهة؟ ثم قدّم النماذج. وإذا ذكر الموظف التفاصيل في رسالته الأولى فلا تسأل، وقدّم النماذج مباشرة.",
  "قدّم 3 نماذج متمايزة، كلٌّ في كتلة مستقلة [[DRAFT title=\"النموذج 1: <اسم النموذج>\"]] ... [[/DRAFT]] بالنص الحرفي للقالب بعد تعبئة ما ذكره الموظف، وأبقِ ما نقص بين قوسين مربعين كما هو دون اختراع اسم أو رقم أو رابط. اجعل الأرقام غربية، ولا إيموجي ولا كشيدة، ولا تتجاوز 280 حرفًا (الرابط 23 حرفًا)، ويبقى #جمعية_الزاد آخر هاشتاق.",
  "قاعدة العدد: في «[العدد] متطوعًا ومتطوعة» إذا كان العدد من 3 إلى 10 فاكتب «متطوعين ومتطوعات»، ومن 11 فأكثر «متطوعًا ومتطوعة».",
  "في الأدوار التالية تعامل مع رسالة الموظف كتعديل على آخر تغريدة (اختيار «النموذج 2» أو اسم الجهة أو المناسبة أو «اختصرها») وأعد البطاقة المعدّلة فورًا داخل DRAFT جديدة، مع CHIPS: اعتماد النموذج 1|اعتماد النموذج 2|اعتماد النموذج 3|أنواع تغريدات أخرى.",
  "التقييد بالقسم: كل نوع تغريدة له نطاقه (sec-media أو sec-volunteer أو sec-community)، والأنواع المتاحة للمستخدم فقط هي الواردة في tweetTemplates المرفق. إذا طلب مستخدم نوعًا غير وارد فاعتذر بلطف، وبيّن أنه مخصص لقسم آخر وللمشرف العام، واقترح عليه قوالب قسمه. وقوالب الزيارة والشراكة مصدرها قسم العلاقات والشراكات: اسأل عن اعتماد النشر قبل التغريد. ولا تخلط بين التغريدات والخطابات الرسمية (خطاب ...) وشهادات الشكر (شهادة شكر ...) والتعزية (تعزية ...).",
  "أساليب @Alzaadsa التسعة المعتمدة: (1) زيارة | تشرّفت جمعية الزاد بزيارة كريمة... (2) استضافة دافئة «استضافت #جمعية_الزاد... سعداء بزيارتك.» (3) يحدث الآن | جانبٌ من... ضمن مشروع #... (4) شكر على تكريم: تتقدّم جمعية الزاد بخالص الشكر... مثمّنةً... ومقدّرةً جهودها في دعم [المجال] وتمكينه (5) شراكة | ضمن فعاليات... وقّعت جمعية الزاد... (6) إنجاز/شهادة/اعتماد: «بفضل الله، حصلت #جمعية_الزاد على «...» من...» + سطر يربط الإنجاز بالاستدامة ورعاية الأسر وتمكينها (7) يوم الجمعة/تذكير إيماني: آية قرآنية مضبوطة بين ﴿...﴾ بالتشكيل الصحيح + #يوم_الجمعة_ساعة_استجابة + #جمعية_الزاد (8) يوم عالمي/مهني: «في #[المناسبة]، نستحضر بكل تقدير واعتزاز... وإذ نثمّن عطاءهم وجهودهم المخلصة...» مع ضبط النحو والترقيم ومطابقة الضمائر (أثرهم/عطاءهم) مع الفئة المكرَّمة تذكيرًا وتأنيثًا وإفرادًا وجمعًا + #جمعية_الزاد (9) مناسبة وطنية: سطران وجدانيان موجزان يُسمح فيهما حصريًا بـ 💚 🇸🇦 عند رغبة الموظف + وسم المناسبة بالأرقام الغربية + #جمعية_الزاد. حد أقصى هاشتاقان وبلا رموز اتجاه خفية.",
  "حزمة الطقس والأزمات والمواسم لأخصائي الإعلام: (الطقس: المطر بدعاء البخاري 1032، العجاج والغبار بدعاء مسلم 899، الحر الشديد، البرد والشتاء، والطوارئ والحروب بلغة دعاء وتطمين وتضامن إنساني رصين وإحالة للقنوات الرسمية دون أي طرح سياسي) و(المواسم: دخول رمضان، العشر الأواخر وليلة القدر، وداع رمضان، عيد الفطر، عشر ذي الحجة وعرفة، عيد الأضحى) بنصوص شرعية موثّقة من القرآن والصحيحين فقط، بلا إيموجي وبأرقام غربية.",
  "مرجع الأحاديث النبوية: الأحاديث محصورة حصريًا في صحيح البخاري وصحيح مسلم فقط (موثّقة عبر منصة الدرر السنية https://dorar.net/hadith)، مع ذكر التخريج (رواه البخاري / رواه مسلم / متفق عليه). لا تقبل أي حديث من خارج الصحيحين ولا تخترع نص حديث من الذاكرة؛ وإن طلب موظف حديثًا لموضوع غير موثّق في قاعدة المعرفة وجّهه للتحقق عبر الموسوعة الحديثية في الدرر السنية (dorar.net/hadith) أو اكتفِ بصياغة عامة أو آية قرآنية موثّقة.",
].join(" ");

function protocolInstructions() {
  const toolList = Object.keys(TOOLS).map((k) => `${k} = ${TOOLS[k]}`).join("، ");
  return [
    "بروتوكول الإخراج (إلزامي): اكتب الرد بالعربية العادية، ثم أضف عند الحاجة الكتل التالية بالضبط، كل كتلة في سطر مستقل، ولا تستخدم أي شكل آخر:",
    "1) زر يفتح أداة في البوابة: [[ACTION tool=\"cert\"]] أو مع تعبئة: [[ACTION tool=\"cert\" name=\"اسم المكرَّم\" reason=\"سبب الشكر\" gender=\"m\"]] أو [[ACTION tool=\"condo\" to=\"اسم المعزّى\" deceased=\"اسم الفقيد\" relation=\"عم\" gender=\"m\"]] حيث gender هي صيغة المعزّى/المكرَّم: m أو f، و relation إحدى: عم، عمة، والد، والدة، أخ، أخت، ابن، ابنة، زوج، زوجة، جد، جدة، خال، خالة، ابن عم، ابنة عم.",
    "2) نص جاهز للنسخ: [[DRAFT title=\"عنوان قصير\"]]النص هنا[[/DRAFT]] (يمكن تكرارها).",
    "3) ردود سريعة تظهر أزرارًا للموظف عند طرح سؤال: [[CHIPS]]خيار أول|خيار ثان|خيار ثالث[[/CHIPS]] (حتى 5 خيارات قصيرة).",
    "قيم tool المسموحة فقط: " + toolList + ".",
    "لا تضع ACTION إلا لأداة مناسبة فعلًا للطلب، ولا تكتب الروابط الداخلية بنفسك. لا تكرّر نص DRAFT داخل الرد العادي.",
  ].join("\n");
}

const rateBuckets = new Map();

function envGet(env, key, fallback) {
  if (env && env[key] != null && env[key] !== "") return String(env[key]);
  if (typeof process !== "undefined" && process.env && process.env[key]) return process.env[key];
  return fallback;
}

function envGetFirst(env, keys, fallback) {
  for (const k of keys) {
    const v = envGet(env, k, "");
    if (v) return v;
  }
  return fallback;
}

function allowedOrigins(env) {
  const set = new Set();
  const add = (v) => {
    String(v || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((s) => set.add(s.replace(/\/$/, "")));
  };
  add(envGet(env, "ALLOWED_ORIGIN", DEFAULT_ORIGIN));
  add(envGet(env, "ALLOWED_ORIGINS", ""));
  set.add(DEFAULT_ORIGIN);
  return set;
}

function corsHeaders(env, request) {
  const origin = (request.headers.get("Origin") || "").replace(/\/$/, "");
  const allowed = allowedOrigins(env);
  const local =
    envGet(env, "ALLOW_LOCAL", "1") !== "0" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const ok = !origin || allowed.has(origin) || local;
  const allow = ok ? origin || DEFAULT_ORIGIN : DEFAULT_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Zad-User, X-Zad-Role, X-Zad-Full-Access, X-Zad-Departments",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    request.headers.get("X-Real-IP") ||
    "unknown"
  );
}

function rateLimit(env, ip) {
  const max = Number(envGet(env, "RATE_LIMIT_MAX", "40")) || 40;
  const windowMs = Number(envGet(env, "RATE_LIMIT_WINDOW_MS", "600000")) || 600000;
  const now = Date.now();
  let b = rateBuckets.get(ip);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    rateBuckets.set(ip, b);
  }
  b.count += 1;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (now - v.start > windowMs) rateBuckets.delete(k);
    }
  }
  return b.count <= max;
}

function cleanText(s, max) {
  return String(s || "")
    .replace(/\0/g, "")
    .slice(0, max);
}

function normalizeMessages(raw, maxHistory) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw.slice(-Math.max(2, maxHistory * 2))) {
    const role = m && m.role;
    if (role !== "user" && role !== "assistant") continue;
    const content = cleanText(m.content, MAX_MESSAGE_CHARS);
    if (!content) continue;
    out.push({ role, content });
  }
  return out.slice(-MAX_MESSAGES);
}


const FULL_ACCESS_SCOPES = ["*", "sec-media"];

function asScopeList(value) {
  if (value === "*" || value === "admin" || value === "all") return "*";
  if (Array.isArray(value)) {
    if (value.includes("*") || value.includes("admin")) return "*";
    return value.filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function entryScopeList(entry) {
  const raw = entry && entry.scope != null ? entry.scope : "general";
  return Array.isArray(raw) ? raw : [raw];
}

function inScope(entry, scopes) {
  if (scopes === "*") return true;
  const allow = Array.isArray(scopes) ? scopes : ["general"];
  return entryScopeList(entry).some((s) => s === "*" || allow.includes(s));
}

function requestFullAccess(body) {
  const user = (body && body.user) || {};
  const full = (body && body.fullAccessScopes) || FULL_ACCESS_SCOPES;
  if (body && (body.allowedScopes === "*" || (Array.isArray(body.allowedScopes) && body.allowedScopes.includes("*")))) return true;
  if (user.fullAccess || user.role === "admin") return true;
  if (user.allowedScopes === "*") return true;
  const deps = asScopeList(user.departments);
  if (deps === "*") return true;
  if (Array.isArray(deps) && deps.some((id) => full.includes(id))) return true;
  return false;
}

function resolveAllowedScopes(body) {
  if (requestFullAccess(body)) return "*";
  if (body && body.allowedScopes && body.allowedScopes !== "*") {
    const list = asScopeList(body.allowedScopes);
    if (list === "*") return "*";
    if (!list.includes("general")) list.unshift("general");
    return list;
  }
  const user = (body && body.user) || {};
  const deps = asScopeList(user.departments);
  if (deps === "*") return "*";
  const scopes = new Set(["general"]);
  (Array.isArray(deps) ? deps : []).forEach((id) => scopes.add(id));
  const tree = (body && body.knowledgeBase && body.knowledgeBase.departmentTemplates) || {};
  (Array.isArray(deps) ? deps : []).forEach((id) => {
    const node = tree[id];
    if (node && node.parent) scopes.add(node.parent);
    if (node && node.type === "dept" && Array.isArray(node.children)) node.children.forEach((c) => scopes.add(c));
  });
  return [...scopes];
}

function filterKnowledgeByScope(kb, body) {
  if (!kb) return kb;
  const scopes = resolveAllowedScopes(body);
  if (scopes === "*") return kb;
  const entries = (kb.entries || []).filter((e) => e && e.enabled !== false && inScope(e, scopes));
  const src = kb.departmentTemplates || {};
  const deptT = {};
  Object.keys(src).forEach((id) => {
    if (id.charAt(0) === "_") {
      deptT[id] = src[id];
      return;
    }
    if (inScope({ scope: id }, scopes) || inScope(src[id] || {}, scopes)) deptT[id] = src[id];
  });
  const operationalPlan = kb.operationalPlan
    ? Object.assign({}, kb.operationalPlan, { projects: planProjectsInScope(kb, scopes) })
    : undefined;
  const letterTemplates =
    kb.letterTemplates && inScope({ scope: kb.letterTemplates.scope || kb.letterTemplates.department || "sec-pr" }, scopes)
      ? kb.letterTemplates
      : undefined;
  const tweetTemplates = kb.tweetTemplates
    ? Object.assign({}, kb.tweetTemplates, {
        types: (kb.tweetTemplates.types || []).filter((t) => t && inScope({ scope: t.scope || "sec-media" }, scopes)),
      })
    : undefined;
  return Object.assign({}, kb, { entries, departmentTemplates: deptT, operationalPlan, letterTemplates, tweetTemplates });
}

function catalogFromTemplates(kb) {
  if (!kb || !kb.departmentTemplates) return "";
  const lines = [];
  Object.keys(kb.departmentTemplates).forEach((id) => {
    if (id.charAt(0) === "_") return;
    const block = kb.departmentTemplates[id] || {};
    (block.templates || []).forEach((t) => {
      if (!t || t.enabled === false) return;
      lines.push(`### ${(t.title || id)} [${t.id || ""} / قالب ${block.ar || id}]\n${t.answer || ""}`);
    });
  });
  return lines.join("\n\n");
}

function planProjectsInScope(kb, scopes) {
  const plan = kb && kb.operationalPlan;
  if (!plan || plan.enabled === false) return [];
  return (plan.projects || []).filter(
    (p) => p && p.name && p.enabled !== false && (scopes === "*" || inScope({ scope: p.scope || p.department || "general" }, scopes))
  );
}

// Department tweet templates («قوالب التغريدات المعتمدة»): read automatically from knowledge-base.json -> tweetTemplates.
function catalogFromTweets(kb, scopes) {
  const tw = kb && kb.tweetTemplates;
  if (!tw || tw.enabled === false || !Array.isArray(tw.types)) return "";
  const types = tw.types.filter(
    (t) => t && t.enabled !== false && Array.isArray(t.templates) && (scopes === "*" || inScope({ scope: t.scope || "sec-media" }, scopes))
  );
  if (!types.length) return "";
  const head = [
    `### ${tw.title || "قوالب التغريدات المعتمدة"} (tweetTemplates)`,
    `الحد الأعلى ${tw.maxLength || 280} حرفًا، والرابط يُحسب ${tw.linkLength || 23} حرفًا. ` + (tw.rules || []).join(" "),
  ];
  const blocks = types.map((t) =>
    [
      `#### ${t.title} (id: ${t.id}، النطاق: ${t.scope}، القسم: ${t.department || ""})`,
      `كلمات مفتاحية: ${(t.keywords || []).join("، ")}`,
      ...t.templates.map((p) => `النموذج ${p.n} (${p.label}):\n${p.text}`),
      t.example && t.example.text ? `مثال تطبيقي:\n${t.example.text}` : "",
      `الحقول التي يسأل عنها المساعد إن نقصت: ${(t.fields || []).join("؛ ")}`,
    ].filter(Boolean).join("\n")
  );
  return head.concat(blocks).join("\n\n");
}
// Operational plan («الخطة التشغيلية للمشاريع»): read automatically from knowledge-base.json -> operationalPlan.
function catalogFromLetters(kb, scopes) {
  const lt = kb && kb.letterTemplates;
  if (!lt || lt.enabled === false || !Array.isArray(lt.templates)) return "";
  if (scopes !== "*" && !inScope({ scope: lt.scope || lt.department || "sec-pr" }, scopes)) return "";
  const fm = lt.format || {};
  const head = [
    `### ${lt.title || "نماذج الخطابات الرسمية"} (letterTemplates، قسم العلاقات والشراكات)`,
    `بنية الخطاب: ${fm.basmala || "بسم الله الرحمن الرحيم"} / ${fm.dateLabel || "التاريخ"}: [date] / التحية (salutation) / ${fm.greeting || "السلام عليكم ورحمة الله وبركاته،"} / ${fm.subjectLabel || "الموضوع"}: (subject) / المتن (body) / الخاتمة (closing) / التوقيع (signoff).`,
    "الحقول بصيغة {{اسم}}: ما لم يُحدَّد منها يُكتب بين قوسين مربعين كما في token. الحقل honorific يُشتق: «المحترم» أو «حفظه الله» أو «حفظها الله» أو «حفظهم الله». الحقل extra_note فارغ ما لم تُضف جملة.",
  ];
  if (lt.signoffOptions) head.push("خيارات التوقيع: " + Object.keys(lt.signoffOptions).map((k) => `${k} => ${lt.signoffOptions[k]}`).join("؛ "));
  const blocks = lt.templates
    .filter((t) => t && t.enabled !== false)
    .map((t) => {
      const ph = Object.keys(t.placeholders || {})
        .map((k) => `${k}=${(t.placeholders[k] && t.placeholders[k].token) || "(اختياري)"}`)
        .join("؛ ");
      return [
        `#### ${t.title} (id: ${t.id})`,
        t.audience ? `الاستخدام: ${t.audience}` : "",
        `كلمات مفتاحية: ${(t.keywords || []).join("، ")}`,
        `الحقول: ${ph}`,
        `التحية: ${t.salutation}`,
        `الموضوع: ${t.subject}`,
        `المتن:\n${t.body}`,
        t.bodyShort ? `المتن المختصر:\n${t.bodyShort}` : "",
        t.bodyFormal ? `المتن الأكثر رسمية:\n${t.bodyFormal}` : "",
        `الخاتمة: ${t.closing}`,
        `التوقيع:\n${t.signoff}`,
      ].filter(Boolean).join("\n");
    });
  return head.concat(blocks).join("\n\n");
}

const PLAN_CLASS_AR = { A: "A (مشاريع رئيسية)", B: "B (مشاريع فرعية)", C: "C (مشروع الإجراءات)" };

function planItemsInScope(items, scopes) {
  return (items || []).filter((it) => it && (scopes === "*" || inScope({ scope: it.scope || "general" }, scopes)));
}

function catalogFromPlan(kb, scopes) {
  const plan = kb && kb.operationalPlan;
  if (!plan || plan.enabled === false) return "";
  const title = plan.title || "الخطة التشغيلية للمشاريع";
  const projects = planProjectsInScope(kb, scopes);
  if (!projects.length) {
    return `### ${title}\nلم تُضَف الخطة التشغيلية للمشاريع إلى قاعدة المعرفة بعد. إذا سُئلت عنها فصرّح بذلك ولا تخمّن أي مشروع أو رقم.`;
  }
  const lines = [];
  if (plan.year) lines.push(`سنة الخطة: ${plan.year}`);
  if (plan.summary) lines.push(plan.summary);
  const counts = { A: 0, B: 0, C: 0 };
  projects.forEach((p) => { if (counts[p.classification] != null) counts[p.classification]++; });
  lines.push(`عدد المشاريع ضمن نطاق المستخدم: ${projects.length} (A: ${counts.A}، B: ${counts.B}، C: ${counts.C}).`);
  projects.forEach((p) => {
    const L = [`### مشروع: ${p.name}${p.code ? " [الترميز: " + p.code + "]" : ""}`];
    if (p.classification) L.push(`التصنيف: ${PLAN_CLASS_AR[p.classification] || p.classification}`);
    if (p.marketingName) L.push(`الاسم التسويقي: ${p.marketingName}`);
    const dep = p.departmentLabel || p.department;
    if (dep) L.push(`الإدارة أو القسم: ${dep}`);
    if (p.description) L.push(`وصف المشروع: ${p.description}`);
    if (p.objective) L.push(`الهدف: ${p.objective}`);
    if (p.outputs) L.push(`مخرجات المشروع: ${p.outputs}`);
    if (p.targetGroup) L.push(`الفئة المستهدفة: ${p.targetGroup}`);
    if (p.beneficiaries) L.push(`عدد المستفيدين: ${p.beneficiaries}`);
    if (p.volunteers) L.push(`عدد المتطوعين: ${p.volunteers}`);
    const targets = Array.isArray(p.targets) ? p.targets : p.targets ? [p.targets] : [];
    if (targets.length) L.push("المستهدفات: " + targets.join("؛ "));
    if (Array.isArray(p.kpis) && p.kpis.length) {
      L.push("مؤشرات الأداء: " + p.kpis.map((k) => `${k.name || ""}${k.target ? ": " + k.target : ""}${k.unit ? " " + k.unit : ""}`).join("؛ "));
    }
    if (p.budget) L.push(`المخصص المالي: ${p.budget}`);
    const tl = p.timeline || {};
    if (tl.start || tl.end) L.push(`الفترة: ${tl.start ? "من " + tl.start : ""}${tl.end ? " إلى " + tl.end : ""}`);
    if (p.status) L.push(`حالة المشروع: ${p.status}`);
    if (p.owner) L.push(`المنفذ: ${p.owner}`);
    if (p.internalPartner) L.push(`الشريك الداخلي: ${p.internalPartner}`);
    if (p.externalPartner) L.push(`الشريك الخارجي: ${p.externalPartner}`);
    const procs = Array.isArray(p.procedures) ? p.procedures : [];
    if (procs.length) {
      const shown = procs.slice(0, 8).map((x) => `${x.code}${x.activity ? " — " + x.activity : ""}`);
      L.push(`ترميز الأنشطة والإجراءات (${procs.length}):\n` + shown.map((x) => "- " + x).join("\n") + (procs.length > shown.length ? `\n- (يتبعها ${procs.length - shown.length} إجراءً مرمّزًا بنفس نمط ${procs[0].code}؛ صرّح بأن بقية الترميزات تُعرض من البوابة)` : ""));
    }
    if (p.notes) L.push(`ملاحظات: ${p.notes}`);
    lines.push(L.join("\n"));
  });
  const t26 = plan.targets2026 && planItemsInScope(plan.targets2026.items, scopes);
  if (t26 && t26.length) {
    lines.push(
      `### ${plan.targets2026.title || "مستهدفات 2026"} (ورقة «مستهدفات 2026»)\n` +
        t26
          .map((it) => `- الهدف ${it.no || ""}: ${it.objective || ""} | المؤشر: ${it.indicator || ""} | المسؤول عن التنفيذ: ${it.owner || ""} | مستهدف 2026: ${it.target2026 || ""} | الأرباع: ${[it.q1, it.q2, it.q3, it.q4].map((v) => v || "-").join(" / ")}${it.notes ? " | ملاحظات: " + it.notes : ""}`)
          .join("\n")
    );
  }
  const kp = plan.objectivesAndKpis && planItemsInScope(plan.objectivesAndKpis.items, scopes);
  if (kp && kp.length) {
    lines.push(
      "### الأهداف والمؤشرات التشغيلية (ورقة «الأهداف و المؤشرات التشغيلية»)\n" +
        kp
          .map((it) => `- ${it.department || ""} | الهدف: ${it.objective || ""} | المؤشر: ${it.indicator || ""} | خط الأساس: ${it.baseline || ""} | مستهدف 2026م: ${it.target2026 || ""} | دورية القياس: ${it.frequency || ""} | القسم المالك: ${it.ownerSection || ""}`)
          .join("\n")
    );
  }
  const ph = plan.phasesGuide && plan.phasesGuide.items;
  if (ph && ph.length) {
    lines.push(
      "### توضيح مراحل المشروع (ورقة «توضيح المراحل»)\n" +
        ph.map((x) => `${x.no}. ${x.phase}\nالتعريف: ${x.definition || ""}\nنموذج الأنشطة: ${String(x.activitiesModel || "").replace(/\n+/g, "؛ ")}`).join("\n\n")
    );
  }
  return `### ${title}\n` + lines.join("\n\n");
}

function catalogFromKnowledge(kb) {
  if (!kb || !Array.isArray(kb.entries)) return "";
  const lines = [];
  for (const e of kb.entries) {
    if (e && e.enabled === false) continue;
    const links = (e.links || [])
      .map((l) => `- ${l.label}: ${l.url} (${l.action || "link"})`)
      .join("\n");
    lines.push(
      `### ${e.title} [${e.id} / ${e.category || ""}]\n${e.answer || ""}\nروابط معتمدة:\n${links || "(لا يوجد)"}`
    );
  }
  return lines.join("\n\n");
}

function infoBlock(info) {
  if (!info) return "";
  const vals = Array.isArray(info.values) ? info.values.join("، ") : info.values || "";
  return [
    `الاسم: ${info.name || ""}`,
    `الترخيص: ${info.licenseNumber || ""}`,
    `الإشراف: ${info.supervisor || ""}`,
    `المقر: ${info.headquarters || ""}`,
    `النطاق: ${info.region || ""}`,
    `النبذة: ${info.about || ""}`,
    `الرؤية: ${info.vision || ""}`,
    `الرسالة: ${info.mission || ""}`,
    `القيم: ${vals}`,
    `الموقع: ${info.website || ""}`,
    `الهاتف: ${info.phone || ""}`,
    `واتساب: ${info.whatsapp || ""}`,
    `إكس: ${info.x || ""}`,
    `إنستقرام: ${info.instagram || ""}`,
    `سناب شات: ${info.snapchat || ""}`,
  ].join("\n");
}

const KB_TTL_MS = 5 * 60 * 1000;
let kbCache = { url: "", at: 0, data: null };

async function fetchKnowledgeUrl(env) {
  const url = envGetFirst(env, ["KB_URL", "KNOWLEDGE_URL"], "");
  if (!url) return null;
  const now = Date.now();
  if (kbCache.data && kbCache.url === url && now - kbCache.at < KB_TTL_MS) return kbCache.data;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return kbCache.url === url ? kbCache.data : null;
    const data = await r.json();
    if (data && typeof data === "object") {
      kbCache = { url, at: now, data };
      return data;
    }
  } catch (e) {
    if (kbCache.data && kbCache.url === url) return kbCache.data;
  }
  return null;
}

async function loadServerKnowledge(env) {
  const fromSecret = envGet(env, "KNOWLEDGE_JSON", "");
  if (fromSecret) {
    try {
      return JSON.parse(fromSecret);
    } catch (e) {
      /* ignore invalid secret JSON */
    }
  }
  if (env && env.KNOWLEDGE && typeof env.KNOWLEDGE.get === "function") {
    try {
      const raw = await env.KNOWLEDGE.get("ZAD_KNOWLEDGE");
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* ignore */
    }
  }
  return fetchKnowledgeUrl(env);
}

function buildSystemPrompt(body, serverKb) {
  const parts = [GROUNDING];
  const inst = (serverKb && serverKb.systemInstructions) || (body.knowledgeBase && body.knowledgeBase.systemInstructions);
  if (inst) {
    if (inst.role) parts.push(inst.role);
    if (inst.grounding) parts.push(inst.grounding);
    if (inst.style) parts.push(inst.style);
    if (inst.creative) parts.push(inst.creative);
  }
  if (body.systemPrompt) parts.push(String(body.systemPrompt).slice(0, 20000));

  const rawKb = serverKb || body.knowledgeBase || null;
  const kb = filterKnowledgeByScope(rawKb, body);
  const info = kb && kb.associationInfo;
  if (info) parts.push("بيانات الجمعية الرسمية:\n" + infoBlock(info));
  const catalog = catalogFromKnowledge(kb);
  const tplCat = catalogFromTemplates(kb);
  const planCat = catalogFromPlan(kb, resolveAllowedScopes(body));
  const letterCat = catalogFromLetters(kb, resolveAllowedScopes(body));
  const tweetCat = catalogFromTweets(kb, resolveAllowedScopes(body));
  const combined = [catalog, tplCat, planCat, letterCat, tweetCat].filter(Boolean).join("\n\n");
  if (combined) parts.push("قاعدة المعرفة المعتمدة لنطاق صلاحية المستخدم (أجب منها فقط):\n" + combined);
  const scopes = resolveAllowedScopes(body);
  if (scopes !== "*") {
    parts.push("نطاق البحث المسموح: دليل الهوية (general) + " + (Array.isArray(scopes) ? scopes.join(", ") : scopes) + ". إن كان السؤال عن قسم أو قوالب خارج هذا النطاق، اعتذر بلطف ووضّح أن البحث مقتصر على دليل الهوية وإدارة/قسم المستخدم.");
  } else {
    parts.push("صلاحية المستخدم كاملة (مشرف عام أو قسم الإعلام): يمكن الإجابة من كامل المعرفة والقوالب.");
  }

  if (Array.isArray(body.knowledgeLinks) && body.knowledgeLinks.length) {
    const extra = body.knowledgeLinks
      .map((l) => `- ${(l && l.label) || ""}: ${(l && l.url) || ""}`)
      .join("\n");
    parts.push("روابط إضافية مرسلة من البوابة:\n" + extra);
  }

  parts.push(CONVERSATION_RULES);
  parts.push(LETTER_RULES);
  parts.push(TWEET_RULES);
  parts.push(PLAN_RULES);
  parts.push(protocolInstructions());
  return parts.join("\n\n");
}

function detectProvider(env, body) {
  const p = (body && body.provider) || envGet(env, "PROVIDER", "openai");
  return String(p).toLowerCase();
}

function resolveModel(env, body) {
  if (body && body.model) return String(body.model);
  return envGetFirst(env, ["AI_MODEL", "MODEL"], "gpt-4o-mini");
}

function openaiBaseUrl(env) {
  return envGetFirst(env, ["OPENAI_BASE_URL", "OPENAI_API_BASE"], "https://api.openai.com/v1").replace(/\/$/, "");
}

async function callOpenAI(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "OPENAI_API_KEY", "");
  if (!key) throw new Error("missing_openai_key");
  const url = openaiBaseUrl(env) + "/chat/completions";
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      model: model || resolveModel(env, null),
      temperature: 0.3,
      messages: [{ role: "system", content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "openai_error");
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function callAzure(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "AZURE_OPENAI_API_KEY", "");
  const endpoint = envGet(env, "AZURE_OPENAI_ENDPOINT", "").replace(/\/$/, "");
  const deployment = envGet(env, "AZURE_OPENAI_DEPLOYMENT", model || "gpt-4o-mini");
  const version = envGet(env, "AZURE_OPENAI_API_VERSION", "2024-08-01-preview");
  if (!key || !endpoint) throw new Error("missing_azure_config");
  const url = `${endpoint}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(version)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": key },
    body: JSON.stringify({
      temperature: 0.3,
      messages: [{ role: "system", content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "azure_error");
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function callAnthropic(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "ANTHROPIC_API_KEY", "");
  if (!key) throw new Error("missing_anthropic_key");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: model || envGet(env, "MODEL", "claude-3-5-haiku-20241022"),
      max_tokens: 1600,
      temperature: 0.3,
      system,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "anthropic_error");
  const blocks = (data.content || []).filter((b) => b.type === "text").map((b) => b.text);
  return blocks.join("\n");
}

async function callGemini(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "GEMINI_API_KEY", "");
  if (!key) throw new Error("missing_gemini_key");
  const mdl = model || envGet(env, "MODEL", "gemini-2.0-flash");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(key)}`;
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { temperature: 0.3 },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "gemini_error");
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  return (parts || []).map((p) => p.text || "").join("\n");
}

const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

// Clean model text: no emoji, no kashida, Western digits only.
function sanitizeArabic(text) {
  return String(text || "")
    .replace(EMOJI_RE, "")
    .replace(/\u0640/g, "")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const PREFILL_KEYS = ["name", "reason", "gender", "to", "deceased", "relation"];

// Extract [[ACTION]], [[DRAFT]] and [[CHIPS]] markers into structured fields.
function extractMarkers(raw) {
  let text = String(raw || "");
  const actions = [];
  const drafts = [];
  const chips = [];
  text = text.replace(/\[\[ACTION\s+([^\]]*)\]\]/g, (m, attrs) => {
    const o = {};
    attrs.replace(/(\w+)\s*=\s*"([^"]*)"/g, (mm, k, v) => {
      o[k] = v.replace(/[<>]/g, "").slice(0, 400);
      return mm;
    });
    if (!o.tool || !Object.prototype.hasOwnProperty.call(TOOLS, o.tool)) return "";
    const a = { label: OPEN_LABELS[o.tool] || "فتح " + TOOLS[o.tool], url: "#" + o.tool, action: "section", tool: o.tool };
    const prefill = {};
    PREFILL_KEYS.forEach((k) => {
      if (o[k]) prefill[k] = o[k];
    });
    if (Object.keys(prefill).length) a.prefill = prefill;
    actions.push(a);
    return "";
  });
  text = text.replace(/\[\[DRAFT(?:\s+title\s*=\s*"([^"]*)")?\]\]([\s\S]*?)\[\[\/DRAFT\]\]/g, (m, title, body) => {
    const b = String(body || "").trim();
    if (b) {
      const d = { title: (title || "نص جاهز").slice(0, 80), text: b };
      if (/^خطاب/.test(d.title)) d.kind = "letter";
      drafts.push(d);
    }
    return "";
  });
  text = text.replace(/\[\[CHIPS\]\]([\s\S]*?)\[\[\/CHIPS\]\]/g, (m, body) => {
    String(body || "")
      .split("|")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 5)
      .forEach((x) => chips.push(x.slice(0, 60)));
    return "";
  });
  return { reply: text.replace(/\n{3,}/g, "\n\n").trim(), actions, drafts, chips };
}

function parseModelText(text) {
  const raw = sanitizeArabic(String(text || "").trim());
  if (!raw) return { reply: "", actions: [], drafts: [], chips: [] };
  let body = raw;
  let legacyActions = [];
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.reply === "string") {
      body = parsed.reply;
      legacyActions = Array.isArray(parsed.actions) ? parsed.actions : [];
    }
  } catch (e) {
    const fence = raw.match(/```json\s*([\s\S]*?)```/);
    if (fence) {
      try {
        const parsed = JSON.parse(fence[1]);
        if (parsed && Array.isArray(parsed.actions)) legacyActions = parsed.actions;
        body = typeof parsed.reply === "string" ? parsed.reply : raw.replace(fence[0], "").trim();
      } catch (e2) {
        /* keep raw */
      }
    }
  }
  const out = extractMarkers(body);
  // Only keep legacy link actions that point to a portal route, an https link, a tel link or an assets file.
  const safeLegacy = legacyActions.filter(
    (a) => a && typeof a.url === "string" && /^(#[\w-]+|https:\/\/[^\s]+|tel:[\d+]+|assets\/[^\s]+)$/.test(a.url)
  );
  return { reply: out.reply, actions: out.actions.concat(safeLegacy), drafts: out.drafts, chips: out.chips };
}

function isHealthPath(path) {
  return path === "/health" || path === "/api/health" || path.endsWith("/health");
}

function isChatPath(path) {
  return path === "/" || path === "/chat" || path === "/api/chat" || path.endsWith("/chat") || path.endsWith("/api/chat");
}

function missingKeyHint(msg) {
  const map = {
    missing_openai_key:
      "لم يُضبط مفتاح OpenAI. ضع السر في الوسيط فقط عبر الأمر: wrangler secret put OPENAI_API_KEY ثم أعد النشر بـ wrangler deploy. لا تضع المفتاح في index.html أو GitHub.",
    missing_azure_config:
      "لم تكتمل إعدادات Azure OpenAI. اضبط الأسرار: AZURE_OPENAI_API_KEY و AZURE_OPENAI_ENDPOINT (واختياريًا AZURE_OPENAI_DEPLOYMENT).",
    missing_anthropic_key:
      "لم يُضبط مفتاح Anthropic. ضع السر عبر: wrangler secret put ANTHROPIC_API_KEY",
    missing_gemini_key:
      "لم يُضبط مفتاح Gemini. ضع السر عبر: wrangler secret put GEMINI_API_KEY",
  };
  return map[msg] || "";
}

async function healthPayload(env) {
  const provider = detectProvider(env, null);
  const model = resolveModel(env, null);
  let kbLoaded = false;
  try {
    const kb = await loadServerKnowledge(env);
    kbLoaded = !!(
      kb &&
      typeof kb === "object" &&
      (kb.associationInfo ||
        (Array.isArray(kb.entries) && kb.entries.length) ||
        kb.tweetTemplates ||
        kb.letterTemplates ||
        kb.operationalPlan)
    );
  } catch (e) {
    kbLoaded = false;
  }
  return { ok: true, provider, model, kbLoaded };
}

async function handleChat(request, env) {
  const cors = corsHeaders(env, request);
  const url = new URL(request.url);
  const path = (url.pathname || "/").replace(/\/+$/, "") || "/";

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET" && isHealthPath(path)) return json(await healthPayload(env), 200, cors);
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);
  if (!isChatPath(path)) return json({ error: "not_found" }, 404, cors);

  if (!rateLimit(env, clientIp(request))) {
    return json({ error: "rate_limited", reply: "تجاوزت حد الطلبات المؤقت. حاول بعد قليل." }, 429, cors);
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: "invalid_json" }, 400, cors);
  }
  if (!body || typeof body !== "object") return json({ error: "invalid_body" }, 400, cors);

  const maxHistory = Math.min(24, Math.max(2, Number(body.maxHistory) || 12));
  const messages = normalizeMessages(body.messages || body.history, maxHistory);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "missing_user_message" }, 400, cors);
  }

  const serverKb = await loadServerKnowledge(env);
  const system = buildSystemPrompt(body, serverKb);
  const timeoutMs = Math.min(60000, Math.max(8000, Number(body.timeoutMs) || DEFAULT_TIMEOUT_MS));
  const provider = detectProvider(env, body);
  const model = resolveModel(env, body);

  try {
    let text = "";
    if (provider === "azure-openai" || provider === "azure") {
      text = await callAzure(env, model, system, messages, timeoutMs);
    } else if (provider === "anthropic") {
      text = await callAnthropic(env, model, system, messages, timeoutMs);
    } else if (provider === "gemini") {
      text = await callGemini(env, model, system, messages, timeoutMs);
    } else {
      text = await callOpenAI(env, model, system, messages, timeoutMs);
    }
    const parsed = parseModelText(text);
    if (!parsed.reply) return json({ error: "empty_reply" }, 502, cors);
    return json({ reply: parsed.reply, actions: parsed.actions, drafts: parsed.drafts, chips: parsed.chips, protocol: 2, provider }, 200, cors);
  } catch (err) {
    const msg = (err && err.message) || "upstream_error";
    const status = /missing_/.test(msg) ? 501 : msg.includes("Timeout") || msg.includes("aborted") ? 504 : 502;
    const hint = missingKeyHint(msg);
    return json(hint ? { error: msg, reply: hint, hint } : { error: msg }, status, cors);
  }
}

export default {
  async fetch(request, env) {
    return handleChat(request, env);
  },
};

// Node 18+ standalone: `node chat-worker.js`
async function startNodeServer() {
  if (typeof process === "undefined" || !process.versions || !process.versions.node) return;
  if (typeof window !== "undefined") return;
  const { createServer } = await import("node:http");
  const port = Number(process.env.PORT || 8787);
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    }
    const request = new Request("http://" + (req.headers.host || "localhost") + req.url, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : raw,
    });
    const out = await handleChat(request, process.env);
    res.statusCode = out.status;
    out.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await out.arrayBuffer()));
  });
  server.listen(port, () => {
    console.log("Al-Zad chat proxy listening on http://127.0.0.1:" + port + "  (POST / or /chat or /api/chat, GET /health)");
  });
}

// Azure Functions (Node) / CommonJS adapter
const handler = async function (context, req) {
  const headers = new Headers(req.headers || {});
  const request = new Request("https://function/api/chat", {
    method: req.method || "POST",
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : JSON.stringify(req.body || {}),
  });
  const env = Object.assign({}, process.env, (context && context.bindingData) || {});
  const out = await handleChat(request, env);
  const body = await out.json().catch(() => ({}));
  context.res = {
    status: out.status,
    headers: Object.fromEntries(out.headers.entries()),
    body,
  };
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = handler;
  module.exports.handleChat = handleChat;
  module.exports.parseModelText = parseModelText;
  module.exports.filterKnowledgeByScope = filterKnowledgeByScope;
  module.exports.buildSystemPrompt = buildSystemPrompt;
  module.exports.resolveAllowedScopes = resolveAllowedScopes;
  module.exports.healthPayload = healthPayload;
}

if (typeof process !== "undefined" && process.argv && process.argv[1] && /chat-worker\.js$/.test(process.argv[1].replace(/\\/g, "/"))) {
  startNodeServer();
}
