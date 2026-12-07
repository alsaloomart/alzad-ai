/** ART/164: إعداد موحّد (المسارات الجديدة والمفاتيح)، حزمة الزر الرسمي، وتسجيل المفتاح (sso-enroll). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash, createPublicKey, generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig, MUWAHID_ISSUER } from '../server/config.mjs';
import { createButton } from '../server/muwahid-button.mjs';
import * as EN from '../server/muwahid-enroll.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const key = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = key.privateKey.export({ type: 'pkcs8', format: 'pem' });
const ORIGIN = 'https://art.example.test';
const muwEnv = (over = {}) => ({
  NODE_ENV: 'test', COOKIE_SECURE: 'false', DATABASE_URL: 'postgres://127.0.0.1/x', SESSION_SECRET: 's'.repeat(48),
  MUWAHID_ENABLED: 'true', MUWAHID_ENV: 'production', MUWAHID_CLIENT_ID: 'art-client', MUWAHID_APP_ID: randomUUID(), MUWAHID_ISSUER,
  MUWAHID_RESOURCE: 'https://portal.alzaad.org.sa/apps/art', MUWAHID_REDIRECT_URI: ORIGIN + '/auth/muwahid/callback',
  MUWAHID_START_URL: ORIGIN + '/auth/muwahid/start', MUWAHID_KID: 'art-key-1', MUWAHID_PRIVATE_KEY_PEM: PEM, ...over
});

test('إعداد موحّد: المسارات الجديدة فقط، والافتراضيات (الثقة بالبريد ونطاق email مفعّلان)', () => {
  const c = loadConfig(muwEnv());
  assert.equal(c.muwahidState, 'on');
  assert.equal(c.muwahid.trustEmail, true);
  assert.equal(c.muwahid.requestEmailScope, true);
  assert.equal(c.muwahid.appOrigin, ORIGIN);
  for (const bad of [{ MUWAHID_REDIRECT_URI: ORIGIN + '/auth/callback' }, { MUWAHID_START_URL: ORIGIN + '/auth/start' }, { MUWAHID_REDIRECT_URI: 'http://art.example.test/auth/muwahid/callback' }]) {
    assert.equal(loadConfig(muwEnv(bad)).muwahidState, 'invalid', JSON.stringify(bad));
  }
});

test('MUWAHID_TRUST_EMAIL: false وحده يطفئ (أي قيمة أخرى تبقيه مفعّلًا)، وMUWAHID_REQUEST_EMAIL_SCOPE=false يطفئ النطاق', () => {
  for (const [v, want] of [['false', false], ['FALSE', false], [' false ', false], ['true', true], ['', true], ['0', true], [undefined, true]]) {
    assert.equal(loadConfig(muwEnv({ MUWAHID_TRUST_EMAIL: v })).muwahid.trustEmail, want, String(v));
  }
  assert.equal(loadConfig(muwEnv({ MUWAHID_REQUEST_EMAIL_SCOPE: 'false' })).muwahid.requestEmailScope, false);
});

test('إنترَا وموحّد معًا في الإعداد دون رفض', () => {
  const c = loadConfig(muwEnv({ ENTRA_ENABLED: 'true', ENTRA_TENANT_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', ENTRA_CLIENT_ID: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', ENTRA_CLIENT_SECRET: 'test-only-not-a-secret', ENTRA_REDIRECT_URI: ORIGIN + '/auth/callback' }));
  assert.equal(c.muwahidState, 'on'); assert.equal(c.entraState, 'on');
});

test('حزمة الزر: الملفات المنسوخة مطابقة لبصمات SUMS ولملف manifest، والزر نصه كامل في HTML', () => {
  const dir = path.join(root, 'vendor/muwahid-sso-button/1.0.0');
  const sums = Object.fromEntries(readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map((l) => { const [h, f] = l.trim().split(/\s+/); return [f, h]; }));
  let checked = 0;
  for (const [file, hash] of Object.entries(sums)) {
    if (!existsSync(path.join(dir, file))) continue;
    assert.equal(createHash('sha256').update(readFileSync(path.join(dir, file))).digest('hex'), hash, file);
    checked += 1;
  }
  assert.ok(checked >= 4, 'critical/button/server-cache/manifest');
  const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.geometry_sha256, sums['critical.css']);
  assert.equal(manifest.decoration_sha256, sums['button.css']);
  assert.equal(manifest.required_remote_javascript, false);
  const b = createButton(root, { fetcher: async () => { throw new Error('no network in tests'); } });
  const html = b.buttonHtml();
  assert.match(html, /class="mw-signin-v1 mw-signin-v1--02"/);
  assert.match(html, />الدخول باستخدام<\/span><span class="mw-signin-v1__brand">موحّد</);
  const href = b.cssHref();
  assert.match(href, /^\/muwahid-button\/[a-f0-9]{64}\.css$/);
  const css = b.cssFor(href.match(/([a-f0-9]{64})/)[1]);
  assert.ok(css && css.includes('.mw-signin-v1{') && css.includes('data:image/svg+xml'));
  assert.equal(b.cssFor('z'.repeat(64)), null);
  assert.equal(b.cssFor('../etc/passwd'), null);
});

test('الواجهة: زر موحّد في نافذة الدخول بدون تعطيل زر إنترَا، وبطاقة «ربط موحّد» للمدير', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="authMuwahid"[^>]*hidden/);
  assert.match(html, /class="mw-signin-v1 mw-signin-v1--02" id="authMuwahid"/);
  assert.match(html, /'\/auth\/muwahid\/start'/);
  assert.match(html, /id="authLogin"/);
  assert.match(html, /id="sadmMwCard"/);
  assert.match(html, /\/api\/admin\/muwahid\/links\//);
  assert.match(html, /\/api\/admin\/requests\/' \+ id \+ '\/link'/);
  assert.ok(!/https:\/\/muwahid-integration-docs/.test(html), 'لا اعتماد على مضيف الدليل في الواجهة');
});

test('sso-enroll: الإثبات موقّع بالمفتاح نفسه، ولا تظهر قيم خاصة في الجسم', () => {
  const code = 'A'.repeat(43);
  const body = EN.buildEnrollmentBody({ clientId: 'art-client', environment: 'production', kid: 'art-key-1', privateKeyPem: PEM, pairingCode: code, nowSec: 1_800_000_000, jti: 'j'.repeat(24) });
  assert.ok(!body.includes('PRIVATE'));
  const j = JSON.parse(body);
  assert.deepEqual(Object.keys(j).sort(), ['client_id', 'environment', 'jwks', 'pairing_code', 'proof']);
  assert.equal(j.jwks.keys.length, 1);
  assert.deepEqual(Object.keys(j.jwks.keys[0]).sort(), ['alg', 'e', 'kid', 'kty', 'n', 'use']);
  const [h, p, s] = j.proof.split('.');
  assert.ok(verify('RSA-SHA256', Buffer.from(h + '.' + p), createPublicKey({ key: { kty: 'RSA', n: j.jwks.keys[0].n, e: j.jwks.keys[0].e }, format: 'jwk' }), Buffer.from(s, 'base64url')));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.iss, 'art-client'); assert.equal(claims.sub, 'art-client');
  assert.equal(claims.aud, 'https://portal.alzaad.org.sa/api/sso-enroll');
  assert.equal(claims.exp - claims.iat, 60);
  assert.equal(claims.enrollment_hash, createHash('sha256').update(code).digest('hex'));
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'RS256', kid: 'art-key-1', typ: 'JWT' });
  assert.throws(() => EN.buildEnrollmentBody({ clientId: 'c', environment: 'production', kid: 'k', privateKeyPem: PEM, pairingCode: 'short' }));
  assert.throws(() => EN.buildEnrollmentBody({ clientId: 'c', environment: 'dev', kid: 'k', privateKeyPem: PEM, pairingCode: code }));
  assert.match(EN.jwkThumbprint(j.jwks.keys[0]), /^[A-Za-z0-9_-]{43}$/);
});

test('sso-enroll: تصنيف النتيجة، وإرسال واحد بلا Cookie/Origin ولا تحويل، وتعثّر الشبكة ملتبس', async () => {
  assert.equal(EN.classifyEnrollment(200, { status: 'PENDING_ADMIN_APPROVAL' }), 'pending');
  assert.equal(EN.classifyEnrollment(200, { status: 'PENDING_ADMIN_APPROVAL', x: 1 }), 'uncertain');
  assert.equal(EN.classifyEnrollment(200, { status: 'ACTIVE' }), 'uncertain');
  assert.equal(EN.classifyEnrollment(403, {}), 'rejected');
  assert.equal(EN.classifyEnrollment(500, null), 'uncertain');
  const seen = [];
  const mk = (status, body) => async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify(body), { status }); };
  const args = { clientId: 'art-client', environment: 'production', kid: 'art-key-1', privateKeyPem: PEM, pairingCode: 'B'.repeat(43) };
  assert.equal(await EN.enroll({ ...args, fetchImpl: mk(200, { status: 'PENDING_ADMIN_APPROVAL' }) }), 'pending');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://portal.alzaad.org.sa/api/sso-enroll');
  assert.equal(seen[0].init.redirect, 'error');
  assert.equal(seen[0].init.headers['x-muwahid-sso-enroll'], 'v1');
  assert.ok(!('Cookie' in seen[0].init.headers) && !('Origin' in seen[0].init.headers));
  assert.equal(await EN.enroll({ ...args, fetchImpl: mk(403, { error: 'x' }) }), 'rejected');
  assert.equal(await EN.enroll({ ...args, fetchImpl: async () => { throw new Error('net'); } }), 'uncertain');
});

test('سكربت توليد المفتاح: ملف خاص 0600 ولا يطبع المفتاح، ويرفض الكتابة فوق مجلد موجود', () => {
  const parent = mkdtempSync(path.join(os.tmpdir(), 'art-kp-'));
  const dir = path.join(parent, 'kp');
  const run = () => spawnSync(process.execPath, [path.join(root, 'scripts/generate-muwahid-keypair.mjs'), '--create-new-keypair', dir, '--kid', 'art-k1'], { encoding: 'utf8' });
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!/PRIVATE|BEGIN/.test(r.stdout + r.stderr));
  assert.match(r.stdout, /^kid=art-k1\nthumbprint=[A-Za-z0-9_-]{43}\n/);
  assert.equal((statSync(path.join(dir, 'private.pem')).mode & 0o777).toString(8), '600');
  const pub = JSON.parse(readFileSync(path.join(dir, 'public-registration.json'), 'utf8'));
  assert.equal(pub.jwks.keys[0].kid, 'art-k1');
  assert.ok(!JSON.stringify(pub).includes('"d"'));
  assert.notEqual(run().status, 0);
});
