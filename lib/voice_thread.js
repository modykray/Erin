/* محادثة صوتية مستمرة: بعد ما صوت الشخصية يتبعت، أي رد (نص أو فويس) على الرسالة دي
   بيتكلم بنفس الشخصية من غير ما يحتاج الأمر تاني.
   - بنسجّل id كل فويس بنبعته (في الذاكرة + ملف) عشان نعرف صاحب الرسالة.
   - بنحفظ آخر كام تبادل لكل (شات + مستخدم) بحد أقصى، وبينتهي بعد مدة.
   - الرد لازم يكون على رسالتنا هي: أي رسالة تانية بتسيب السلوك القديم زي ما هو. */
import fs from 'node:fs';
import { isVoice, voiceReply, transcribe } from './voicebot.js';
import { withGender, idsFromMessage, genderOfAny } from './gender.js';
import { withMemory, learnFromTurn } from './persona_memory.js';
import { withOwnerLine } from './persona_prompt.js';
import { isOwnerJid } from './owner_ids.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_voice_thread.json';

/* حدود صريحة: مفيش نمو لا نهائي */
export const LIMITS = {
  ttlMs: () => Math.max(0, Number(process.env.ERIN_VTH_TTL_MIN || 20) * 60000),
  sentCap: 300,        /* أقصى عدد رسايل صوت مسجّلة */
  ctxCap: 200,         /* أقصى عدد محادثات محفوظة */
  turns: 6,            /* أقصى عدد تبادلات في المحادثة */
  turnChars: 300,      /* أقصى طول للنص الواحد */
  cooldownMs: 6000,    /* أقصر مسافة بين ردين لنفس الشخص في نفس الشات */
};

let data = { sent: {}, ctx: {} };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') {
    if (j.sent && typeof j.sent === 'object') data.sent = j.sent;
    if (j.ctx && typeof j.ctx === 'object') data.ctx = j.ctx;
  }
} catch {}

const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const ctxKey = (chat, user) => String(chat || '') + '|' + String(user || '');

/* بينضّف القديم ويحافظ على الحدود قبل أي كتابة */
const prune = () => {
  const ttl = LIMITS.ttlMs();
  const now = Date.now();
  for (const [id, r] of Object.entries(data.sent)) {
    if (!r || (ttl && now - Number(r.at || 0) > ttl)) delete data.sent[id];
  }
  for (const [k, c] of Object.entries(data.ctx)) {
    if (!c || (ttl && now - Number(c.at || 0) > ttl)) delete data.ctx[k];
  }
  const trim = (obj, cap, key) => {
    const keys = Object.keys(obj);
    if (keys.length <= cap) return;
    keys.sort((a, b) => Number(obj[a]?.[key] || 0) - Number(obj[b]?.[key] || 0));
    for (const k of keys.slice(0, keys.length - cap)) delete obj[k];
  };
  trim(data.sent, LIMITS.sentCap, 'at');
  trim(data.ctx, LIMITS.ctxCap, 'at');
};

const save = () => {
  prune();
  try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] vth save', e?.message); }
};

/* ===== رسايل الصوت اللي بعتناها ===== */
export const rememberSent = (msgId, rec = {}) => {
  const id = String(msgId || '');
  if (!id) return false;
  data.sent[id] = {
    chat: String(rec.chat || ''),
    user: String(rec.user || ''),
    tag: cut(rec.tag, 20),
    voiceId: String(rec.voiceId || ''),
    system: cut(rec.system, 600),
    at: Date.now(),
  };
  save();
  return true;
};

export const lookupSent = (msgId) => {
  const id = String(msgId || '');
  if (!id) return null;
  const r = data.sent[id];
  if (!r) return null;
  const ttl = LIMITS.ttlMs();
  if (ttl && Date.now() - Number(r.at || 0) > ttl) { delete data.sent[id]; save(); return null; }
  return r;
};

