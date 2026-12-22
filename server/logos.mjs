/**
 * مكتبة الشعارات (ART/161-هـ). كل شعار سجل مستقل له ظهوره وألوانه وتوقفات تدرّجه.
 * الصيغ: SVG وPNG وJPG فقط للرفع والتحميل، والحد 10MB لكل صيغة. الفحص بالرأس لا بالامتداد.
 * SVG يُعقَّم بقائمة سماح صارمة ويُعاد بناؤه قبل الحفظ، ولا يُقدَّم الملف الخام أبدًا.
 * قبل التحليل يُرفض نص SVG فوق 1MB، ونص <style> فوق 50KB، وما زاد على 25000 علامة «<». المسح خطّي بلا تعابير نمطية تربيعية.
 * قيمة الخاصية العادية حتى 8KB، وd/points/transform حتى 200KB. فحص url() بمسح خطّي.
 * التلوين: SVG باستبدال التعبئة والخط، PNG بقناع الشفافية، JPG بقناع الإضاءة (الداكن رسم والفاتح خلفية).
 * الإصدارات تُضاف، والأرشفة لا تحذف البايتات.
 */
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { contentScopes, staffSeesAll } from './departments.mjs';
import { hasMediaGrant } from './authz.mjs';
import { cleanTitle, cleanTemplateVisibility } from './templates.mjs';

export const MAX_LOGO = 10 * 1024 * 1024;
export const LOGO_DEFAULT_VISIBILITY = '*';
export const MAX_COLORS = 16;
export const MIN_STOPS = 2;
export const MAX_STOPS = 8;
/** سقف نص SVG قبل أي تحليل (الشعارات الحقيقية أصغر بكثير من حد الرفع 10MB). */
export const MAX_SVG_TEXT = 1024 * 1024;
/** سقف نص كل كتلة <style> ومجموعها قبل التحليل. */
export const MAX_SVG_STYLE = 50 * 1024;
/** سقف عدد علامات «<» قبل التحليل (أقرب من حد العناصر 20000 مع هامش للتعليقات والمهمل). */
export const MAX_SVG_LT = 25000;
/** سقف قيمة الخاصية العادية (fill وstroke وstyle وغيرها). المسار d ونحوه أطول. */
export const MAX_ATTR_VALUE = 8 * 1024;
/** سقف d وpoints وtransform وgradientTransform. */
export const MAX_PATH_ATTR = 200 * 1024;
/** ألوان الزاد المعتمدة للنص والهوية، ومعها الأبيض للخلفيات الداكنة. النحاسي للتدرج فقط. */
export const ZAD_LOGO_COLORS = Object.freeze(['#951A41', '#E6B022', '#928888', '#4B4B4B', '#6D6B6C', '#383838', '#FFFFFF']);
/** تدرّج الهوية الرسمي: linear-gradient(90deg, #951A41 45%, #C3663C 100%). */
export const ZAD_LOGO_GRADIENT = Object.freeze([Object.freeze({ color: '#951A41', pos: 45 }), Object.freeze({ color: '#C3663C', pos: 100 })]);
/** خيار تشكيلي: جسم الحرف عنابي، والنقط والتشكيل رصاصي. القناع 128 للجسم و255 للعلامة. */
export const LOGO_DUO_BODY = '#951A41';
export const LOGO_DUO_MARK = '#928888';
export const LOGO_DUO_MASKS = Object.freeze({
  'lg-5243278dd825974a': 'suqya-alzad-duo.png',
  'lg-6e1c7c7f6381518d': 'iftar-sanawi-duo.png',
  'lg-020dc019097aea7e': 'zakat-alfitr-duo.png',
  'lg-9c8cfb408e67bac9': 'it3am-altaam-duo.png',
  'lg-66c066fd4047b9b9': 'bayt-alarus-duo.png',
  'lg-3e58fec38f756759': 'kafala-shahriya-duo.png',
  'lg-5fb4de1d3e881a31': 'farhat-yateem-duo.png'
});
const LOGO_LIB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'logos', 'library', 'masks');
export const LOGO_MIMES = Object.freeze(['image/svg+xml', 'image/png', 'image/jpeg']);
const EXT = { 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg' };
const DECLARED_OK = new Set(['', 'application/octet-stream', 'image/svg+xml', 'image/png', 'image/jpeg', 'image/jpg', 'image/pjpeg', 'text/xml', 'application/xml']);
const PIXEL_LIMIT = 40e6;
const HEX_RE = /^#[0-9A-F]{6}$/;

/* ───────── الألوان ───────── */

/** '#RRGGBB' فقط (ست خانات). يعيد الكود بأحرف كبيرة أو null. */
export function cleanHex(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim().toUpperCase();
  return HEX_RE.test(s) ? s : null;
}

/** قائمة ألوان الشعار: 1–16 كودًا صالحًا بلا تكرار. أي كود باطل يرفض القائمة كلها. */
export function cleanColors(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_COLORS) return null;
  const out = [];
  for (const c of list) {
    const h = cleanHex(c);
    if (!h) return null;
    if (!out.includes(h)) out.push(h);
  }
  return out;
}

/** توقفات التدرج: 2–8، لكل توقف لون '#RRGGBB' وموضع صحيح 0–100، وتُرتَّب بالموضع. */
export function cleanGradient(stops) {
  if (!Array.isArray(stops) || stops.length < MIN_STOPS || stops.length > MAX_STOPS) return null;
  const out = [];
  for (const s of stops) {
    if (!s || typeof s !== 'object') return null;
    const color = cleanHex(s.color);
    const pos = typeof s.pos === 'number' ? s.pos : (typeof s.pos === 'string' && /^\d{1,3}$/.test(s.pos) ? Number(s.pos) : NaN);
    if (!color || !Number.isInteger(pos) || pos < 0 || pos > 100) return null;
    out.push({ color, pos });
  }
  return out.sort((a, b) => a.pos - b.pos);
}

