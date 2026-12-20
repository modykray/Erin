import { resolveTarget, sameId } from "../../lib/target.js";

const isOwner = (ids, bot) => {
  const owners = bot.config?.owners || [];
  return owners.some(o => ids.some(id => sameId(id, o.jid) || sameId(id, o.lid)));
};

const handler = async (m, { conn, command, bot }) => {
  const t = await resolveTarget(m);
  if (!t) return m.reply(`*🔇 كتم/فك_كتم @user*\nاو رد على رسالته`);
  if (isOwner(t.ids, bot)) return m.reply(`*❌ لا يمكن كتم المطور*`);

  const group = global.db.groups[m.chat] ||= {};
  const muteList = group.mute ||= [];
  const isMuted = muteList.some(x => t.ids.some(id => sameId(id, x)));
  const show = String(t.pn).split("@")[0];

  if (command === "كتم") {
    if (isMuted) {
      await conn.sendMessage(m.chat, { text: `*❌ @${show} مكتوم*`, mentions: [t.raw] });
      return;
    }
    for (const id of t.ids) if (!muteList.some(x => sameId(x, id))) muteList.push(id);
    console.log('[ERIN-MUTE] muted', JSON.stringify(t.ids));
    await conn.sendMessage(m.chat, { text: `*✅ تم كتم @${show}*\n🔒 لن يتمكن من الكلام`, mentions: [t.raw] });
  } else if (command === "فك_كتم") {
    if (!isMuted) {
      await conn.sendMessage(m.chat, { text: `*❌ @${show} ليس مكتوماً*`, mentions: [t.raw] });
      return;
    }
    group.mute = muteList.filter(x => !t.ids.some(id => sameId(id, x)));
    console.log('[ERIN-MUTE] unmuted', JSON.stringify(t.ids));
    await conn.sendMessage(m.chat, { text: `*✅ تم فك كتم @${show}*\n🔓 يمكنه الكلام الآن`, mentions: [t.raw] });
  }
};

handler.before = async (m, { conn, bot }) => {
  if (!m.isGroup) return;
  if (m.isOwner || m.isAdmin) return;
  const muteList = global.db?.groups?.[m.chat]?.mute;
  if (!muteList || !muteList.length) return;
  if (muteList.some(x => sameId(x, m.sender))) {
    await conn.sendMessage(m.chat, { delete: m.key });
    return true;
  }
};

handler.command = ["كتم", "فك_كتم"];
handler.usage = ["كتم", "فك_كتم"];
handler.category = 'admin';
handler.admin = true;

export default handler;
