import { make, say, tag, pick, members } from '../../lib/funlib.js';
export default make('roulette', 10000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (!pool.length) return;
  const w = pick(pool);
  await say(conn, m, `🔫 *رولت الطرد* 🎰\n\nالعجلة لفّت لفّت... ووقفت على ${tag(w)} 😱\n\n${pick(['تم الطرد من الجروب!... هزار طبعاً، لسه معانا ❤️', 'الحكم: إعدام معنوي، هتشتري لنا عصير', 'اتطرد... من الكرسي بس، قوم هات للكل شاي ☕', 'النتيجة: هتقعد دور البواب النهاردة 🧹'])}\n\n_(هزار، محدش اتطرد فعلاً 🐦)_`, [w]);
}, ['رولت']);
