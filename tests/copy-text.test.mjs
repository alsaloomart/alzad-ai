/** نسخ البرومبت: الأمر المتزامن أولًا، ثم واجهة الحافظة، ثم نتيجة صادقة. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extract(name) {
  const start = html.indexOf('const ' + name + '=');
  assert.ok(start >= 0, name);
  const open = html.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < html.length; i++) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

function loadCopyText(document, navigator) {
  return new Function('document', 'navigator', extract('copyText') + '; return copyText;')(document, navigator);
}

function harness({ exec = false, clip } = {}) {
  const order = [];
  const document = {
    body: { appendChild() { order.push('append'); } },
    createElement() {
      return {
        value: '', style: {},
        setAttribute() {},
        focus() { order.push('focus'); },
        select() { order.push('select'); },
        remove() { order.push('remove'); }
      };
    },
    execCommand(cmd) { order.push(cmd); return exec; }
  };
  const navigator = {
    clipboard: {
      writeText: async (text) => {
        order.push('clipboard');
        if (clip) await clip(text);
      }
    }
  };
  return { document, navigator, order, copyText: loadCopyText(document, navigator) };
}

test('النسخ المتزامن ينجح داخل النقرة بلا واجهة الحافظة', async () => {
  const h = harness({ exec: true });
  assert.equal(await h.copyText('برومبت'), true);
  assert.deepEqual(h.order, ['append', 'focus', 'select', 'copy', 'remove']);
});

test('فشل الأمر المتزامن يجرّب الحافظة بعده، والفشلان معًا يُبلَّغان', async () => {
  const h = harness({ exec: false });
  assert.equal(await h.copyText('برومبت'), true);
  assert.deepEqual(h.order, ['append', 'focus', 'select', 'copy', 'remove', 'clipboard']);
  const denied = harness({ exec: false, clip: async () => { throw new Error('denied'); } });
  assert.equal(await denied.copyText('برومبت'), false);
  assert.ok(denied.order.includes('copy'));
  assert.ok(denied.order.includes('clipboard'));
  assert.ok(denied.order.indexOf('copy') < denied.order.indexOf('clipboard'));
});

test('أزرار البرومبت تستخدم copyText وتُظهر التعذر بلا تحديد يدوي', () => {
  assert.match(html, /\$\('#onbCopy'\)\.onclick=async e=>\{const b=e\.currentTarget,t=\$\('#onbRaw'\)/);
  assert.match(html, /const ok=await copyText\(t\)/);
  assert.match(html, /تعذّر النسخ/);
  assert.doesNotMatch(html, /حُدّد النص/);
  assert.doesNotMatch(html, /حدّد النص وانسخه/);
  assert.doesNotMatch(html, /selCopy/);
  const body = extract('copyText');
  assert.ok(body.indexOf("execCommand('copy')") < body.indexOf('clipboard.writeText'));
});
