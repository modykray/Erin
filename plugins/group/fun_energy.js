import { make, say, tag, pick, targetOf, hashN, dayKey, numOf } from '../../lib/funlib.js';
const L = ['طاقتك النهاردة تكفي حاجة واحدة بس، اختارها صح', 'مستوى الطاقة عندك زي شاحن ٥ وات', 'لو كنت بطارية كان زمانك على ١٠٠% ومحدش عارف يستغلها', 'طاقة كويسة، بس محتاجة حد يزقك تبدأ', 'طاقتك في الصباح عالية وبعد الضهر بتقفل', 'محتاج شحن: أكل + نوم + بعد عن الناس ساعة'];
export default make('energy', 7000, async (m, { conn }) => {
  const w = targetOf(m);
  const p = hashN(m.chat + dayKey() + 'en' + numOf(w), 101);
  const bars = Math.max(1, Math.round(p / 10));
  const bar = '🟩'.repeat(bars) + '⬜'.repeat(10 - bars);
  await say(conn, m, `🔋 *طاقة ${tag(w)} النهاردة*\n\n${bar}\n*${p}%*\n\n${pick(L)}\n\n_(بتتغير كل يوم 🐦)_`, [w]);
}, ['طاقة']);