/* ===== سياق المحادثة ===== */
export const pushTurn = (chat, user, role, text) => {
  const k = ctxKey(chat, user);
  const now = Date.now();
  const c = data.ctx[k] && typeof data.ctx[k] === 'object' ? data.ctx[k] : { turns: [], at: now };
  if (!Array.isArray(c.turns)) c.turns = [];
  const t = cut(text, LIMITS.turnChars);
  if (t) c.turns.push({ role: role === 'assistant' ? 'assistant' : 'user', text: t });
  while (c.turns.length > LIMITS.turns) c.turns.shift();
  c.at = now;
  data.ctx[k] = c;
  save();
  return c.turns.length;
};

export const getTurns = (chat, user) => {
  const k = ctxKey(chat, user);
  const c = data.ctx[k];
  if (!c || !Array.isArray(c.turns)) return [];
  const ttl = LIMITS.ttlMs();
  if (ttl && Date.now() - Number(c.at || 0) > ttl) { delete data.ctx[k]; save(); return []; }
  return c.turns.slice(-LIMITS.turns).map((t) => ({ role: t.role, text: String(t.text || '') }));
};

export const clearThread = (chat, user) => {
  const k = ctxKey(chat, user);
  const had = !!data.ctx[k];
  delete data.ctx[k];
  save();
  return had;
};

/* id الرسالة اللي الرسالة دي بترد عليها */
export const quotedId = (m) => {
  try {
    const msg = m?.message || {};
    const ctx = msg.extendedTextMessage?.contextInfo
      || msg.imageMessage?.contextInfo
      || msg.videoMessage?.contextInfo
      || msg.audioMessage?.contextInfo
      || msg.documentMessage?.contextInfo
      || msg.stickerMessage?.contextInfo
      || m?.msg?.contextInfo
      || {};
    return String(ctx.stanzaId || m?.quoted?.key?.id || m?.quoted?.id || '');
  } catch { return ''; }
};