const rgbOf = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const lumOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** لون التدرج عند موضع t (0–100). قبل أول توقف لونه، وبعد آخر توقف لونه، كما في CSS. */
export function gradientAt(stops, t) {
  if (t <= stops[0].pos) return rgbOf(stops[0].color);
  for (let i = 1; i < stops.length; i += 1) {
    const a = stops[i - 1], b = stops[i];
    if (t <= b.pos) {
      const k = b.pos === a.pos ? 1 : (t - a.pos) / (b.pos - a.pos);
      const A = rgbOf(a.color), B = rgbOf(b.color);
      return [0, 1, 2].map((j) => Math.round(A[j] + (B[j] - A[j]) * k));
    }
  }
  return rgbOf(stops[stops.length - 1].color);
}

/* ───────── فحص النوع ───────── */

function svgText(buf) {
  if (buf.includes(0)) return null;
  let t;
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return null; }
  return t.replace(/^\uFEFF/, '');
}

/** يعيد النوع الحقيقي من البايتات: PNG أو JPEG أو SVG، وإلا null. */
export function sniffLogo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (looksLikeSvg(buf.subarray(0, 8192).toString('latin1'))) return 'image/svg+xml';
  return null;
}

/** كشف SVG في أول 8KB بمسح خطّي: BOM ثم xml اختياري ثم تعليقات/DOCTYPE ثم <svg. */
function looksLikeSvg(s) {
  let i = 0;
  if (s.charCodeAt(0) === 0xef && s.charCodeAt(1) === 0xbb && s.charCodeAt(2) === 0xbf) i = 3;
  const isWs = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v';
  const skipWs = () => { while (i < s.length && isWs(s[i])) i += 1; };
  const starts = (t) => s.slice(i, i + t.length).toLowerCase() === t;
  skipWs();
  if (starts('<?xml')) {
    const end = s.indexOf('?>', i + 5);
    if (end < 0) return false;
    i = end + 2;
    skipWs();
  }
  for (;;) {
    skipWs();
    if (starts('<!--')) {
      const end = s.indexOf('-->', i + 4);
      if (end < 0) return false;
      i = end + 3;
      continue;
    }
    if (starts('<!doctype')) {
      const end = s.indexOf('>', i + 9);
      if (end < 0) return false;
      i = end + 1;
      continue;
    }
    break;
  }
  skipWs();
  if (!starts('<svg')) return false;
  const c = s[i + 4];
  return c === undefined || isWs(c) || c === '>';
}

/* ───────── تعقيم SVG ───────── */

const ELEMENTS = new Map([
  'svg', 'g', 'defs', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'use', 'symbol', 'text', 'tspan', 'style', 'switch'
].map((n) => [n.toLowerCase(), n]));
/* الرابط <a> يُفكّ إلى مجموعة <g> بلا رابط، فيبقى الرسم ويسقط الرابط. */
ELEMENTS.set('a', 'g');
const DRAWABLE = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'use']);
const TEXT_PARENTS = new Set(['title', 'desc', 'text', 'tspan', 'style']);
const ATTRS = new Map([
  'id', 'class', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr', 'width', 'height', 'points',
  'viewBox', 'preserveAspectRatio', 'transform', 'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap',
  'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity', 'clip-path', 'clip-rule',
  'mask', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'maskUnits', 'maskContentUnits',
  'clipPathUnits', 'xmlns', 'xmlns:xlink', 'version', 'href', 'xlink:href', 'style', 'font-family', 'font-size', 'font-weight', 'font-style',
  'text-anchor', 'dx', 'dy', 'letter-spacing', 'direction', 'unicode-bidi', 'display', 'visibility', 'xml:space', 'dominant-baseline', 'data-name'
].map((n) => [n.toLowerCase(), n]));
const CSS_PROPS = new Set(['fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity', 'stop-color', 'stop-opacity', 'clip-rule', 'clip-path', 'mask',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'display', 'visibility', 'isolation', 'dominant-baseline']);
const PAINT_PROPS = new Set(['fill', 'stroke', 'stop-color']);
const LONG_ATTRS = new Set(['d', 'points', 'transform', 'gradientTransform']);
const ID_RE = /^[A-Za-z_][\w.-]{0,80}$/;
const MAX_NODES = 20000, MAX_DEPTH = 64;
const SVG_NS = 'http://www.w3.org/2000/svg', XLINK_NS = 'http://www.w3.org/1999/xlink';

class SvgError extends Error { constructor(m, code = 'bad_svg') { super(m); this.code = code; } }

/** يرفض ENTITY أو DOCTYPE بمجموعة داخلية بمسح خطّي (موضع [ قبل >). */
function hasHostileDoctype(src) {
  const lower = src.toLowerCase();
  if (lower.includes('<!entity')) return true;
  let i = 0;
  while ((i = lower.indexOf('<!doctype', i)) !== -1) {
    const open = lower.indexOf('[', i + 9);
    const close = lower.indexOf('>', i + 9);
    if (open !== -1 && (close === -1 || open < close)) return true;
    if (close === -1) return false;
    i = close + 1;
  }
  return false;
}

