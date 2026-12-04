/**
 * يولّد نسخة المعرفة العامة من الملف الكامل (خارج المستودع) ويكتبها في knowledge-base.json
 * ويدمجها في index.html. الاستخدام: node scripts/build-public-kb.mjs /path/to/knowledge-base.full.json
 * لا يُرفع الملف الكامل إلى المستودع أبداً؛ يُستورد إلى القاعدة بـ npm run kb:import.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { publicKnowledge, embedPublicKb } from '../server/kb.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2];
if (!src) { console.error('usage: node scripts/build-public-kb.mjs <full-kb.json>'); process.exit(1); }
const pub = publicKnowledge(JSON.parse(readFileSync(src, 'utf8')));
writeFileSync(path.join(root, 'knowledge-base.json'), JSON.stringify(pub, null, 2) + '\n');
const idx = path.join(root, 'index.html');
writeFileSync(idx, embedPublicKb(readFileSync(idx, 'utf8'), pub));
console.log('public entries:', pub.entries.length);
