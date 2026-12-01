# تسجيل الدخول عبر Microsoft Outlook / Entra ID

هذه الصفحة جاهزة للعرض الآن في **وضع العرض التقديمي** (`AUTH_CONFIG.demoMode = true`)، ولربطها بحسابات الجمعية في Microsoft 365 بملء بضعة أسطر فقط.

## للحسابات التجريبية (العرض على الموظفين)

كلمة المرور الموحدة لحسابات العرض: `zad2026`

| البريد | الدور | الأقسام |
|---|---|---|
| admin@alzaad.org.sa | مدير النظام | كل الأقسام |
| identity@alzaad.org.sa | إدارة الهوية | الدليل، الألوان، الخط، عن الجمعية، الشعار، الأيقونات |
| media@alzaad.org.sa | أخصائي الإعلام | الشعار، الحركات، الباركود، الكليشة، الموشن، العداد، الشهادات، الأيقونات |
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
