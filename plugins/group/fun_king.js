import { make, say, tag, pick, members, hashN, dayKey, numOf } from '../../lib/funlib.js';
const T = ['ملك الجروب 👑', 'سلطان السهرة 🌙', 'أمير الكوميديا 🎭', 'حاكم الشلة ⚔️', 'ملك الكلام 🗣️'];
const R = ['الحكم بيبدأ من دلوقتي لحد نص الليل', 'أوامره سارية لحد بكرة الصبح', 'ملك ليوم واحد بس، ومحدش يعترض', 'التاج مستعار والمسؤولية كبيرة', 'كل قراراته بتمشي، إلا لو عن العشا'];
export default make('king', 15000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (pool.length < 3) return;
  const d = dayKey();
  const king = pool.reduce((best, id) => (hashN(m.chat + d + 'king' + numOf(id), 1000) > hashN(m.chat + d + 'king' + numOf(best), 1000) ? id : best), pool[0]);
  await say(conn, m, `👑 *ملك الجروب النهاردة*\n\n${tag(king)}\n\nاللقب: ${pick(T)}\n${pick(R)}\n\n_(الترتيب بيتغير كل يوم، ومفيش تاج حقيقي 🐦)_`, [king]);
}, ['ملك', 'الملك']);
