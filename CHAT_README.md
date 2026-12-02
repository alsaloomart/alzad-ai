# المساعد الذكي لجمعية الزاد — دليل التفعيل
# Al-Zad Smart Assistant — IT Activation Guide

المساعد يعمل فورًا في **الوضع المدمج** (بدون مفتاح API) من ملف المعرفة `knowledge-base.json`. تفعيل الذكاء الاصطناعي الحي يتم في ثلاث خطوات بعد تجهيز الوسيط.

The chatbot works immediately in **built-in / local mode** from `knowledge-base.json` (no API key required). Live AI is a 3-step activation after you deploy the proxy.

---

## 1) تغذية أي بيانات عن الجمعية (بدون تعديل HTML/JS)

How the developer / IT team feeds association data:

1. افتح الملف `knowledge-base.json` في جذر المشروع.
2. أضف عنصرًا جديدًا داخل المصفوفة `entries` بنفس البنية:

```json
{
  "id": "unique-id",
  "category": "programs",
  "scope": "general",
  "title": "عنوان واضح",
  "keywords": ["كلمة مفتاحية", "عبارة بحث", "donation"],
  "answer": "النص الرسمي المعتمد فقط. لا تضف معلومات غير مؤكدة.",
  "links": [
    { "label": "فتح القسم", "url": "#about", "action": "section" },
    { "label": "تحميل ملف", "url": "assets/your-file.pdf", "action": "download" },
    { "label": "رابط خارجي", "url": "https://alzaad.org.sa/", "action": "external" }
  ]
}
```

3. احفظ الملف وحدّث صفحة البوابة. المساعد يحمّل الملف تلقائيًا من:

```js
window.ZAD_CHAT_CONFIG.knowledgeUrl = "./knowledge-base.json"
```

وتوجد نسخة احتياطية مضمّنة داخل `index.html` لتعمل حتى في وضع `file://` أو دون شبكة.

حقول جاهزة في الملف:
- `associationInfo`: الاسم، الترخيص، المقر، النبذة، الرؤية، الرسالة، القيم، التواصل.
- `systemInstructions`: تعليمات النبرة والالتزام بالمعرفة المعتمدة (لا اختلاق).
- `entries`: كل موضوع يجيب عليه المساعد (الهوية، الخط، الشعار، الألوان، القوالب، الأدوات، التواصل…).
- `entryTemplates`: قوالب جاهزة للنسخ لبرامج، قنوات تبرع، سياسات/موارد بشرية، فروع، وحملات موسمية. انسخ القالب إلى `entries` واملأه، واحذف `"enabled": false`.

قيم `action` المدعومة في `links`: `download` | `section` | `external` | `tel`.



## نطاق البحث حسب الإدارة والقسم (`scope` + `departmentTemplates`)

كل عنصر في `entries` فيه حقل `scope`:

- `"general"`: دليل الهوية والمعرفة العامة (الخط، الشعار، الألوان، الأماكن، الأيقونات، قوالب الشهادات والتعزية، حركات الشعار، موشن الزاد، مكتبة الحركات، التواصل، النبرة، والبرومبت).
- معرّف إدارة أو قسم مثل `"sec-media"` أو `"sec-pr"` أو `"dept-care"` أو `"sec-care"`: يظهر فقط لمن صلاحياته تشمل هذا النطاق.

المساعد (في `ZadChat` والوسيط `chat-worker.js`) يبحث فقط في `general` + إدارة/قسم المستخدم المسجّل. إذا سأل موظف عن أدوات أو قوالب قسم آخر، يعتذر المساعد بلطف ويوضح أن البحث مقتصر على دليل الهوية وإدارته وقسمه.

**استثناء:** المشرف العام (`*`) وموظفو **قسم الإعلام** (`sec-media`، صانعو المنصة) لهم صلاحية كاملة على كل المعرفة والقوالب، مثل `AUTH_CONFIG.fullAccessScopes`.

### قوالب الإدارات والأقسام مستقبلًا

أضف القوالب في `departmentTemplates` حسب المعرّف، داخل المصفوفة `templates`. انسخ `_exampleTemplate` واملأه واضبط `"enabled": true`. المساعد يفهرس القوالب المفعّلة في نطاقها فقط.