/** سقوف رخيصة قبل التحليل: طول النص، وعدد «<»، ونص <style>. */
function preflightSvg(src) {
  if (src.length > MAX_SVG_TEXT) throw new SvgError('too_large', 'too_large');
  let lt = 0;
  for (let i = 0; i < src.length; i += 1) if (src[i] === '<') lt += 1;
  if (lt > MAX_SVG_LT) throw new SvgError('too_complex');
  const lower = src.toLowerCase();
  let i = 0, styles = 0;
  while ((i = lower.indexOf('<style', i)) !== -1) {
    const b = lower[i + 6];
    if (b && b !== '>' && b !== '/' && b !== ' ' && b !== '\t' && b !== '\n' && b !== '\r' && b !== '\f') { i += 6; continue; }
    const gt = lower.indexOf('>', i + 6);
    if (gt < 0) break;
    let k = gt - 1;
    while (k > i && (src[k] === ' ' || src[k] === '\t' || src[k] === '\n' || src[k] === '\r')) k -= 1;
    if (src[k] === '/') { i = gt + 1; continue; }
    const end = lower.indexOf('</style', gt + 1);
    const len = (end < 0 ? src.length : end) - (gt + 1);
    styles += len;
    if (len > MAX_SVG_STYLE || styles > MAX_SVG_STYLE) throw new SvgError('too_complex');
    i = end < 0 ? src.length : end + 7;
  }
}

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const l = e.toLowerCase();
    if (l === 'amp') return '&'; if (l === 'lt') return '<'; if (l === 'gt') return '>'; if (l === 'quot') return '"'; if (l === 'apos') return "'";
    const n = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
    return n > 0 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  });
}
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function isCssSpace(code) {
  return code <= 0x20 || code === 0x7f || code === 0xa0 || code === 0x1680
    || (code >= 0x2000 && code <= 0x200a) || code === 0x2028 || code === 0x2029
    || code === 0x202f || code === 0x205f || code === 0x3000 || code === 0xfeff;
}

function flattenValue(v) {
  let out = '';
  for (let i = 0; i < v.length; i += 1) {
    const c = v.charCodeAt(i);
    if (!isCssSpace(c)) out += v[i];
  }
  return out.toLowerCase();
}

function isIdentStart(c) { return (c >= 'a' && c <= 'z') || c === '_'; }
function isIdentChar(c) { return isIdentStart(c) || (c >= '0' && c <= '9') || c === '.' || c === '-'; }

/** كل url( يُمسح خطّيًا: يُقبل فقط url(#معرّف) اختياريًا بعلامات اقتباس، وإلا تُرفض القيمة (بما فيها url( بلا إغلاق). */
function safeUrls(flat) {
  let i = 0;
  while ((i = flat.indexOf('url(', i)) !== -1) {
    let j = i + 4;
    if (flat[j] === "'" || flat[j] === '"') j += 1;
    if (flat[j] !== '#') return false;
    j += 1;
    if (!flat[j] || !isIdentStart(flat[j])) return false;
    const id0 = j;
    j += 1;
    while (j < flat.length && isIdentChar(flat[j]) && (j - id0) < 80) j += 1;
    if (j < flat.length && isIdentChar(flat[j])) return false;
    if (flat[j] === "'" || flat[j] === '"') j += 1;
    if (flat[j] !== ')') return false;
    i = j + 1;
  }
  return true;
}

const BAD_TOKENS = ['javascript:', 'vbscript:', 'data:', 'expression(', '@import', 'behavior:', '-moz-binding', '<', '\\'];

/** قيمة آمنة: لا سكربت ولا data: ولا روابط خارجية؛ url() مسموح لمعرّف داخلي فقط. المسح خطّي. */
function safeValue(v) {
  const flat = flattenValue(v);
  for (const t of BAD_TOKENS) if (flat.includes(t)) return false;
  return safeUrls(flat);
}

function cleanDecls(text) {
  const out = [];
  for (const part of text.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    const val = part.slice(i + 1).trim();
    if (!CSS_PROPS.has(prop) || !val || val.length > 400 || !safeValue(val)) continue;
    out.push([prop, val]);
  }
  return out;
}

function stripCssComments(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const start = css.indexOf('/*', i);
    if (start < 0) { out += css.slice(i); break; }
    out += css.slice(i, start);
    const end = css.indexOf('*/', start + 2);
    if (end < 0) break;
    i = end + 2;
  }
  return out;
}

