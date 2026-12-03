/* احصائيات: نشاط الجروب النهاردة */
import { make, say, tag, members } from '../../lib/funlib.js';
import { todayStats } from '../../lib/activity.js';
export default make('stats', 10000, async (m, { conn }) => {
  const s = todayStats(m.chat);
  const pool = await members(conn, m).catch(() => []);
  const total = pool.length + 1;
  const quiet = Math.max(0, total - s.unique);
  const top = s.top.length ? s.top.map(([id, n], i) => `${['🥇', '🥈', '🥉'][i]} ${tag(id)} — ${n} رسالة`).join('\n') : '_لسه محدش كتب النهاردة_';
  await say(conn, m, `📊 *احصائيات الجروب النهاردة*\n\n💬 إجمالي الرسايل: *${s.total}*\n👥 ناس شاركت: *${s.unique}* من ${total}\n😴 ساكتين: *${quiet}*\n\n${top}\n\n_(بيتحسب من أول ما الميزة اشتغلت 🐦)_`, s.top.map(([id]) => id));
}, ['احصائيات', 'إحصائيات']);