```json
"departmentTemplates": {
  "sec-pr": {
    "ar": "قسم العلاقات والشراكات",
    "type": "sec",
    "parent": "dept-comm",
    "scope": "sec-pr",
    "templates": [
      {
        "enabled": true,
        "id": "pr-letter",
        "title": "قالب خطاب شراكة",
        "keywords": ["شراكه", "خطاب"],
        "answer": "النص المعتمد فقط.",
        "links": []
      }
    ]
  }
}
```

حركات الشعار وموشن الزاد ومكتبة الحركات صارت ضمن دليل الهوية (`scope: "general"`). أدوات قسم الإعلام الخاصة المتبقية: كليشة الختام، حركة الباركود QR، وعدّاد الأرقام (`scope: "sec-media"`).


استخدم فقط روابطَ حقيقية موجودة في البوابة أو الموقع الرسمي. لا تضع أرقامًا أو أسماء مشاريع غير معتمدة.

### ربط قاعدة بيانات أو RAG بدل الملف

يمكنك تشغيل محرك حي عبر `ZAD_CHAT_CONFIG.endpoint`. الوسيط `chat-worker.js` يمرّر `knowledgeBase` و`knowledgeLinks` و`systemPrompt` إلى النموذج مع تعليمات صارمة: الإجابة من البيانات المعتمدة فقط.

خيارات إضافية على الخادم (بدون تعديل الواجهة):
- سر `KNOWLEDGE_JSON`: لصق JSON كامل كمتغير بيئة.
- Cloudflare KV: اربط `KNOWLEDGE` واحفظ المفتاح `ZAD_KNOWLEDGE`.
- أو اجعل `endpoint` يشير إلى خدمة RAG خاصة بكم؛ حافظوا على نفس عقد الطلب/الرد قدر الإمكان:

طلب `POST`:

```json
{
  "messages": [{ "role": "user", "content": "..." }],
  "systemPrompt": "...",
  "knowledgeBase": {},
  "knowledgeLinks": [{ "label": "...", "url": "..." }],
  "user": { "email": "", "role": "", "name": "" }
}
```

رد مقبول: `{ "reply": "...", "actions": [{ "label": "...", "url": "...", "action": "section" }] }` أو نص عادي / بث SSE / صيغة OpenAI.

---

## 2) تفعيل الذكاء الاصطناعي الحي في 3 خطوات

### الخطوة 1 — انشر الوسيط `chat-worker.js`

الخيار أ (موصى به): Cloudflare Worker

```bash
npx wrangler login
npx wrangler deploy
```

الإعداد جاهز في `wrangler.toml`. بعد النشر ستحصل على رابط مثل:

`https://alzad-chat-api.<your-subdomain>.workers.dev/api/chat`

الخيار ب: Node 18+

```bash
OPENAI_API_KEY=sk-... ALLOWED_ORIGIN=https://alsaloomart.github.io \
  node --experimental-default-type=module chat-worker.js
```

الخادم يستمع على المنفذ `8787` (أو `PORT`). المسار: `/api/chat`.

الخيار ج: Azure Functions أو أي خلفية Node موجودة — صدّر الدالة من `chat-worker.js` (`module.exports`) أو أعد توجيه الطلبات إلى نفس العقد.

حدّث `ALLOWED_ORIGIN` (أو `ALLOWED_ORIGINS` مفصولة بفاصلة) لنطاق البوابة الفعلي. الافتراضي: `https://alsaloomart.github.io`. التجريب المحلي (`http://127.0.0.1` / `localhost`) مسموح ما لم تضبط `ALLOW_LOCAL=0`.

### الخطوة 2 — ضع مفتاح الـ API كسر (لا يظهر في الواجهة)

Cloudflare:

```bash
# اختر مزوّدًا واحدًا
npx wrangler secret put OPENAI_API_KEY

# أو Azure OpenAI:
npx wrangler secret put AZURE_OPENAI_API_KEY
npx wrangler secret put AZURE_OPENAI_ENDPOINT
npx wrangler secret put AZURE_OPENAI_DEPLOYMENT
# اختياري: AZURE_OPENAI_API_VERSION

# أو Anthropic / Gemini:
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GEMINI_API_KEY
```

