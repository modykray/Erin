/* تست1: رد ثابت بسيط */
const handler = async (m, { conn }) => {
  await conn.sendMessage(m.chat, { text: 'شغال يسطا🐦' }, { quoted: m });
};
handler.usage = ['تست1'];
handler.category = 'info';
handler.command = ['تست1'];
handler.usePrefix = false;
export default handler;
