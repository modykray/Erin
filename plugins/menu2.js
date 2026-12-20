import fs from 'fs';
import { sendCircle } from '../lib/circle.js';
import { commandLines, sectionCount, visibleSections } from '../lib/menu_count.js';
const CATEGORIES = [
    [1, 'التـحـمـيـل', 'downloads', '📂'],
    [2, 'الـمـجـمـوعـات', 'group', '🐞'],
    [3, 'الـمـلـصـقـات', 'sticker', '🌄'],
    [4, 'الـمـطـوريـن', 'owner', '🇩🇪'],
    [5, 'امـثـلـه', 'example', '✳️'],
    [6, 'الـادوات', 'tools', '🚀'],
    [7, 'الـبـحـث', 'search', '🌐'],
    [8, 'الادمــن', 'admin', '👨🏻‍⚖️'],
    [9, 'الالــعـاب', 'games', '🎮'],
    [10, 'الچيف', 'gif', '✴️'],
    [11, 'الـبــنـك', 'bank', '💰'],
    [12, 'الـذكـاء الاصـطـنـاعـي', 'ai', '🤖'],
    [13, 'الـبـوتـات الـفـرعـي', 'sub', '♥️'],
    [14, 'مـعـلومـات الـبـوت', 'info', '🗃️'],
    [15, 'الـالــقــاب', 'nicknames', '🫯'],
    [16, 'الـلـوجـوهــات', 'logos', '🎡'],
    [17, 'تـغـيـر الاصـوات', 'voices', '📢'],
    [18, 'أدوات مفيدة', 'other', '🌹'],
    [19, 'ببجي', 'pubg', '🔫'],
    [20, 'الميديا', 'media', '🎬'],
    [21, 'الـمـغـامـرة', 'rpg', '🎲']
];

const getCat = n => CATEGORIES.find(c => c[0] === n);

/* صورة رسالة البداية — من assets/erin-bot.jpg (نفس الصورة اللي بيستخدمها الترحيب) */
const MENU_IMAGE = new URL('../assets/erin-bot.jpg', import.meta.url);
let menuImageCache = null;
const menuImage = () => (menuImageCache ??= fs.readFileSync(MENU_IMAGE));
try { const st = fs.statSync(MENU_IMAGE); console.log('[ERIN-MENU-IMG] ok', st.size); } catch (e) { console.error('[ERIN-MENU-IMG] missing', e?.message); }

const getImg = (bot) => {
    const { images } = bot.config.info;
    return Array.isArray(images) ? images[Math.floor(Math.random() * images.length)] : images;
};

const context = () => ({
    externalAdReply: {
        title: "إيرن ييغر 🎪 | Erin Bot",
        body: "بوت واتساب سريع وسهل التعديل",
        sourceUrl: 'https://whatsapp.com/channel/0029Vb9ugYq5fM5UhAa4oS2a',
        mediaType: 1,
        renderLargerThumbnail: false
    }
});

