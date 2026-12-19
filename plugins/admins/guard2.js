/* أوامر الحماية: كل أمر بيفتح/يقفل حماية معيّنة في الجروب ده بس، والحالة على القرص.
   للمشرفين (أو المالك)، ولازم البوت يكون مشرف عشان يقدر يمسح.
   الأوامر: .منع_الوسائط .منع_المستندات .منع_الملصقات .منع_روابط_واتس .منع_الحالة .منع_الكلمات
            .اضافة_كلمة .حذف_كلمة .قائمة_الكلمات
   (منع كل الروابط موجود بالفعل في .رابط ومش بنعمله نسخة تانية.) */
import { parseToggle, noteFor } from '../../lib/toggle_card.js';
import * as G from '../../lib/group_guard.js';

const isAdmin = async (m, S) => (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await S.isGroupAdmin(m));

const card = async (conn, m, { title, on, onId, offId, note, extra }) => {
  const { toggleCard } = await import('../../lib/toggle_card.js');
  return toggleCard(conn, m, { title, emoji: '🛡️', on, onId, offId, note, extra });
};

const flagHandler = (flag, cmd, extra) => {
  const handler = async (m, ctx) => {
    const chat = String(m.chat || '');
    if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
    const S = globalThis.erinSwear;
    if (!S) return m.reply('*❌ الخدمة مش جاهزة دلوقتي، جرب بعد شوية*');
    if (!(await isAdmin(m, S))) return m.reply('*🔒 الأمر ده للمشرفين بس*');

    const args = (ctx && ctx.args) || [];
    const want = parseToggle(args[0]);
    const before = G.isOn(chat, flag);
    if (want === true && !before) {
      let botAdmin = false;
      try { botAdmin = await S.botIsAdmin(chat); } catch {}
      if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أقدر أمسح الرسائل. ارفعني مشرف وجرب تاني*');
      G.setFlag(chat, flag, true);
    } else if (want === false && before) {
      G.setFlag(chat, flag, false);
    }
    return card(ctx.conn, m, {
      title: G.LABELS[flag],
      on: G.isOn(chat, flag),
      onId: `.${cmd} تفعيل`,
      offId: `.${cmd} ايقاف`,
      note: noteFor(G.isOn(chat, flag), before, G.LABELS[flag]),
      extra,
    });
  };
  handler.usage = [cmd, `${cmd} تفعيل`, `${cmd} ايقاف`];
  handler.category = 'admin';
  handler.command = [cmd];
  return handler;
};

const wordsHandler = async (m, ctx) => {
  const chat = String(m.chat || '');
  if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  if (!S) return m.reply('*❌ الخدمة مش جاهزة دلوقتي*');
  if (!(await isAdmin(m, S))) return m.reply('*🔒 الأمر ده للمشرفين بس*');
  const args = (ctx && ctx.args) || [];
  const want = parseToggle(args[0]);
  const before = G.isOn(chat, 'words');
  if (want === true && !before) G.setFlag(chat, 'words', true);
  else if (want === false && before) G.setFlag(chat, 'words', false);
  const n = G.words(chat).length;
  return card(ctx.conn, m, {
    title: 'منع الكلمات',
    on: G.isOn(chat, 'words'),
    onId: '.منع_الكلمات تفعيل',
    offId: '.منع_الكلمات ايقاف',
    note: noteFor(G.isOn(chat, 'words'), before, 'منع الكلمات'),
    extra: `عدد الكلمات المسجلة: ${n}\n> ضيف بـ*.اضافة_كلمة <كلمة>* وشوف القايمة بـ*.قائمة_الكلمات*`,
  });
};

const addWord = async (m, ctx) => {
  const chat = String(m.chat || '');
  if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  if (!(await isAdmin(m, S))) return m.reply('*🔒 الأمر ده للمشرفين بس*');
  const w = String(((ctx && ctx.args) || []).join(' ')).trim();
  if (!w) return m.reply('*.اضافة_كلمة* اكتب الكلمة بعد الأمر');
  if (w.length > 40) return m.reply('*الكلمة طويلة، خليها ٤٠ حرف أو أقل*');
  const added = G.addWord(chat, w);
  if (!added) return m.reply('*❌ الكلمة قصيرة أو القايمة وصلت ١٠٠ كلمة*');
  return m.reply(`✅ اتضافت: *${added}*\n> عشان تتنفذ، فعّل *.منع_الكلمات تفعيل*`);
};

const delWord = async (m, ctx) => {
  const chat = String(m.chat || '');
  if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  if (!(await isAdmin(m, S))) return m.reply('*🔒 الأمر ده للمشرفين بس*');
  const w = String(((ctx && ctx.args) || []).join(' ')).trim();
  if (!w) return m.reply('*.حذف_كلمة* اكتب الكلمة بعد الأمر');
  return m.reply(G.delWord(chat, w) ? `🗑️ اتمسحت: *${w}*` : '❌ الكلمة دي مش في القايمة');
};

const listWords = async (m) => {
  const chat = String(m.chat || '');
  if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const list = G.words(chat);
  if (!list.length) return m.reply('*مفيش كلمات مسجلة في الجروب ده*');
  return m.reply(`*🚫 كلمات ممنوعة (${list.length}):*\n${list.map((w, i) => `${i + 1}) ${w}`).join('\n')}`);
};

const add = (h, cmd, usage) => { h.usage = [usage || cmd]; h.category = 'admin'; h.command = [cmd]; return h; };

export default [
  flagHandler('media', 'منع_الوسائط', 'أي صورة أو فيديو أو فويس بيتمسح. المشرفين مستثنين.'),
  flagHandler('docs', 'منع_المستندات', 'أي ملف/مستند بيتمسح. المشرفين مستثنين.'),
  flagHandler('stickers', 'منع_الملصقات', 'أي ملصق بيتمسح. المشرفين مستثنين.'),
  flagHandler('walinks', 'منع_روابط_واتس', 'روابط جروبات/قنوات واتساب بس هي اللي بتتمسح.'),
  flagHandler('status', 'منع_الحالة', 'منشن الحالة ورسايلها بتتمسح.'),
  add(wordsHandler, 'منع_الكلمات'),
  add(addWord, 'اضافة_كلمة', 'اضافة_كلمة'),
  add(delWord, 'حذف_كلمة', 'حذف_كلمة'),
  add(listWords, 'قائمة_الكلمات', 'قائمة_الكلمات'),
];
