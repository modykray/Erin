/* مين_غايب: أعضاء مبعتوش ولا رسالة من مدة */
import { make, say, tag, members } from '../../lib/funlib.js';
import { lastSeen } from '../../lib/activity.js';
export default make('absent', 15000, async (m, { conn, text }) => {
  const days = Math.min(30, Math.max(1, Number(String(text || '').trim()) || 7));
  const pool = await members(conn, m);
  if (!pool.length) return;
  const cut = Date.now() - days * 864e5;
  const gone = pool.filter((id) => lastSeen(m.chat, id) < cut);
  if (!gone.length) return m.reply(`*🎉 محدش غايب أكتر من ${days} يوم*`);
  const shown = gone.slice(0, 15);
  const list = shown.map((id) => tag(id)).join('\n');
  const more = gone.length > shown.length ? `\n_و${gone.length - shown.length} كمان_` : '';
  await say(conn, m, `👻 *غايبين أكتر من ${days} يوم*\n\n${list}${more}\n\n_الغياب بيتحسب من الرسايل اللي البوت شافها بس 🐦_`, shown);
}, ['مين_غايب', 'مين_غايبين']);
