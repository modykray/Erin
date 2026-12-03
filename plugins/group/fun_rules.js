/* قوانين: قوانين الجروب — الأدمن بس اللي بيحددها */
import { make, say } from '../../lib/funlib.js';
import { setRules, getRules, clearRules } from '../../lib/gstore.js';
const admin = (m) => !!(m.isOwner || m.isAdmin);
export default make('rules', 6000, async (m, { conn, text }) => {
  const t = String(text || '').trim();
  if (!t) {
    const r = getRules(m.chat);
    if (!r) return m.reply('*📜 مفيش قوانين متسجلة للجروب ده*\n_الأدمن يكتب: .قوانين ضبط القوانين هنا_');
    return say(conn, m, `📜 *قوانين الجروب*\n\n${r}`);
  }
  if (!admin(m)) return m.reply('*الأمر ده للأدمن بس 🐦*');
  const set = /^ضبط\s+([\s\S]+)$/.exec(t);
  if (set) { setRules(m.chat, set[1]); return m.reply('*✅ القوانين اتسجلت*'); }
  if (/^مسح$/.test(t)) { clearRules(m.chat); return m.reply('*✅ القوانين اتمسحت*'); }
  setRules(m.chat, t);
  await say(conn, m, `📜 *قوانين الجروب*\n\n${t}`);
}, ['قوانين']);
