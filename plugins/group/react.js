import { pickEmoji } from '../../system/emojis.js';

const handler = async (m, { conn }) => {
  await conn.sendMessage(m.chat, { text: pickEmoji() }, { quoted: m });
};

handler.usage = ['تفاعل'];
handler.category = 'group';
handler.command = ['تفاعل'];

export default handler;
