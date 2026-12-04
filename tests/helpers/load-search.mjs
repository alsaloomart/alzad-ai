/** تحميل assets/js/zad-search.js (سكربت متصفح UMD) داخل Node للاختبار. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export function loadZadSearch() {
  const src = readFileSync(new URL('../../assets/js/zad-search.js', import.meta.url), 'utf8');
  const module = { exports: {} };
  vm.runInNewContext(src, { module, self: undefined });
  return module.exports;
}
