/* .مستواي و .توب_اسبوع و .توب_شهر و .لغة
   النقط بتتجمّع عددي بس (lib/xp.js) — مفيش أي محتوى رسايل متخزّن.
   الرتب من lib/levels.js، والنقط الكلية في سجل العضو. */
import { getUser, knownName, numOf } from '../../lib/member.js';
import { rankFor, levelIndexFor, nextLevelXp, LEVELS } from '../../lib/levels.js';
import { topWeek, topMonth, weekKey, monthKey, getLang, setLang } from '../../lib/xp.js';

const T = {
  ar: {
    myTitle: '🎖️ *رتبتك*',
    xp: 'النقط',
    rank: 'الرتبة',
    next: 'اللي جاي',
    toGo: 'فاضل',
    pts: 'نقطة',
    pos: 'ترتيبك في الجروب',
    weekTitle: '📅 *ترتيب الأسبوع*',
    monthTitle: '🗓️ *ترتيب الشهر*',
    empty: 'لسه محدش جمع نقط في الفترة دي',
    footerWeek: '> بيتجدد كل أسبوع، ونقطة لكل رسالة',
    footerMonth: '> بيتجدد كل شهر، ونقطة لكل رسالة',
    groupOnly: '*الأمر ده للجروبات بس* 🙂',
    langTitle: '🌐 *اللغة*',
    langNow: 'لغتك الحالية',
    langHow: 'غيّرها بـ: *.لغة عربي* أو *.لغة english*',
    langSet: 'اتغيرت لغتك',
  },
  en: {
    myTitle: '🎖️ *Your rank*',
    xp: 'XP',
    rank: 'Rank',
    next: 'Next',
    toGo: 'left',
    pts: 'XP',
    pos: 'Your position in this group',
    weekTitle: '📅 *Weekly leaderboard*',
    monthTitle: '🗓️ *Monthly leaderboard*',
    empty: 'No XP collected in this period yet',
    footerWeek: '> Resets weekly, 1 XP per message',
    footerMonth: '> Resets monthly, 1 XP per message',
    groupOnly: '*Group only* 🙂',
    langTitle: '🌐 *Language*',
    langNow: 'Your current language',
    langHow: 'Change it with: *.لغة عربي* or *.لغة english*',
    langSet: 'Your language was updated',
  },
};

const isGroup = (m) => String(m.chat || '').endsWith('@g.us');

const myLevel = async (m, { conn }) => {
  if (!isGroup(m)) return m.reply(T[getLang(m.sender)].groupOnly);
  const { key, user } = await getUser(m, conn);
  const lang = getLang(m.sender);
  const t = T[lang];
  const xp = Number(user?.xp || 0);
  const rank = rankFor(xp);
  const idx = levelIndexFor(xp);
  const nextMin = nextLevelXp(idx);
  const nextName = LEVELS[idx + 1]?.name || '';
  const week = topWeek(m.chat, 500);
  const pos = week.findIndex((r) => numOf(r.jid) === numOf(key)) + 1;
  const lines = [
    t.myTitle,
    '',
    `*${t.xp}:* ${xp}`,
    `*${t.rank}:* ${rank}`,
    nextName ? `*${t.next}:* ${nextName} — ${t.toGo} ${Math.max(0, nextMin - xp)} ${t.pts}` : '',
    pos ? `*${t.pos}:* #${pos}` : '',
  ].filter(Boolean);
  return m.reply(lines.join('\n'));
};

const weekHandler = async (m, { conn }) => {
  if (!isGroup(m)) return m.reply(T[getLang(m.sender)].groupOnly);
  const lang = getLang(m.sender);
  const t = T[lang];
  const rows = topWeek(m.chat, 10);
  const title = t.weekTitle;
  if (!rows.length) return m.reply(`${title}\n\n${t.empty}`);
  const medals = ['🥇', '🥈', '🥉'];
  const body = rows.map((r, i) => `${medals[i] || `${i + 1}.`} @${numOf(r.jid)} — *${r.n}*`).join('\n');
  return conn.sendMessage(
    m.chat,
    { text: `${title} (${weekKey()})\n\n${body}\n\n${t.footerWeek}`, mentions: rows.map((r) => r.jid) },
    { quoted: m }
  );
};

const monthHandler = async (m, { conn }) => {
  if (!isGroup(m)) return m.reply(T[getLang(m.sender)].groupOnly);
  const lang = getLang(m.sender);
  const t = T[lang];
  const rows = topMonth(m.chat, 10);
  const title = t.monthTitle;
  if (!rows.length) return m.reply(`${title}\n\n${t.empty}`);
  const medals = ['🥇', '🥈', '🥉'];
  const body = rows.map((r, i) => `${medals[i] || `${i + 1}.`} @${numOf(r.jid)} — *${r.n}*`).join('\n');
  return conn.sendMessage(
    m.chat,
    { text: `${title} (${monthKey()})\n\n${body}\n\n${t.footerMonth}`, mentions: rows.map((r) => r.jid) },
    { quoted: m }
  );
};

const langHandler = async (m, { args }) => {
  const want = String((args || [])[0] || '').trim().toLowerCase();
  if (!want) {
    const lang = getLang(m.sender);
    const t = T[lang];
    return m.reply(`${t.langTitle}\n\n${t.langNow}: *${lang === 'en' ? 'English' : 'العربية'}*\n${t.langHow}`);
  }
  const en = ['english', 'en', 'انجليزي', 'إنجليزي', 'english.'];
  const ar = ['عربي', 'عربية', 'ar', 'arabic', 'عربى'];
  if (!en.includes(want) && !ar.includes(want)) {
    const t = T[getLang(m.sender)];
    return m.reply(t.langHow);
  }
  const v = setLang(m.sender, en.includes(want) ? 'en' : 'ar');
  const t = T[v];
  return m.reply(`${t.langTitle}\n\n${t.langSet}: *${v === 'en' ? 'English' : 'العربية'}*`);
};

myLevel.usage = ['مستواي'];
myLevel.category = 'group';
myLevel.command = ['مستواي', 'رتبتي', 'myrank'];

weekHandler.usage = ['توب_اسبوع'];
weekHandler.category = 'group';
weekHandler.command = ['توب_اسبوع', 'توب_الأسبوع', 'weekly'];

monthHandler.usage = ['توب_شهر'];
monthHandler.category = 'group';
monthHandler.command = ['توب_شهر', 'توب_الشهر', 'monthly'];

langHandler.usage = ['لغة', 'لغة english'];
langHandler.category = 'other';
langHandler.command = ['لغة', 'lang'];

export default [myLevel, weekHandler, monthHandler, langHandler];
