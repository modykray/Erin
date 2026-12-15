/* تحويلات محلية بالكامل على الصور: رصاص (رسم بخطوط) وكرتون (ألوان مسطّحة + خطوط).
   مفيش أي نداء شبكة ولا رفع لأي خدمة خارجية — sharp بس، زي باقي أدوات الميديا.
   الحدود: دي فلاتر مش إعادة رسم بالذكاء الاصطناعي؛ مفيش رسم وشوش من جديد،
   والخطوط بتعتمد على تباين الصورة الأصلية. */
import sharp from 'sharp';

const MAX = 1000;
const LAP = { width: 3, height: 3, kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1] };

const norm = (input) =>
  sharp(input, { failOn: 'none' }).rotate()
    .resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true });

/* خريطة خطوط أسود على أبيض. الـlaplacian بيطلع حوالين ١٢٨، فبننزّله لصفر قبل العتبة
   عشان المناطق الهادية تبقى أبيض والحدود بس تبقى سودا. */
const lineMap = async (gray, { blur = 0.8, thr = 40 } = {}) =>
  sharp(gray).blur(blur).convolve(LAP).linear(1, -100).threshold(thr).negate().png().toBuffer();

/* رصاص: خطوط من التدرّج (colour-dodge) + خطوط حواف محسومة فوقها */
export const pencil = async (input, { thr = 40, blur = 6, med = 3, contrast = 1.35, offset = -55 } = {}) => {
  const gray = await norm(input).median(med).grayscale().normalise({ lower: 2, upper: 98 }).toBuffer();
  const inv = await sharp(gray).negate().blur(blur).toBuffer();
  const dodge = await sharp(gray).composite([{ input: inv, blend: 'colour-dodge' }]).png().toBuffer();
  const lines = await lineMap(gray, { thr });
  return sharp(dodge).composite([{ input: lines, blend: 'multiply' }])
    .linear(contrast, offset).png().toBuffer();
};

/* كرتون: تنعيم + ألوان مسطّحة (تقليل عدد الألوان) + خطوط */
export const cartoon = async (input, { med = 7, colours = 14, sat = 1.55, thr = 35 } = {}) => {
  const flat = await norm(input).median(med).blur(0.8).toBuffer();
  const color = await sharp(flat).modulate({ saturation: sat }).linear(1.08, -4)
    .png({ palette: true, colours, dither: 0 }).toBuffer();
  const lines = await lineMap(flat, { blur: 1.2, thr });
  return sharp(color).composite([{ input: lines, blend: 'multiply' }]).png().toBuffer();
};
