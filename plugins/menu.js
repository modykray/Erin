import { usageLines, allCounts, visibleSections } from '../lib/menu_count.js';

const MENU_TIMEOUT = 120000;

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

if (!global.menus) global.menus = {};

const clean = () => {
    const now = Date.now();
    Object.keys(global.menus).forEach(k => {
        if (now - global.menus[k].time > MENU_TIMEOUT) delete global.menus[k];
    });
};

const getImg = (bot) => {
    const { images } = bot.config.info;
    return Array.isArray(images) ? images[Math.floor(Math.random() * images.length)] : images;
};

import fs from 'fs';
let THUMB = null;
try { THUMB = fs.readFileSync(new URL('../assets/menu_full.jpg', import.meta.url)); } catch (e) { console.error('[ERIN-MENU] thumb load failed:', e?.message); }

const context = () => ({
    externalAdReply: {
        title: "إيرن ييغر 🎪 | Erin Bot",
        body: "بوت واتساب سريع وسهل التعديل",
        ...(THUMB ? { thumbnail: THUMB } : {}),
        sourceUrl: 'https://whatsapp.com/channel/0029Vb9ugYq5fM5UhAa4oS2a',
        mediaType: 1,
        renderLargerThumbnail: false
    }
});

const menu = async (m, { conn, bot }) => {
    clean();
    
    const all = await bot.getAllCommands();
    /* أوامر المالك مش بتظهر لحد غير المالك (زي القسم نفسه) */
    let iAmOwner = false;
    try { iAmOwner = typeof globalThis.erinIsOwnerMsg === 'function' ? !!globalThis.erinIsOwnerMsg(m) : !!m.isOwner; } catch {}
    const cmds = all.filter(c => !c.ownerOnly || iAmOwner);
    const cats = {};
    
    cmds.forEach(c => {
        if (!usageLines(c).length) return;
        const cat = c.category || 'other';
        if (!cats[cat]) cats[cat] = [];
        cats[cat].push(c);
    });
    /* عدد أوامر كل قسم: من نفس اللقطة اللي القسم بيتفتح بيها، فمستحيل يخالف القايمة */
    const counts = allCounts(cmds, CATEGORIES);
    /* الأقسام الفاضية مش بتظهر خالص (تلقائي: أي قسم جديد من غير أوامر بيختفي لوحده)،
       والترقيم بيتعمل على اللي ظاهر بس — والربط بين الرقم والقسم بيتخزن مع الرسالة
       نفسها، فمستحيل رقم يفتح قسم تاني. */
    const shown = visibleSections(CATEGORIES, counts);

    const txt = `
رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا الَّذِينَ سَبَقُونَا بِالْإِيمَانِ
وَلَا تَجْعَلْ فِي قُلُوبِنَا غِلًّا لِّلَّذِينَ آمَنُوا رَبَّنَا إِنَّكَ رَءُوفٌ رَّحِيمٌ
╭─┈─┈─┈─⟞🎪⟝─┈─┈─┈─╮
${shown.map(s => `┃ ⌯︙${s.n} ~ *قـسـم ${s.cat[1]} ${s.cat[3]}* (${s.count})`).join('\n')}
╰─┈─┈─┈─⟞🎪⟝─┈─┈─┈─╯
> *رد عـلـي الـرسـالـه بـ رقـم الـقـسـم فـقـط بـدون نـقـطـه*> القناة: https://whatsapp.com/channel/0029Vb9ugYq5fM5UhAa4oS2a
`;

    const msg = await sendBoth(conn, m.chat, txt, 'menu');
    console.log('[ERIN-MENU] sent', msg?.key?.id);
  
    global.menus[msg.key.id] = { cats, list: shown.map(s => s.cat), chatId: m.chat, time: Date.now() };
};

const sendBoth = async (conn, chat, text, tag) => {
    let r;
    if (THUMB && text.length < 1800) {
        try { r = await conn.sendMessage(chat, { image: THUMB, caption: text }, { quoted: global.reply_status }); console.log('[ERIN-SEC] image', tag, chat, r?.key?.id); return r; }
        catch (e) { console.error('[ERIN-ERR] image', tag, e?.message); }
    }
    try { r = await conn.sendMessage(chat, { text }, { quoted: global.reply_status }); console.log('[ERIN-SEC] plain', tag, chat, r?.key?.id); }
    catch (e) { console.error('[ERIN-ERR] plain', tag, e?.message); try { r = await conn.sendMessage(chat, { text }); } catch (e2) { console.error('[ERIN-ERR] plain2', tag, e2?.message); } }
    return r;
};

menu.before = async (m, { conn, bot }) => {
    clean();
    
    const menuData = global.menus[m.quoted?.id];
    if (!menuData) return false;
    const target = menuData.chatId || m.chat;
    console.log('[ERIN-SEC] pick', JSON.stringify({ textLen: String(m.text || '').length, mChat: m.chat, mSender: m.sender, menuChat: menuData.chatId, quoted: m.quoted?.id, target }));
    
    /* الرقم اللي المستخدم شافه هو ترتيب اللي ظاهر في القايمة اللي اتبعتت مع الرسالة دي */
    const n = parseInt(m.text);
    const cat = (menuData.list && menuData.list[n - 1]) || getCat(n);
    if (!cat) {
        await sendBoth(conn, target, '*❌≥ اختار رقم من القائمة بس*', 'badnum');
        return true;
    }
    
    const cmds = menuData.cats[cat[2]];
    if (!cmds?.length) {
        await sendBoth(conn, target, '*❌≥ القسم فاضي*', 'empty');
        return true;
    }
    
    const cmdsList = cmds.map(c => { const u = (Array.isArray(c.usage) ? c.usage : []).filter(x => typeof x === 'string' && x.trim()); return u.length ? `┃${cat[3]} /${u.join(`\n┃${cat[3]} /`)}` : ''; }).filter(Boolean).join('\n');
    
    await sendBoth(conn, target, `
╭─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╮
┃ *⌯︙ قـسـم ${cat[1]} ${cat[3]}*
╰─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╯

${cmdsList}

╭─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╮
┃ *⌯︙Erin ~ ${bot.config.info.nameBot}*
╰─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╯
> *رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا*`.trim(), 'section');
    
    return true;
};

menu.command = ['الاوامر', 'القائمة', 'menu', 'مساعدة', 'مساعده'];
menu.usage = ['الاوامر'];
menu.category = 'info';
export default menu;