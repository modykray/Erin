import { Scrapy } from "meowsab";
import { gifToMp4 } from "../../system/utils.js";

let handler = async (m, { conn }) => {
    try {
        let target = m.mentionedJid?.[0] || m.quoted?.sender;
        if (!target) {
            const mm = String(m.text || '').match(/@(\d{6,})/);
            if (mm) target = mm[1] + '@s.whatsapp.net';
        }
        if (!target) return m.reply(`*~ 💙 منشن شخص مثل /${handler.command[0]} @${m.sender.split('@')[0]} ❤️ ~*`);

        let group = await conn.groupMetadata(m.chat);
        if (!group.participants.find(p => p.id === target)) {
            return m.reply(`*🕸️ ~ العضو مش في الجروب*`);
        }

        const res = await Scrapy.AnimeGif("cry");
        const { url, anime_name } = res.results[0];
        const video = await gifToMp4(url);
        
        await conn.sendMessage(m.chat, {
            caption: `*_@${m.sender.split('@')[0]} معاه فيديو ليك وانت تبكي @${target.split('@')[0]}_*\n> *_الانمي: ${anime_name}_*`,
            video: video,
            gifPlayback: true,
            mentions: [target, m.sender]
        });

    } catch (e) {
        console.error('[GIF]', handler.command[0], e?.message || e);
        m.reply('*⚠️ حصلت مشكلة في الطلب، جرب تاني بعد شوية*');
    }
}
handler.usage = ["ابكي @منشن"];
handler.category = "gif";
handler.command = ["ابكي"];

export default handler;