في `wrangler.toml` اضبط `PROVIDER` على أحد: `openai` | `azure-openai` | `anthropic` | `gemini`، و`MODEL` حسب حسابكم.

لا تضع المفتاح داخل `index.html` أو المستودع.

### الخطوة 3 — الصق رابط الوسيط في البوابة

في `index.html` ابحث عن `window.ZAD_CHAT_CONFIG` واملأ `endpoint` فقط:

```js
window.ZAD_CHAT_CONFIG = {
  enabled: true,
  endpoint: "https://alzad-chat-api.your-domain.workers.dev/api/chat",
  provider: "openai",
  model: "gpt-4o-mini",
  timeoutMs: 30000,
  maxHistory: 12,
  sendAuthToken: true,
  fallbackToLocalOnError: true,
  systemPromptSelector: "#onbRaw",
  knowledgeUrl: "./knowledge-base.json"
};
```

احفظ وارفع `index.html` (أو أعد نشر البوابة). شارة الحالة في نافذة المساعد تتحول من «الوضع المدمج» إلى «متصل بالذكاء الاصطناعي».

إذا تعذّر الرد الحي، يعود المساعد تلقائيًا إلى المعرفة المحلية ما دام `fallbackToLocalOnError: true`.

---

## 3) ماذا يعمل الآن بدون أي إعداد؟

- نافذة «المساعد الذكي لجمعية الزاد» من القائمة ومن الزر العائم.
- إجابات فورية من المعرفة المعتمدة: الخط (مع أزرار التحميل المباشرة)، الشعار، الألوان، الأيقونات، الشهادات والتعزية، أدوات الإعلام، البرومبت، التواصل، النبذة والنبرة.
- أي موضوع تضيفونه لاحقًا في `knowledge-base.json` يصبح قابلًا للسؤال مباشرة.
- طلبات الصياغة تُجاب بنبرة الزاد المعتمدة، مع التنبيه أن التوليد الحي يتفعّل بعد ربط `endpoint`.

---

## For the IT developer — checklist

1. Deploy `chat-worker.js` (Cloudflare / Azure / Node).
2. Set the provider API key as a **secret**, never in the frontend.
3. Paste the HTTPS `/api/chat` URL into `window.ZAD_CHAT_CONFIG.endpoint` in `index.html`.

Feed programs, donation channels, HR policies, branches, or campaigns only through `knowledge-base.json` (or your RAG/database behind the same proxy). The model is instructed to answer strictly from that data and never invent unverified details.

CORS, simple rate limiting, input length checks, and system-prompt grounding are already implemented in `chat-worker.js`.

---

## الإصدار 2 للمساعد الذكي (محادثة متعددة الأدوار)

**ما الجديد**
- محادثة حرة متعددة الأدوار في `#v-chat` مع ذاكرة للجلسة (`sessionStorage`) وزر «محادثة جديدة».
- سير عمل موجّه يسأل سؤالًا أو سؤالين ثم يجهّز الرد: شهادة شكر (متطوعون/شركاء)، بطاقة تعزية، منشور أو خبر أو برومبت، الخط والشعار والألوان.
- ردود غنية: أزرار فتح الأدوات (`#cert` و`#condo` و`#font` و`#colors` و`#logo` و`#mlib` و`#prompt`) مع تعبئة تلقائية، وبطاقات مسودات قابلة للنسخ («نسخ» ثم «تم النسخ»)، وردود سريعة.
- الوضع المحلي المدمج في `index.html` يعمل بلا خادم، ويقرأ `knowledge-base.json` المدمج داخل الصفحة.

**بروتوكول الوسيط (`chat-worker.js`، `protocol: 2`)**
يعيد الوسيط `{ reply, actions, drafts, chips }`. ويطلب من النموذج وسومًا يحوّلها إلى بنية:
- `[[ACTION tool="cert" name="..." reason="..." gender="m|f"]]` أو `tool="condo" to="..." deceased="..." relation="..." gender="m|f"`
- `[[DRAFT title="..."]]النص[[/DRAFT]]`
- `[[CHIPS]]خيار 1|خيار 2[[/CHIPS]]`
الأدوات المسموحة محصورة في قائمة بيضاء، ويُنظَّف الناتج من الرموز التعبيرية والكشيدة والأرقام الهندية.

