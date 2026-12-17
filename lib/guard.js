/* .حماية — حماية الجروب من الحظر: روابط، فلود، منشن جماعي، تكرار، سلسلة دعائية.
   الإعداد لكل جروب لوحده ومحفوظ على الفوليوم. العقوبة بالتدريج: إنذار → كتم ١٠ دقايق → طرد.
   المشرفين والمالك مستثنيين دايمًا. اللوج من غير نص الرسالة (طول وسبب بس). */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_guard.json';

export const DEFAULTS = {
  on: false,
  link: true, flood: true, mention: true, dup: true, chain: true,
  floodCount: 5, floodWindowMs: 5000,
  mentionMax: 5,
  dupTimes: 3,
  chainMembers: 3, chainWindowMs: 60000,
  muteMinutes: 10,
  allowDomains: [],
  punish: ['warn', 'mute', 'kick'],
};

let store = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) store = j;
} catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(store)); } catch (e) { console.error('[ERIN-ERR] guard save', e?.message); } };

export const guardOf = (chat) => ({ ...DEFAULTS, ...(store[chat] || {}) });
export const setGuard = (chat, patch = {}) => {
  store[chat] = { ...guardOf(chat), ...patch };
  save();
  return store[chat];
};
export const guardCount = () => Object.values(store).filter((g) => g && g.on).length;
export const guardFile = () => FILE;

/* ===== أدوات نقية (بتتختبر لوحدها) ===== */
export const normText = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 300);
export const countMentions = (m) => (Array.isArray(m?.mentionedJid) ? m.mentionedJid.length : 0);
export const isFlood = (stamps, now, limit, windowMs) => stamps.filter((t) => now - t <= windowMs).length >= limit;
export const punishAt = (level, punish = DEFAULTS.punish) => punish[Math.min(level, punish.length - 1)] || 'warn';
/* كشف الروابط محلي: مش معتمدين على globalThis.erinHasLink عشان يشتغل لوحده */
const LINK_RE = /(?:https?:\/\/|www\.|wa\.me\/|t\.me\/|chat\.whatsapp\.com|bit\.ly|tinyurl\.com)/i;
export const hasLinkLocal = (t) => LINK_RE.test(String(t || '').normalize('NFKC'));

