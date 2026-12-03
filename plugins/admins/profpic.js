const handler = async (m, { conn }) => {
  const last = (globalThis.__profCd ||= new Map()).get(m.sender) || 0;
  if (Date.now() - last < 8000) return;
  globalThis.__profCd.set(m.sender, Date.now());
  const isDM = !String(m.chat || '').endsWith('@g.us');
  const target = m.quoted?.sender || m.mentionedJid?.[0] || (isDM && !m.fromMe ? m.chat : m.sender);
  console.log('[PROF] req', isDM ? 'dm' : 'group', target);
  const cands = [target, isDM ? m.sender : null, m.quoted?.participant, m.msg?.contextInfo?.participant].filter(Boolean);
  let url = null;
  for (const j of cands) {
    for (const type of ['image', 'preview']) {
      try { url = await conn.profilePictureUrl(j, type); } catch {}
      if (url) break;
    }
    if (url) break;
  }
  if (!url) return m.reply('*🙈 مفيش صورة ظاهرة، يا إما مخبيها يا إما مش حاطط أصلاً*');
  try {
    await conn.sendMessage(m.chat, { image: { url }, caption: `*📸 صورة @${(target.split('@')[0])}*`, mentions: [target] }, { quoted: m });
  } catch (e) {
    console.log('[PROF] send error', e?.message);
    await m.reply('*🙈 معرفتش أجيب الصورة*');
  }
};
handler.usage = ['بروف'];
handler.category = 'tools';
handler.command = ['بروف'];
export default handler;
