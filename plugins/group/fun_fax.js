import { make, say, tag, pick, numOf } from '../../lib/funlib.js';
export default make('fax', 6000, async (m, { conn }) => {
  const q = m.quoted;
  const t = String(q?.text || q?.body || '').trim();
  if (!t) return m.reply('*رد على رسالة نصية بـ فاكس 🐦*');
  const w = q.sender;
  const stretched = t.slice(0, 200).replace(/([اويهةى])/g, '$1$1$1').replace(/[.؟?!]*$/, '') ;
  const out = `🎭 *تقليد ${tag(w)} بتاع الدراما:*\n\n"${stretched}${pick(['!!!', '؟؟؟ ايه ده!!', '... وبعدين يعني؟!', ' 😭😭'])}"\n\n_${pick(['بصوت عالي ورايح جاي في الأوضة', 'وهو بيعيط وبيضحك مع بعض', 'بنبرة مذيع نشرة الأخبار', 'وعينه في السقف'])}_`;
  await say(conn, m, out, [w]);
}, ['فاكس']);
