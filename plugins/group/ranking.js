const handler = async (m, { conn }) => {
  const chat = m.chat;
  const st = globalThis.erinAct?.ACT?.[chat] || {};
  const rows = Object.entries(st)
    .map(([jid, v]) => ({ jid, pn: v?.pn || '', n: Number(v?.n || 0), name: v?.name || '' }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 10);
  if (!rows.length) return m.reply('لسه مفيش رسايل متسجلة في الجروب ده من بعد ما شغّلت العدّاد.');
  const total = Object.values(st).reduce((a, v) => a + Number(v?.n || 0), 0);
  const medal = (i) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`);
  const num = (j) => String(j || '').split('@')[0].split(':')[0];
  const lines = rows.map((r, i) => {
    const pct = total ? Math.round((r.n / total) * 100) : 0;
    return `${medal(i)} @${num(r.pn || r.jid)} — *${r.n}* رسالة (${pct}%)`;
  });
  await conn.sendMessage(chat, {
    text: `*🏆 أكتر اللي بيتكلموا في الجروب*\n\n${lines.join('\n')}\n\n> إجمالي الرسايل: ${total}`,
    mentions: rows.map((r) => r.pn || r.jid),
  }, { quoted: m });
};

handler.usage = ['ترتيب'];
handler.category = 'group';
handler.command = ['ترتيب', 'نشيطين'];

export default handler;
