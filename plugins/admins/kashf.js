/* .كشف — كارت حالة كشف المسح + زرين تفعيل/إيقاف (للمطور أو أدمن الجروب).
   لما يكون شغال: أي حد يمسح رسالة، البوت يمنشن اللي مسحها ويبعت محتواها.
   الحالة لكل جروب ومحفوظة بعد الريستارت. */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const isAllowed = async (m) => {
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  try { if (globalThis.erinSwear?.isGroupAdmin) return await globalThis.erinSwear.isGroupAdmin(m); } catch {}
  return false;
};

const handler = async (m, { conn, args }) => {
  const api = globalThis.erinKashf;
  if (!api) return m.reply('❌ كشف المسح مش جاهز دلوقتي، جرب بعد شوية.');
  if (!(await isAllowed(m))) return m.reply('❌ الأمر ده للمطور أو أدمن الجروب بس.');

  const chat = m.chat;
  const want = parseToggle(args && args[0]);
  const before = api.isOn(chat);
  if (want !== null) api.set(chat, want);
  const note = want === null ? '' : noteFor(api.isOn(chat), before, 'كشف المسح');

  await toggleCard(conn, m, {
    title: 'كشف المسح',
    emoji: '👁️',
    on: api.isOn(chat),
    onId: '.كشف تفعيل',
    offId: '.كشف ايقاف',
    note,
    extra: 'لما يكون مفعل: أي حد يمسح رسالة، البوت يقول اسمه ويبعت اللي كان مكتوب فيها.'
  });
};

handler.usage = ['كشف', 'كشف تفعيل', 'كشف ايقاف'];
handler.category = 'admin';
handler.command = ['كشف'];
export default handler;
