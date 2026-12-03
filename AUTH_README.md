# تسجيل الدخول عبر Microsoft Outlook / Entra ID

هذه الصفحة جاهزة للعرض الآن في **وضع العرض التقديمي** (`AUTH_CONFIG.demoMode = true`)، ولربطها بحسابات الجمعية في Microsoft 365 بملء بضعة أسطر فقط.

## للحسابات التجريبية (العرض على الموظفين)

كلمة المرور الموحدة لحسابات العرض: `<DEMO_PASSWORD>` (قيمة تجريبية يحددها القسم التقني في إعدادات وضع العرض، ولا تُكتب في الوثائق)

| البريد | الدور | الأقسام |
|---|---|---|
| admin@alzaad.org.sa | مدير النظام | كل الأقسام |
| identity@alzaad.org.sa | إدارة الهوية | الدليل، الألوان، الخط، عن الجمعية، الشعار، الأيقونات |
| media@alzaad.org.sa | أخصائي الإعلام | صلاحية كاملة: كل الإدارات والأقسام والأدوات وكامل معرفة المساعد (الخطة التشغيلية والقوالب) |
| relations@alzaad.org.sa | العلاقات والشهادات | الشهادات، التعزية، عن الجمعية |
| ai@alzaad.org.sa | الذكاء الاصطناعي | البرومبت، عن الجمعية، الدليل، الألوان، الخط |

يمكن تبديل الدور من الشريط أعلى الصفحة أثناء العرض.

## For the IT developer (`asamani092-ux`) — connect Microsoft Entra ID

In `index.html`, search for `AUTH_CONFIG` and set:

```js
demoMode: false,
clientId: '<Application (client) ID>',
tenantId: '<Directory (tenant) ID>',
redirectUri: 'https://<your-github-pages-or-domain>/',
allowedDomain: 'alzaad.org.sa',
```

Then in Azure Portal (Entra ID):

1. Register a **Single-page application** (SPA).
2. Add the same `redirectUri` under **SPA redirect URIs**.
3. Expose / assign App roles that match: `admin`, `brand`, `media`, `relations`, `ai` (optional; otherwise a default role is used).
4. Grant Microsoft Graph `User.Read` (delegated).
5. Restrict accounts to the `alzaad.org.sa` tenant if desired.

The sign-in button already loads `msal-browser` from Microsoft’s CDN and uses a popup (`loginPopup`). No backend is required for the first integration.

`sectionPermissions` maps each role to the hash-routes of the platform (`cert`, `condo`, `logo`, `prompt`, …). The Admin role sees everything.

## صلاحيات الأقسام

أي قسم غير مسموح به يُخفى من القائمة، وإذا فُتح رابطه مباشرة يُعاد المستخدم إلى أول قسم مسموح.


## صلاحيات الإدارات والأقسام (`departmentPermissions` + `userDepartments`)

كل موظف بعد تسجيل الدخول يرى دائمًا الأقسام العامة المشتركة:

- المساعد الذكي
- برومبت لتهيئة وكيل ذكاء اصطناعي
- دليل الهوية
- قوالب التصميم

أما بطاقة **إدارات وأقسام الجمعية** في القائمة، فيظهر منها للموظف إدارته أو قسمه فقط (مع الإدارة الأم للسياق إن كان تابعًا لقسم). أدوات قسم الإعلام (حركات الشعار، موشن الزاد، كليشة الختام، حركة الباركود QR، عدّاد الأرقام، مكتبة الحركات) تظهر فقط تحت **قسم الإعلام** لمن صلاحيته تشمل هذا القسم. المشرف العام / مدير النظام (`role: admin` أو `userDepartments[email] = '*'`) يرى كل الإدارات والأقسام. فتح رابط غير مصرّح به (هاش `#dept-…` أو `#sec-…` أو أدوات الإعلام) يعيد المستخدم إلى `#chat`.

