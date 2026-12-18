import { publicBase } from '../../lib/web.js';
import { getUser, numOf, displayPhone, knownPn, findUserByAnyId } from '../../lib/member.js';
import { rankFor, nextLevelXp, FIRST_RANK } from '../../lib/levels.js';

import profpic from '../admins/profpic.js';

async function handler(m, { conn, bot }) {
    if (m.fromMe) return profpic(m, { conn, bot });
    let { key, user } = await getUser(m, conn);
    /* لو مفيش بيانات على المفتاح الحالي، دوّر على سجل مسجل بأي معرّف تاني لنفس الشخص */
    if (!user.name && !user.age && !user.xp) {
        const alt = findUserByAnyId(key) || findUserByAnyId(knownPn(key));
        if (alt && alt.key !== key && (alt.user?.name || alt.user?.age || alt.user?.xp)) {
            key = alt.key;
            user = alt.user;
        }
    }
    const xp = user.xp || 0;
    const level = user.level || 0;
    const nameLevel = user.nameLevel || rankFor(xp) || FIRST_RANK;
    const cookies = user.cookies || 0;
    const warnings = user.warnings || 0;
    const banned = user.banned || false;
    const premium = user.premium || false;
    const name = user.name || 'غير مسجل';
    const age = user.age || 'غير مسجل';

    const pushName = m.pushName || numOf(key);
    const phoneNumber = displayPhone(key) || displayPhone(knownPn(key)) || 'غير متاح';

    const nextXp = nextLevelXp(level);

    const xpProgress = Math.min(100, Math.floor((xp / nextXp) * 100));
    const status = banned ? '🚫 مـحـظـور' : (premium ? '👑 بـريـمـيـوم' : '🟢 عـادي');

    let profilePic = null;
    const isDM = !String(m.chat || '').endsWith('@g.us');
    for (const j of [m.sender, isDM && !m.fromMe ? m.chat : null].filter(Boolean)) {
        for (const t of ['image', 'preview']) {
            try { profilePic = await conn.profilePictureUrl(j, t); } catch {}
            if (profilePic) break;
        }
        if (profilePic) break;
    }
    if (!profilePic) profilePic = `${publicBase()}/media/erin-bot.jpg`;

    const msg = `╭─┈─┈─┈─⟞⚔️⟝─┈─┈─┈─╮
┃ *🕊️ بـروفـايـل ${pushName} ⚔️*
╰─┈─┈─┈─⟞🕊️⟝─┈─┈─┈─╯

┃ 📱 *الـرقـم:* ${phoneNumber}${phoneNumber === 'غير متاح' ? '\n┃ 🪪 *مـعـلـومـة:* واتساب مش بيظهر رقمك للبوت، بس حسابك وتسجيلك شغالين عادي' : ''}
┃ 🏷️ *الاسـم:* ${pushName}
┃ 📝 *الاسـم الـمـسـجـل:* ${name}
┃ 📅 *الـعـمـر:* ${age}
┃ 🕊️ *الـرتبـة:* ${nameLevel}
┃ 📊 *الـمـسـتـوى:* ${level}
┃ ⭐ *الـنـقـاط:* ${xp} / ${nextXp}
┃ 📈 *الـتـقـدم:* [${'⬜'.repeat(Math.floor(xpProgress / 10))}${'⬛'.repeat(10 - Math.floor(xpProgress / 10))}] ${xpProgress}%
┃ 🍪 *الـكـوكـيـز:* ${cookies}
┃ ⚠️ *الـتـحـذيـرات:* ${warnings}
┃ 🏷️ *الـحـالـة:* ${status}

╭─┈─┈─┈─⟞⚔️⟝─┈─┈─┈─╮
┃ *كمّل يا جندي، الفيلق بيراقب* 🕊️
╰─┈─┈─┈─⟞🔥⟝─┈─┈─┈─╯`;

    const cfg = bot.config.info;
    await conn.sendMessage(m.chat, {
        image: { url: profilePic },
        caption: msg,
        contextInfo: {
            mentionedJid: [m.sender],
            isForwarded: true,
            forwardingScore: 1,
            forwardedNewsletterMessageInfo: {
                newsletterJid: cfg.idChannel,
                newsletterName: cfg.nameChannel,
                serverMessageId: 0
            }
        }
    }, { quoted: m });
}

handler.usage = ["بروفايل"];
handler.category = "bank";
handler.command = ["بروفايل", "profile", "my"];

export default handler;
