import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARTWORK, artworkFits, canManageArtwork } from '../server/templates.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('T-44: القوالب ذات الصورة تقرأ تصميمها من ZadArtwork وتعيد الرسم عند تغيّره', () => {
  for (const id of ['cert', 'condo', 'welcome-back', 'newborn']) {
    assert.match(html, new RegExp("ZadArtwork\\.stale\\('" + id + "'"), id + ' يقرأ التصميم البديل');
    assert.match(html, new RegExp("e\\.detail\\.ids\\.includes\\('" + id + "'\\)\\)draw\\(\\)"), id + ' يعيد الرسم');
    assert.ok(ARTWORK[id], id + ' معرّف في الخادم');
  }
  assert.doesNotMatch(html, /m\.src=BG\}\)/, 'لا تحميل ثابت لخلفية الشهادة/العقد');
});

test('T-44: مقاس التصميم بالنسبة نفسها فقط، والتبديل لمدير المنصة', () => {
  assert.equal(artworkFits('cert', 3508, 2480), true);
  assert.equal(artworkFits('cert', 1754, 1240), true);
  assert.equal(artworkFits('cert', 2480, 3508), false);
  assert.equal(artworkFits('wa-dp', 1080, 1080), false);
  assert.equal(canManageArtwork({ role: 'admin', isActive: true }), true);
  assert.equal(canManageArtwork({ role: 'media', isActive: true }), false);
  assert.equal(canManageArtwork({ role: 'admin', isActive: false }), false);
  assert.equal(canManageArtwork(null), false);
});
