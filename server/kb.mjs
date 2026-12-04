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

export function loadContent(root) {
  const kb = JSON.parse(readFileSync(root + '/knowledge-base.json', 'utf8'));
  const pub = publicKnowledge(kb);
  const html = readFileSync(root + '/index.html', 'utf8');
  const open = '<script type="application/json" id="zadChatKnowledge">';
  const a = html.indexOf(open);
  if (a < 0) throw new Error('index_missing_kb_block');
  const b = html.indexOf('</script>', a);
  const embedded = JSON.stringify(pub).replace(/<\//g, '<\\/');
  const servedHtml = html.slice(0, a + open.length) + embedded + html.slice(b);
  return {
    kbFull: compressAll(Buffer.from(JSON.stringify(kb))),
    kbPublic: compressAll(Buffer.from(JSON.stringify(pub))),
    index: compressAll(Buffer.from(servedHtml)),
    stats: { entries: kb.entries.length, publicEntries: pub.entries.length }
  };
}
