import { resolveMember } from '../../lib/member.js';

const handler = async (m, { conn, text }) => {
    const data = global.db.group?.[m.chat]?.nicknames;
    if (!data) return m.reply('❌ لا يوجد ألقاب');

    const target = await resolveMember(m, conn);
    let jid = null;
    let nick = null;

    if (target) {
        const hit = target.ids.find((id) => data[id] !== undefined);
        if (hit) { jid = hit; nick = data[hit]; }
    }

    if (!jid && text) {
        const wanted = String(text).trim();
        const entry = Object.entries(data).find(([_, n]) => n === wanted);
        if (entry) [jid, nick] = entry;
    }

    if (!jid) return m.reply('❌ ما لقيتش');

    for (const id of (target ? target.ids : [])) if (data[id] !== undefined) delete data[id];
    delete data[jid];

    m.reply(`🗑️ تم حذف "${nick}"`);
};

handler.command = ["حذف_لقب"];
handler.usage =  ["حذف_لقب"];
handler.category = "nicknames";
handler.admin = true;
handler.group = true;
export default handler;
