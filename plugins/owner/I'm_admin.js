import { withBotAdmin } from '../../lib/bot_admin.js';
const handler = async (m, { conn, text }) => {
  m.reply("*تم رفعك ادمن يا مطوري 🌹⁦(⁠≧⁠▽⁠≦⁠)⁩*")
  await conn.groupParticipantsUpdate(m.chat, [m.sender], 'promote');
  
};

handler.usage = ["ارفعني"];
handler.category = "owner";
handler.command = ["ارفعني"];
handler.owner = true 

handler.noSub = true;
export default withBotAdmin(handler);