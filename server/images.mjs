/**
 * فحص الصورة وإعادة ترميزها.
 * قراءة المقاس O(h) حيث h رأس الملف حتى إطار SOF، والمساحة O(1).
 * إعادة الترميز O(p) زمنًا ومساحة حيث p عدد البكسلات، والناتج ≤ 5MB.
 * حد الضلع 4096: ملف الخطة غير موجود في المستودع، فالأكبر يُرفض ولا يُصغَّر بصمت.
 */
export const MAX_IMAGE = 5 * 1024 * 1024;
export const MAX_EDGE = 4096;

export function sniffImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.length > MAX_IMAGE) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function pngSize(buf) {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function jpegSize(buf) {
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) return null;
    while (buf[i] === 0xff) i += 1;
    const marker = buf[i];
    i += 1;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (i + 1 >= buf.length) return null;
    const len = buf.readUInt16BE(i);
    if (len < 2 || i + len > buf.length) return null;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (len < 7) return null;
      return { height: buf.readUInt16BE(i + 3), width: buf.readUInt16BE(i + 5) };
    }
    i += len;
  }
  return null;
}

function webpSize(buf) {
  const tag = buf.toString('ascii', 12, 16);
  if (tag === 'VP8X' && buf.length >= 30) return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (tag === 'VP8 ' && buf.length >= 30) return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (tag === 'VP8L' && buf.length >= 25) {
    const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
    return { width: 1 + (((b1 & 0x3f) << 8) | b0), height: 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) };
  }
  return null;
}

/** مقاس الصورة من الرأس. O(h) زمنًا و O(1) مساحة. */
export function imageSize(buf) {
  const mime = sniffImage(buf);
  if (!mime) return null;
  if (mime === 'image/png') return pngSize(buf);
  if (mime === 'image/jpeg') return jpegSize(buf);
  return webpSize(buf);
}

function withinEdge(dim) {
  return !!(dim && dim.width >= 1 && dim.height >= 1 && dim.width <= MAX_EDGE && dim.height <= MAX_EDGE);
}

/**
 * يرفض الضلع الأكبر من الحد، ثم يعيد الترميز بنفس النوع ليزيل البيانات الوصفية.
 * الزمن والمساحة O(p).
 */
export async function prepareImage(buf) {
  const mime = sniffImage(buf);
  if (!mime) return { error: 'bad_type' };
  let dim = imageSize(buf);
  let sharp;
  try { sharp = (await import('sharp')).default; } catch { return { error: 'bad_type' }; }
  if (!dim) {
    try {
      const meta = await sharp(buf).metadata();
      dim = { width: meta.width, height: meta.height };
    } catch { return { error: 'bad_type' }; }
  }
  if (!withinEdge(dim)) return { error: 'too_big' };
  let pipeline = sharp(buf, { failOn: 'error' }).rotate();
  if (mime === 'image/jpeg') pipeline = pipeline.jpeg({ quality: 85 });
  else if (mime === 'image/webp') pipeline = pipeline.webp({ quality: 80 });
  else pipeline = pipeline.png({ compressionLevel: 9 });
  let content;
  try { content = await pipeline.toBuffer(); } catch { return { error: 'bad_type' }; }
  if (!sniffImage(content) || content.length > MAX_IMAGE) return { error: 'too_large' };
  const out = await sharp(content).metadata();
  if (!withinEdge(out)) return { error: 'too_big' };
  return { mime, content, width: out.width, height: out.height };
}
