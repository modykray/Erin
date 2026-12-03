import { make, say, tag, pick, targetOf, hashN, dayKey, numOf } from '../../lib/funlib.js';
const A = ['بتتصرف أكبر من سنك بـ١٠ سنين لما حد يطلب منك حاجة', 'عمرك العقلي أصغر من عمرك الرسمي، ومحدش زعلان', 'روحك عمرها ٧٠ سنة، بتحب تقعد وتشرب شاي', 'جسمك ٢٥ وسنك ٤٥ ومزاجك ٩', 'بتقول "أنا كبير" وبتعيط على أفلام كرتون'];
export default make('age', 7000, async (m, { conn }) => {
  const w = targetOf(m);
  const real = 12 + hashN(m.chat + dayKey() + 'age' + numOf(w), 78);
  const feel = Math.max(3, Math.min(99, real + (hashN(m.chat + 'f' + numOf(w), 21) - 10)));
  await say(conn, m, `🎂 *العمر الحقيقي لـ${tag(w)}*\n\nالعمر الرسمي: *${real} سنة*\nالعمر الحقيقي (اللي جسمك حاسس بيه): *${feel} سنة* 😂\n\n_${pick(A)}_\n\n_قياس علمي جداً ومضمون ١٠٠٪ (مش علمي خالص) 🐦_`, [w]);
}, ['عمر']);
