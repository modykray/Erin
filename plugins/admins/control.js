import { resolveTarget, sameId } from "../../lib/target.js";
import { displayMember, mentionTag } from "../../lib/member.js";
import { getDemoteText, renderDemoteText } from "../../lib/demote_text.js";

let control = async (m, { command, text, conn, bot }) => {
    try {
        const isBotOwner = (ids) => (bot.config?.owners || []).some(o => ids.some(id => sameId(id, o.jid) || sameId(id, o.lid)));
        const t = await resolveTarget(m);
        const target = t ? (t.pn || t.raw) : (text ? String(text).replace(/\D/g, "") + "@s.whatsapp.net" : null);
        /* العرض: رقم حقيقي لو معروف، وإلا اسم الشخص بدل رقم الـ LID */
        const who = t
            ? await mentionTag(conn, m, { raw: t.raw, pn: t.pn })
            : await mentionTag(conn, m, { raw: target || "" });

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
            return m.reply(`✅ تم طرد ${who.text}`, { mentions: who.mentions });
        }

        if (command === "رفاعي") {
            await conn.groupParticipantsUpdate(m.chat, [target], 'promote');
            return conn.sendMessage(m.chat, { text: `${who.text} تم اخدك ع رفاعي بنجاح ✅`, mentions: who.mentions }, { quoted: m });
        }

        if (command === "خفض") {
            /* المالك عمره ما بيتخفض */
            if (isBotOwner(t.ids) || sameId(t.raw, conn.user?.id)) {
                return m.reply("*مش هينفع أخفض المالك 😅*");
            }
            let parts = [];
            try { parts = (await conn.groupMetadata(m.chat))?.participants || []; } catch {}
            const botId = conn.user?.id;
            const meP = parts.find((p) => sameId(p.id, botId) || sameId(p.lid, botId));
            const isAdminOf = (p) => !!(p && (p.admin === 'admin' || p.admin === 'superadmin'));
            if (!isAdminOf(meP)) return m.reply("*❌ لازم أكون أدمن عشان أقدر أخفض حد*");
            const tp = parts.find((p) => t.ids?.some((id) => sameId(p.id, id) || sameId(p.lid, id)));
            if (tp && !isAdminOf(tp)) return m.reply("*ده مش أدمن أصلاً 🤷*");
            try {
                await conn.groupParticipantsUpdate(m.chat, [target], 'demote');
            } catch (e) {
                console.log('[ERIN-DEMOTE] fail', String(e?.message || e).slice(0, 80));
                return m.reply("*❌ مقدرتش أخفضه، جرب تاني*");
            }
            const line = renderDemoteText(getDemoteText(), who.text);
            return conn.sendMessage(m.chat, { text: `📉 ${line}`, mentions: who.mentions }, { quoted: m });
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
