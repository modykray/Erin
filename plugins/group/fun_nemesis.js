import { make, say, tag, pick, members, targetOf, numOf } from '../../lib/funlib.js';
const WHY = ['بيسأله سؤال ويعمل نفسه مش سامع الرد', 'بيسيب الرسايل على seen ويرد بعد يومين', 'بياخد آخر قطعة أكل وميقولش', 'بيضحك في وقت غلط', 'بيقلد كلامه قدام الناس', 'بيفتح موضوع قديم كل ما يتخانقوا', 'بيقول "أنا مش متضايق" وهو متضايق', 'بيوعد ويقول "بكرة" وبيجي بكرة تاني'];
export default make('nemesis', 9000, async (m, { conn }) => {
  const w = targetOf(m);
  const pool = (await members(conn, m)).filter((id) => numOf(id) !== numOf(w));
  if (!pool.length) return;
  const e = pool[Math.floor(Math.random() * pool.length)];
  await say(conn, m, `⚔️ *عدو ${tag(w)} اللدود*\n\n${tag(e)}\n\nالسبب: ${pick(WHY)}\n\n_العداوة دي للهزار بس، متعملوش منها مشكلة 🐦_`, [w, e]);
}, ['نيمسيس']);
