import { resolveMember, stripMarks, norm } from '../../lib/member.js';

const COMMANDS = ['لقب', 'الألقاب', 'الالقاب', 'الالقاب'];

const handler = async (m, { conn, text }) => {
    const target = await resolveMember(m, conn);
    if (!target) return m.reply('🎯 منشن الشخص أو رد على رسالته: .لقب @user لقبه');

    const tokens = stripMarks(text).split(/\s+/).filter(Boolean)
        .filter((t) => !t.startsWith('@') && !/^\d{6,}$/.test(t));
    if (tokens.length && COMMANDS.map(norm).includes(norm(tokens[0]))) tokens.shift();
    const nickname = tokens.join(' ').trim();

    if (!nickname) return m.reply('✏️ اكتب اللقب: .لقب @user لقبه');

    if (!global.db.group) global.db.group = {};
    if (!global.db.group[m.chat]) global.db.group[m.chat] = {};
    if (!global.db.group[m.chat].nicknames) global.db.group[m.chat].nicknames = {};
    const data = global.db.group[m.chat].nicknames;

    const existingNick = Object.entries(data).find(([jid, nick]) => nick === nickname && jid !== target.key);
    if (existingNick) return m.reply(`🪾 اللقب "${nickname}" محجوز`);

    for (const id of target.ids) if (id !== target.key && data[id] !== undefined) delete data[id];
    data[target.key] = nickname;

    const mention = target.pn || target.lid || target.key;
    await conn.sendMessage(m.chat, { text: `✅ تم تسجيل "${nickname}" لـ @${mention.split('@')[0]}`, mentions: [mention] });
};

handler.command = ["لقب"];
handler.usage =  ["لقب"];
handler.category = "nicknames";
handler.admin = true;
handler.group = true;
export default handler;