**المعرفة**
- `knowledge-base.json` (الإصدار 1.1): يضم 57 مدخلًا، منها برامج التقرير السنوي لعام 2025 وأرقامه. الهيكل الإداري المعتمد هو ما في البوابة (`DEPTUI.ORG`) لا رسم التقرير.
- ملف التقرير (`docs/`) خارج المستودع (`.gitignore`).
- **الخطة التشغيلية للمشاريع**: القسم `operationalPlan` في `knowledge-base.json`. لإضافتها يكفي تعبئة `projects` (الحقول: `id, name, scope, department, objective, targets, kpis[{name,target,unit}], budget, timeline{start,end}, status, owner, notes`) ثم نشر الملف؛ يقرؤها الوسيط والوضع المحلي تلقائيًا ويراعيان صلاحية المستخدم (`scope`) بلا إعادة بناء. وما دامت فارغة فيجيب المساعد بأنها لم تُضَف بعد.

**إعادة البناء**: `cp tools/chat-build/index.html.bak-20261202-pre-v2 index.html && python3 tools/chat-build/v2/patch.py`، ثم الاختبار: `python3 tools/chat-build/v2/test_v2.py` (يتطلب `python3 -m http.server 8766` في مجلد المشروع).

**خطوات التفعيل المتبقية على فهد** (لتحويل الوضع المحلي إلى ذكاء اصطناعي حي)
1. إنشاء مفتاح API لدى مزوّد النموذج.
2. نشر `chat-worker.js` على Cloudflare Workers وإضافة المفتاح سرًّا: `wrangler secret put OPENAI_API_KEY`.
3. ضبط `ALLOWED_ORIGINS` (نطاق البوابة) كمتغير بيئة في الوسيط، ثم وضع رابط الوسيط في `ZAD_CHAT_CONFIG.endpoint` داخل `index.html`.
4. التحقق: تظهر في رأس المحادثة «متصل بالمساعد الذكي».

---

## نماذج الخطابات الرسمية لقسم العلاقات والشراكات (`letterTemplates`)

**ما يفعله المساعد:** إذا كتب موظف العلاقات أو المشرف العام «خطاب شكر» (أو دعوة أو شراكة أو تهنئة أو تنسيق، أو «أبغى خطاب») ظهر الخطاب كاملًا فورًا في بطاقة قابلة للنسخ، مأخوذًا من المرجع دون اختراع، ثم يضبط الجهة والمناسبة والتاريخ والمكان والوقت والاختصار والصيغة الرسمية والتوقيع والصيغة النسائية وجملة الأثر بحسب ما يكتبه، حتى يبدأ موضوعًا آخر أو يضغط «محادثة جديدة». لا توجد أداة خطابات منفصلة في البوابة، لذلك لا زر فتح لها، والمخرج بطاقة نسخ داخل المحادثة.

**الصلاحية:** القسم مقيَّد بالنطاق `sec-pr` (يشمل أعضاء قسم العلاقات والشراكات وإدارة الاتصال المؤسسي والمشرف العام وقسم الإعلام). من لا يملك النطاق يتلقى اعتذارًا لطيفًا، ولا يُرسَل المرجع إلى الوسيط الحي.

**الإضافة والتعديل:** افتح `knowledge-base.json` وعدّل `letterTemplates.templates` ثم احفظ، فيلتقطه المساعد المحلي والحي تلقائيًا بلا إعادة بناء. حقول النموذج:

