/**
 * أقنعة الخيار التشكيلي «عنابي ورصاصي» لسبعة شعارات خطية.
 * التصنيف بعد تحليل المكوّنات المتصلة لقناة الشفافية ومراجعة كل مكوّن:
 * جسم الحرف والرقم = 128، والنقطة والحركة والتشكيل والهمزة الزخرفية = 255.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets', 'logos', 'library');
const outDir = path.join(dir, 'masks');

/** أرقام المكوّنات بترتيب القراءة: أعلى ثم من اليمين، كما في مراجعة القناع. */
const LOGOS = [
  { file: 'suqya-alzad.png', mask: 'suqya-alzad-duo.png', marks: [1, 2, 3, 4, 5, 6, 7, 8, 14, 15, 16, 17] },
  { file: 'iftar-sanawi.png', mask: 'iftar-sanawi-duo.png', marks: [1, 2, 6, 9, 10, 11, 19] },
  { file: 'zakat-alfitr.png', mask: 'zakat-alfitr-duo.png', marks: [1, 2, 3, 7, 8, 10, 11] },
  { file: 'it3am-altaam.png', mask: 'it3am-altaam-duo.png', marks: [1, 2, 3, 5, 6, 7, 8, 9] },
  { file: 'bayt-alarus.png', mask: 'bayt-alarus-duo.png', marks: [1, 3, 5, 6, 7] },
  { file: 'kafala-shahriya.png', mask: 'kafala-shahriya-duo.png', marks: [1, 3, 7, 8, 11] },
  { file: 'farhat-yateem.png', mask: 'farhat-yateem-duo.png', marks: [1, 2, 3, 4, 5, 8, 9, 10] }
];

function label(data, W, H, thr) {
  const n = W * H;
  const lab = new Int32Array(n);
  const qx = new Int32Array(n), qy = new Int32Array(n);
  const comps = [];
  let id = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (lab[p] || data[p * 4 + 3] < thr) continue;
    id += 1;
    let head = 0, tail = 0;
    qx[tail] = x; qy[tail] = y; tail += 1;
    lab[p] = id;
    let sx = 0, sy = 0, area = 0;
    while (head < tail) {
      const cx = qx[head], cy = qy[head]; head += 1;
      area += 1; sx += cx; sy += cy;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const np = ny * W + nx;
        if (lab[np] || data[np * 4 + 3] < thr) continue;
        lab[np] = id;
        qx[tail] = nx; qy[tail] = ny; tail += 1;
      }
    }
    comps.push({ id, cx: sx / area, cy: sy / area });
  }
  const ordered = comps.slice().sort((a, b) => (a.cy - b.cy) || (b.cx - a.cx));
  const rank = new Map(ordered.map((c, i) => [c.id, i + 1]));
  return { lab, rank, count: comps.length };
}

async function build(item) {
  const { data, info } = await sharp(path.join(dir, item.file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const { lab, rank, count } = label(data, W, H, 24);
  const marks = new Set(item.marks);
  if ([...marks].some((n) => n < 1 || n > count)) throw new Error(item.file + ' mark id out of range');
  const klass = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) {
    if (!lab[p]) continue;
    klass[p] = marks.has(rank.get(lab[p])) ? 255 : 128;
  }
  /* حواف التنعيم التي لم تدخل المكوّن تأخذ صنف أقرب بكسل مصنّف حتى لا يبقى هالة */
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (klass[p] || data[p * 4 + 3] === 0) continue;
    let best = 0, bestD = 99;
    for (let r = 1; r <= 4 && !best; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const k = klass[ny * W + nx];
        if (!k) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = k; }
      }
    }
    klass[p] = best || 128;
  }
  const png = await sharp(Buffer.from(klass), { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
  await writeFile(path.join(outDir, item.mask), png);
  return { file: item.file, components: count, marks: item.marks.length };
}

await mkdir(outDir, { recursive: true });
for (const item of LOGOS) console.log(await build(item));