export const domainAllowed = (text, allow = []) => {
  const hosts = [...String(text || '').matchAll(/https?:\/\/([^\/\s?#]+)/gi)].map((x) => x[1].toLowerCase());
  if (!hosts.length) return false;
  return hosts.every((h) => allow.some((d) => h === d || h.endsWith('.' + d)));
};

/* ===== حالة وقت التشغيل (ذاكرة) ===== */
const stamps = new Map();   /* chat|sender -> [ms] */
const lastText = new Map(); /* chat|sender -> { text, n, at } */
const chain = new Map();    /* chat -> [{ text, sender, at }] */
const strikes = new Map();  /* chat|sender -> { n, mutedUntil } */

let api = null; /* { del(chat,key), send(chat,text), kick(chat,jid), isAdmin(m), isOwner(m), sockUser() } */
export const setGuardApi = (a) => { api = a; };

const key = (chat, jid) => `${chat}|${String(jid || '').split('@')[0]}`;

const bump = (chat, sender, now, cfg) => {
  const k = key(chat, sender);
  const arr = (stamps.get(k) || []).filter((t) => now - t <= cfg.floodWindowMs);
  arr.push(now);
  stamps.set(k, arr);
  return isFlood(arr, now, cfg.floodCount, cfg.floodWindowMs);
};

const seenDup = (chat, sender, text, now, cfg) => {
  const k = key(chat, sender);
  const cur = lastText.get(k);
  const n = cur && cur.text === text && now - cur.at <= 60000 ? cur.n + 1 : 1;
  lastText.set(k, { text, n, at: now });
  return n >= cfg.dupTimes;
};

const seenChain = (chat, sender, text, now, cfg) => {
  const arr = (chain.get(chat) || []).filter((x) => now - x.at <= cfg.chainWindowMs);
  arr.push({ text, sender: String(sender || '').split('@')[0], at: now });
  chain.set(chat, arr.slice(-40));
  const same = arr.filter((x) => x.text === text);
  const members = new Set(same.map((x) => x.sender));
  return same.length >= cfg.chainMembers && members.size >= cfg.chainMembers;
};

/* بيرجّع سبب المخالفة أو null */
export const detect = (m, cfg, now = Date.now()) => {
  const chat = m.chat || m.key?.remoteJid;
  const sender = m.sender || m.key?.participant || '';
  const text = String(m.text || m.body || '');
  const norm = normText(text);
  if (cfg.flood && bump(chat, sender, now, cfg)) return 'flood';
  if (cfg.mention && countMentions(m) > cfg.mentionMax) return 'mention';
  if (norm) {
    if (cfg.dup && seenDup(chat, sender, norm, now, cfg)) return 'dup';
    if (cfg.chain && seenChain(chat, sender, norm, now, cfg)) return 'chain';
  }
  return null;
};

export const isMuted = (chat, sender) => {
  const s = strikes.get(key(chat, sender));
  return !!(s && s.mutedUntil && s.mutedUntil > Date.now());
};

const escalate = (chat, sender) => {
  const k = key(chat, sender);
  const s = strikes.get(k) || { n: 0, mutedUntil: 0 };
  const level = s.n;                     /* 0 → إنذار، 1 → كتم، 2+ → طرد */
  s.n = Math.min(s.n + 1, 3);
  strikes.set(k, s);
  return level;
};

/* الهوك اللي بيتسجل في beforeHandlers */
export const guardHook = async (m) => {
  try {
    if (!api || globalThis.erinOff) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!String(chat).endsWith('@g.us') || m.key?.fromMe) return false;
    const cfg = guardOf(chat);
    if (!cfg.on) return false;

    const sender = m.sender || m.key?.participant || '';
    if (!sender) return false;
    if (api.isOwner(m) || await api.isAdmin(m)) return false;   /* المشرفين والمالك دايمًا خارج العقاب */

    /* كتم شغال: بنمسح أي رسالة جديدة منه لحد ما الوقت يخلص */
    if (isMuted(chat, sender)) {
      await api.del(chat, m.key);
      /* لو فضل يبعت وهو مكتوم: بعد رسالتين زيادة بنطرده */
      const k = key(chat, sender);
      const s = strikes.get(k) || { n: 2, mutedUntil: 0, mutedHits: 0 };
      s.mutedHits = (s.mutedHits || 0) + 1;
      strikes.set(k, s);
      let action = 'mute-hold';
      if (s.mutedHits >= 2) { action = 'kick'; try { await api.kick(chat, sender); } catch (e) { console.error('[ERIN-ERR] guard kick', e?.message); } }
      console.log('[ERIN-GUARD]', JSON.stringify({ chat: String(chat).slice(-6), reason: 'muted', len: String(m.text || m.body || '').length, action }));
      return true;
    }

    const text = [m.text, m.body, m.msg?.matchedText, m.msg?.canonicalUrl].filter(Boolean).join(' ');
    let reason = null;
    const hasLink = (globalThis.erinHasLink ? globalThis.erinHasLink(text) : hasLinkLocal(text)) || hasLinkLocal(text);
    if (cfg.link && hasLink && !domainAllowed(text, cfg.allowDomains)) reason = 'link';
    if (!reason) reason = detect(m, cfg);
    if (!reason) return false;

    const level = escalate(chat, sender);
    const action = punishAt(level, cfg.punish);
    await api.del(chat, m.key);
    const s = strikes.get(key(chat, sender));
    if (action === 'mute' && s) s.mutedUntil = Date.now() + cfg.muteMinutes * 60000;
    if (action === 'kick') { try { await api.kick(chat, sender); } catch (e) { console.error('[ERIN-ERR] guard kick', e?.message); } }
    if (action === 'warn') { try { await api.send(chat, '*🛡️ خد بالك — الرسالة دي اتشالت (حماية الجروب)*'); } catch {} }
    if (action === 'mute') { try { await api.send(chat, `*🛡️ كتم ${cfg.muteMinutes} دقيقة — تهدئة*`); } catch {} }
    console.log('[ERIN-GUARD]', JSON.stringify({ chat: String(chat).slice(-6), reason, len: String(text || '').length, action, level }));
    return true;
  } catch (e) { console.error('[ERIN-ERR] guardHook', e?.message); return false; }
};

/* للاختبارات: تصفير الحالة */
export const _resetGuardState = () => { stamps.clear(); lastText.clear(); chain.clear(); strikes.clear(); };
