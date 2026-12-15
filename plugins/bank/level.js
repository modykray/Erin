import { getUser, knownName } from '../../lib/member.js';
import { LEVELS, levelIndexFor, rankFor, FIRST_RANK } from '../../lib/levels.js';
import { awardXp } from '../../lib/xp.js';

export default async function before(m, { conn }) {
    const { key, user } = await getUser(m, conn);
    if (!user) return false;

    /* نقطة لكل رسالة جروب مع كول داون — بتتحفظ في سجل العضو نفسه */
    try { awardXp(user, m.chat, key, knownName(key, m.chat)); } catch (e) { console.error('[ERIN-ERR] xp award', e?.message); }

    const xp = Number(user.xp || 0);
    const level = Number(user.level || 0);
    const oldRankName = user.nameLevel || FIRST_RANK;

    const newLevel = levelIndexFor(xp);
    const newNameLevel = rankFor(xp);
    let levelUp = false;
    const oldLevel = level;

    if (newLevel !== level) {
        user.level = newLevel;
        user.nameLevel = newNameLevel;
        levelUp = true;
    } else if (oldRankName !== newNameLevel) {
        /* تحديث صامت: اللقب يتظبط على الثيم الحالي من غير رسالة */
        user.nameLevel = newNameLevel;
    }

    if (levelUp) {
        const msg = `╭─┈─┈─┈─⟞⚔️⟝─┈─┈─┈─╮
┃ *🕊️ تـرقـيـة فـي الـفـيـلـق ⚔️*
╰─┈─┈─┈─⟞🕊️⟝─┈─┈─┈─╯

┃ @${key.split('@')[0]}
┃ الرتبة السابقة: *${oldRankName}*
┃ الرتبة الجديدة: *${newNameLevel}*

┃ 🏷️ *رتبتك الجديدة:*
┃ ✦ ${newNameLevel} ✦

╭─┈─┈─┈─⟞⚔️⟝─┈─┈─┈─╮
┃ *الفيلق محتاجك يا بطل* 🕊️
╰─┈─┈─┈─⟞🔥⟝─┈─┈─┈─╯`;

        await conn.sendMessage(m.chat, {
            text: msg,
            contextInfo: {
                mentionedJid: [key],
                isForwarded: true,
                forwardingScore: 1,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: globalThis.CH_JID,
                    newsletterName: 'إيرن ييغر',
                    serverMessageId: 0
                },
                externalAdReply: {
                    title: "𝐄𝐑𝐄𝐍 ⚔️ | فـيـلـق الـحـريـة",
                    body: "تـرقـيـة فـي الـفـيـلـق",
                    thumbnailUrl: "https://i.pinimg.com/originals/81/89/fd/8189fd909bbae4ba4e8f1d940f500a60.jpg",
                    sourceUrl: '',
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        }, { quoted: m });
    }

    return false;
}
