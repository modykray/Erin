/* اعلان: إعلان رسمي من الأدمن */
import { make, say } from '../../lib/funlib.js';
export default make('announce', 10000, async (m, { conn, text }) => {
  const t = String(text || '').trim();
  if (!t) return m.reply('*اكتب الإعلان كده: .اعلان النص*');
  if (!(m.isOwner || m.isAdmin)) return m.reply('*الأمر ده للأدمن بس 🐦*');
  const name = m.pushName || 'الإدارة';
  await say(conn, m, `📢 *إعلان رسمي*\n\n${t}\n\n— _${name}_`);
}, ['اعلان', 'إعلان']);
