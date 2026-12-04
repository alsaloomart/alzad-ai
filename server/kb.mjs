/**
 * قاعدة المعرفة: نسخة عامة للزوار ونسخة كاملة للموظفين.
 * الزائر يرى: بيانات الجمعية، تعليمات الأسلوب، ومدخلات النطاق العام فقط.
 * المحجوب عن الزائر: مدخلات الإدارات، قوالب الأقسام، الخطة التشغيلية، نماذج الخطابات والتغريدات، وملاحظات المطور.
 */
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants as zc } from 'node:zlib';

const isGeneral = (e) => {
  const sc = e && e.scope != null ? e.scope : 'general';
  return Array.isArray(sc) ? sc.every((s) => s === 'general') : sc === 'general';
};

export function publicKnowledge(kb) {
  return {
    version: kb.version,
    updated: kb.updated,
    locale: kb.locale,
    associationInfo: kb.associationInfo,
    systemInstructions: kb.systemInstructions,
    entries: (kb.entries || []).filter((e) => e && e.enabled !== false && isGeneral(e)),
    departmentTemplates: {},
    reportSource: kb.reportSource
  };
}

export function compressAll(buf) {
  return {
    raw: buf,
    gzip: gzipSync(buf, { level: 9 }),
    br: brotliCompressSync(buf, { params: { [zc.BROTLI_PARAM_QUALITY]: 9, [zc.BROTLI_PARAM_SIZE_HINT]: buf.length } })
  };
}

const KB_OPEN = '<script type="application/json" id="zadChatKnowledge">';

/** يضع نسخة المعرفة العامة داخل index.html (لا يدخل فيه أي بيان للموظفين). */
export function embedPublicKb(html, pub) {
  const a = html.indexOf(KB_OPEN);
  if (a < 0) throw new Error('index_missing_kb_block');
  const b = html.indexOf('</script>', a);
  const embedded = JSON.stringify(pub).replace(/<\//g, '<\\/');
  return html.slice(0, a + KB_OPEN.length) + embedded + html.slice(b);
}

/**
 * المحتوى الثابت: كل ما في المستودع عام فقط (يُرشَّح مرة أخرى هنا دفاعاً في العمق).
 * قاعدة الموظفين الكاملة تأتي من قاعدة البيانات عبر fullKbFrom(store) ولا تلمس هذه الملفات.
 */
export function loadContent(root) {
  const pub = publicKnowledge(JSON.parse(readFileSync(root + '/knowledge-base.json', 'utf8')));
  const servedHtml = embedPublicKb(readFileSync(root + '/index.html', 'utf8'), pub);
  return {
    kbPublic: compressAll(Buffer.from(JSON.stringify(pub))),
    index: compressAll(Buffer.from(servedHtml)),
    stats: { publicEntries: pub.entries.length }
  };
}

/** مزوّد القاعدة الكاملة للموظفين: من PostgreSQL مع ذاكرة مؤقتة قصيرة؛ null إن لم تُستورد بعد. */
export function fullKbFrom(store, ttlMs = 60_000, now = () => Date.now()) {
  let cached = null, at = 0;
  return async function get() {
    if (!store) return null;
    if (now() - at < ttlMs) return cached;
    try {
      const row = await store.getFullKb();
      cached = row ? compressAll(Buffer.from(JSON.stringify(row))) : null;
      at = now();
    } catch { /* نُبقي آخر نسخة معروفة */ }
    return cached;
  };
}
