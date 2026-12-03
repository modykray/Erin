import { make, say, tag, pick, members, targetOf, numOf } from '../../lib/funlib.js';
const A = ['سمسم', 'بندق', 'عسل', 'فستق', 'كركور', 'لولي', 'مشمش', 'توتو', 'زلابية', 'بطبوط'];
const R = ['الجو ده فيه كيمياء، أو ريحة أكل', 'الكوبل ده هيعيش في سلام، أو هيخلصوا قبل العشا', 'مع بعض بيبقوا فريق، ومع حد تاني بيبقوا مصيبة', 'الحب في الأول كلام، وفي الآخر "إنت جبت إيه للعشا؟"'];
export default make('couple', 9000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (pool.length < 3) return;
  const t = targetOf(m);
  const others = pool.filter((id) => numOf(id) !== numOf(t));
  const partner = others[Math.floor(Math.random() * others.length)];
  const name = pick(A) + ' و' + pick(A);
  await say(conn, m, `💞 *كوبل اليوم*\n\n${tag(t)} ❤️ ${tag(partner)}\n\nاسم الكوبل: *${name}*\n\n${pick(R)}\n\n_(كله هزار، متاخدوش جد 🐦)_`, [t, partner]);
}, ['كوبل']);
