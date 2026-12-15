/* .شرح — بحث وشرح في أوامر البوت، محلي بالكامل: مفيش إنترنت ولا AI ولا أي مفتاح.
   بيقرأ سجل الأوامر اللي البوت شايله فعلاً، فلو الأمر مش موجود مش هيدّعي إنه موجود. */
const norm = (s) => String(s || '')
  .normalize('NFKC')
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}_ ]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const namesOf = (c) => {
  const out = [];
  if (Array.isArray(c.command)) out.push(...c.command);
  else if (typeof c.command === 'string') out.push(c.command);
  if (Array.isArray(c.aliases)) out.push(...c.aliases);
  return out.filter((x) => typeof x === 'string' && x);
};

const usageOf = (c) => {
  if (Array.isArray(c.usage)) return c.usage.filter(Boolean).slice(0, 3);
  if (typeof c.usage === 'string' && c.usage) return [c.usage];
  return [];
};

const handler = async (m, { bot, args }) => {
  const q = norm((args || []).join(' '));
  let all = [];
  try { all = (bot?.getAllCommands ? bot.getAllCommands() : []) || []; } catch (e) { all = []; }
  if (!all.length) return m.reply('*❌ مش قادر أقرا قايمة الأوامر دلوقتي*');

  const items = all
    .filter((c) => c && !c.hidden && !(c.command instanceof RegExp))
    .map((c) => ({ names: namesOf(c), usage: usageOf(c), cat: c.category || '' }))
    .filter((x) => x.names.length);

  if (!q) {
    return m.reply(`*📖 شرح الأوامر*\n> اكتب: .شرح كلمه\nمثال: .شرح مسح\n\nعندي ${items.length} أمر في ${new Set(items.map((x) => x.cat)).size} قسم.`);
  }

  const scored = [];
  for (const it of items) {
    const nnames = it.names.map(norm);
    let score = 0;
    if (nnames.some((n) => n === q)) score = 100;
    else if (nnames.some((n) => n.startsWith(q))) score = 70;
    else if (nnames.some((n) => n.includes(q))) score = 50;
    else if (norm(it.usage.join(' ')).includes(q)) score = 30;
    else if (it.cat && norm(it.cat) === q) score = 20;
    if (score) scored.push({ ...it, score });
  }
  scored.sort((a, b) => b.score - a.score);

  if (!scored.length) {
    return m.reply(`*❓ مفيش أمر فيه «${(args || []).join(' ')}»*\n> جرّب كلمة أقصر، أو اكتب .اوامر تشوف الأقسام.`);
  }

  const lines = scored.slice(0, 6).map((x) => {
    const name = x.names[0];
    const extra = x.names.length > 1 ? ` (${x.names.slice(1, 3).join(' / ')})` : '';
    const use = x.usage.length ? x.usage.map((u) => `   ↳ .${u.replace(/^[./]/, '')}`).join('\n') : `   ↳ .${name}`;
    return `• *${name}*${extra}${x.cat ? ` — ${x.cat}` : ''}\n${use}`;
  });

  return m.reply(`*📖 ${scored.length > 6 ? `أول 6 من ${scored.length}` : scored.length} نتيجة*\n\n${lines.join('\n\n')}`);
};

handler.usage = ['شرح', 'شرح مسح'];
handler.category = 'tools';
handler.command = ['شرح'];

export default handler;
