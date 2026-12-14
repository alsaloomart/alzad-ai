import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILTINS, ARTWORK, artworkFits } from '../server/templates.mjs';
import { VIS_TOOLS } from '../server/admin.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const pngSize = (f) => { const b = readFileSync(new URL('../' + f, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const CASES = [
  { id: 'new-staff', pfx: 'ns', title: 'ترحيب موظف ( عرضي )', w: 1920, h: 1080, base: 'assets/new-staff-base.png' },
  { id: 'new-staff-v', pfx: 'nv', title: 'ترحيب موظف ( طولي )', w: 1080, h: 1920, base: 'assets/new-staff-v-base.png' }
];

test('قالبا ترحيب موظف: مسجلان في الخادم لقسم الموارد البشرية وبمقاس التصميم', () => {
  for (const c of CASES) {
    const b = BUILTINS.find((t) => t.id === c.id);
    assert.ok(b, c.id);
    assert.equal(b.title, c.title);
    assert.deepEqual(b.visibility, ['sec-hr']);
    assert.deepEqual(ARTWORK[c.id], { w: c.w, h: c.h });
    assert.equal(artworkFits(c.id, c.w, c.h), true);
    assert.equal(artworkFits(c.id, c.h, c.w), false);
    assert.ok(VIS_TOOLS.includes(c.id));
    assert.deepEqual(pngSize(c.base), [c.w, c.h], c.base);
  }
});

test('قالبا ترحيب موظف: نفس مميزات عودًا حميدًا (تفريغ، بروز، ألوان، نصوص) وبمسار وقائمة', () => {
  for (const c of CASES) {
    assert.ok(html.includes(`id="v-${c.id}"`), c.id);
    assert.ok(html.includes(`<canvas id="${c.pfx}Cv" width="${c.w}" height="${c.h}"`), c.id + ' مقاس اللوحة');
    for (const k of ['File', 'Remove', 'Bg', 'Pop', 'Fx', 'Zoom', 'X', 'Y', 'Greet', 'Name', 'Job', 'TReset', 'FrameHost', 'Png'])
      assert.ok(html.includes(`id="${c.pfx}${k}"`), c.pfx + k);
    assert.ok(html.includes(`<a href="#${c.id}" data-v="${c.id}" class="mtool">`), c.id + ' في قائمة الموارد البشرية');
    assert.ok(html.includes(`'${c.id}':$('#v-${c.id}')`), c.id + ' مسار');
    assert.ok(html.includes(`'${c.id}':'${c.base}'`), c.id + ' ZadArtwork');
  }
  assert.match(html, /const NEWSTAFF=ZadStaffWelcome\(\{id:'new-staff',pfx:'ns'/);
  assert.match(html, /const NEWSTAFFV=ZadStaffWelcome\(\{id:'new-staff-v',pfx:'nv'/);
  assert.match(html, /tools: \['cert','welcome-back','new-staff','new-staff-v','newborn','prof-cert'\]/);
});
