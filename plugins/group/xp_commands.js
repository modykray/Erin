/* أوامر النقط: .نقط (تشغيل/إيقاف للمشرف) و .مستواي و .توب_اسبوع و .توب_شهر
   و .اخفاء_نقط / .اظهار_نقط للعضو، و .لغة للتفضيل الشخصي.
   التتبع مقفول افتراضياً في كل جروب، والتخزين أعداد بس. */
import { getUser, numOf } from '../../lib/member.js';
import { rankFor, levelIndexFor, nextLevelXp, LEVELS } from '../../lib/levels.js';
import {
  award, xpOf, topWeek, topMonth, weekKey, monthKey, getLang, setLang,
  isEnabled, setEnabled, isOptedOut, setOptOut, resetGroup,
} from '../../lib/group_xp.js';

const T = {
  ar: {
    groupOnly: '*الأمر ده للجروبات بس* 🙂',
    myTitle: '🎖️ *نقطك في الجروب ده*',
    xp: 'النقط',
    rank: 'الرتبة',
    next: 'اللي جاي',
    toGo: 'فاضل',
    pts: 'نقطة',
    pos: 'ترتيبك',
    off: 'النقط مقفولة في الجروب ده',
    offHint: '> مشرف الجروب يكتب *.نقط تفعيل* لو عايز يشغّلها',
    hidden: 'انت مخفي من العدّ والترتيب',
    hiddenHint: '> ترجع بـ*.اظهار_نقط*',
    weekTitle: '📅 *ترتيب الأسبوع*',
    monthTitle: '🗓️ *ترتيب الشهر*',
    empty: 'لسه محدش جمع نقط في الفترة دي',
    footerWeek: '> بيتجدد كل أسبوع · نقطة لكل رسالة',
    footerMonth: '> بيتجدد كل شهر · نقطة لكل رسالة',
    langTitle: '🌐 *اللغة*',
    langNow: 'لغتك الحالية',
    langHow: 'غيّرها بـ: *.لغة عربي* أو *.لغة english*',
    langSet: 'اتغيرت لغتك',
    adminOnly: '*الأمر ده للمشرفين بس*',
    statusOn: 'النقط *مفعّلة* في الجروب ده',
    statusOff: 'النقط *مقفولة* في الجروب ده (الافتراضي)',
    notice: 'اللي بيتسجل: نقطة لكل رسالة، بحد أقصى نقطة كل دقيقة لنفس الشخص.\nاللي بيظهر: اسمك وعدد نقطك في الترتيب — *مفيش أي نص رسالة بيتخزن*.\nاللي مش عايز يظهر: *.اخفاء_نقط*',
    turnedOn: 'تم تشغيل النقط في الجروب',
    turnedOff: 'تم إيقاف النقط في الجروب',
    reset: 'تم تصفير نقط الجروب',
    optOut: 'خلاص، انت مخفي من العدّ والترتيب',
    optIn: 'رجعت للعدّ والترتيب تاني',
    hintToggle: '> للتفعيل: *.نقط تفعيل* · للإيقاف: *.نقط ايقاف* · للتصفير: *.نقط تصفير*',
  },
  en: {
    groupOnly: '*Group only* 🙂',
    myTitle: '🎖️ *Your XP in this group*',
    xp: 'XP',
    rank: 'Rank',
    next: 'Next',
    toGo: 'left',
    pts: 'XP',
    pos: 'Position',
    off: 'XP tracking is off in this group',
    offHint: '> A group admin can enable it with *.نقط تفعيل*',
    hidden: 'You are hidden from counting and leaderboards',
    hiddenHint: '> Come back with *.اظهار_نقط*',
    weekTitle: '📅 *Weekly leaderboard*',
    monthTitle: '🗓️ *Monthly leaderboard*',
    empty: 'No XP collected in this period yet',
    footerWeek: '> Resets weekly · 1 XP per message',
    footerMonth: '> Resets monthly · 1 XP per message',
    langTitle: '🌐 *Language*',
    langNow: 'Your current language',
    langHow: 'Change it with: *.لغة عربي* or *.لغة english*',
    langSet: 'Your language was updated',
    adminOnly: '*Admins only*',
    statusOn: 'XP tracking is *on* in this group',
    statusOff: 'XP tracking is *off* in this group (default)',
    notice: 'What is stored: 1 XP per message, at most 1 per minute per person.\nWhat is shown: your name and XP count in the leaderboard — *no message text is stored*.\nTo opt out: *.اخفاء_نقط*',
    turnedOn: 'XP tracking enabled for this group',
    turnedOff: 'XP tracking disabled for this group',
    reset: 'Group XP counters cleared',
    optOut: 'Done, you are hidden from counting and leaderboards',
    optIn: 'You are back in counting and leaderboards',
    hintToggle: '> Enable: *.نقط تفعيل* · Disable: *.نقط ايقاف* · Reset: *.نقط تصفير*',
  },
};

const isGroup = (m) => String(m.chat || '').endsWith('@g.us');
const t = (m) => T[getLang(m.sender)];

