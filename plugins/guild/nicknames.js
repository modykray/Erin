import { mentionMap } from '../../lib/member.js';

const handler = async (m, { conn }) => {
    const data = global.db.group?.[m.chat]?.nicknames;
    if (!data || Object.keys(data).length === 0) return m.reply('📭 لا يوجد ألقاب مسجلة');

    const keys = Object.keys(data);
    const map = await mentionMap(conn, m, keys);
    const mentions = [...new Set(keys.map((k) => map.get(k) || k))];

    let list = '📋 — *الألقاب المسجلة:*\n\n';
    let index = 1;
    for (const [jid, nick] of Object.entries(data)) {
        const target = map.get(jid) || jid;
        list += `${index}. 👾 @${String(target).split('@')[0]} ≤ ${nick} ≥\n`;
        index++;
    }

    await conn.sendMessage(m.chat, { text: list, mentions });
};

handler.command = [...['ا', 'أ', 'إ', 'آ'].map((c) => `ال${c}لقاب`), 'اللقاب'];
handler.usage =  ["الألقاب"];
handler.category = "nicknames";
handler.admin = true;
handler.group = true;
export default handler;
