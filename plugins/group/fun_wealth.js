import { make, say, tag, pick, targetOf, hashN, numOf } from '../../lib/funlib.js';
const HOW = ['من مشروع بيبيع حاجة محدش محتاجها بس الكل بيشتريها', 'من ورث عن عم مش موجود', 'من فيديو واحد انتشر بالغلط', 'من شغل جانبي بدأ هزار وبقى شركة', 'من إنه اشترى أرض في مكان محدش سمع عنه', 'من موهبة عبيطة زي إنه بيعرف يفتح أي برطمان', 'من شركة صغيرة عملها من أوضته', 'من حظ بحت، والكل زعلان'];
export default make('wealth', 7000, async (m, { conn }) => {
  const w = targetOf(m);
  const millions = 1 + hashN(m.chat + 'w' + numOf(w), 999);
  await say(conn, m, `💵 *ثروة ${tag(w)}*\n\n*${millions} مليون* (في عالم تاني) 😂\n\nجابهم ${pick(HOW)}\n\n_الفلوس دي مش حقيقية، بس الطموح حقيقي 🐦_`, [w]);
}, ['ثروة', 'ثروه']);
