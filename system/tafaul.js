import fs from 'fs';
import { pickEmoji } from './emojis.js';
import { awardXp } from '../lib/xp.js';

/* لعبة تفاعل: البوت بيبعت إيموجي، أول واحد يعمل رياكشن بيه ياخد 10 نقط، والجولة الكبيرة 200 نقطة */
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const FILE = DATA_DIR + '/erin_tafaul.json';
let scores = {};
try { scores = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { scores = {}; }
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(scores)); } catch (e) { console.error('[ERIN-ERR] tafaul save', e?.message); } };

const WIN_PTS = 200;
const ROUND_PTS = 10;
const ROUND_MS = 60000;
const rounds = new Map(); // chat -> { msgId, emoji, startedAt, timer, done }

const num = (j) => String(j || '').split(':')[0].split('@')[0];
const medal = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;

export const activeRound = (chat) => rounds.get(chat) || null;

export const startRound = async (conn, chat, m) => {
  const cur = rounds.get(chat);
  if (cur && !cur.done) return { ok: false, reason: 'busy', emoji: cur.emoji };
  const emoji = pickEmoji();
  const sent = await conn.sendMessage(chat, { text: emoji });
  const msgId = sent?.key?.id;
  const round = { msgId, emoji, startedAt: Date.now(), done: false, timer: null };
  round.timer = setTimeout(() => {
    const r = rounds.get(chat);
    if (!r || r.done || r.msgId !== msgId) return;
    r.done = true;
    rounds.delete(chat);
    try {
      conn.sendMessage(chat, { text: `⏱️ محدش لحق يعمل رياكشن *${r.emoji}* في الوقت.\n> اكتب *تفاعل* تاني لجولة جديدة` });
    } catch (e) { console.error('[ERIN-ERR] tafaul timeout', e?.message); }
  }, ROUND_MS);
  try { if (round.timer.unref) round.timer.unref(); } catch {}
  rounds.set(chat, round);
  console.log('[ERIN-TAF] round', JSON.stringify({ chat, msgId, emoji }));
  return { ok: true, emoji, msgId };
};

export const onReaction = async (conn, { chat, msgId, sender, emoji }) => {
  if (!chat || !msgId || !sender) return false;
  const r = rounds.get(chat);
  if (!r || r.done || r.msgId !== msgId) return false;
  if (String(emoji || '').trim() !== r.emoji) return false;
  r.done = true;
  try { clearTimeout(r.timer); } catch {}
  rounds.delete(chat);
  const me = sender;
  const g = scores[chat] || (scores[chat] = {});
  g[me] = (Number(g[me]) || 0) + ROUND_PTS;
  const bal = g[me];
  save();
  console.log('[ERIN-TAF] win', JSON.stringify({ chat, sender: me, bal }));
  /* نقط التفاعل بتحسب كمان نقط بروفايل */
  const fakeM = { chat, sender: me, key: { participant: me }, msg: {} };
  await awardXp(conn, fakeM, me, ROUND_PTS, { label: 'تفاعل' });
  try {
    if (bal >= WIN_PTS) {
      const top = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const lines = top.map(([jid, pts], i) => `${medal(i)} @${num(jid)} — *${pts}* نقطة`);
      await awardXp(conn, fakeM, me, 50, { label: 'تفاعل-جولة كبيرة' });
      await conn.sendMessage(chat, {
        text: `🏆 *خلصت المسابقة!* @${num(me)} وصل *${WIN_PTS}* نقطة وكسب الجولة الكبيرة 🎉\n\n${lines.join('\n')}\n\n⭐ وكمان *+50* نقطة بروفايل\n\n> النقط اتصفّرت، جولة جديدة تبدأ من دلوقتي`,
        mentions: top.map(([jid]) => jid),
      });
      scores[chat] = {};
      save();
    } else {
      await conn.sendMessage(chat, {
        text: `⚡ *لحقها!* @${num(me)} عمل رياكشن *${r.emoji}* صح\n+${ROUND_PTS} نقطة — رصيدك *${bal}/${WIN_PTS}*\n⭐ و *+${ROUND_PTS}* نقطة بروفايل\n\n> اكتب *تفاعل* لجولة جديدة`,
        mentions: [me],
      });
    }
  } catch (e) { console.error('[ERIN-ERR] tafaul win send', e?.message); }
  return true;
};

/* يشيل أي نقط اتحسبت غلط على حساب البوت نفسه */
export const purgeBot = (ids) => {
  const targets = new Set((ids || []).map((x) => String(x).split(':')[0].split('@')[0]).filter(Boolean));
  if (!targets.size) return 0;
  let removed = 0;
  for (const chat of Object.keys(scores)) {
    for (const jid of Object.keys(scores[chat] || {})) {
      if (targets.has(String(jid).split(':')[0].split('@')[0])) { delete scores[chat][jid]; removed++; }
    }
    if (!Object.keys(scores[chat] || {}).length) delete scores[chat];
  }
  if (removed) save();
  return removed;
};

export const ranking = (chat) => {
  const g = scores[chat] || {};
  return Object.entries(g).map(([jid, pts]) => ({ jid, pts: Number(pts) || 0 })).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts);
};

export const rankingText = (chat) => {
  const rows = ranking(chat).slice(0, 10);
  if (!rows.length) return '🏆 لسه محدش كسب نقط. اكتب *تفاعل* وكون أول واحد';
  return `*🏆 ترتيب تفاعل*\n\n${rows.map((r, i) => `${medal(i)} @${num(r.jid)} — *${r.pts}/${WIN_PTS}*`).join('\n')}`;
};
