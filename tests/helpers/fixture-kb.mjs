/** قاعدة معرفة كاملة اصطناعية (بيانات وهمية) بعلامات SENTINEL للتأكد من عدم تسرّبها للزائر. */
export const SENTINELS = ['SENTINEL_PLAN_9f3a', 'SENTINEL_LETTER_9f3a', 'SENTINEL_TWEET_9f3a', 'SENTINEL_DEPT_9f3a', 'SENTINEL_DEV_9f3a', 'SENTINEL_ENTRY_9f3a'];
export function fixtureFullKb() {
  return {
    version: 'test', updated: '2026-12-04', locale: 'ar-SA',
    associationInfo: { name: 'جمعية اختبار', headquarters: 'مقر اختبار' },
    systemInstructions: { tone: 'x' },
    entries: [
      { id: 'pub-1', title: 'مدخل عام', keywords: ['عام'], answer: 'جواب عام', scope: 'general' },
      { id: 'priv-1', title: 'مدخل خاص', keywords: ['خاص'], answer: 'SENTINEL_ENTRY_9f3a', scope: 'sec-hr' }
    ],
    departmentTemplates: { 'sec-hr': { templates: [{ id: 't1', title: 'قالب', answer: 'SENTINEL_DEPT_9f3a' }] } },
    operationalPlan: { enabled: true, title: 'خطة', summary: 'SENTINEL_PLAN_9f3a', projects: [] },
    letterTemplates: { items: ['SENTINEL_LETTER_9f3a'] },
    tweetTemplates: { items: ['SENTINEL_TWEET_9f3a'] },
    _developerNotes: 'SENTINEL_DEV_9f3a',
    reportSource: {}
  };
}