async function handler(m, { conn, bot, command, args }) {
    const selected = parseInt(args[0]);
    const now = new Date();
    const uptimeSeconds = process.uptime();
const hours = Math.floor(uptimeSeconds / 3600);
const minutes = Math.floor((uptimeSeconds % 3600) / 60);
const seconds = Math.floor(uptimeSeconds % 60);
const uptimeFormatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const date = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    const time = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    
    /* الأوامر بتتجاب مرة واحدة هنا فوق، عشان قايمة الأقسام والقسم نفسه يعدّوا من نفس اللقطة
       (ولو الأرقام اتعدّت من نداء تاني، ممكن تختلف لو الأوامر اتغيرت في النص). */
    const cmds = await bot.getAllCommands();
    /* أوامر المالك (ownerOnly) مش بتظهر في القائمة لحد غير المالك */
    let iAmOwner = false;
    try { iAmOwner = typeof globalThis.erinIsOwnerMsg === 'function' ? !!globalThis.erinIsOwnerMsg(m) : !!m.isOwner; } catch {}
    const countOf = (key) => sectionCount(cmds, key, { fallbackNames: true, isOwner: iAmOwner });
    /* الأقسام الفاضية مش بتظهر خالص، والترقيم على اللي ظاهر بس — والاختيار بيرجع لنفس
       الليستة المفلترة، فالرقم مايفتحش قسم تاني. */
    const shownSections = visibleSections(CATEGORIES, Object.fromEntries(CATEGORIES.map(c => [c[2], countOf(c[2])])));
    const shownCats = shownSections.map(s => s.cat);

    if (!selected && !args[0]) {
        const sections = [{
            title: "🌳 ~ الاقـسـام ~ 🪾",
            rows: shownSections.map(s => ({
                title: `${s.n} ~ ${s.cat[1]} ${s.cat[3]} (${s.count})`,
                description: `اضغط لعرض أوامر قسم ${s.cat[1]}`,
                id: `.${command} ${s.n}`
            }))
        }];

        const menuText = `
رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا الَّذِينَ سَبَقُونَا بِالْإِيمَانِ
وَلَا تَجْعَلْ فِي قُلُوبِنَا غِلًّا لِّلَّذِينَ آمَنُوا رَبَّنَا إِنَّكَ رَءُوفٌ رَّحِيمٌ
╭─┈─┈─┈─⟞🎪⟝─┈─┈─┈─╮
┃ ⌯🍂︙ اهـلا → *[ @${m.sender.split("@")[0]} ]*
┃ ⌯🚀︙ الـتشـغـيـل → ${uptimeFormatted}
┃ ⌯👾︙ الـتـاريـخ → ${date} - ${time}
╰─┈─┈─┈─⟞🎪⟝─┈─┈─┈─╯
> *_اختار قسم من القائمة عشان يبعتلك اوامر القسم_*
> القناة: https://whatsapp.com/channel/0029Vb9ugYq5fM5UhAa4oS2a`;
        
        await conn.sendButtonNormal(m.chat, {
            media: menuImage(),
            mediaType: 'image',
            caption: menuText,
            buttons: [{
                name: "single_select",
                params: {
                    title: "🍂✨",
                    sections: sections
                }
            }],
            mentions: [m.sender],
            newsletter: {
                name: 'إيرن ييغر',
                jid: globalThis.CH_JID
            }
        }, global.reply_status);
        /* الدايرة اللي مع المنيو: تتبعت بعد المنيو على طول. مفيش أصل متسجل = مفيش دايرة ومفيش أي خطأ. */
        try { await sendCircle(conn, m.chat, global.reply_status || m); } catch (e) { console.log('[ERIN-CIRCLE] hook-fail', String(e?.message || e).slice(0, 80)); }
        return;
    }

    const cat = shownCats[selected - 1] || getCat(selected);
    if (!cat) {
        await conn.sendMessage(m.chat, { text: `*❌ اختار رقم صحيح من 1 لـ ${shownCats.length}*` }, { quoted: global.reply_status || m, keepLid: true });
        return;
    }

    const categoryCmds = cmds.filter(c => c.category === cat[2]).filter(c => !c.ownerOnly || iAmOwner);
    
    if (!categoryCmds.length) {
        await conn.sendMessage(m.chat, { text: '*❌ القسم فاضي*' }, { quoted: global.reply_status || m, keepLid: true });
        return;
    }

    /* لو أمر مالوش usage بنعرض أسماءه الحقيقية — مفيش /undefined في القايمة */
    const namesOf = (c) => commandLines(c);
    const cmdsList = categoryCmds
      .map(namesOf)
      .filter((arr) => arr.length)
      .map(arr => `${cat[3]} /${arr.join(`\n${cat[3]} /`)}`)
      .join('\n');

    await conn.sendMessage(m.chat, { text: cmdsList }, { quoted: global.reply_status || m, keepLid: true });
}

handler.command = ['اوامر'];
handler.usage = ['اوامر'];
handler.category = 'info';
export default handler;