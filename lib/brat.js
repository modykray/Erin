/* ستيكرات نصية محلية على السيرفر (بدون أي API خارجي): brat بكل ألوانه، نص ملصق، اقتباس.
   الرسم بـ sharp + SVG. الخطوط: قايمة عربية أولًا، ولو الحاوية مفيهاش خطوط عربية
   بنقع على خطوط النظام العامة. الحجم النهائي 512×512 webp (مقاس واتساب).
*/
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

/* الحاوية مفيهاش خطوط عربية (اتأكدنا: النص طلع مربعات). فالخط بيتشحن مع الريبو،
   وبنقول لـfontconfig يقرا مجلده قبل أي مجلد تاني. لازم قبل أول رسم بـsharp. */
const FONT_DIR = path.join(process.cwd(), 'assets', 'fonts');
const FONT_FILE = path.join(FONT_DIR, 'NotoSansArabic-Bold.ttf');
try {
  if (!process.env.FONTCONFIG_FILE && fs.existsSync(path.join(FONT_DIR, 'fonts.conf'))) {
    process.env.FONTCONFIG_FILE = path.join(FONT_DIR, 'fonts.conf');
  }
  const sysDir = '/usr/share/fonts/truetype/erin';
  if (fs.existsSync(FONT_FILE) && !fs.existsSync(path.join(sysDir, 'NotoSansArabic-Bold.ttf'))) {
    fs.mkdirSync(sysDir, { recursive: true });
    fs.copyFileSync(FONT_FILE, path.join(sysDir, 'NotoSansArabic-Bold.ttf'));
  }
} catch (e) { console.error('[ERIN-ERR] font setup', String(e?.message || e).slice(0, 80)); }

export const SIZE = 512;
const FONTS = "'Noto Sans Arabic','Noto Kufi Arabic','Cairo','Noto Sans','DejaVu Sans','Liberation Sans',sans-serif";

const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/* تقسيم النص سطور: بالكلمات، وبحد أقصى حروف للسطر */
const wrapLines = (text, maxChars) => {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 8);
};

/* ستيكر نصي عام: خلفية + لون + ميل بسيط */
export const renderTextSticker = async (text, {
  bg = '#ffffff', fg = '#000000', size = SIZE, fontScale = 1, tilt = 0, radius = 0, pad = 0.08, uppercase = false,
} = {}) => {
  const t = String(text || '').trim();
  if (!t) throw new Error('empty text');
  const body = uppercase ? t.toUpperCase() : t;
  const maxChars = 14;
  const lines = wrapLines(body, maxChars);
  const inner = size * (1 - pad * 2);
  const perLine = Math.floor(inner / Math.max(1, lines.length) * 0.92);
  const font = Math.max(18, Math.min(perLine, Math.floor(inner / Math.max(6, Math.max(...lines.map((l) => l.length))) * 1.85))) * fontScale;
  const lineH = font * 1.12;
  const totalH = lineH * lines.length;
  const startY = size / 2 - totalH / 2 + font;
  const spans = lines.map((l, i) => `<text x="${size / 2}" y="${startY + i * lineH}" font-family="${FONTS}" font-size="${font}" font-weight="bold" fill="${fg}" text-anchor="middle">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>
    <g transform="rotate(${tilt} ${size / 2} ${size / 2})">${spans}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};

/* اقتباس شات: نص اللي اترد عليه + اسم صاحبه على خلفية بلون */
export const renderQuoteSticker = async (text, name, { bg = '#111827', fg = '#ffffff' } = {}) =>
  renderTextSticker(`${name ? name + ':\n' : ''}${text}`, { bg, fg, fontScale: 0.9 });

/* ميم: صورة + نص فوق وتحت */
export const renderMeme = async (imageBuf, top = '', bottom = '') => {
  const base = await sharp(imageBuf).resize(SIZE, SIZE, { fit: 'cover' }).toBuffer();
  const band = (txt, y) => {
    if (!txt) return '';
    const lines = wrapLines(txt, 22);
    const fs = Math.max(20, Math.floor(SIZE / 14));
    return lines.map((l, i) => `<text x="${SIZE / 2}" y="${y + i * fs * 1.1}" font-family="${FONTS}" font-size="${fs}" font-weight="bold" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" text-anchor="middle">${esc(l)}</text>`).join('');
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
    ${band(top, 44)}
    ${band(bottom, SIZE - 20)}
  </svg>`;
  return sharp(base).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toBuffer();
};

/* PNG → ستيكر webp 512 */
export const toSticker = async (pngBuf) => sharp(pngBuf)
  .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .webp({ quality: 88 })
  .toBuffer();

/* عيلة brat: نفس الرسم بألوان وستايلات مختلفة */
export const BRAT_STYLES = {
  bratwhite: { bg: '#ffffff', fg: '#000000' },
  bratgreen: { bg: '#8ace00', fg: '#000000' },
  brathd: { bg: '#ffffff', fg: '#000000', size: 1024 },
  bratbahlil: { bg: '#8ace00', fg: '#000000', tilt: -4, fontScale: 1.05 },
  bratcewek: { bg: '#ff7ab8', fg: '#ffffff' },
  bratpatrick: { bg: '#f7b7d2', fg: '#7a4b00' },
  bratsquidward: { bg: '#2f8f9d', fg: '#ffffff' },
  anime_brat: { bg: '#f3e8ff', fg: '#6b21a8' },
};
