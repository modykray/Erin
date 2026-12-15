/* .رابط — كارت حالة منع الروابط + زرارين تفعيل/إيقاف (للمشرفين بس، ولازم البوت يكون مشرف). */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const handler = async (m, ctx) => {
  const chat = m.chat;
  if (!String(chat).endsWith('@g.us') && globalThis.erinLudoLink) { try { if (await globalThis.erinLudoLink(m, ctx || {})) return; } catch (e) { console.log('[ludo] link', e.message); } }
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinLink;
  if (!S) return m.reply('*❌ الخدمة مش جاهزة دلوقتي، جرب بعد شوية*');
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await S.isGroupAdmin(m));
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');

  const args = (ctx && ctx.args) || [];
  const want = parseToggle(args[0]);
  const before = S.isOn(chat);
  if (want === true && !before) {
    let botAdmin = false;
    try { botAdmin = await S.botIsAdmin(chat); } catch {}
    if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أقدر أمسح الرسائل. ارفعني مشرف وجرب تاني*');
    S.set(chat, true);
  } else if (want === false && before) {
    S.set(chat, false);
  }
  const note = want === null ? '' : noteFor(S.isOn(chat), before, 'منع الروابط');

  await toggleCard(ctx.conn, m, {
    title: 'منع الروابط',
    emoji: '🔗',
    on: S.isOn(chat),
    onId: '.رابط تفعيل',
    offId: '.رابط ايقاف',
    note,
    extra: 'لما يكون مفعل: أي رسالة فيها رابط بتتمسح، والمشرفين مستثنين.'
  });
};

handler.usage = ['رابط', 'رابط تفعيل', 'رابط ايقاف'];
handler.category = 'admin';
handler.command = ['رابط'];
export default handler;
