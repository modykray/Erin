/* .وداع — كارت حالة رسالة الوداع + زرارين تفعيل/إيقاف (للمشرفين بس).
   الإعداد لكل جروب على حدة: global.db.groups[chat].noFarewell */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const isOn = (chat) => global.db?.groups?.[chat]?.noFarewell !== true;

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (!String(chat).endsWith('@g.us')) return m.reply('*❌ الأمر ده جوه الجروبات بس*');
  if (!m.isOwner && !m.isAdmin) return m.reply('*❌ الأمر ده للمشرفين بس*');

  const want = parseToggle(args && args[0]);
  const before = isOn(chat);
  let note = '';
  if (want !== null) {
    const g = (global.db.groups[chat] ||= {});
    if (want) delete g.noFarewell;
    else g.noFarewell = true;
    note = noteFor(isOn(chat), before, 'رسالة الوداع');
  }
  console.log('[ERIN-FAREWELL]', chat, want === null ? 'card' : (want ? 'on' : 'off'), 'state=', isOn(chat));

  await toggleCard(conn, m, {
    title: 'رسالة الوداع',
    emoji: '👋',
    on: isOn(chat),
    onId: '.وداع تفعيل',
    offId: '.وداع ايقاف',
    note,
    extra: 'لما يكون مفعل: البوت بيودّع أي عضو يخرج من الجروب.'
  });
};

handler.usage = ['وداع', 'وداع تفعيل', 'وداع ايقاف'];
handler.category = 'admin';
handler.command = ['وداع', 'الوداع'];

export default handler;
