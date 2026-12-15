/* .سب — كارت حالة منع السباب + زرارين تفعيل/إيقاف (للمشرفين بس، ولازم البوت يكون مشرف). */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat;
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  if (!S) return m.reply('*❌ الخدمة مش جاهزة دلوقتي، جرب بعد شوية*');
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await S.isGroupAdmin(m));
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');

  const want = parseToggle(args && args[0]);
  const before = S.isOn(chat);
  if (want === true && !before) {
    let botAdmin = false;
    try { botAdmin = await S.botIsAdmin(chat); } catch {}
    if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أقدر أمسح الرسائل. ارفعني مشرف وجرب تاني*');
    S.set(chat, true);
  } else if (want === false && before) {
    S.set(chat, false);
  }
  const note = want === null ? '' : noteFor(S.isOn(chat), before, 'منع السباب');

  await toggleCard(conn, m, {
    title: 'منع السباب',
    emoji: '🚫',
    on: S.isOn(chat),
    onId: '.سب تفعيل',
    offId: '.سب ايقاف',
    note,
    extra: 'لما يكون مفعل: أي رسالة فيها ألفاظ مسيئة بتتمسح، والمشرفين مستثنين.'
  });
};

handler.usage = ['سب', 'سب تفعيل', 'سب ايقاف'];
handler.category = 'admin';
handler.command = ['سب'];
export default handler;
