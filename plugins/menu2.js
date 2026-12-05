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
    [18, 'أخــرى', 'other', '🌹'],
    [19, 'ببجي', 'pubg', '🔫']
];

const getCat = n => CATEGORIES.find(c => c[0] === n);

const getImg = (bot) => {
    const { images } = bot.config.info;
    return Array.isArray(images) ? images[Math.floor(Math.random() * images.length)] : images;
};

const context = () => ({
    externalAdReply: {
        title: "إيرن ييغر 🎪 | Erin Bot",
        body: "بوت واتساب سريع وسهل التعديل",
        sourceUrl: 'https://whatsapp.com/channel/0029Vb8xDV8A2pLCoK6KtH36',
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
    
    if (!selected && !args[0]) {
        const sections = [{
            title: "🌳 ~ الاقـسـام ~ 🪾",
            rows: CATEGORIES.map(c => ({
                title: `${c[0]} ~ ${c[1]} ${c[3]}`,
                description: `اضغط لعرض أوامر قسم ${c[1]}`,
                id: `.${command} ${c[0]}`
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
> *_اختار قسم من القائمة عشان يبعتلك اوامر القسم_*`;
        
        /* القائمة النصية الأول: مضمونة تظهر مهما حصل */
        await conn.sendMessage(m.chat, {
            text: `${menuText}\n\n${CATEGORIES.map(c => `${c[0]} ~ ${c[1]} ${c[3]}`).join('\n')}`,
            mentions: [m.sender],
        }, { quoted: global.reply_status || m });

        /* وبعدها الأزرار التفاعلية: single_select (١٠ صفوف للقسم كحد أقصى) + ٢ quick_reply (الحد ٣ أزرار) */
        const rows = CATEGORIES.map(c => ({
            title: `${c[1]} ${c[3]}`,
            description: `أوامر قسم ${c[1]}`,
            id: `.${command} ${c[0]}`,
        }));
        const splitSections = [];
        for (let i = 0; i < rows.length; i += 10) {
            splitSections.push({
                title: splitSections.length === 0 ? '🌳 ~ الاقـسـام ~ 🪾' : '~ بـاقـي الاقـسـام ~',
                rows: rows.slice(i, i + 10),
            });
        }
        try {
            const { sendInteractive } = await import('../lib/interactive.js');
            const btnArgs = {
                text: 'اختار قسم من الأزرار 👇',
                footer: 'إيرن ييغر 🎪',
                buttons: [
                    { name: 'single_select', params: { title: '🍂✨ الأقسام', sections: splitSections } },
                    { name: 'quick_reply', params: { display_text: '🚀 الأدوات', id: `.${command} 6` } },
                    { name: 'quick_reply', params: { display_text: '🌄 الملصقات', id: `.${command} 3` } },
                ],
                quoted: global.reply_status || m,
            };
            for (const variant of ['plain', 'viewonce']) {
                try {
                    await sendInteractive(conn, m.chat, { ...btnArgs, variant });
                    console.log('[ERIN-MENU] buttons sent', variant);
                    break;
                } catch (e) { console.error('[ERIN-ERR] menu buttons', variant, e?.message); }
            }
        } catch (e) { console.error('[ERIN-ERR] menu buttons', e?.message); }
        return;
    }

    const cat = getCat(selected);
    if (!cat) {
        await conn.sendMessage(m.chat, { text: '*❌ اختار رقم صحيح من 1 لـ 15*', contextInfo: context(m.sender, getImg(bot)) }, { quoted: global.reply_status || m });
        return;
    }

    const cmds = await bot.getAllCommands();
    const categoryCmds = cmds.filter(c => c.category === cat[2]);
    
    if (!categoryCmds.length) {
        await conn.sendMessage(m.chat, { text: '*❌ القسم فاضي*', contextInfo: context(m.sender, getImg(bot)) }, { quoted: global.reply_status || m });
        return;
    }

    const cmdsList = categoryCmds.map(c => `${cat[3]} /${c.usage?.join(`\n${cat[3]} /`)}`).join('\n');

    await conn.sendMessage(m.chat, { text: `
╭─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╮
┃ *⌯︙ قـسـم ${cat[1]} ${cat[3]}*
╰─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╯

${cmdsList}

╭─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╮
┃ *⌯︙Erin ~ ${bot?.config?.info?.nameBot || 'إيرن ييغر'}*
╰─┈─┈─┈─⟞${cat[3]}⟝─┈─┈─┈─╯
> *رَبَّنَا اغْفِرْ لَنَا وَلِإِخْوَانِنَا*`.trim(), contextInfo: context(m.sender, getImg(bot)) }, { quoted: global.reply_status || m });
}

handler.command = ['اوامر'];
export default handler;