/** CSS داخل <style>: قواعد بسيطة فقط (محدِّد { خصائص }) بتقسيم خطّي على { }. أي قاعدة @ أو هروب يُسقط الكتلة كلها. */
function cleanCss(css) {
  const t = stripCssComments(css);
  if (t.includes('@') || t.includes('\\') || t.includes('<') || !safeValue(t.replace(/[{}]/g, ';'))) return null;
  const rules = [];
  let i = 0;
  while (i < t.length) {
    while (i < t.length && (t[i] === ' ' || t[i] === '\t' || t[i] === '\n' || t[i] === '\r' || t[i] === '\f')) i += 1;
    if (i >= t.length) break;
    const open = t.indexOf('{', i);
    if (open < 0) return t.slice(i).trim() ? null : rules;
    const close = t.indexOf('}', open + 1);
    if (close < 0 || t.slice(open + 1, close).includes('{')) return null;
    const sel = t.slice(i, open).trim();
    if (/^[\w\s.#,:>*-]{1,200}$/.test(sel)) {
      const decls = cleanDecls(t.slice(open + 1, close));
      if (decls.length) rules.push({ sel, decls });
    }
    i = close + 1;
  }
  return rules;
}

/**
 * يحلّل SVG ويعيد شجرة معقَّمة: عناصر وخصائص من قائمة السماح فقط.
 * يرفض DOCTYPE وENTITY (ومنها هجمات XXE وتضخيم الكيانات)، ويُسقط script وforeignObject وimage وa
 * والرسوم المتحركة والمرشحات ومعالجات الأحداث والروابط الخارجية مع محتواها.
 */
export function parseSvg(input) {
  const src = typeof input === 'string' ? input : svgText(input);
  if (src == null) throw new SvgError('encoding');
  preflightSvg(src);
  /* DOCTYPE بسيط (كما يصدّره إليستريتور) يُسقط؛ أي تعريف كيانات أو مجموعة داخلية يُرفض. المسح خطّي. */
  if (hasHostileDoctype(src)) throw new SvgError('doctype');
  const root = { name: '#root', attrs: [], kids: [] };
  const stack = [root];
  let i = 0, skip = 0, nodes = 0;
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
  const attrRe = /([^\s=/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const textEnd = lt < 0 ? src.length : lt;
    if (textEnd > i) {
      const raw = src.slice(i, textEnd);
      const top = stack[stack.length - 1];
      if (!skip && TEXT_PARENTS.has(top.name.toLowerCase()) && raw.trim()) top.kids.push({ text: decodeEntities(raw) });
      i = textEnd;
      if (lt < 0) break;
    }
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i + 4); if (e < 0) throw new SvgError('comment'); i = e + 3; continue; }
    if (src.startsWith('<?', i)) { const e = src.indexOf('?>', i + 2); if (e < 0) throw new SvgError('pi'); i = e + 2; continue; }
    if (src.startsWith('<![CDATA[', i)) {
      const e = src.indexOf(']]>', i + 9); if (e < 0) throw new SvgError('cdata');
      const top = stack[stack.length - 1];
      if (!skip && top.name === 'style') top.kids.push({ text: src.slice(i + 9, e) });
      i = e + 3; continue;
    }
    if (/^<!DOCTYPE\s/i.test(src.slice(i, i + 10))) { const e = src.indexOf('>', i); if (e < 0) throw new SvgError('decl'); i = e + 1; continue; }
    if (src.startsWith('<!', i)) throw new SvgError('decl');
    tagRe.lastIndex = i;
    const m = tagRe.exec(src);
    if (!m) throw new SvgError('tag');
    i = tagRe.lastIndex;
    const [, close, rawName, rawAttrs, selfClose] = m;
    const lname = rawName.toLowerCase();
    if (close) {
      if (skip) { skip -= 1; continue; }
      const top = stack[stack.length - 1];
      if (top.tag !== lname) throw new SvgError('nesting');
      stack.pop();
      continue;
    }
    if (skip) { if (!selfClose) skip += 1; continue; }
    const name = ELEMENTS.get(lname);
    if (stack.length === 1 && (lname !== 'svg' || root.kids.length)) throw new SvgError('root');
    if (!name) { if (!selfClose) skip = 1; continue; }
    if (++nodes > MAX_NODES || stack.length > MAX_DEPTH) throw new SvgError('too_complex');
    const attrs = [];
    attrRe.lastIndex = 0;
    let a;
    while ((a = attrRe.exec(rawAttrs))) {
      const an = ATTRS.get(a[1].toLowerCase());
      if (!an) continue;
      const raw = a[2] == null ? '' : a[2];
      const cap = LONG_ATTRS.has(an) ? MAX_PATH_ATTR : MAX_ATTR_VALUE;
      if (raw.length > cap + 2) continue;
      let v = raw.replace(/^["']|["']$/g, '');
      v = decodeEntities(v);
      if (v.length > cap) continue;
      if (an === 'xmlns') { if (v === SVG_NS) attrs.push([an, v]); continue; }
      if (an === 'xmlns:xlink') { if (v === XLINK_NS) attrs.push([an, v]); continue; }
      if (an === 'href' || an === 'xlink:href') { if (/^#[A-Za-z_][\w.-]{0,80}$/.test(v.trim())) attrs.push(['href', v.trim()]); continue; }
      if (an === 'id') { if (ID_RE.test(v)) attrs.push([an, v]); continue; }
      if (an === 'style') { const d = cleanDecls(v); if (d.length) attrs.push([an, d.map(([p, x]) => p + ':' + x).join(';')]); continue; }
      if (!safeValue(v)) continue;
      attrs.push([an, v]);
    }
    if (name === 'use' && !attrs.some(([k]) => k === 'href')) { if (!selfClose) skip = 1; continue; }
    const node = { name, tag: lname, attrs, kids: [] };
    stack[stack.length - 1].kids.push(node);
    if (!selfClose) stack.push(node);
  }
  if (skip || stack.length !== 1) throw new SvgError('unclosed');
  const svg = root.kids.find((k) => k.name === 'svg');
  if (!svg) throw new SvgError('root');
  for (const st of walk(svg)) {
    if (st.name !== 'style') continue;
    const rules = cleanCss(st.kids.map((k) => k.text || '').join(''));
    st.kids = [];
    st.rules = rules || [];
  }
  const get = (k) => (svg.attrs.find(([n]) => n === k) || [])[1];
  let vb = (get('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) {
    const w = parseFloat(get('width')), h = parseFloat(get('height'));
    if (!(w > 0 && h > 0) || /%/.test(get('width') || '') || /%/.test(get('height') || '')) throw new SvgError('size');
    vb = [0, 0, w, h];
    svg.attrs = svg.attrs.filter(([n]) => n !== 'viewBox');
    svg.attrs.push(['viewBox', vb.join(' ')]);
  }
  svg.attrs = svg.attrs.filter(([n]) => n !== 'xmlns' && n !== 'xmlns:xlink');
  svg.attrs.unshift(['xmlns', SVG_NS]);
  svg.viewBox = vb;
  let drawable = 0;
  for (const n of walk(svg)) if (DRAWABLE.has(n.name)) drawable += 1;
  if (!drawable) throw new SvgError('empty');
  return svg;
}

function* walk(n) { yield n; for (const k of n.kids || []) if (k.name) yield* walk(k); }

function serialize(n) {
  if (n.text != null) return escText(n.text);
  const attrs = n.attrs.map(([k, v]) => ` ${k}="${escAttr(v)}"`).join('');
  if (n.name === 'style') {
    const css = (n.rules || []).map((r) => `${r.sel}{${r.decls.map(([p, v]) => p + ':' + v).join(';')}}`).join('');
    return css ? `<style${attrs}>${escText(css)}</style>` : '';
  }
  if (!n.kids.length) return `<${n.name}${attrs}/>`;
  return `<${n.name}${attrs}>${n.kids.map(serialize).join('')}</${n.name}>`;
}

/** يعقّم SVG ويعيد نصًا جديدًا مبنيًا من قائمة السماح، مع أبعاده. */
export function sanitizeSvg(input) {
  const svg = parseSvg(input);
  const out = serialize(svg);
  return { svg: out, width: svg.viewBox[2], height: svg.viewBox[3], paints: svgPaints(svg) };
}

const isPaintValue = (v) => { const l = String(v).trim().toLowerCase(); return l && l !== 'none' && l !== 'transparent' && l !== 'inherit'; };

/** ألوان الرسم المميزة خارج القناع والقص، لاكتشاف الشعارات متعددة الألوان. */
function svgPaints(svg) {
  const seen = new Set();
  const visit = (n, inMask) => {
    if (!n.name) return;
    const masked = inMask || n.name === 'mask' || n.name === 'clipPath';
    if (!masked) {
      for (const [k, v] of n.attrs) {
        if ((k === 'fill' || k === 'stroke' || k === 'stop-color') && isPaintValue(v)) seen.add(v.trim().toLowerCase());
        if (k === 'style') for (const d of v.split(';')) { const [p, x] = d.split(':'); if (PAINT_PROPS.has(p) && isPaintValue(x)) seen.add(x.trim().toLowerCase()); }
      }
      if (n.rules) for (const r of n.rules) for (const [p, x] of r.decls) if (PAINT_PROPS.has(p) && isPaintValue(x)) seen.add(x.trim().toLowerCase());
    }
    for (const k of n.kids) visit(k, masked);
  };
  visit(svg, false);
  return [...seen].filter((v) => !v.startsWith('url('));
}

/** paint: { color: '#RRGGBB' } أو { gradient: [توقفات] }. يعيد SVG بلون واحد أو بالتدرج. */
export function recolorSvg(input, paint) {
  const svg = parseSvg(input);
  const gid = 'zadLogoPaint' + randomBytes(3).toString('hex');
  const fill = paint.gradient ? `url(#${gid})` : paint.color;
  const stopColor = paint.gradient ? paint.gradient[0].color : paint.color;
  const visit = (n, inMask) => {
    if (!n.name) return;
    const masked = inMask || n.name === 'mask' || n.name === 'clipPath';
    if (!masked) {
      n.attrs = n.attrs.map(([k, v]) => {
        if ((k === 'fill' || k === 'stroke') && isPaintValue(v)) return [k, fill];
        if (k === 'stop-color') return [k, stopColor];
        if (k === 'style') return [k, v.split(';').filter((d) => d.includes(':')).map((d) => { const j = d.indexOf(':'); const p = d.slice(0, j); const x = d.slice(j + 1); return (p === 'fill' || p === 'stroke') && isPaintValue(x) ? p + ':' + fill : p === 'stop-color' ? p + ':' + stopColor : d; }).join(';')];
        return [k, v];
      });
      if (n.rules) for (const r of n.rules) r.decls = r.decls.map(([p, x]) => ((p === 'fill' || p === 'stroke') && isPaintValue(x) ? [p, fill] : p === 'stop-color' ? [p, stopColor] : [p, x]));
    }
    for (const k of n.kids) visit(k, masked);
  };
  visit(svg, false);
  svg.attrs = svg.attrs.filter(([k]) => k !== 'fill');
  svg.attrs.push(['fill', fill]);
  if (paint.gradient) {
    const [x, , w] = svg.viewBox;
    const stops = paint.gradient.map((s) => ({ name: 'stop', attrs: [['offset', s.pos + '%'], ['stop-color', s.color]], kids: [] }));
    svg.kids.unshift({ name: 'defs', attrs: [], kids: [{ name: 'linearGradient', attrs: [['id', gid], ['gradientUnits', 'userSpaceOnUse'], ['x1', String(x)], ['y1', '0'], ['x2', String(x + w)], ['y2', '0']], kids: stops }] });
  }
  return serialize(svg);
}

/* ───────── الصور النقطية ───────── */

/** يحلل PNG/JPG: الأبعاد، ونمط القناع، ولون الخلفية، وهل الملف متعدد الألوان أو صورة.
 * alpha: للملف شفافية فيُلوَّن الرسم عبرها. luminance: بلا شفافية (مثل JPG)، فالرسم ما يختلف عن لون الخلفية
 * المقدّر من الحواف (الداكن على الأبيض عادةً)، بقوة تتدرج مع الفرق فتبقى الحواف ناعمة. */
export async function analyzeRaster(buf) {
  const meta = await sharp(buf, { limitInputPixels: PIXEL_LIMIT, failOn: 'error' }).metadata();
  if (!meta.width || !meta.height) throw new Error('bad_image');
  const { data, info } = await sharp(buf, { limitInputPixels: PIXEL_LIMIT }).rotate().resize(128, 128, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, n = W * H;
  const px = (p) => [data[p * 4], data[p * 4 + 1], data[p * 4 + 2], data[p * 4 + 3]];
  let transparent = 0;
  for (let p = 0; p < n; p += 1) if (data[p * 4 + 3] < 250) transparent += 1;
  const mode = transparent > n * 0.01 ? 'alpha' : 'luminance';
  const bucket = ([r, g, b]) => (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
  const counts = new Map();
  let mark = 0, mid = 0, bg = [255, 255, 255], dmax = 255;
  if (mode === 'alpha') {
    for (let p = 0; p < n; p += 1) { const c = px(p); if (c[3] > 200) { mark += 1; const k = bucket(c); counts.set(k, (counts.get(k) || 0) + 1); } }
  } else {
    const border = [];
    for (let x = 0; x < W; x += 1) border.push(px(x), px((H - 1) * W + x));
    for (let y = 0; y < H; y += 1) border.push(px(y * W), px(y * W + W - 1));
    bg = [0, 1, 2].map((j) => { const v = border.map((c) => c[j]).sort((a, b) => a - b); return v[v.length >> 1]; });
    const ds = [];
    for (let p = 0; p < n; p += 1) { const c = px(p); ds.push(Math.hypot(c[0] - bg[0], c[1] - bg[1], c[2] - bg[2])); }
    const far = ds.filter((d) => d > 24).sort((a, b) => a - b);
    dmax = far.length ? Math.max(48, far[Math.floor(far.length * 0.9)]) : 255;
    for (let p = 0; p < n; p += 1) {
      const d = ds[p];
      if (d > dmax * 0.15 && d < dmax * 0.85) mid += 1;
      if (d > dmax * 0.5) { mark += 1; const k = bucket(px(p)); counts.set(k, (counts.get(k) || 0) + 1); }
    }
  }
  /* حصة لونٍ ثانٍ: 4% مع الشفافية (حواف الرسم شفافة فلا تُحسب)، و10% بلا شفافية لأن الحواف تمتزج بالخلفية */
  const significant = [...counts.values()].filter((c) => c > mark * (mode === 'alpha' ? 0.04 : 0.1)).length;
  const multicolor = mark > 0 && (significant > 1 || (mode === 'luminance' && mid > Math.max(mark, 1) * 0.6));
  const w = meta.orientation >= 5 ? meta.height : meta.width;
  const h = meta.orientation >= 5 ? meta.width : meta.height;
  return { width: w, height: h, mode, bg, dmax: Math.round(dmax), multicolor };
}

async function duoMaskRaw(paint, W, H) {
  if (!paint || !paint.duo || !paint.mask) return null;
  const { data, info } = await sharp(paint.mask, { limitInputPixels: PIXEL_LIMIT }).resize(W, H, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== W || info.height !== H) throw new Error('duo_mask_size');
  return data;
}

/** يعيد صورة RGBA ملوّنة من PNG/JPG بلون واحد أو بالتدرج من اليسار إلى اليمين (90deg كما في CSS). */
async function recolorRaster(buf, paint, size, an) {
  let pipe = sharp(buf, { limitInputPixels: PIXEL_LIMIT }).rotate();
  if (size) pipe = pipe.resize(size, size, { fit: 'inside', withoutEnlargement: true });
  const { data, info } = await pipe.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const out = Buffer.alloc(W * H * 4);
  const duo = paint.duo ? await duoMaskRaw(paint, W, H) : null;
  const body = duo ? rgbOf(LOGO_DUO_BODY) : null;
  const mark = duo ? rgbOf(LOGO_DUO_MARK) : null;
  const solid = !duo && paint.color ? rgbOf(paint.color) : null;
  const row = duo || solid ? null : Array.from({ length: W }, (_, x) => gradientAt(paint.gradient, W > 1 ? (x / (W - 1)) * 100 : 0));
  const bg = an.bg || [255, 255, 255], dmax = an.dmax || 255;
  for (let p = 0, x = 0; p < W * H; p += 1, x = (x + 1) % W) {
    const r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2], a = data[p * 4 + 3];
    let m;
    if (an.mode === 'alpha') m = a;
    else {
      const d = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      m = Math.round(Math.max(0, Math.min(1, (d - dmax * 0.1) / (dmax * 0.8))) * a);
    }
    const c = duo ? (duo[p] >= 192 ? mark : body) : (solid || row[x]);
    out[p * 4] = c[0]; out[p * 4 + 1] = c[1]; out[p * 4 + 2] = c[2]; out[p * 4 + 3] = m;
  }
  return { raw: out, width: W, height: H };
}

export async function loadDuoMask(logoId) {
  const file = LOGO_DUO_MASKS[logoId];
  if (!file) return null;
  return readFile(path.join(LOGO_LIB, file));
}

const jpegBackground = (paint) => {
  const c = paint.duo ? rgbOf(LOGO_DUO_BODY) : (paint.color ? rgbOf(paint.color) : gradientAt(paint.gradient, 50));
  return lumOf(c) > 200 ? '#383838' : '#FFFFFF';
};

/**
 * يولّد نسخة من الشعار: format 'svg' | 'png' | 'jpg'، وpaint لون من قائمة الشعار أو تدرّجه، أو null للأصل.
 * JPG بلا شفافية دائمًا: على خلفية بيضاء، أو داكنة إن كان اللون فاتحًا (مثل الأبيض).
 */
export async function renderLogo(master, { format, paint, size }) {
  const isSvg = master.mime === 'image/svg+xml';
  if (format === 'svg') {
    if (isSvg) return { body: Buffer.from(paint ? recolorSvg(master.content, paint) : sanitizeSvg(master.content).svg), mime: 'image/svg+xml' };
    const png = await renderLogo(master, { format: 'png', paint, size });
    const m = await sharp(png.body).metadata();
    const svg = `<svg xmlns="${SVG_NS}" viewBox="0 0 ${m.width} ${m.height}" width="${m.width}" height="${m.height}"><image width="${m.width}" height="${m.height}" href="data:image/png;base64,${png.body.toString('base64')}"/></svg>`;
    return { body: Buffer.from(svg), mime: 'image/svg+xml' };
  }
  let img;
  if (isSvg) {
    const text = paint ? recolorSvg(master.content, paint) : sanitizeSvg(master.content).svg;
    const target = size || 2048;
    const { viewBox } = parseSvg(text);
    const density = Math.max(1, Math.min(100000, (72 * target) / Math.max(viewBox[2], viewBox[3])));
    img = sharp(Buffer.from(text), { density, limitInputPixels: PIXEL_LIMIT }).resize(target, target, { fit: 'inside' });
  } else if (paint) {
    const an = master.analysis && master.analysis.mode && master.analysis.mode !== 'vector' && master.analysis.dmax ? master.analysis : await analyzeRaster(master.content);
    const r = await recolorRaster(master.content, paint, size || 0, an);
    img = sharp(r.raw, { raw: { width: r.width, height: r.height, channels: 4 } });
  } else {
    img = sharp(master.content, { limitInputPixels: PIXEL_LIMIT }).rotate();
    if (size) img = img.resize(size, size, { fit: 'inside', withoutEnlargement: true });
  }
  if (format === 'jpg') {
    const bg = paint ? jpegBackground(paint) : '#FFFFFF';
    return { body: await img.flatten({ background: bg }).jpeg({ quality: 92, mozjpeg: true }).toBuffer(), mime: 'image/jpeg' };
  }
  return { body: await img.png().toBuffer(), mime: 'image/png' };
}

/* ───────── الرفع ───────── */

/** يفحص الملف المرفوع ويعيد { mime, content, width, height, analysis } أو { error }. SVG يُحفظ بعد التعقيم. */
export async function prepareUpload(buf, declared) {
  if (!buf || !buf.length) return { error: 'empty', status: 400 };
  if (buf.length > MAX_LOGO) return { error: 'too_large', status: 413 };
  const d = String(declared || '').split(';')[0].trim().toLowerCase();
  if (!DECLARED_OK.has(d)) return { error: 'bad_type', status: 400 };
  const mime = sniffLogo(buf);
  if (!mime) return { error: 'bad_type', status: 400 };
  if (mime === 'image/svg+xml') {
    let s;
    try { s = sanitizeSvg(buf); } catch (e) { return e && e.code === 'too_large' ? { error: 'too_large', status: 413 } : { error: 'bad_svg', status: 400 }; }
    const content = Buffer.from(s.svg);
    if (content.length > MAX_LOGO) return { error: 'too_large', status: 413 };
    try { await sharp(content, { limitInputPixels: PIXEL_LIMIT }).resize(64, 64, { fit: 'inside' }).png().toBuffer(); } catch { return { error: 'bad_svg', status: 400 }; }
    const analysis = { mode: 'vector', multicolor: s.paints.length > 1, warnings: s.paints.length > 1 ? ['multicolor'] : [] };
    return { mime, content, width: Math.round(s.width), height: Math.round(s.height), analysis };
  }
  let a;
  try { a = await analyzeRaster(buf); } catch { return { error: 'bad_type', status: 400 }; }
  const warnings = [];
  if (mime === 'image/jpeg') warnings.push('jpg');
  if (a.multicolor) warnings.push('multicolor');
  return { mime, content: buf, width: a.width, height: a.height, analysis: { mode: a.mode, bg: a.bg, dmax: a.dmax, multicolor: a.multicolor, warnings } };
}

/* ───────── الظهور والمسارات ───────── */

export function logoVisible(row, staff) {
  if (!row || row.archivedAt || !staff) return false;
  if (hasMediaGrant(staff)) return true;
  const v = row.visibility;
  if (v === '*') return true;
  if (!Array.isArray(v)) return false;
  if (staffSeesAll(staff)) return true;
  const scopes = contentScopes(staff.departments);
  if (scopes === '*') return true;
  return v.some((id) => scopes.has(id));
}

const publicRow = (r) => ({
  id: r.id, title: r.title, visibility: r.visibility, colors: r.colors, gradient: r.gradient,
  mime: r.mime || null, width: r.width || null, height: r.height || null,
  warnings: (r.analysis && Array.isArray(r.analysis.warnings)) ? r.analysis.warnings : [],
  byteSize: r.byteSize || null, versionId: r.versionId, updatedAt: r.updatedAt || null
});

function parseJsonParam(raw) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') return raw;
  if (raw === '*') return '*';
  try { return JSON.parse(raw); } catch { return null; }
}

function parseVisibility(raw, fallback) {
  const v = parseJsonParam(raw);
  if (v === undefined) return fallback;
  if (v === null) return null;
  return cleanTemplateVisibility(v);
}

async function readUpload(deps, json) {
  let buf;
  try { buf = await deps.readRaw(MAX_LOGO); } catch { json(413, { error: 'too_large' }); return null; }
  const r = await prepareUpload(buf, deps.contentType);
  if (r.error) { json(r.status, { error: r.error }); return null; }
  return r;
}

const fileName = (title, ext) => `${encodeURIComponent(title)}.${ext}`;

export async function handleLogos(p, method, deps) {
  const { store, staff, json, send } = deps;
  if (p !== '/api/logos' && !p.startsWith('/api/logos/')) return false;
  if (!store || typeof store.listLogoRows !== 'function') { json(503, { error: 'unavailable' }); return true; }
  if (!staff) { json(401, { error: 'unauthenticated' }); return true; }
  const canEdit = hasMediaGrant(staff);
  const actor = staff.id ? { id: staff.id, email: staff.email } : null;
  const q = deps.query || new URLSearchParams();

  if (method === 'GET' && p === '/api/logos') {
    const rows = await store.listLogoRows();
    json(200, {
      logos: rows.filter((r) => logoVisible(r, staff)).map(publicRow), canEdit, maxBytes: MAX_LOGO,
      defaults: { colors: ZAD_LOGO_COLORS, gradient: ZAD_LOGO_GRADIENT, maxColors: MAX_COLORS, minStops: MIN_STOPS, maxStops: MAX_STOPS, visibility: LOGO_DEFAULT_VISIBILITY }
    });
    return true;
  }

  const m = /^\/api\/logos\/(lg-[0-9a-f]{16})(\/file|\/render|\/archive)?$/.exec(p);
  if (p !== '/api/logos' && !m) { json(404, { error: 'not_found' }); return true; }

  if (m && method === 'GET') {
    const row = await store.getLogoRow(m[1]);
    if (!row || !logoVisible(row, staff)) { json(404, { error: 'not_found' }); return true; }
    if (!m[2]) { json(200, publicRow(row)); return true; }
    if (m[2] === '/archive') { json(405, { error: 'method_not_allowed' }); return true; }
    const master = await store.getLogoFile(row.versionId);
    if (!master) { json(404, { error: 'not_found' }); return true; }
    const disp = q.get('download') ? 'attachment' : 'inline';
    const base = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" };
    if (m[2] === '/file') {
      const ext = EXT[master.mime];
      send(200, master.content, master.mime, { ...base, 'Content-Disposition': `${disp}; filename="logo.${ext}"; filename*=UTF-8''${fileName(row.title, ext)}`, 'Content-Length': master.content.length });
      return true;
    }
    /* /render?format=svg|png|jpg&color=RRGGBB|gradient=1&size=64..4096: من ألوان هذا الشعار فقط */
    const format = String(q.get('format') || 'png').toLowerCase();
    if (!['svg', 'png', 'jpg'].includes(format)) { json(400, { error: 'bad_format' }); return true; }
    let paint = null, tag = 'original';
    if (q.get('duo')) {
      const mask = await loadDuoMask(row.id);
      if (!mask) { json(400, { error: 'bad_color' }); return true; }
      paint = { duo: true, mask }; tag = 'duo';
    } else if (q.get('gradient')) { paint = { gradient: row.gradient }; tag = 'gradient'; }
    else if (q.get('color')) {
      const c = cleanHex('#' + String(q.get('color')).replace(/^#/, ''));
      if (!c || !row.colors.includes(c)) { json(400, { error: 'bad_color' }); return true; }
      paint = { color: c }; tag = c.slice(1);
    }
    const sz = q.get('size') ? Number(q.get('size')) : 0;
    if (sz && !(Number.isInteger(sz) && sz >= 64 && sz <= 4096)) { json(400, { error: 'bad_size' }); return true; }
    let out;
    try { out = await renderLogo(master, { format, paint, size: sz }); }
    catch { json(422, { error: 'render_failed' }); return true; }
    send(200, out.body, out.mime, { ...base, 'Content-Disposition': `${disp}; filename="logo-${tag}.${format}"; filename*=UTF-8''${fileName(row.title + '-' + tag, format)}`, 'Content-Length': out.body.length });
    return true;
  }

  if (method !== 'POST') { json(405, { error: 'method_not_allowed' }); return true; }
  if (!canEdit) { json(403, { error: 'forbidden' }); return true; }
  if (!deps.sameOrigin) { json(403, { error: 'forbidden' }); return true; }

  if (p === '/api/logos') {
    const title = cleanTitle(q.get('title') || deps.header('x-zad-title'));
    const visibility = parseVisibility(q.get('visibility') || deps.header('x-zad-visibility'), LOGO_DEFAULT_VISIBILITY);
    if (!title) { json(400, { error: 'bad_title' }); return true; }
    if (!visibility) { json(400, { error: 'bad_visibility' }); return true; }
    const up = await readUpload(deps, json);
    if (!up) return true;
    const id = 'lg-' + randomBytes(8).toString('hex');
    const r = await store.createLogo({ id, title, visibility, colors: [...ZAD_LOGO_COLORS], gradient: ZAD_LOGO_GRADIENT.map((s) => ({ ...s })), mime: up.mime, byteSize: up.content.length, width: up.width, height: up.height, analysis: up.analysis, content: up.content, actor });
    json(r.ok ? 200 : 409, { ...r, warnings: up.analysis.warnings });
    return true;
  }

  const row = await store.getLogoRow(m[1]);
  if (!row || row.archivedAt) { json(404, { error: 'not_found' }); return true; }

  if (m[2] === '/file') {
    const up = await readUpload(deps, json);
    if (!up) return true;
    const r = await store.addLogoVersion({ logoId: row.id, mime: up.mime, byteSize: up.content.length, width: up.width, height: up.height, analysis: up.analysis, content: up.content, actor });
    json(r.ok ? 200 : r.error === 'not_found' ? 404 : 409, { ...r, warnings: up.analysis.warnings });
    return true;
  }
  if (m[2] === '/archive') {
    const r = await store.archiveLogo(row.id, actor);
    json(r.ok ? 200 : 404, r);
    return true;
  }
  if (m[2] === '/render') { json(405, { error: 'method_not_allowed' }); return true; }
  let body;
  try { body = await deps.readJson(); } catch { json(400, { error: 'bad_body' }); return true; }
  if (!body || typeof body !== 'object') { json(400, { error: 'bad_body' }); return true; }
  const title = body.title === undefined ? row.title : cleanTitle(body.title);
  const visibility = body.visibility === undefined ? row.visibility : parseVisibility(body.visibility, null);
  const reset = body.resetColors === true;
  const colors = reset ? [...ZAD_LOGO_COLORS] : body.colors === undefined ? row.colors : cleanColors(body.colors);
  const gradient = reset ? ZAD_LOGO_GRADIENT.map((s) => ({ ...s })) : body.gradient === undefined ? row.gradient : cleanGradient(body.gradient);
  if (!title) { json(400, { error: 'bad_title' }); return true; }
  if (!visibility) { json(400, { error: 'bad_visibility' }); return true; }
  if (!colors) { json(400, { error: 'bad_colors' }); return true; }
  if (!gradient) { json(400, { error: 'bad_gradient' }); return true; }
  const r = await store.updateLogo({ id: row.id, title, visibility, colors, gradient, actor });
  json(r.ok ? 200 : 404, r.ok ? { ...r, colors, gradient } : r);
  return true;
}
