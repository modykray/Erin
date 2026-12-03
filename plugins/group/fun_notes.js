/* ملاحظة: ملاحظات الجروب — إضافة/عرض/حذف */
import { make, say } from '../../lib/funlib.js';
import { addNote, getNotes, delNote } from '../../lib/gstore.js';
export default make('notes', 6000, async (m, { conn, text }) => {
  const t = String(text || '').trim();
  if (!t) {
    const list = getNotes(m.chat);
    if (!list.length) return m.reply('*📝 مفيش ملاحظات محفوظة في الجروب ده*\n_اكتب: .ملاحظة نص الملاحظة_');
    const body = list.map((n, i) => `*${i + 1}.* ${n.t}`).join('\n');
    return say(conn, m, `📝 *ملاحظات الجروب*\n\n${body}\n\n_للحذف: .ملاحظة حذف رقم_`);
  }
  const del = /^حذف\s+(\d+)$/.exec(t);
  if (del) {
    const ok = delNote(m.chat, Number(del[1]) - 1);
    return m.reply(ok ? '*✅ اتحذفت*' : '*❌ الرقم ده مش موجود*');
  }
  const n = addNote(m.chat, t);
  await say(conn, m, `✅ *اتحفظت الملاحظة* (رقم ${n})\n_للعرض: .ملاحظة_`);
}, ['ملاحظة', 'ملاحظات']);
