/* ============================================================
   .بريد — إيميل مؤقت من غير حساب ومن غير دفع.

   المصدر: نفس الباك-إند اللي بيشغّل بوت تلجرام @mokamy124uyj7_bot
   (grabmail.io). بدل ما نحرّك واجهة البوت (Create email → Create now →
   Inbox → Refresh) وكل ضغطة تاخد ٩ ثواني، بنقرا الـAPI المجاني بتاعه:

     GET https://grabmail.io/api/v1/mailbox?address=<addr>
     GET https://grabmail.io/api/v1/message/<id>?mailbox=<addr>

   مفيش مفتاح ومفيش حساب. حدود النسخة المجانية: ٦٠ طلب/دقيقة،
   ١٠٠٠/يوم، وقراءة واحدة كل ثانية للعنوان الواحد. بنسأل كل ١٢ ثانية
   للعنوان الواحد، فإحنا تحت الحد بمسافة.

   اللي لازم يفضل ثابت:
   - العنوان بيتولّد عندنا (أي اسم على الدومين العام شغال من غير تسجيل).
   - المراقبة بتقف لوحدها بعد MAIL_WATCH_MIN دقيقة.
   - الكود الكامل يتبعت للشات بس؛ اللوج فيه آخر رقمين.
   ============================================================ */

import fs from 'node:fs';
import crypto from 'node:crypto';

const API = 'https://grabmail.io/api/v1';
const DOMAIN = String(process.env.MAIL_DOMAIN || 'grabmail.io').trim();
const WATCH_MIN = Math.max(5, Number(process.env.MAIL_WATCH_MIN || 45));
const POLL_MS = Math.max(5000, Number(process.env.MAIL_POLL_MS || 12000));
const MAX_CHATS = Math.max(1, Number(process.env.MAIL_MAX_CHATS || 40));
const TTL_MS = WATCH_MIN * 60 * 1000;

const LOG = (t, m) => console.log('[ERIN-MAIL]', t, String(m || '').slice(0, 200));
const ERR = (t, e) => console.error('[ERIN-ERR] mail', t, String(e?.message || e || '').slice(0, 200));
export const maskCode = (c) => { const d = String(c || '').replace(/\D/g, ''); return d ? '••••' + d.slice(-2) : ''; };

/* ===== العنوان ===== */
const ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const newAddress = () => {
  const b = crypto.randomBytes(12);
  let s = '';
  for (let i = 0; i < 12; i += 1) s += ALPHA[b[i] % ALPHA.length];
  return `${s}@${DOMAIN}`;
};
export const isAddress = (a) => /^[a-z0-9._-]{4,40}@[a-z0-9-]+\.[a-z]{2,}$/i.test(String(a || '').trim());

