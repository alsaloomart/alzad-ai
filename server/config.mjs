/**
 * إعدادات الخادم من متغيرات البيئة فقط. لا قيم سرية في المستودع.
 * أي نقص في إعداد موحّد يُبقي الدخول مطفأً ولا يوقف المنصة.
 */
export const MUWAHID_ISSUER = 'https://portal.alzaad.org.sa/api/oidc';
export const MUWAHID_PORTAL_ORIGIN = 'https://portal.alzaad.org.sa';
export const ADMISSION_PATH = '/api/oidc-app-access';

const KID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function loadConfig(env = process.env) {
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
    muwahidState: 'off'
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
  if (r.pathname !== '/auth/callback' || s.pathname !== '/auth/start' || r.origin !== s.origin) fail();
  if (a.origin !== MUWAHID_PORTAL_ORIGIN || a.pathname.length < 2) fail();
  return {
    environment, clientId, appId, issuer: MUWAHID_ISSUER, resource, redirectUri, startUrl, kid, privateKeyPem, sealSecret,
    appOrigin: r.origin,
    requestEmailScope: env.MUWAHID_REQUEST_EMAIL_SCOPE === 'true',
    authorizationEndpoint: MUWAHID_ISSUER + '/auth',
    tokenEndpoint: MUWAHID_ISSUER + '/token',
    jwksUri: MUWAHID_ISSUER + '/jwks',
    admissionEndpoint: MUWAHID_PORTAL_ORIGIN + ADMISSION_PATH
  };
}
