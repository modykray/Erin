/* تست2: ملصق */
import fs from 'fs';
let BUF = null;
try { BUF = fs.readFileSync(new URL('../../assets/test2.webp', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] test2 sticker load', e?.message); }
const handler = async (m, { conn }) => {
  if (!BUF) return;
  await conn.sendMessage(m.chat, { sticker: BUF }, { quoted: m });
};
handler.usage = ['تست2'];
handler.category = 'info';
handler.command = ['تست2'];
handler.usePrefix = false;
export default handler;
