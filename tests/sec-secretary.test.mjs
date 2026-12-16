/**
 * قسم السكرتير (sec-secretary): قسم رابع مستقل تحت إدارة الاتصال المؤسسي.
 * بلا أدوات خاصة. موظف القسم يرى المعرفة العامة وقسمه فقط، لا أقسام الإدارة الأخرى.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORG, resolveChoice, contentScopes, staffMatchesChoice, staffSeesAll, departmentsForForm, isSessionScope } from '../server/departments.mjs';
import { templateVisible, BUILTINS } from '../server/templates.mjs';
import { loadConfig } from '../server/config.mjs';
import { createApp, createLogger } from '../server/app.mjs';
import { loadContent } from '../server/kb.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const CHILDREN = ['sec-media', 'sec-pr', 'sec-fundraising', 'sec-secretary'];
const ICON = '<rect x="4" y="3.5" width="12" height="17" rx="2.2"/><path d="M7.2 8h5.6M7.2 11.5h5.6M7.2 15h3.2"/><path d="M15.5 14.2l3.7-3.7"/><path d="M18.2 9.5l1.2 1.2"/>';

function childrenNear(src, id) {
  const at = src.indexOf(id);
  assert.ok(at > 0, id);
  const slice = src.slice(at, at + 400);
  const m = slice.match(/children:\s*\[([^\]]+)\]/);
  assert.ok(m, id + ' children');
  return m[1].split(',').map((s) => s.trim().replace(/['"]/g, ''));
}

test('شجرة الخادم: قسم السكرتير رابع أقسام الاتصال المؤسسي ومستقل', () => {
  assert.deepEqual(ORG['dept-comm'].children, CHILDREN);
  assert.deepEqual(ORG['sec-secretary'], { type: 'sec', name: 'قسم السكرتير', parent: 'dept-comm' });
  assert.equal(isSessionScope('sec-secretary'), true);
  assert.equal(isSessionScope('dept-comm'), false);
  assert.equal(resolveChoice('dept-comm', 'sec-secretary'), 'sec-secretary');
  assert.equal(resolveChoice('dept-comm', ''), null);
  assert.equal(resolveChoice('dept-comm', 'sec-media'), 'sec-media');
  assert.equal(resolveChoice('dept-care', 'sec-secretary'), null);
  const form = departmentsForForm().find((d) => d.id === 'dept-comm');
  assert.deepEqual(form.children.map((c) => c.id), CHILDREN);
  assert.equal(form.children.find((c) => c.id === 'sec-secretary').name, 'قسم السكرتير');
});

test('موظف قسم السكرتير يرى العام وقسمه فقط، لا أدوات الأقسام المجاورة', () => {
  const staff = { role: 'staff', isActive: true, departments: ['sec-secretary'] };
  assert.equal(staffSeesAll(staff), false);
  const scopes = contentScopes(staff.departments);
  assert.deepEqual([...scopes].sort(), ['general', 'sec-secretary']);
  assert.equal(staffMatchesChoice(staff, 'sec-secretary'), true);
  assert.equal(staffMatchesChoice(staff, 'sec-media'), false);
  assert.equal(staffMatchesChoice(staff, 'sec-pr'), false);
  assert.equal(staffMatchesChoice(staff, 'sec-fundraising'), false);
  assert.equal(staffMatchesChoice(staff, 'dept-comm'), false);
  const byId = (id) => BUILTINS.find((t) => t.id === id);
  assert.equal(templateVisible(byId('counter'), staff), true);
  assert.equal(templateVisible(byId('endcard'), staff), false);
  assert.equal(templateVisible(byId('condo'), staff), false);
  assert.equal(templateVisible(byId('cert'), staff), false);
  assert.equal(templateVisible(byId('wa-dp'), staff), false);
});

test('الواجهة: الشجرة والقائمة واختيار الدخول متطابقة، والقسم رصاصي بلا أدوات', () => {
  assert.deepEqual(childrenNear(html, "'dept-comm':        { type:'dept'"), CHILDREN);
  assert.deepEqual(childrenNear(html, "'dept-comm':       { ar:"), CHILDREN);
  const node = html.match(/'sec-secretary':\s*\{[^}]+\}/g) || [];
  assert.ok(node.length >= 2);
  for (const block of node) {
    assert.match(block, /قسم السكرتير/);
    assert.match(block, /parent:\s*'dept-comm'/);
    assert.equal(block.includes('tools'), false);
    assert.equal(block.includes('kit'), false);
  }
  const side = html.slice(html.indexOf('href="#dept-comm"'), html.indexOf('href="#dept-solidarity"'));
  const order = [...side.matchAll(/data-v="(sec-[a-z]+)"/g)].map((m) => m[1]).filter((id, i, a) => a.indexOf(id) === i);
  assert.deepEqual(order, CHILDREN);
  const link = side.match(/<a href="#sec-secretary"[^]*?<\/a>/);
  assert.ok(link, 'رابط القائمة');
  assert.match(link[0], /class="msec"/);
  assert.equal(link[0].includes('mdept'), false);
  assert.match(link[0], /stroke-linecap="round"/);
  assert.match(link[0], /stroke-linejoin="round"/);
  assert.ok(link[0].includes(ICON));
  assert.match(html, /\.mgrp\.mdepts a\.msec\{[^}]*color:#4F4D4E!important;[^}]*font-weight:400!important/);
  assert.match(html, /'sec-secretary':\$\('#v-dept'\)/);
  assert.match(html, /'sec-secretary':\['إدارة الاتصال المؤسسي','قسم السكرتير'\]/);
  assert.match(html, /sharedSections: \[[^\]]*'chat'/);
  assert.match(html, /sharedSections: \[[^\]]*'lguide'/);
  assert.match(html, /const ALL = \[[^\]]*'sec-secretary'/);
  const perms = html.match(/'sec-secretary':\s*\{\s*ar: 'قسم السكرتير', type: 'sec', parent: 'dept-comm' \}/);
  assert.ok(perms, 'departmentPermissions');
});

test('اختيار الدخول على الخادم يضم قسم السكرتير تحت إدارة الاتصال المؤسسي', async () => {
  const csrf = new Map();
  const store = {
    async insertCsrf({ tokenHash, expiresAt }) { csrf.set(tokenHash, expiresAt); }
  };
  const cfg = loadConfig({
    NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/art_test', SESSION_SECRET: 's'.repeat(48),
    ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret',
    ENTRA_REDIRECT_URI: 'https://art.example.test/auth/callback'
  });
  const app = createApp({ cfg, content: loadContent(root), store, root, log: createLogger('error', { write() {} }) });
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${srv.address().port}/auth/start`);
    const body = await res.text();
    assert.equal(res.status, 200);
    const tree = JSON.parse(body.match(/const tree = (\[.*?\]);/)[1]);
    const comm = tree.find((d) => d.id === 'dept-comm');
    assert.deepEqual(comm.children.map((c) => c.id), CHILDREN);
    assert.equal(comm.children.at(-1).name, 'قسم السكرتير');
    assert.match(body, /id="zSec"/);
    assert.match(body, /متابعة كزائر/);
  } finally {
    srv.close();
  }
});

test('دليل الهيكل يذكر قسم السكرتير والنسخة المدمجة تطابقه', () => {
  const kb = JSON.parse(readFileSync(path.join(root, 'knowledge-base.json'), 'utf8'));
  const dep = kb.entries.find((e) => e.id === 'departments');
  assert.match(dep.answer, /قسم الإعلام، وقسم العلاقات والشراكات، وقسم تنمية الموارد المالية، وقسم السكرتير/);
  assert.ok(dep.links.some((l) => l.url === '#sec-secretary' && l.label === 'قسم السكرتير'));
  const embedded = JSON.parse(/<script type="application\/json" id="zadChatKnowledge">([\s\S]*?)<\/script>/.exec(html)[1]);
  const embeddedDep = embedded.entries.find((e) => e.id === 'departments');
  assert.equal(embeddedDep.answer, dep.answer);
  assert.deepEqual(embeddedDep.links, dep.links);
  assert.match(readFileSync(path.join(root, 'HANDOFF.md'), 'utf8'), /قسم السكرتير \(`sec-secretary`\)/);
});
