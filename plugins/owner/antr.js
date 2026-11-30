const handler = async (m, { conn }) => {
  try {
    await m.reply("طاير من هنا 🐦✌️\n> _لو عايزني أرجع، ضيفني تاني_");
  } catch {}
  await new Promise((r) => setTimeout(r, 1200));
  try { await conn.groupLeave(m.chat); } catch (e) { console.log('[ERIN-ERR] antr leave', e?.message); }
};

handler.usage = ["انطر"];
handler.category = "owner";
handler.command = ["انطر"];
handler.owner = true;
handler.group = true;
export default handler;
