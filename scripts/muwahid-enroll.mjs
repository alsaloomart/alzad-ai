#!/usr/bin/env node
/**
 * يرسل طلب تسجيل المفتاح (sso-enroll) إلى موحّد. يُشغَّل مرة واحدة بعد أن ينشئ المسؤول العميل في موحّد ويستلم رمز الاقتران.
 * يقرأ MUWAHID_CLIENT_ID وMUWAHID_KID وMUWAHID_PRIVATE_KEY_PEM وMUWAHID_ENV من البيئة (مثل Coolify terminal).
 * رمز الاقتران يُقرأ من stdin فقط (لا وسيطة أمر ولا سجل): printf '%s' "$CODE" | node scripts/muwahid-enroll.mjs
 * النتيجة: pending (استُلم، بانتظار تفعيل موحّد) | rejected | uncertain (راجع الحالة قبل أي إعادة). لا يُطبع الرمز ولا proof.
 */
import { enroll, pairingCodeValid } from '../server/muwahid-enroll.mjs';

const env = process.env;
const need = (k) => { const v = (env[k] || '').trim(); if (!v) { process.stderr.write(`المتغير ${k} غير مضبوط.\n`); process.exit(1); } return v; };
const clientId = need('MUWAHID_CLIENT_ID'), kid = need('MUWAHID_KID'), environment = need('MUWAHID_ENV');
const privateKeyPem = need('MUWAHID_PRIVATE_KEY_PEM').replace(/\\n/g, '\n');
let code = '';
for await (const c of process.stdin) code += c;
code = code.trim();
if (!pairingCodeValid(code)) { process.stderr.write('رمز الاقتران غير صالح الشكل (43 حرفًا).\n'); process.exit(1); }
const outcome = await enroll({ clientId, environment, kid, privateKeyPem, pairingCode: code });
process.stdout.write(`enroll=${outcome}\n`);
process.exit(outcome === 'pending' ? 0 : 2);
