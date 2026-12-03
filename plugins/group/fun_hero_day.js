import { make, say, tag, pick, members, hashN, dayKey, numOf } from '../../lib/funlib.js';
const WHY = ['لأنه رد على أول رسالة في الصبح', 'لأنه ضحّك الجروب في عز الزهق', 'لأنه صبر على رغي الكل', 'لأنه لسه صاحي لما كلنا نمنا', 'لأنه الوحيد اللي فاكر ميعاد الأذان', 'لأنه بيبعت الميمز في وقتها'];
export default make('heroday', 15000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (!pool.length) return;
  const w = pool[hashN(m.chat + dayKey(), pool.length)];
  await say(conn, m, `🦸 *بطل اليوم* 🦸\n\n${tag(w)} 👑\n${WHY[hashN(m.chat + dayKey() + 'w', WHY.length)]}\n\n_(ثابت طول اليوم، بكرة بطل تاني 🐦)_`, [w]);
}, ['بطل_اليوم', 'بطل_النهاردة']);