/* ===== .نقط — حالة + تشغيل/إيقاف/تصفير ===== */
const statusHandler = async (m, { args }) => {
  if (!isGroup(m)) return m.reply(t(m).groupOnly);
  const L = t(m);
  const arg = String((args || [])[0] || '').trim();
  const isAdmin = Boolean(m.isAdmin || m.isOwner);
  const on = isEnabled(m.chat);

  if (!arg) {
    return m.reply(`${on ? L.statusOn : L.statusOff}\n\n${L.notice}${isAdmin ? `\n\n${L.hintToggle}` : ''}`);
  }
  if (!isAdmin) return m.reply(L.adminOnly);

  if (arg === 'تفعيل' || arg === 'on') {
    setEnabled(m.chat, true);
    console.log('[ERIN-XP] on', m.chat);
    return m.reply(`${L.turnedOn}\n\n${L.notice}`);
  }
  if (arg === 'ايقاف' || arg === 'إيقاف' || arg === 'off') {
    setEnabled(m.chat, false);
    console.log('[ERIN-XP] off', m.chat);
    return m.reply(L.turnedOff);
  }
  if (arg === 'تصفير' || arg === 'reset') {
    const n = resetGroup(m.chat);
    console.log('[ERIN-XP] reset', m.chat, n);
    return m.reply(L.reset);
  }
  return m.reply(L.hintToggle);
};

/* ===== .مستواي ===== */
const myLevel = async (m) => {
  if (!isGroup(m)) return m.reply(t(m).groupOnly);
  const L = t(m);
  if (!isEnabled(m.chat)) return m.reply(`${L.off}\n${L.offHint}`);
  if (isOptedOut(m.sender)) return m.reply(`${L.hidden}\n${L.hiddenHint}`);
  const xp = xpOf(m.chat, m.sender);
  const idx = levelIndexFor(xp);
  const rank = rankFor(xp);
  const nextMin = nextLevelXp(idx);
  const nextName = LEVELS[idx + 1]?.name || '';
  const week = topWeek(m.chat, 500);
  const pos = week.findIndex((r) => numOf(r.jid) === numOf(m.sender)) + 1;
  return m.reply([
    L.myTitle,
    '',
    `*${L.xp}:* ${xp}`,
    `*${L.rank}:* ${rank}`,
    nextName ? `*${L.next}:* ${nextName} — ${L.toGo} ${Math.max(0, nextMin - xp)} ${L.pts}` : '',
    pos ? `*${L.pos}:* #${pos}` : '',
  ].filter(Boolean).join('\n'));
};

/* ===== الترتيب ===== */
const board = (kind) => async (m, { conn }) => {
  if (!isGroup(m)) return m.reply(t(m).groupOnly);
  const L = t(m);
  if (!isEnabled(m.chat)) return m.reply(`${L.off}\n${L.offHint}`);
  const rows = kind === 'week' ? topWeek(m.chat, 10) : topMonth(m.chat, 10);
  const title = kind === 'week' ? L.weekTitle : L.monthTitle;
  const period = kind === 'week' ? weekKey() : monthKey();
  if (!rows.length) return m.reply(`${title}\n\n${L.empty}`);
  const medals = ['🥇', '🥈', '🥉'];
  const body = rows.map((r, i) => `${medals[i] || `${i + 1}.`} @${numOf(r.jid)} — *${r.n}*`).join('\n');
  return conn.sendMessage(
    m.chat,
    { text: `${title} (${period})\n\n${body}\n\n${kind === 'week' ? L.footerWeek : L.footerMonth}`, mentions: rows.map((r) => r.jid) },
    { quoted: m }
  );
};

/* ===== إخفاء/إظهار العضو ===== */
const hideHandler = async (m) => {
  if (!isGroup(m)) return m.reply(t(m).groupOnly);
  const L = t(m);
  setOptOut(m.sender, true);
  return m.reply(L.optOut);
};
const showHandler = async (m) => {
  if (!isGroup(m)) return m.reply(t(m).groupOnly);
  const L = t(m);
  setOptOut(m.sender, false);
  return m.reply(L.optIn);
};

/* ===== .لغة ===== */
const langHandler = async (m, { args }) => {
  const want = String((args || [])[0] || '').trim().toLowerCase();
  if (!want) {
    const L = t(m);
    return m.reply(`${L.langTitle}\n\n${L.langNow}: *${getLang(m.sender) === 'en' ? 'English' : 'العربية'}*\n${L.langHow}`);
  }
  const en = ['english', 'en', 'انجليزي', 'إنجليزي'];
  const ar = ['عربي', 'عربية', 'عربى', 'ar', 'arabic'];
  if (!en.includes(want) && !ar.includes(want)) return m.reply(t(m).langHow);
  const v = setLang(m.sender, en.includes(want) ? 'en' : 'ar');
  const L = T[v];
  return m.reply(`${L.langTitle}\n\n${L.langSet}: *${v === 'en' ? 'English' : 'العربية'}*`);
};

const weekHandler = board('week');
const monthHandler = board('month');

statusHandler.usage = ['نقط', 'نقط تفعيل'];
statusHandler.category = 'group';
statusHandler.command = ['نقط', 'xp'];

myLevel.usage = ['مستواي'];
myLevel.category = 'group';
myLevel.command = ['مستواي', 'رتبتي', 'myrank'];

weekHandler.usage = ['توب_اسبوع'];
weekHandler.category = 'group';
weekHandler.command = ['توب_اسبوع', 'توب_الأسبوع', 'weekly'];

monthHandler.usage = ['توب_شهر'];
monthHandler.category = 'group';
monthHandler.command = ['توب_شهر', 'توب_الشهر', 'monthly'];

hideHandler.usage = ['اخفاء_نقط'];
hideHandler.category = 'group';
hideHandler.command = ['اخفاء_نقط'];

showHandler.usage = ['اظهار_نقط'];
showHandler.category = 'group';
showHandler.command = ['اظهار_نقط'];

langHandler.usage = ['لغة', 'لغة english'];
langHandler.category = 'other';
langHandler.command = ['لغة', 'lang'];

export default [statusHandler, myLevel, weekHandler, monthHandler, hideHandler, showHandler, langHandler];
