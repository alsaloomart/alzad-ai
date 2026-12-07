/**
 * إعدادات الخادم من متغيرات البيئة فقط. لا قيم سرية في المستودع.
 * أي نقص في إعداد موحّد أو إنترَا يُبقي الدخول مطفأً ولا يوقف المنصة.
 * تفعيل العلمين معًا يرفض الإقلاع (موحّد مؤجّل، وإنترَا هو دخول الموظفين).
 */
export const MUWAHID_ISSUER = 'https://portal.alzaad.org.sa/api/oidc';
export const MUWAHID_PORTAL_ORIGIN = 'https://portal.alzaad.org.sa';
export const ADMISSION_PATH = '/api/oidc-app-access';
export const MSA_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

const KID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AuthConfigError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function loadConfig(env = process.env) {
  /* ART/164: موحّد وإنترَا يعملان معًا. إنترَا هو الدخول الكلاسيكي، وموحّد على مسارات /auth/muwahid/*. */
  const production = env.NODE_ENV === 'production';
  const cookieSecure = env.COOKIE_SECURE === 'true' ? true : env.COOKIE_SECURE === 'false' ? false : production;
  const cfg = {
    production,
    port: Number(env.PORT || 3000),
    publicOrigin: (env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
    trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
    databaseUrl: env.DATABASE_URL || '',
    databaseSsl: env.DATABASE_SSL === 'require',
    sessionSecret: env.SESSION_SECRET || '',
    cookieSecure,
    logLevel: env.LOG_LEVEL || 'info',
    muwahid: null,
    muwahidState: 'off',
    entra: null,
    entraState: 'off'
  };
  if (env.MUWAHID_ENABLED === 'true') {
    try {
      cfg.muwahid = parseMuwahidEnv(env, cfg);
      cfg.muwahidState = 'on';
    } catch (e) {
      cfg.muwahid = null;
      cfg.muwahidState = 'invalid';
    }
  }
  if (env.ENTRA_ENABLED === 'true') {
    try {
      cfg.entra = parseEntraEnv(env, cfg);
      cfg.entraState = 'on';
    } catch (e) {
      cfg.entra = null;
      cfg.entraState = 'invalid';
    }
  }
  return cfg;
}

export function parseMuwahidEnv(env, base) {
  const fail = () => { throw new Error('CONFIG'); };
  const environment = env.MUWAHID_ENV;
  if (environment !== 'staging' && environment !== 'production') fail();
  const req = (k) => { const v = (env[k] || '').trim(); if (!v) fail(); return v; };
  const clientId = req('MUWAHID_CLIENT_ID');
  if (clientId.length > 200 || /\s/.test(clientId)) fail();
  const appId = req('MUWAHID_APP_ID');
  if (!UUID_RE.test(appId)) fail();
  if ((env.MUWAHID_ISSUER || '') !== MUWAHID_ISSUER) fail();
  const resource = req('MUWAHID_RESOURCE');
  const redirectUri = req('MUWAHID_REDIRECT_URI');
  const startUrl = req('MUWAHID_START_URL');
  const kid = req('MUWAHID_KID');
  if (!KID_RE.test(kid)) fail();
  const privateKeyPem = (env.MUWAHID_PRIVATE_KEY_PEM || '').replace(/\\n/g, '\n');
  if (!privateKeyPem.includes('PRIVATE KEY') || privateKeyPem.includes('BEGIN PUBLIC')) fail();
  const sealSecret = env.SESSION_SECRET || '';
  if (sealSecret.length < 32) fail();
  if (base && base.production && !base.cookieSecure) fail();
  if (!base || !base.databaseUrl) fail();
  const https = (v) => {
    let u; try { u = new URL(v); } catch { fail(); }
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) fail();
    return u;
  };
  const r = https(redirectUri), s = https(startUrl), a = https(resource);
  if (r.pathname !== '/auth/muwahid/callback' || s.pathname !== '/auth/muwahid/start' || r.origin !== s.origin) fail();
  if (a.origin !== MUWAHID_PORTAL_ORIGIN || a.pathname.length < 2) fail();
  return {
    environment, clientId, appId, issuer: MUWAHID_ISSUER, resource, redirectUri, startUrl, kid, privateKeyPem, sealSecret,
    appOrigin: r.origin,
    /* نطاق email مطلوب افتراضيًا (يُطفأ بـ false). MUWAHID_TRUST_EMAIL افتراضيه مفعّل، وfalse وحده يطفئه كليًا. */
    requestEmailScope: String(env.MUWAHID_REQUEST_EMAIL_SCOPE || '').trim().toLowerCase() !== 'false',
    trustEmail: String(env.MUWAHID_TRUST_EMAIL || '').trim().toLowerCase() !== 'false',
    authorizationEndpoint: MUWAHID_ISSUER + '/auth',
    tokenEndpoint: MUWAHID_ISSUER + '/token',
    jwksUri: MUWAHID_ISSUER + '/jwks',
    admissionEndpoint: MUWAHID_PORTAL_ORIGIN + ADMISSION_PATH
  };
}

/** مستأجر واحد فقط. المسارات تُبنى من معرّف المستأجر بعد التحقق، ولا تُقبل common أو المنظمات أو الحسابات الشخصية. */
export function parseEntraEnv(env, base) {
  const fail = () => { throw new Error('CONFIG'); };
  const req = (k) => { const v = (env[k] || '').trim(); if (!v) fail(); return v; };
  const tenantId = req('ENTRA_TENANT_ID').toLowerCase();
  const clientId = req('ENTRA_CLIENT_ID').toLowerCase();
  if (!UUID_RE.test(tenantId) || !UUID_RE.test(clientId)) fail();
  if (tenantId === MSA_TENANT) fail();
  const clientSecret = req('ENTRA_CLIENT_SECRET');
  if (clientSecret.length < 16 || clientSecret.length > 512 || /\s/.test(clientSecret)) fail();
  const redirectUri = req('ENTRA_REDIRECT_URI');
  const sealSecret = env.SESSION_SECRET || '';
  if (sealSecret.length < 32) fail();
  if (base && base.production && !base.cookieSecure) fail();
  if (!base || !base.databaseUrl) fail();
  let u;
  try { u = new URL(redirectUri); } catch { fail(); }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) fail();
  if (u.pathname !== '/auth/callback') fail();
  const root = `https://login.microsoftonline.com/${tenantId}`;
  return {
    tenantId, clientId, clientSecret, redirectUri,
    issuer: root + '/v2.0',
    appOrigin: u.origin,
    sealSecret,
    authorizationEndpoint: root + '/oauth2/v2.0/authorize',
    tokenEndpoint: root + '/oauth2/v2.0/token',
    jwksUri: root + '/discovery/v2.0/keys',
    endSessionEndpoint: root + '/oauth2/v2.0/logout'
  };
}
