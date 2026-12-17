import { withBotAdmin } from '../../lib/bot_admin.js';
import { resolveTarget, sameId } from "../../lib/target.js";
import { displayMember, mentionTag, norm as mNorm } from "../../lib/member.js";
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
            try { parts = (await conn.groupMetadata(m.chat))?.participants || []; } catch (e) { console.log('[ERIN-DEMOTE] meta-fail', String(e?.message || e).slice(0, 60)); }
            const isAdminOf = (p) => !!(p && (p.admin === 'admin' || p.admin === 'superadmin'));
            /* هوية البوت: الرقم (PN) و/أو الـLID — الجروب بيرجّع أحيانًا واحد منهم بس،
               وده اللي كان بيخلي الفحص يقول "مش أدمن" وهو أدمن. بنطابق الاتنين. */
            const botIds = [conn.user?.id, conn.user?.lid, conn.user?.jid, m.key?.botLid, m.botLid]
                .filter(Boolean).map((x) => mNorm(x));
            const eq = (a, b) => !!a && !!b && mNorm(a) === mNorm(b);
            const matchP = (p, ids) => !!p && ids.some((id) => eq(p.id, id) || eq(p.lid, id) || eq(p.pn, id) || eq(p.phoneNumber, id));
            const meP = parts.find((p) => matchP(p, botIds));
            const tIds = (t.ids || [target]).filter(Boolean).map((x) => mNorm(x));
            const tp = parts.find((p) => matchP(p, tIds));
            /* لو مقدرناش نلاقي البوت في الميتاداتا، مش بنرفض — بنجرب ونترجم الخطأ */
            if (meP && !isAdminOf(meP)) return m.reply("*❌ لازم أكون أدمن عشان أقدر أخفض حد*");
            if (tp && !isAdminOf(tp)) return m.reply("*ده مش أدمن أصلاً 🤷*");
            try {
                await conn.groupParticipantsUpdate(m.chat, [target], 'demote');
            } catch (e) {
                const msg = String(e?.message || e);
                console.log('[ERIN-DEMOTE] fail', JSON.stringify({ botFound: !!meP, parts: parts.length, err: msg.slice(0, 60) }));
                if (/admin|forbidden|not-authorized|401|403/i.test(msg)) return m.reply("*❌ واتساب رفض: لازم أكون أدمن وأنا مش متأكد إني أدمن هنا*");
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

control.category = "admin";
export default withBotAdmin(control);