const looksLikeCommand = (text) => {
  const t = String(text || '').trim();
  if (!t) return false;
  const first = [...t][0] || '';
  return /[.#!\/]/.test(first);
};

/* ===== الهوك ===== */
/* ليه مكملناش: سطر واحد مختصر عشان لو أول رد حقيقي مانفعش نعرف السبب على طول.
   مفيش أي بيانات مستخدم: سبب + نوع الرسالة بس، وبنمنع التكرار لكل (شات + سبب) ٥ دقايق. */
export const MISS_REASONS = ['off', 'fromMe', 'no-chat', 'no-quote', 'unknown-id', 'other-chat', 'command', 'cooldown', 'no-sock', 'no-question', 'no-persona', 'stale-send'];

export const makeVoiceThreadHook = ({ sock, log = () => {}, asker = null, speaker = null, hear = null } = {}) => {
  const cool = new Map();
  const missAt = new Map();
  const hook = async (m) => {
    let why = '';
    const miss = (reason, extra = {}) => {
      try {
        if (!why) why = reason;
        const chat = String(m?.chat || m?.key?.remoteJid || '');
        const k = chat + '|' + reason;
        const now = Date.now();
        /* الرسالة العادية من غير رد مش مؤشر على حاجة: سطر كل نص ساعة لكل شات بدل كل ٥ دقايق */
        const gap = reason === 'no-quote' ? 1800000 : 300000;
        if (now - (missAt.get(k) || 0) < gap) return false;
        missAt.set(k, now);
        if (missAt.size > 300) missAt.clear();
        log('[ERIN-VTH] miss', JSON.stringify({ r: reason, q: !!quotedId(m), audio: isVoice(m?.quoted), ...extra }));
      } catch {}
      return false;
    };
    try {
      if (globalThis.erinOff) return miss('off');
      if (m?.key?.fromMe) return miss('fromMe');
      const chat = m?.chat || m?.key?.remoteJid;
      if (!chat) return miss('no-chat');
      const qid = quotedId(m);
      if (!qid) return miss('no-quote');
      const rec = lookupSent(qid);
      if (!rec) return miss('unknown-id');           /* مش رسالة صوت بتاعتنا → السلوك القديم */
      if (rec.chat && rec.chat !== String(chat)) return miss('other-chat');
      /* الفويس نوت لازم يتعرف من نوع الرسالة نفسها: الإطار بيملا m.body بحاجة زي "7s" للصوت،
         ولو أخدناها كسؤال بيتبعت للموديل نص مش مفهوم والموديل يرد "مش عارف أسمع الفويس". */
      const selfVoice = isVoice(m) || isVoice(m.msg);
      const text = selfVoice ? '' : String(m.text || m.body || '').trim();
      if (looksLikeCommand(text)) return miss('command');  /* الأوامر تفضل للأوامر */

      const user = String(m.sender || m.key?.participant || chat);
      const whoIds = idsFromMessage(m);
      const whoG = genderOfAny(whoIds) || '-';
      const ck = chat + '|' + user;
      const now = Date.now();
      if (now - (cool.get(ck) || 0) < LIMITS.cooldownMs) return miss('cooldown');
      cool.set(ck, now);
      if (cool.size > 500) cool.clear();

      const s = (typeof sock === 'function' ? sock() : sock) || globalThis.__erinSock;
      if (!s?.sendMessage) return miss('no-sock');

      let question = text;
      let via = 'text';
      if (!question) {
        /* الأولوية لصوت الرسالة نفسها؛ الرد على صوتنا من غير صوت (رسالة فاضية) هو الحالة التانية */
        const target = selfVoice ? m : (isVoice(m.quoted) ? m.quoted : null);
        if (!target) return miss('no-question');
        let buf = null;
        try { buf = await target.download(); } catch (e) { log('[ERIN-VTH] dl-fail', String(e?.message || e).slice(0, 60)); }
        if (!buf?.length) {
          await s.sendMessage(chat, { text: '*مش عارف أنزّل الفويس ده 😅 جرّب تبعته تاني*' }, { quoted: m });
          log('[ERIN-VTH] dl-empty');
          return true;
        }
        question = await (hear || transcribe)(buf);
        via = 'voice';
        if (!question || /مفيش كلام واضح/.test(question)) {
          await s.sendMessage(chat, { text: '*الفويس مش فيه كلام واضح 🎙️ جرّب تاني*' }, { quoted: m });
          log('[ERIN-VTH] unclear');
          return true;
        }
        log('[ERIN-VTH] heard', JSON.stringify({ chars: question.length }));
      }

      const history = getTurns(chat, user);
      if (!rec.voiceId && !rec.system) return miss('no-persona');
      const r = await voiceReply({
        conn: s, m, system: withOwnerLine(withMemory(withGender(rec.system || '', whoIds), rec.tag, whoIds[0] || user, chat), isOwnerJid(whoIds)), voiceId: rec.voiceId || '',
        question, history, log, ask: asker || undefined, speak: speaker || undefined,
      });
      /* الفويس لازم يفضل فويس: لو الرد طلع نص، بنسجل السبب صريح بدل ما يعدي بصمت */
      if (r && !r.ok) log('[ERIN-VTH] text-only', JSON.stringify({ via: r.via || '-', tag: rec.tag || '', chars: (r.answer || '').length }));
      if (r?.ok && !r.msgId) log('[ERIN-VTH] miss', JSON.stringify({ r: 'stale-send', tag: rec.tag || '' }));
      if (r?.ok && r.msgId) rememberSent(r.msgId, { chat, user, tag: rec.tag, voiceId: rec.voiceId, system: rec.system });
      try { learnFromTurn({ jids: [user], tag: rec.tag, question, answer: r?.answer || '', log }); } catch {}
      pushTurn(chat, user, 'user', question);
      if (r?.answer) pushTurn(chat, user, 'assistant', r.answer);
      log('[ERIN-VTH]', JSON.stringify({ in: via, out: r?.via || 'none', bytes: r?.audioBytes || 0, tag: rec.tag, turns: history.length, g: whoG }));
      return true;
    } catch (e) {
      log('[ERIN-VTH] fail', String(e?.message || e).slice(0, 90));
      return true;
    }
  };
  return hook;
};
