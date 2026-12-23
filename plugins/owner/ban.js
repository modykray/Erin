import { toPn } from '../../lib/member.js';
import fs from 'fs';
import path from 'path';

const ff = async (m, { conn, text, command }) => {
    let target = m.mentionedJid?.[0] || m.quoted?.sender;

    if (!target && text?.includes('@')) {
        target = text.replace('@', '') + '@s.whatsapp.net';
    }

    if (!target) {
        return m.reply(`*~ 💙 منشن شخص مثل /${command} @${m.sender.split('@')[0]} ❤️ ~*`);
    }

    let jid = target;
    try { jid = (await toPn(conn, m, target)) || target; } catch { jid = target; }

    /* الحظر بيتخزن على الـ lid وعلى رقم الموبايل، لأن الرد في الجروبات بيوصل بالـ lid */
    const keys = [...new Set([jid, target].filter(Boolean))];

    global.db.users ??= {};

    const isUnban = command === "فك_حظر" || command === "الغاء_الحظر";

    if (isUnban) {
        let cleared = 0;
        for (const k of keys) {
            if (global.db.users[k]?.banned) { delete global.db.users[k].banned; cleared++; }
        }
        if (cleared) {
            console.log('[ERIN-BAN] unban', keys.join(' | '));
            await conn.sendMessage(m.chat, {
                text: `*✅ ~تم فك حظر @${target.split('@')[0]}*\n> *_دلوقت يقدر يكلم البوت عادي_*`,
                mentions: [target]
            });
        } else {
            m.reply(`*❌ ~هذا المستخدم ليس محظوراً*`);
        }
        return;
    }

    for (const k of keys) {
        global.db.users[k] ??= {};
        global.db.users[k].banned = true;
    }
    console.log('[ERIN-BAN] ban', keys.join(' | '));
    await conn.sendMessage(m.chat, {
        text: `*✅ ~تم حظر @${target.split('@')[0]}*\n> *_مش هيعرف يكلم البوت تاني_*`,
        mentions: [target]
    });
};

ff.usage = ["حظر", "فك_حظر"];
ff.category = "owner";
ff.command = ["حظر", "فك_حظر", "الغاء_الحظر"];
ff.owner = true;

ff.noSub = true;
export default ff;