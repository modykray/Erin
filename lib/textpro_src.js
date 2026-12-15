/* مصدر مجاني لأوامر اللوجو (بدون مفتاح ولا حساب): siputzx بيعمل رندر لإفكت textpro.me ويرجّع صورة.
   الخريطة تحت بتربط اسم الأمر العربي بصفحة الإفكت الحقيقية. */
const API = 'https://api.siputzx.my.id/api/m/textpro';

export const EFFECTS = {
  'عميق': 'dropwater-text-effect-872.html',
  'رعب': 'horror-blood-text-effect-online-883.html',
  'بينك': 'pink-glitter-text-effect-839.html',
  'حلوى': 'pink-candy-text-effect-832.html',
  'كريسماس': 'chrismast-gift-text-effect-869.html',
  'فاخر': 'metal-dark-gold-text-effect-984.html',
  'سماء': 'neon-light-text-effect-with-galaxy-style-981.html',
  'حديد': 'steel-text-effect-online-921.html',
  'صمغ': 'honey-text-effect-868.html',
  'قماش': 'fabric-text-effect-online-964.html',
  'ترانسفورمر': 'robot-r2-d2-text-effect-903.html',
  'سام': 'toxic-text-effect-online-901.html',
  'قديم': 'rock-text-effect-online-915.html',
  'رعد': 'create-thunder-text-effect-online-881.html',
  'قوسقزح': 'metal-rainbow-text-effect-854.html',
  'نيون': 'neon-text-effect-online-879.html',
  'تلج': 'ice-cold-text-effect-862.html',
  'لوجو_ناروتو': 'create-ninja-logo-online-935.html',
  'لوجو_اسد': 'create-lion-logo-mascot-online-938.html',
  'لوجو_ذيب': 'create-wolf-logo-black-white-937.html',
  'منقوش': '3d-stone-cracked-cool-text-effect-1029.html'
};

export const STYLES = Object.keys(EFFECTS);

export const renderLogo = async (style, text, timeoutMs = 60000) => {
  const page = EFFECTS[style];
  if (!page) { const e = new Error('unknown-style'); e.code = 'NOSTYLE'; throw e; }
  const u = `${API}?url=${encodeURIComponent('https://textpro.me/' + page)}&text1=${encodeURIComponent(text)}&text2=${encodeURIComponent(text)}`;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(u, { headers: { accept: 'image/*,application/json', 'user-agent': 'erin-bot/1.0' }, signal: ac.signal });
    const ct = String(r.headers.get('content-type') || '');
    if (!r.ok || !/image\//i.test(ct)) {
      const body = await r.text().catch(() => '');
      const e = new Error('logo-src-' + r.status + ' ' + body.slice(0, 80));
      e.code = 'NOSRC';
      throw e;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 2000) { const e = new Error('logo-too-small'); e.code = 'NOSRC'; throw e; }
    return { buf, type: ct };
  } finally { clearTimeout(t); }
};
