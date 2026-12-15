/* أدوات الصور والملفات — مشتركة بين أوامر الميديا.
   كل الدوال بتشتغل على buffer محلي، مفيش أي رفع لأي خدمة خارجية هنا. */
import sharp from 'sharp';

export const isImageMime = (mime) => /^image\//i.test(String(mime || ''));

/* يرجّع buffer للصورة المردود عليها، أو null لو مفيش صورة */
export const quotedImage = async (m) => {
  const q = m.quoted || m;
  const mime = q.mimetype || q.msg?.mimetype || '';
  if (!isImageMime(mime)) return null;
  const buf = await q.download();
  if (!buf || !buf.length) return null;
  return buf;
};

const norm = (input, size = 1600) =>
  sharp(input, { failOn: 'none' })
    .rotate()
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .png();

/* ===== فلاتر ===== */
export const FILTERS = [
  ['ابيض_واسود', 'أبيض وأسود'],
  ['ساطع', 'إضاءة أقوى'],
  ['غامق', 'إضاءة أهدى'],
  ['ضباب', 'ضباب ناعم'],
  ['حاد', 'تفاصيل أوضح'],
  ['عتيق', 'لون قديم'],
  ['نيجاتيف', 'الألوان معكوسة'],
  ['دافئ', 'لون دافي'],
  ['بارد', 'لون بارد'],
  ['بكسل', 'مربعات كبيرة'],
  ['ناعم', 'تنعيم للبشرة'],
];

export const filterNames = () => FILTERS.map(([k]) => k);

const FILTER_ALIASES = new Map();
for (const [key, label] of FILTERS) {
  FILTER_ALIASES.set(key, key);
  FILTER_ALIASES.set(label.replace(/\s+/g, '_'), key);
}
FILTER_ALIASES.set('ابيض_واسود', 'ابيض_واسود');
FILTER_ALIASES.set('ابيض', 'ابيض_واسود');
FILTER_ALIASES.set('أسود', 'ابيض_واسود');
FILTER_ALIASES.set('اسود', 'ابيض_واسود');

export const resolveFilter = (name) => {
  const k = String(name || '').trim().replace(/\s+/g, '_');
  return FILTER_ALIASES.get(k) || null;
};

export const applyFilter = async (input, name) => {
  const key = resolveFilter(name);
  if (!key) return null;
  let img = norm(input);
  switch (key) {
    case 'ابيض_واسود':
      img = img.grayscale();
      break;
    case 'ساطع':
      img = img.modulate({ brightness: 1.3 });
      break;
    case 'غامق':
      img = img.modulate({ brightness: 0.72 });
      break;
    case 'ضباب':
      img = img.blur(8);
      break;
    case 'حاد':
      img = img.sharpen({ sigma: 1.6 });
      break;
    case 'عتيق':
      img = img.modulate({ saturation: 0.55, brightness: 1.05 }).tint('#e8c79a');
      break;
    case 'نيجاتيف':
      img = img.negate({ alpha: false });
      break;
    case 'دافئ':
      img = img.tint('#ff9a3c');
      break;
    case 'بارد':
      img = img.tint('#5aa9ff');
      break;
    case 'بكسل': {
      const meta = await sharp(input, { failOn: 'none' }).metadata();
      const w = Math.max(8, Math.round((meta.width || 800) / 18));
      const h = Math.max(8, Math.round((meta.height || 800) / 18));
      img = sharp(await norm(input).resize(w, h, { fit: 'fill' }).png().toBuffer())
        .resize(meta.width || 800, meta.height || 800, { kernel: 'nearest' });
      break;
    }
    case 'ناعم':
      img = img.median(3);
      break;
    default:
      return null;
  }
  return img.png().toBuffer();
};

/* ===== قص دايري ===== */
export const circleCrop = async (input) => {
  const size = 900;
  const base = await sharp(input, { failOn: 'none' })
    .rotate()
    .resize(size, size, { fit: 'cover', position: 'attention' })
    .png()
    .toBuffer();

  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );
  return sharp(base)
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
};

/* ===== دمج إيموجي ===== */
const TWEMOJI = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/72x72';

export const emojiCodepoints = (emoji) => {
  const clean = String(emoji || '')
    .replace(/[\uFE0E\uFE0F\u200D]/g, '')
    .trim();
  const points = [...clean].map((ch) => ch.codePointAt(0)).filter((cp) => cp && cp !== 0x20);
  return points.map((cp) => cp.toString(16)).join('-');
};

export const isSingleEmoji = (s) => {
  const t = String(s || '').trim();
  if (!t) return false;
  const cps = [...t];
  if (cps.length > 4) return false;
  return cps.every((ch) => {
    const cp = ch.codePointAt(0);
    return cp >= 0x2190 && cp !== 0x20;
  });
};

const fetchEmojiPng = async (emoji) => {
  const cp = emojiCodepoints(emoji);
  if (!cp) return null;
  const res = await fetch(`${TWEMOJI}/${cp}.png`);
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
};

export const mashEmojis = async (a, b) => {
  const [pa, pb] = await Promise.all([fetchEmojiPng(a), fetchEmojiPng(b)]);
  if (!pa || !pb) return null;
  const size = 512;
  const half = size / 2;
  /* كل إيموجي بحجم الصورة كامل، وبعدين نص من ده ونص من ده — يطلع شكل واحد مش اتنين جنب بعض */
  const fit = (buf) =>
    sharp(buf)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
  const [fa, fb] = await Promise.all([fit(pa), fit(pb)]);
  const leftHalf = await sharp(fa).extract({ left: 0, top: 0, width: half, height: size }).png().toBuffer();
  const rightHalf = await sharp(fb).extract({ left: half, top: 0, width: half, height: size }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: leftHalf, left: 0, top: 0 },
      { input: rightHalf, left: half, top: 0 },
    ])
    .png()
    .toBuffer();
};

/* ===== صورة → PDF ===== */
export const imageToPdf = async (input) => {
  const img = sharp(input, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  const width = meta.width || 1000;
  const height = meta.height || 1000;

  const jpeg = await sharp(input, { failOn: 'none' })
    .rotate()
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88 })
    .toBuffer();
  const jmeta = await sharp(jpeg).metadata();

  /* صفحة بحجم الصورة بنسبة معقولة (أقصى ضلع 842 نقطة = A4) */
  const maxSide = 842;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const pageW = +(width * scale).toFixed(2);
  const pageH = +(height * scale).toFixed(2);

  const chunks = [];
  let offset = 0;
  const push = (b) => {
    const buf = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1');
    chunks.push(buf);
    offset += buf.length;
    return buf.length;
  };
  const offsets = [];
  const obj = (n, body) => {
    offsets[n] = offset;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(
    3,
    `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pageW} ${pageH}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>`
  );

  offsets[4] = offset;
  push(`4 0 obj\n<</Type/XObject/Subtype/Image/Width ${jmeta.width}/Height ${jmeta.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`);
  push(jpeg);
  push('\nendstream\nendobj\n');

  const content = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  obj(5, `<</Length ${content.length}>>\nstream\n${content}endstream`);

  const xrefStart = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(xref);
  push(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return Buffer.concat(chunks);
};
