import fs from "fs";
import path from "path";
import { displayMember } from "../lib/member.js";

const group = async (ctx, event, eventType) => {
    try {
        if (!event?.participants) return null;

        const participants = event.participants
            .map(p => (typeof p === 'string' ? p : (p?.phoneNumber || p?.id || p?.lid || '')))
            .filter(Boolean);
        const author = event.author;
        let txt;

        const people = participants.map((j) => displayMember({ chat: event.chat, raw: j }));

        const users = people.length 
            ? people.map((p) => p.text).join(' and ') 
            : 'No users';
        const authorWho = author ? displayMember({ chat: event.chat, raw: author }) : { text: 'Unknown', mentions: [] };
        const authorTag = authorWho.text;
        const mentions = [...new Set([
            ...(author ? [author] : []),
            ...participants,
            ...people.flatMap((p) => p.mentions),
            ...authorWho.mentions,
        ])];

        const messages = {
            add: `♡゙ مـنـور/ه ${users}${authorTag === users ? "" : `\n𝐛𝐲 ${authorTag}`}`,
            remove: `${users} تم إزالته من الجروب${authorTag === users ? "" : `\n𝐛𝐲 ${authorTag}`}`,
            promote: `♡゙ مـبـروك الادمـن ${users}\nby ${authorTag}`,
            demote: `♡゙ بـقـيـت عـضـو خـلاص ${users}\nby ${authorTag}`
        };

        txt = messages[eventType];
        if (!txt) return null;
        
        if (global.db.groups?.[event.chat]?.noWelcome === true) return 9999;
        if (eventType === 'remove' && global.db.groups?.[event.chat]?.noFarewell === true) return 9999;

        const img = ["remove", "add"].includes(eventType) 
            ? (event.userUrl || "https://files.catbox.moe/hm9iq4.jpg") 
            : "https://files.catbox.moe/hm9iq4.jpg";

        await ctx.sock.msgUrl(event.chat, txt, {
            img,
            title: ctx.config?.info.nameBot || "WhatsApp Bot",
            body: "𝐴 𝑠𝑖𝑚𝑝𝑙𝑒 𝑊𝒉𝑎𝑡𝑠𝐴𝑝𝑝 𝑏𝑜𝑡 𝑓𝑜𝑟 𝑏𝑒𝑔𝑖𝑛𝑛𝑒𝑟𝑠, 𝑏𝑦 𝑉𝐸𝑁𝑂𝑀",
            mentions,
            newsletter: {
                name: 'إيرن ييغر',
                jid: globalThis.CH_JID
            },
            big: ["remove", "add"].includes(eventType)
        });

    } catch (e) {
        console.error(e);
    }
    return null;
};

const access = async (msg, checkType, time) => {
    const conn = await msg.client();
    
    const quoted = {
        key: {
            participant: `${msg.sender.split('@')[0]}@s.whatsapp.net`,
            remoteJid: 'status@broadcast',
            fromMe: false,
        },
        message: {
            contactMessage: {
                displayName: `${msg.pushName}`,
                vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${msg.pushName}\nitem1.TEL;waid=${msg.sender.split('@')[0]}:${msg.sender.split('@')[0]}\nEND:VCARD`,
            },
        },
        participant: '0@s.whatsapp.net',
    };
    
    const messages = {
        cooldown: `*♡⏳ استنى ${time || 'بعض كام ثانيه'} ثانية وكمل الأمر ⏳♡*\n⊱⋅ ──────────── ⋅⊰\n> *_لازم تصبر شويه عشان الأمر ده مينفعش فيه الاسبام_*`,
        group: `*♡💠 الأمر ده بيشتغل بس ف الجروبات 💠♡*\n⊱⋅ ──────────── ⋅⊰\n> *_لازم الأمر ده تستخدمه ف جروب فقط ممنوع غير كده_*`,
        admin: `*♡📯 الأمر ده لـ الادمن فقط 📯♡*\n⊱⋅ ──────────── ⋅⊰\n> *_انت مجرد عضو لازم تبقي ادمن يا عضو يا عبد_*`,
        private: `*♡🏷️ الأمر ده في الخاص فقط 🏷️♡*\n⊱⋅ ──────────── ⋅⊰\n> *_الامر ف الخاص بس ياحبيبي_*`,
        botAdmin: `*♡📌 لازم اكون ادمن عشان انقذ الأمر 📌♡*\n⊱⋅ ──────────── ⋅⊰\n> *_حطني ادمن عشان تقدر تستعمل الأمر ده_*`,
        noSub: `*♡🫒 الأمر ده ف البوت الأساسي فقط 🫒♡*\n⊱⋅ ──────────── ⋅⊰\n> *_الأمر ده مش شغال على البوت الأساسي، جربه على البوت الفرعي_*`,
        disabled: `*♡🗃️ الامر متوقف (تحت صيانة) 🗃️♡*\n⊱⋅ ──────────── ⋅⊰\n> *_الامر تحت صيانه قريباً بيشتغل تاني_*`,
        error: `*♡❌ الأمر فيه خطأ، كلم المطورين ❌♡*\n⊱⋅ ──────────── ⋅⊰\n*_اكتب " .المطور " عشان يبعتلك رقم المطور_*`
    };
    
    /* أمر المطورين: سطر واحد صريح (مش كارت طويل ولا رسالة عامة) — أي عضو بيجرّب
       أمر owner بيشوف الرسالة دي وبس، والأمر مابيتنفذش. */
    if (conn && checkType === 'owner') {
        try { await conn.sendMessage(msg.chat, { text: 'الأمر ده للمطورين بس 👑' }, quoted ? { quoted } : undefined); }
        catch (e) { console.log('[ERIN-ERR] owner reply failed', e?.message); }
        return false;
    }

    if (conn && messages[checkType]) {
        if (checkType === 'error') {
            try {
                await conn.sendMessage(msg.chat, { text: messages.error }, quoted ? { quoted } : undefined);
            } catch (e) {
                console.log('[ERIN-ERR] error reply failed', e?.message);
            }
            return false;
        }
        await conn.msgUrl(msg.chat, messages[checkType], {
            img: "https://i.pinimg.com/originals/02/c3/51/02c351dfd4eb72a62f225ce964dc510d.jpg",
            title: "𝐀𝐥𝐞𝐫𝐭𝐬 | 𝐖𝐚𝐫𝐧𝐢𝐧𝐠𝐬",
            body: "𝐵𝑜𝑡 𝑎𝑙𝑒𝑟𝑡𝑠: 𝑅𝑒𝑎𝑑 𝑡𝒉𝑒 𝑚𝑒𝑠𝑠𝑎𝑔𝑒 𝑡𝑜 𝑙𝑒𝑎𝑟𝑛 𝑚𝑜𝑟𝑒",
            newsletter: {
                name: 'إيرن ييغر',
                jid: globalThis.CH_JID
            },
            big: false
        }, quoted);
        return false;  
    }
    return null;  
};

export { access, group };