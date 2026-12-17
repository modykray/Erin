import { withBotAdmin } from '../../lib/bot_admin.js';
import { politeError } from "../../lib/err_reply.js";
const jidOf = (r) => (r && (r.jid || r.lid || r.phone_number || r.phoneNumber || r.id)) || "";

const handler = async (m, { conn }) => {
  try {
    const req = await conn.groupRequestParticipantsList(m.chat);
    console.log('[ERIN-REQ] approve list', Array.isArray(req) ? req.length : typeof req, JSON.stringify((req && req[0]) || {}));
    if (!req?.length) return m.reply("📭 مفيش ريكوستات");
    const arg = parseInt(String(m.text || "").split(" ")[1]);
    const limit = Number.isFinite(arg) && arg > 0 ? arg : req.length;
    const list = req.slice(0, limit).map(jidOf).filter(Boolean);
    if (!list.length) return m.reply("*❌ مفيش ايدي واضح في الريكوستات*");
    let ok = 0, fail = 0;
    for (const j of list) {
      try { await conn.groupRequestParticipantsUpdate(m.chat, [j], "approve"); ok++; }
      catch (e) { fail++; console.log('[ERIN-REQ] approve failed', j, e?.message); }
    }
    await m.reply(`✅ تم قبول ${ok} ريكوست${fail ? `\n❌ فشل ${fail}` : ""}`);
  } catch (e) {
    console.log('[ERIN-REQ] approve error:', e?.message);
    await politeError(m, e, 'RES2');
  }
};

handler.command = ["اقبل_ريكوستات", "اقبل_الطلبات", "اقبل_ريكوست"];
handler.usage = ['اقبل_ريكوستات', 'اقبل_الطلبات'];
handler.category = "admin";
handler.admin = true;

export default withBotAdmin(handler);
