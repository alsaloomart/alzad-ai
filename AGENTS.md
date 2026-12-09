# AGENTS.md — الزاد آرت / Zaad Art

## العربية

هذا الملف لوكيل الذكاء الاصطناعي للمبرمج الشريك (`alsaloomart`) في المستودع `alsaloomart/alzad-ai`. اقرأه قبل أي تعديل.

**الفكرة:** كل ما يُدمج في `main` يُنشر تلقائيًا. الأخطاء مقبولة، لكن لازم نعرف لاحقًا سببها وعلاجها.

### سير العمل
1. لا تدفع إلى `main` مباشرة. أنشئ فرعًا (`feat/…` أو `fix/…`) وافتح Pull Request إلى `main`.
2. اكتب في وصف الـPR: ماذا تغيّر، ولماذا، وهل فيه ترحيل قاعدة بيانات، وكيف تتراجع.
3. شغّل الاختبارات محليًا: `npm test` (node --test tests/*.test.mjs). لا تدمج وهي فاشلة.
4. بعد الدمج في `main` يبدأ النشر تلقائيًا.

### كيف تعرف حالة النشر
- اطلب حالة النشر وسجله من قسم النشر عبر مدير المشروع.
- فحص الصحة بعد النشر: `/health` returns 200.
- إن فشل النشر: انسخ آخر 50 سطرًا من سجل النشر إلى الملاحظة (بعد حذف أي سر).

### ترحيلات قاعدة البيانات
- إضافية فقط (جدول/عمود جديد، قابلة للتكرار)، ومرقّمة بالتسلسل، في `db/migrations/` (run by `npm run migrate`).
- لا حذف ولا إعادة تسمية ولا تغيير نوع عمود موجود. أي تغيير هدّام يحتاج موافقة عبدالله صراحةً.
- لا تعدّل ترحيلًا سبق دمجه؛ أضف ترحيلًا جديدًا.

### الأسرار
- لا تلتزم (commit) بأي سر أو مفتاح أو كلمة مرور أو رابط قاعدة بيانات أو بيانات شخصية. استخدم `.env.example` بقيم وهمية.
- المتغيرات الحقيقية تُضبط في بيئة النشر فقط. لا تطبعها في السجلات.

### عند فشل نشر
اكتب ملاحظة خلال نفس اليوم في `docs/deploy-log/YYYY-MM-DD-<short-name>.md`:
- **الوقت (بتوقيت الرياض) ورقم الـcommit/النشر**
- **العَرَض:** ماذا ظهر؟
- **السبب الجذري:** لماذا حدث؟
- **العلاج:** ما الذي أُصلح (رابط PR)، أو الرجوع إلى أي commit؟
- **الوقاية:** اختبار أو فحص يمنع تكراره.
ثم أبلغ مدير المشروع. لا يُحذف ولا يُعاد كتابة تاريخ `main`.

### الحدود
- لا تغيّر إعدادات الاستضافة أو النطاقات بنفسك؛ اطلبها من قسم النشر.
- التغيير لا يتجاوز المطلوب.

## English (short)

For the partner's AI agent (`alsaloomart`) in `alsaloomart/alzad-ai`.

- Never push to `main`. Branch → PR → merge. **Merging to `main` auto-deploys**.
- Run tests (`npm test` (node --test tests/*.test.mjs)) before merging.
- Ask the deploy team (via the project manager) for deploy status/logs; health check: `/health` returns 200.
- Migrations: additive only, sequentially numbered, never edit a merged one, no drops/renames. Destructive changes need Abdullah's explicit approval.
- Never commit secrets/keys/DB URLs/personal data. Real env vars live in the deploy environment only.
- On a failed deploy, write `docs/deploy-log/YYYY-MM-DD-<name>.md` with: time (Riyadh), commit, symptom, root cause, fix (PR or rollback commit), prevention. Notify the project manager. Never rewrite `main` history.
- Don't change hosting or domain settings yourself; ask the deploy team.