في شاشة الدخول حقلان: **اختر نوع إدارتك** (الإدارات الست أو المشرف العام) ثم **اختر القسم** (يُعبّأ تلقائيًا حسب الإدارة). إدارة الرعاية والتمكين يتبعها: قسم الرعاية، وقسم التمكين، وقسم إسناد ونمو. اختيار قسم يعطي صلاحية ذلك القسم فقط، واختيار «الإدارة كاملة (جميع الأقسام)» يعطي الإدارة وأقسامها التابعة، وللإدارات بلا أقسام يظهر «لا توجد أقسام فرعية (الإدارة كاملة)»، وللمشرف «جميع الأقسام». عند الربط الحي عبر Entra، تعيين البريد في `userDepartments` هو المرجع ويتجاوز اختيار القائمتين.

في `AUTH_CONFIG` داخل `index.html`:

```js
sharedSections: ['chat','prompt','about','lguide','colors','font','logo','social','icons','cert','condo'],
mediaTools: ['lgm','motion','endcard','qr','counter','mlib'],

// شجرة الإدارات: type: 'dept' | 'sec'، وparent / children حسب العلاقة
departmentPermissions: {
  'dept-comm': { ar: 'إدارة الاتصال المؤسسي', type: 'dept', children: ['sec-media','sec-pr','sec-fundraising'] },
  'sec-media': { ar: 'قسم الإعلام', type: 'sec', parent: 'dept-comm', tools: ['lgm','motion','endcard','qr','counter','mlib'] },
  'sec-pr':    { ar: 'قسم العلاقات والشراكات', type: 'sec', parent: 'dept-comm' }
  // … بقية الإدارات والأقسام بنفس الأسلوب
},

// اربط بريد Outlook للموظف بإدارة أو قسم واحد، أو بمصفوفة لأكثر من قسم.
// '*' = مشرف عام (جميع الإدارات).
userDepartments: {
  'admin@alzaad.org.sa': '*',
  'media@alzaad.org.sa': '*',   // أخصائي الإعلام: كل الإدارات والأقسام
  'relations@alzaad.org.sa': 'sec-pr',
  'name@alzaad.org.sa': 'dept-finance',
  'other@alzaad.org.sa': ['sec-pr', 'sec-fundraising']
}
```

حسابات العرض المرتبطة بإدارة: `media@alzaad.org.sa` → جميع الإدارات والأقسام (أخصائي الإعلام)، و`relations@alzaad.org.sa` → قسم العلاقات والشراكات. الدخول التلقائي للمشرف (`?supervisor=1`) يرى جميع الإدارات.

## Department permissions for the IT developer

Map each employee’s Outlook email in `AUTH_CONFIG.userDepartments` to a department/section id from `departmentPermissions` (`dept-care`, `sec-care`, `sec-empower`, `dept-growth`, `dept-comm`, `sec-media`, `sec-pr`, `sec-fundraising`, `dept-solidarity`, `sec-community`, `sec-volunteer`, `dept-admin`, `sec-it`, `dept-finance`, `dept-thameen`). Use `'*'` for a supervisor who should see every department. This mapping overrides the login-screen dropdown once Entra sign-in is live. Shared general sections stay visible to every signed-in user; media specialist tools stay under `sec-media` only. Unauthorized `#dept-*` / `#sec-*` (and media tool) hashes redirect to `#chat`.

## صلاحية قسم الإعلام الكاملة (`fullAccessScopes`)

موظفو **قسم الإعلام** (`sec-media`) صانعو هذه المنصة، ولهم صلاحية كاملة مثل المشرف العام (`*`): كل الإدارات والأقسام في القائمة، وكل مساحات العمل والروابط، وكامل بحث المساعد الذكي وقوالب الإدارات. يُضبط ذلك في `AUTH_CONFIG.fullAccessScopes: ['*', 'sec-media']`. بقية الأقسام تبقى على نطاقها (دليل الهوية + إدارتها/قسمها فقط). حركات الشعار وموشن الزاد ومكتبة الحركات أصبحت ضمن **دليل الهوية** العام لجميع الموظفين، بينما كليشة الختام وحركة الباركود QR وعدّاد الأرقام تبقى تحت قسم الإعلام.
