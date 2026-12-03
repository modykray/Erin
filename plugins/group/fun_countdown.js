/* عد: عدّاد تنازلي لتاريخ (بصيغة 25/12/2026 أو 2026-12-25 أو 25-12) */
import { make, say } from '../../lib/funlib.js';
const parse = (t) => {
  const s = String(t || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = /^(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?$/.exec(s);
  if (m) {
    const nowY = Number(new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 4));
    let y = m[3] ? Number(m[3]) : nowY;
    if (y < 100) y += 2000;
    let d = new Date(Date.UTC(y, +m[2] - 1, +m[1]));
    if (!m[3] && d.getTime() < Date.now() - 864e5) d = new Date(Date.UTC(y + 1, +m[2] - 1, +m[1]));
    return d;
  }
  return null;
};
export default make('countdown', 8000, async (m, { conn, text }) => {
  const d = parse(text);
  if (!d || isNaN(d.getTime())) return m.reply('*اكتب التاريخ كده: .عد 25/12/2026 أو .عد 2026-12-25*');
  const diff = d.getTime() - Date.now();
  const days = Math.floor(Math.abs(diff) / 864e5);
  const hours = Math.floor((Math.abs(diff) % 864e5) / 36e5);
  const dateStr = d.toISOString().slice(0, 10);
  if (diff < 0) return say(conn, m, `⏳ *العدّاد*\n\nالتاريخ ${dateStr} عدّى من *${days} يوم* و${hours} ساعة.`);
  await say(conn, m, `⏳ *العدّاد*\n\nفاضل على ${dateStr}: *${days} يوم* و *${hours} ساعة*`);
}, ['عد', 'عداد']);
