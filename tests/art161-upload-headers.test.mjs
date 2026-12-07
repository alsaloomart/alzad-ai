/** ART/161-ز3: رفع القالب (والشعار والصوت) يجب أن يرسل x-requested-with: zad مع ترويسة نوع الملف، وإلا رد الخادم 403 forbidden. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function callSources() {
  const out = [];
  let i = 0;
  const start = 'const call = (url, opt = {}) => fetch(url, {';
  while (true) {
    const a = html.indexOf(start, i);
    if (a < 0) break;
    const b = html.indexOf('}).then(', a);
    assert.ok(b > a, 'تعذّر قص دالة call');
    out.push(html.slice(a, b + 2)); // includes the closing }) of fetch(url, {...})
    i = a + 1;
  }
  return out;
}

test('دوال call في القوالب والشعارات والصوتيات تُرسل x-requested-with مع ترويسة content-type', async () => {
  const srcs = callSources();
  assert.equal(srcs.length, 3, 'ثلاث دوال call: قوالب وشعارات وصوتيات');
  for (const [i, src] of srcs.entries()) {
    const seen = [];
    const fetch = (url, init = {}) => { seen.push({ url, init }); return Promise.resolve({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ ok: true, id: 'up-test' }), text: async () => '{}' }); };
    const call = new Function('fetch', src + ';\nreturn call;')(fetch);
    await call('/api/templates?title=' + encodeURIComponent('غلاف'), { method: 'POST', headers: { 'content-type': 'image/png' }, body: 'FILE' });
    assert.equal(seen.length, 1, 'استدعاء fetch في الدالة ' + i);
    const h = seen[0].init.headers || {};
    const get = (k) => {
      if (typeof h.get === 'function') return h.get(k);
      const hit = Object.keys(h).find((x) => x.toLowerCase() === k.toLowerCase());
      return hit ? h[hit] : undefined;
    };
    assert.equal(get('x-requested-with'), 'zad', 'سقطت ترويسة x-requested-with عند دمج opt.headers في الدالة ' + i);
    assert.equal(get('content-type'), 'image/png', 'لم تُحفظ ترويسة نوع الملف في الدالة ' + i);
    assert.equal(seen[0].init.method, 'POST');
    assert.equal(seen[0].init.body, 'FILE');
    assert.equal(seen[0].init.credentials, 'same-origin');
  }
});

test('صيغة الدالة تضع headers بعد نشر opt حتى لا تُستبدل', () => {
  for (const src of callSources()) {
    const init = src.slice(src.indexOf('fetch(url, {') + 'fetch(url, {'.length, -1);
    const spreadOpt = init.indexOf('...opt');
    const headers = init.indexOf('headers:');
    assert.ok(spreadOpt >= 0 && headers > spreadOpt, 'يجب أن تأتي headers بعد ...opt حتى لا يُسقط opt.headers ترويسة x-requested-with');
  }
});