| الحقل | المعنى |
|---|---|
| `id`, `title`, `department` (`sec-pr`), `scope` | المعرّف والعنوان والقسم |
| `keywords` | كلمات تحدد نوع الخطاب (يُختار النموذج صاحب أبكر كلمة تظهر في الطلب) |
| `salutation`, `subject`, `body`, `closing`, `signoff` | أجزاء الخطاب. الحقول داخل النص بصيغة `{{recipient}}` |
| `bodyShort`, `bodyFormal` | اختياريان: المتن المختصر والمتن الأكثر رسمية |
| `placeholders` | `token` هو النص الذي يظهر بين قوسين مربعين حين لا تُحدَّد القيمة |
| `occasionStrip` | اختياري: تعبير نمطي يحذف كلمة افتتاحية مكررة من المناسبة |

الحقول المعروفة للمحرك: `recipient`, `title_prefix`, `honorific` (مشتق), `occasion`, `date`, `event_date`, `time`, `venue`, `extra_note`, `signatory_name`, `signatory_title`, `signatory_unit`. وخيارات التوقيع في `signoffOptions`.

**القواعد:** فصحى رسمية دافئة، أرقام غربية، بلا رموز تعبيرية ولا كشيدة، ولا اختراع أسماء أو أرقام.

**الاختبار:** `python3 tools/chat-build/v2/test_pr_letter.py` (يتطلب `python3 -m http.server 8766`).

### تعبئة بيانات الخطاب وتحميله بصيغة وورد (.docx)

- **التعبئة الموجَّهة:** اكتب «تعبئة بيانات الخطاب» أو «إعداد خطاب جديد» (أو اضغط الزر المقترح) فتظهر بطاقة نموذج مدمجة داخل المحادثة: نوع الخطاب (الأنواع الخمسة من `letterTemplates`)، اللقب، اسم الشخص أو الجهة، تاريخ الخطاب (زر «اليوم» بأرقام غربية، وزر «هجري»)، المناسبة أو الموضوع، وحقول الدعوة (تاريخ الفعالية والوقت والمكان) عند اختيار الدعوة، ثم اسم الموقِّع ومسماه. كل الحقول اختيارية ما عدا النوع، وما يُترك فارغًا يبقى بين قوسين مربعين. يُحوَّل النموذج إلى نص «الحقل: القيمة» ويمر على المحلل نفسه الذي يعالج التعديلات النصية، فالمسار واحد. يبقى «خطاب شكر» وحده يعرض النموذج الجاهز فورًا، ويمكن في أي وقت كتابة تعديل مثل «الجهة: ...، التاريخ: اليوم».
- **ملف وورد:** على كل بطاقة خطاب زر «تحميل ملف وورد (.docx)» بجانب «نسخ الخطاب». يُبنى الملف في المتصفح بلا أي مكتبة أو اتصال خارجي (حزمة ZIP وملفات OOXML مكتوبة داخل `letters.js`)، فيعمل دون اتصال. الفقرات `w:bidi` والمقاطع `w:rtl`، البسملة في الوسط والباقي ضبط للطرفين، ورق A4 بهوامش تناسب الورق الرسمي، لون الموضوع `#7D1B3B` والنص `#1F2120`، وتظل المواضع الناقصة بين قوسين مظللة بالأصفر لتُستكمل. اسم الملف مثل `خطاب-شكر-وتقدير.docx`.
- **الخط:** اسم الخط في الملف بالضبط **`Itf Huwiya Arabic`** (في `styles.xml` وعلى كل مقطع نصي، للرموز ascii وhAnsi وcs وeastAsia). الخط **غير مضمَّن** داخل الملف، فيلزم أن يكون مثبتًا على جهاز من يفتح الملف، وإلا استبدله وورد بخط افتراضي.
- **الوسيط الحي:** يحصل كل `[[DRAFT title="خطاب ..."]]` على الزر نفسه، ويحلل الملف النص من بنيته (بسملة، تاريخ، مخاطَب، سلام، موضوع، متن، خاتمة، توقيع)، وقد أضيفت هذه البنية إلى `LETTER_RULES` في `chat-worker.js`. وعرض النموذج يتم في الواجهة نفسها دون استدعاء الوسيط.
- **الاختبار:** `python3 tools/chat-build/v2/test_pr_docx.py` (يتطلب `python3 -m http.server 8766`): يختار النوع ويعبئ الحقول ويحمّل الملف ويفحص حزمته وXML واسم الخط.
