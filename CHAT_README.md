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

استخدم فقط روابطًا حقيقية موجودة في البوابة أو الموقع الرسمي. لا تضع أرقامًا أو أسماء مشاريع غير معتمدة.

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
