import { make, say, tag, pick, members, hashN, dayKey, numOf } from '../../lib/funlib.js';
const T = ['ملك الجروب 👑', 'قمر الشلة 🌙', 'نجم السهرة ⭐', 'الدينامو ⚡', 'الباشا 😎'];
export default make('coolest', 15000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (pool.length < 3) return;
  const d = dayKey();
  const rows = pool.map((id) => ({ id, s: hashN(m.chat + d + numOf(id), 1000) })).sort((x, y) => y.s - x.s).slice(0, 5);
  const medal = ['🥇', '🥈', '🥉', '4.', '5.'];
  const lines = rows.map((r, i) => `${medal[i]} ${tag(r.id)} — *${Math.round(r.s / 10)}%* جمادة ${i === 0 ? '👑' : ''}`);
  await say(conn, m, `😎 *أجمد ناس النهاردة*\n\n${lines.join('\n')}\n\n_(الترتيب بيتغير كل يوم، وللهزار بس 🐦)_`, rows.map((r) => r.id));
}, ['اجمد', 'اجمد_واحد']);
