import { make, say, tag, pick, targetOf, hashN, numOf } from '../../lib/funlib.js';
export default make('sleep', 7000, async (m, { conn }) => {
  const w = targetOf(m);
  const h = hashN(m.chat + 'sleep' + numOf(w), 12);
  const mm = hashN(m.chat + 'sleepm' + numOf(w), 60);
  const wh = 1 + hashN(m.chat + 'wake' + numOf(w), 12);
  const wm = hashN(m.chat + 'wakem' + numOf(w), 60);
  const t = (hh, mi) => `${hh === 0 ? 12 : hh}:${String(mi).padStart(2, '0')} ${hh >= 12 || hh === 0 ? 'بالليل' : 'الصبح'}`;
  const note = pick(['وبيصحى يبص على الموبايل قبل ما يفتح عينه', 'وبينام وهو بيقول "خمس دقايق وأقوم"', 'وبيحلم إنه بيصحى بدري، وده الحلم الوحيد اللي بيتحقق', 'وصحته بتقول كفاية، وهو مش سامع', 'وبيصحى يفتكر إنه لسه في يوم أمس']);
  await say(conn, m, `😴 *نوم ${tag(w)}*\n\nبينام: *${t(h, mm)}*\nبيصحى: *${t(wh, wm)}*\n\n${note}\n\n_الجدول ده مش ثابت، بس النتيجة واحدة 🐦_`, [w]);
}, ['نوم']);
