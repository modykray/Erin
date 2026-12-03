/* قرآن: آية عشوائية بالنص الأصلي من مصدر موثوق (مش بنألف آيات) */
import { make, say } from '../../lib/funlib.js';
export default make('quran', 8000, async (m, { conn }) => {
  let d = null;
  try {
    const r = await fetch('https://api.alquran.cloud/v1/ayah/random/quran-simple', { signal: AbortSignal.timeout(12000) });
    const j = await r.json().catch(() => null);
    d = j && j.data;
  } catch (e) { console.log('[ERIN-QURAN] fetch failed:', e?.message); }
  if (!d || !d.text) return m.reply('*⚠️ مقدرتش أجيب آية دلوقتي، جرب تاني بعد شوية*');
  const s = d.surah || {};
  await say(conn, m, `📖 *${s.name || 'آية'}*\n\n${String(d.text).trim()}\n\n_الآية ${d.numberInSurah} — النص منقول زي ما هو من api.alquran.cloud_`);
}, ['قرآن', 'قران']);
