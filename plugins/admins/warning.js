import { withBotAdmin } from '../../lib/bot_admin.js';
import { resolveTarget, sameId } from "../../lib/target.js";

const handler = async (m, { conn }) => {
  const t = await resolveTarget(m);
  if (!t) return m.reply('⚠️ *يرجى منشن الشخص أو الرد على رسالته* ⚠️');

  const db = global.db;
  db.groups[m.chat] ??= {};
  db.groups[m.chat].warnings ??= {};

  const id = t.pn || t.raw;
  const warnCount = db.groups[m.chat].warnings[id] = (db.groups[m.chat].warnings[id] || 0) + 1;
  console.log('[ERIN-WARN] target', JSON.stringify(t.ids), 'count', warnCount);

  await conn.sendMessage(m.chat, {
    text: `⚠️ تم إعطاء إنذار\n\n👤: @${String(id).split("@")[0]}\n📊 عدد الإنذارات: ${warnCount}`,
    mentions: [t.raw]
  }, { quoted: m });
};

handler.before = async (m, { conn }) => {
  const g = global.db?.groups?.[m.chat];
  if (!g?.warnings) return false;
  const key = Object.keys(g.warnings).find((k) => sameId(k, m.sender));
  if (!key) return false;
  if (g.warnings[key] >= 3) {
    await conn.sendMessage(m.chat, {
      text: `🚫 @${String(m.sender).split("@")[0]} انت خالفت القوانين، دلوقتي هنطردك`,
      mentions: [m.sender]
    }, { quoted: m });
    await conn.groupParticipantsUpdate(m.chat, [m.sender], "remove");
    delete g.warnings[key];
  }
  return false;
};

handler.command = ["انذار", "تحذير", "warn"];
handler.usage = ['انذار'];
handler.category = "admin";
handler.admin = true;

export default withBotAdmin(handler);
