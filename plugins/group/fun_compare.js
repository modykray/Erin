import { make, say, tag, pick, members, targetOf, numOf, hashN, dayKey } from '../../lib/funlib.js';
const CAT = ['في الجدعنة', 'في الهزار', 'في الشغل', 'في الأكل', 'في الصبر', 'في الكلام', 'في التنظيم', 'في المساعدة', 'في الهدوء'];
const END = ['والحكم نهائي ومش قابل للاستئناف', 'والمحكمة استندت لأدلة قوية جداً', 'والنتيجة دي مفاجأة للجميع إلا ليهم هما', 'والباقي كلام في كلام'];
export default make('compare', 9000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (pool.length < 3) return;
  const t = targetOf(m);
  let a = t;
  const others = pool.filter((id) => numOf(id) !== numOf(t));
  let b = others[Math.floor(Math.random() * others.length)];
  if (numOf(t) === numOf(m.sender) && !m.quoted && !m.mentionedJid?.length) {
    const two = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
    a = two[0]; b = two[1];
  }
  const d = dayKey();
  const s = (id) => hashN(m.chat + d + 'cmp' + numOf(id), 100);
  const sa = s(a), sb = s(b);
  const cat = pick(CAT);
  const win = sa === sb ? null : sa > sb ? a : b;
  const verdict = win ? `${tag(win)} أحسن في ${cat} بنتيجة *${Math.max(sa, sb)}%* مقابل *${Math.min(sa, sb)}%*` : `الاتنين متعادلين في ${cat} (*${sa}%* لكل واحد) — حاجة غريبة`;
  await say(conn, m, `⚖️ *مقارنة*\n\n${tag(a)} 🆚 ${tag(b)}\n\n${verdict}\n\n_${pick(END)}_\n_(للهزار بس 🐦)_`, [a, b]);
}, ['مقارنة', 'مقارنه']);
