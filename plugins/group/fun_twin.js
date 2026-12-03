import { make, say, tag, pick, members, targetOf, numOf, hashN, dayKey } from '../../lib/funlib.js';
const W = ['مشابهين في كل حاجة، لحد الطريقة اللي بيقفلوا بيها الرسايل', 'توأم في المزاج، ومش متفقين في أي حاجة تانية', 'لو حد شافهم مع بعض هيفتكرهم أخوات', 'نفس الدماغ، ونفس الأعذار', 'توأم في الهزار، وتوأم في التأخير'];
export default make('twin', 9000, async (m, { conn }) => {
  const w = targetOf(m);
  const pool = (await members(conn, m)).filter((id) => numOf(id) !== numOf(w));
  if (!pool.length) return;
  const d = dayKey();
  const twin = pool.reduce((best, id) => (hashN(m.chat + d + 'tw' + numOf(id), 1000) > hashN(m.chat + d + 'tw' + numOf(best), 1000) ? id : best), pool[0]);
  await say(conn, m, `👯 *توأم ${tag(w)}*\n\n${tag(twin)}\n\n${pick(W)}\n\n_(التوأم بيتغير كل يوم 🐦)_`, [w, twin]);
}, ['توأم', 'توام']);
