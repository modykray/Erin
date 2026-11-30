import { resolveTarget, sameId } from "../../lib/target.js";

let control = async (m, { command, text, conn, bot }) => {
    try {
        const isBotOwner = (ids) => (bot.config?.owners || []).some(o => ids.some(id => sameId(id, o.jid) || sameId(id, o.lid)));
        const t = await resolveTarget(m);
        const target = t ? (t.pn || t.raw) : (text ? String(text).replace(/\D/g, "") + "@s.whatsapp.net" : null);
        const label = target ? String(target).split("@")[0] : "";

        if (command === "ضيف") {
            if (!target) return m.reply("❌ فين الرقم؟");
            await conn.groupParticipantsUpdate(m.chat, [target], 'add');
            return m.reply("*✅ تمت الإضافة*");
        }

        if (!t) return m.reply("❌ منشن أو رد على العضو");

        if (command === "طرد") {
            if (isBotOwner(t.ids) || sameId(t.raw, conn.user?.id)) {
                await m.reply("بتهزر ؟");
                return await conn.groupParticipantsUpdate(m.chat, [m.sender], 'remove');
            }
            await conn.groupParticipantsUpdate(m.chat, [target], 'remove');
            return m.reply(`✅ تم طرد @${label}`, { mentions: [t.raw] });
        }

        if (command === "رفاعي") {
            await conn.groupParticipantsUpdate(m.chat, [target], 'promote');
            return conn.sendMessage(m.chat, { text: `@${label} تم اخدك ع رفاعي بنجاح ✅`, mentions: [t.raw] }, { quoted: m });
        }

        if (command === "خفض") {
            await conn.groupParticipantsUpdate(m.chat, [target], 'demote');
            return conn.sendMessage(m.chat, { text: `✅ تم خفض @${label}`, mentions: [t.raw] }, { quoted: m });
        }
    } catch (error) {
        await m.reply("❌ " + error.message);
    }
};

control.usage = ['ضيف', 'طرد', 'رفاعي', 'خفض'];
control.command = ['ضيف', 'طرد', 'رفاعي', 'خفض'];
control.admin = true;
control.botAdmin = true;
control.category = "admin";
export default control;