/* ===== قراءة الـAPI ===== */
const getJson = async (url) => {
  const r = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'erin-bot' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const e = new Error(`http ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return await r.json();
};

export const fetchMailbox = async (address) => {
  if (!isAddress(address)) throw new Error('bad-address');
  const j = await getJson(`${API}/mailbox?address=${encodeURIComponent(address)}`);
  const messages = Array.isArray(j?.messages) ? j.messages : [];
  return {
    address: String(j?.address || address),
    alias: String(j?.alias || ''),
    count: Number(j?.count || messages.length || 0),
    messages: messages.filter((m) => m && m.id).map((m) => ({
      id: String(m.id),
      from: String(m.from || ''),
      subject: String(m.subject || ''),
      date: String(m.date || ''),
      attachments: Number(m.attachments || 0),
    })),
  };
};

export const fetchMessage = async (id, address) => {
  const j = await getJson(`${API}/message/${encodeURIComponent(String(id))}?mailbox=${encodeURIComponent(address)}`);
  return {
    id: String(j?.id || id),
    from: String(j?.from || ''),
    subject: String(j?.subject || ''),
    date: String(j?.date || ''),
    text: String(j?.text || ''),
    html: String(j?.html || ''),
  };
};

const stripHtml = (html) => String(html || '')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim();

/* ===== الكود واللينك ===== */
const CODE_WORDS = /(code|otp|pin|passcode|verification|verify|confirm|activate|token|رمز|كود|التحقق|تأكيد|التنشيط)/i;
const YEAR = /^(19|20)\d\d$/;

export const extractCode = (text) => {
  const t = String(text || '').replace(/\s+/g, ' ');
  if (!t) return '';
  const near = [];
  const all = [];
  const re = /\b(\d{4,8})\b/g;
  let m;
  while ((m = re.exec(t))) {
    all.push(m[1]);
    const around = t.slice(Math.max(0, m.index - 48), m.index + 48);
    if (CODE_WORDS.test(around)) near.push(m[1]);
  }
  const usable = (c) => !YEAR.test(c) && !/^0+$/.test(c);
  const pick = near.find(usable);
  if (pick) return pick;
  /* مش بنخمّن من غير كلمة دالة إلا لو فيه مرشّح واحد بس في الرسالة كلها */
  const uniq = [...new Set(all.filter(usable))];
  return uniq.length === 1 ? uniq[0] : '';
};

export const extractLink = (text) => {
  const t = String(text || '');
  const urls = t.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
  if (!urls.length) return '';
  const clean = (u) => u.replace(/[.,;:]+$/, '');
  const verify = urls.find((u) => /(verify|confirm|activat|token|auth|signin|sign-in|reset)/i.test(u));
  return clean(verify || urls[0]);
};

/* ===== الشاتات اللي مستنية رسالة ===== */
const DIRS = ['/data', '/tmp'];
const FILE = 'erin_mail_watch.json';
const watches = new Map(); /* chat -> { address, at, until, seen: [ids], lastCode } */

const persist = () => {
  const data = { watches: [...watches].map(([chat, w]) => [chat, w]) };
  for (const d of DIRS) {
    try { fs.writeFileSync(`${d}/${FILE}`, JSON.stringify(data)); return; } catch {}
  }
};
const restore = () => {
  for (const d of DIRS) {
    let raw;
    try { raw = fs.readFileSync(`${d}/${FILE}`, 'utf8'); } catch { continue; }
    try {
      const data = JSON.parse(raw) || {};
      const t = Date.now();
      for (const [chat, w] of data.watches || []) {
        if (!chat || !w || !isAddress(w.address)) continue;
        if (t > Number(w.until || 0)) continue;
        watches.set(chat, { ...w, seen: Array.isArray(w.seen) ? w.seen.slice(-40) : [] });
      }
      if (watches.size) LOG('restore', `watches=${watches.size}`);
    } catch {}
    return;
  }
};
try { restore(); } catch (e) { ERR('restore', e); }

let sender = null;
export const setSender = (fn) => { sender = typeof fn === 'function' ? fn : null; };
const send = async (chat, text) => {
  let fn = sender;
  if (!fn && globalThis.erinSock && typeof globalThis.erinSock.sendMessage === 'function') {
    fn = (to, body) => globalThis.erinSock.sendMessage(to, { text: body });
  }
  if (!fn) { ERR('nosender', 'sender not bound'); return false; }
  try { await fn(chat, text); return true; } catch (e) { ERR('send', e); return false; }
};

export const watch = (chat, address, minutes) => {
  if (!chat || !isAddress(address)) return null;
  const t = Date.now();
  const prev = watches.get(chat) || {};
  const w = {
    address,
    at: t,
    until: t + Math.max(5, Number(minutes || WATCH_MIN)) * 60 * 1000,
    seen: Array.isArray(prev.seen) && prev.address === address ? prev.seen.slice(-40) : [],
    lastCode: prev.address === address ? (prev.lastCode || '') : '',
  };
  watches.set(chat, w);
  while (watches.size > MAX_CHATS) watches.delete(watches.keys().next().value);
  persist();
  ensurePoller();
  LOG('watch', `${'…' + String(chat).slice(-6)} until=${new Date(w.until).toISOString()} active=${watches.size}`);
  return w;
};

export const getWatch = (chat) => {
  const w = watches.get(chat);
  if (!w) return null;
  if (Date.now() > Number(w.until || 0)) { watches.delete(chat); persist(); return null; }
  return w;
};

export const stopWatch = (chat) => { const had = watches.delete(chat); if (had) persist(); return had; };
export const activeCount = () => watches.size;
export const watchMinutes = () => WATCH_MIN;

/* ===== المراقبة ===== */
const body = (meta, code, link) => {
  const lines = [
    '📧 *رسالة وصلت على بريدك المؤقت*',
    meta.from ? `من: ${meta.from}` : '',
    meta.subject ? `الموضوع: ${meta.subject}` : '',
  ].filter(Boolean);
  if (code) lines.push('', `🔢 *${code}*`, '', '> انسخه بسرعة، الأكواد بتخلص');
  if (link) lines.push('', `🔗 لينك التحقق:\n${link}`);
  if (!code && !link) lines.push('', '> افتح الوارد تشوف الرسالة كاملة: اكتب .بريد');
  return lines.join('\n');
};

const pollOne = async (chat, w) => {
  let box;
  try { box = await fetchMailbox(w.address); }
  catch (e) { ERR('poll', `${w.address} ${e?.message || e}`); return 0; }
  const seen = new Set(w.seen || []);
  const fresh = box.messages.filter((m) => !seen.has(m.id));
  if (!fresh.length) return 0;
  let n = 0;
  for (const meta of fresh.slice(0, 3)) {
    let full = null;
    try { full = await fetchMessage(meta.id, w.address); } catch (e) { ERR('msg', e); }
    const text = `${(full && full.text) || ''} ${stripHtml(full && full.html)}`;
    const code = extractCode(text) || extractCode(meta.subject);
    const link = extractLink(text);
    w.seen = (w.seen || []).concat(meta.id).slice(-40);
    if (code) w.lastCode = maskCode(code);
    persist();
    const ok = await send(chat, body({ ...meta, from: (full && full.from) || meta.from, subject: (full && full.subject) || meta.subject }, code, link));
    if (ok) {
      n += 1;
      LOG('deliver', `${'…' + String(chat).slice(-6)} id=${meta.id} code=${code ? maskCode(code) : '-'} link=${link ? 'yes' : 'no'}`);
    }
  }
  return n;
};

let timer = null;
const tick = async () => {
  const t = Date.now();
  for (const [chat, w] of [...watches]) {
    if (t > Number(w.until || 0)) { watches.delete(chat); persist(); continue; }
    try { await pollOne(chat, w); } catch (e) { ERR('tick', e); }
  }
};

export const ensurePoller = () => {
  if (timer) return timer;
  timer = setInterval(() => { tick().catch((e) => ERR('tick-outer', e)); }, POLL_MS);
  if (timer.unref) timer.unref();
  LOG('poller', `every ${POLL_MS}ms`);
  return timer;
};
export const stopPoller = () => { if (timer) clearInterval(timer); timer = null; };

if (watches.size) ensurePoller();

/* ===== للاختبار الجاف ===== */
export const _stripHtml = stripHtml;
