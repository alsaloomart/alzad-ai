#!/usr/bin/env node
/**
 * يولّد زوج RSA (RS256) محليًا بلا شبكة لتسجيل عميل الزاد آرت في موحّد.
 * المفتاح الخاص يُكتب في ملف بصلاحية 0600 ولا يُطبع أبدًا. المخرجات المطبوعة: kid والبصمة فقط.
 * الاستخدام: node scripts/generate-muwahid-keypair.mjs --create-new-keypair /مسار/مجلد-جديد [--kid KID]
 * بعدها: ضع محتوى private.pem في متغير MUWAHID_PRIVATE_KEY_PEM في Coolify (الأسطر الجديدة تُكتب \n).
 */
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { jwkThumbprint, publicJwkFromPem } from '../server/muwahid-enroll.mjs';

if (process.platform === 'win32') { process.stderr.write('هذا السكربت يتطلب نظام ملفات POSIX.\n'); process.exit(1); }
const args = process.argv.slice(2);
const flag = args.indexOf('--create-new-keypair');
const dirArg = flag === -1 ? '' : args[flag + 1] || '';
if (!dirArg || dirArg.startsWith('--')) { process.stderr.write('الاستخدام: node scripts/generate-muwahid-keypair.mjs --create-new-keypair DIR [--kid KID]\n'); process.exit(1); }
const kidFlag = args.indexOf('--kid');
const kid = kidFlag === -1 ? 'art-muwahid-v1' : args[kidFlag + 1] || '';
if (!/^[A-Za-z0-9._-]{1,128}$/.test(kid)) { process.stderr.write('معرّف المفتاح غير مقبول.\n'); process.exit(1); }
const dir = resolve(dirArg);
if (existsSync(dir)) { process.stderr.write('المجلد موجود. لن يُستبدل مفتاح سابق.\n'); process.exit(1); }
if (!existsSync(dirname(dir))) { process.stderr.write('المجلد الأب غير موجود.\n'); process.exit(1); }
mkdirSync(dir, { mode: 0o700 });
chmodSync(dir, 0o700);
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 0x10001 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const jwk = publicJwkFromPem(pem, kid);
const thumbprint = jwkThumbprint(jwk);
writeFileSync(resolve(dir, 'private.pem'), pem, { mode: 0o600 });
chmodSync(resolve(dir, 'private.pem'), 0o600);
writeFileSync(resolve(dir, 'public-registration.json'), JSON.stringify({ kid, thumbprint, jwks: { keys: [jwk] } }, null, 2) + '\n', { mode: 0o644 });
process.stdout.write(`kid=${kid}\nthumbprint=${thumbprint}\npublic=${resolve(dir, 'public-registration.json')}\nلم يُطبع المفتاح الخاص.\n`);
