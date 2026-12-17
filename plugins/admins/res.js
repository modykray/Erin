import { withBotAdmin } from '../../lib/bot_admin.js';
import { politeError } from "../../lib/err_reply.js";
const jidOf = (r) => (r && (r.jid || r.lid || r.phone_number || r.phoneNumber || r.id)) || "";

const handler = async (m, { conn }) => {
  try {
    const req = await conn.groupRequestParticipantsList(m.chat);
    console.log('[ERIN-REQ] list', Array.isArray(req) ? req.length : typeof req, JSON.stringify((req && req[0]) || {}));
    if (!req?.length) return m.reply("📭 مفيش ريكوستات");
    let text = req.map((r, i) => `${i + 1}- @${String(jidOf(r)).split("@")[0]}`).join("\n");
    await conn.sendMessage(m.chat, {
      text: `📥 قائمة الريكوستات:\n\n${text}\n\nللقبول: .اقبل_ريكوستات (أو .اقبل_ريكوستات 3 لأول 3)`,
      mentions: req.map(jidOf).filter(Boolean)
    }, { quoted: m });
  } catch (e) {
    console.log('[ERIN-REQ] list error:', e?.message);
    await politeError(m, e, 'RES');
  }
};

handler.command = ["الريكوستات", "ريكوستات", "ريكوست", "الطلبات", "طلبات"];
handler.usage = ['الريكوستات'];
handler.category = "admin";
handler.admin = true;

export default withBotAdmin(handler);
