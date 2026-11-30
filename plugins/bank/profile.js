import { getUser, numOf, displayPhone, knownPn, findUserByAnyId } from '../../lib/member.js';

async function handler(m, { conn, bot }) {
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
    const nameLevel = user.nameLevel || '🎪 مـشـاهـد';
    const cookies = user.cookies || 0;
    const warnings = user.warnings || 0;
    const banned = user.banned || false;
    const premium = user.premium || false;
    const name = user.name || 'غير مسجل';
    const age = user.age || 'غير مسجل';

    const pushName = m.pushName || numOf(key);
    const phoneNumber = displayPhone(key) || displayPhone(knownPn(key)) || 'غير متاح';

    const nextLevelXp = (() => {
        const levels = [100, 250, 500, 800, 1200, 1700, 2300, 3000, 3800, 4700, 5700, 6800, 8000, 9300, 10700, 12200, 13800, 15500, 17500, 20000];
        return levels[level] || levels[levels.length - 1];
    })();

    const xpProgress = Math.min(100, Math.floor((xp / nextLevelXp) * 100));
    const status = banned ? '🚫 مـحـظـور' : (premium ? '👑 بـريـمـيـوم' : '🟢 عـادي');

    const profilePic = await conn.profilePictureUrl(m.sender, 'image').catch(() => 'https://i.pinimg.com/originals/11/26/97/11269786cdb625c60213212aa66273a9.png');

    const msg = `╭─┈─┈─┈─⟞🎪⟝─┈─┈─┈─╮
┃ *🎭 بـروفـايـل ${pushName} 🎪*
╰─┈─┈─┈─⟞🎭⟝─┈─┈─┈─╯

┃ 📱 *الـرقـم:* ${phoneNumber}${phoneNumber === 'غير متاح' ? '\n┃ 🪪 *مـعـلـومـة:* واتساب مش بيظهر رقمك للبوت، بس حسابك وتسجيلك شغالين عادي' : ''}
┃ 🏷️ *الاسـم:* ${pushName}
┃ 📝 *الاسـم الـمـسـجـل:* ${name}
┃ 📅 *الـعـمـر:* ${age}
┃ 🎭 *الـلـقـب:* ${nameLevel}
┃ 📊 *الـمـسـتـوى:* ${level}
┃ ⭐ *الـنـقـاط:* ${xp} / ${nextLevelXp}
┃ 📈 *الـتـقـدم:* [${'⬜'.repeat(Math.floor(xpProgress / 10))}${'⬛'.repeat(10 - Math.floor(xpProgress / 10))}] ${xpProgress}%
┃ 🍪 *الـكـوكـيـز:* ${cookies}
┃ ⚠️ *الـتـحـذيـرات:* ${warnings}
┃ 🏷️ *الـحـالـة:* ${status}

╭─┈─┈─┈─⟞🎭⟝─┈─┈─┈─╮
┃ *اسـتـمـر فـي الـتـفـاعـل لـتـرفـع مـسـتـواك* 🚀
╰─┈─┈─┈─⟞🤡⟝─┈─┈─┈─╯`;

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
