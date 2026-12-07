/**
 * زر «الدخول باستخدام موحّد» الرسمي (حزمة الدليل v1.0.0، نسخة مثبّتة في vendor/).
 * - CSS الحزمة يُخدم من الخادم نفسه بمسار بصمته. لا شيء خارجي في طريق الدخول، والنص «الدخول باستخدام موحّد» موجود في HTML دائمًا.
 * - التحديث المركزي اختياري وخلفي (server-cache.mjs) ولا يغيّر الصفحة المعروضة؛ وإن تعذّر تبقى النسخة المثبّتة.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMuwahidButtonKit } from '../vendor/muwahid-sso-button/1.0.0/server-cache.mjs';

export const BUTTON_CLASS = 'mw-signin-v1 mw-signin-v1--02';

export function createButton(root, { fetcher = globalThis.fetch, now } = {}) {
  const dir = path.join(root, 'vendor', 'muwahid-sso-button', '1.0.0');
  const kit = createMuwahidButtonKit({
    criticalCss: readFileSync(path.join(dir, 'critical.css'), 'utf8'),
    decorationCss: readFileSync(path.join(dir, 'button.css'), 'utf8'),
    fetcher, ...(now ? { now } : {})
  });
  const cssHref = () => '/muwahid-button/' + kit.snapshot().id + '.css';
  const cssFor = (id) => kit.asset(id);
  const buttonHtml = () => `<button type="submit" class="${BUTTON_CLASS}"><span class="mw-signin-v1__label">الدخول باستخدام</span><span class="mw-signin-v1__brand">موحّد</span></button>`;
  return { cssHref, cssFor, buttonHtml, kit };
}
