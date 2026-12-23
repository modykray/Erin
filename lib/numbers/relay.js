/* ============================================================
   تمرير الأكواد — الكود بييجي رسالة خاصة من @smslybot (أو من قناة أكواد
   لو TG_OTP_CHANNEL اتظبط صريح)،
   بنطابقه بالأرقام اللي سلّمناها للشات، وبنبعته على واتساب.

   القواعد اللي مش بتتكسر:
   - مفيش إرسال غير لرقم إحنا سلّمناه فعلًا للشات ده.
   - البوست لازم يكون نزل بعد التسليم، والتسليم لسه في مدته (٢٠ دقيقة).
   - المطابقة: آخر ٣ أرقام + البريفكس (أول ٦). آخر ٣ لوحدهم مش كفاية.
   - كل رقم بيتبعت كوده مرة واحدة.
   ============================================================ */

import fs from 'node:fs';
import * as state from './state.js';
import { matches } from './otp.js';
import { services } from './adapter.js';

const LOG = (tag, msg) => console.log('[ERIN-NUM]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] num-relay', tag, String(e?.message || e || '').slice(0, 200));


/* ===== عدّاد دائم على /data =====
   اللوج بيتشال مع كل ديبلوي، فالعدّاد ده بيثبت إن الكود عدّى فعلًا حتى بعد الريستارت.
   مش بنحفظ الكود نفسه ولا الرقم كامل — بصمة بس. */
const STATS_DIRS = ['/data', '/tmp'];
const STATS_FILE = 'erin_num_stats.json';
let STATS = (() => {
  for (const d of STATS_DIRS) { try { return JSON.parse(fs.readFileSync(`${d}/${STATS_FILE}`, 'utf8')) || {}; } catch {} }
  return {};
})();
STATS = { entry: 0, posts: 0, nocode: 0, noentry: 0, skip: 0, relayed: 0, last: [], since: STATS.since || Date.now(), ...STATS };
const saveStats = () => { for (const d of STATS_DIRS) { try { fs.writeFileSync(`${d}/${STATS_FILE}`, JSON.stringify(STATS)); return; } catch {} } };
const bump = (k, rec) => {
  STATS[k] = (STATS[k] || 0) + 1;
  if (rec) STATS.last = (STATS.last || []).concat(rec).slice(-20);
  saveStats();
};
export const numStats = () => ({ ...STATS, active: (() => { try { return state.handoutEntries().length; } catch { return -1; } })(), last: (STATS.last || []).slice(-5) });

/* تسجيل رقم للتسليم: عدّاد + سطر لوج واضح، عشان يبان entry قصاد noentry */
export const noteHandout = (via, chat, items = []) => {
  try {
    const list = (items || []).map((x) => (typeof x === 'string' ? x : x && x.number)).filter(Boolean);
    const sig = list.map((n) => { const d = String(n).replace(/\D/g, ''); return d.length >= 6 ? `${d.slice(0, 6)}..${d.slice(-3)}` : d; });
    bump('entry', { at: Date.now(), chat: masked(chat), n: list.length, via });
    LOG('handout', `${via} ${masked(chat)} n=${list.length} active=${(() => { try { return state.handoutEntries().length; } catch { return -1; } })()} ${sig.join(',')}`.slice(0, 200));
  } catch (e) { ERR('handout', e); }
};
const masked = (chat) => '…' + String(chat || '').slice(-6);

let sender = null;
const sent = new Set(); /* chat:msgId — كل بوست بيتبعت مرة واحدة */

/* conn.sendMessage(chat, { text }) */
export const setSender = (fn) => { sender = typeof fn === 'function' ? fn : null; };

const labelOf = (serviceId) => (services().find((s) => s.id === serviceId) || {}).label || '';

const body = (number, code, serviceId) => {
  const svc = labelOf(serviceId);
  return [
    `🔑 كود${svc ? ' ' + svc : ''} وصل — +${String(number).replace(/\D/g, '')}`,
    '',
    `🔢 *${code}*`,
    '',
    '> انسخه في التطبيق بسرعة، الأكواد بتخلص',
  ].join('\n');
};

const send = async (chat, number, code, serviceId) => {
  let fn = sender;
  if (!fn && globalThis.erinSock && typeof globalThis.erinSock.sendMessage === 'function') {
    fn = (to, text) => globalThis.erinSock.sendMessage(to, { text });
  }
  if (!fn) { ERR('nosender', 'sender not bound'); return false; }
  await fn(chat, body(number, code, serviceId));
  return true;
};

/* من قناة الأكواد: البوست فيه بريفكس + آخر ٣ + الكود */
export const deliverFromChannel = async (post = {}) => {
  try {
    bump('posts', { at: Date.now(), id: String(post.id || ''), code: !!post.code, tail: post.tail3 || null });
    LOG('stats', `entry=${STATS.entry} posts=${STATS.posts} relayed=${STATS.relayed} noentry=${STATS.noentry} skip=${STATS.skip} nocode=${STATS.nocode}`);
    const code = String(post.code || '').replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(code)) { bump('nocode', { at: Date.now(), id: String(post.id || '') }); return 0; }
    if (!post.tail3) { bump('nocode', { at: Date.now(), id: String(post.id || ''), why: 'no-tail' }); return 0; }

    const t = Number(post.at) || Date.now();
    if (t > Date.now() + 60000) return 0;

    const entries = state.handoutEntries().filter((e) => t >= (e.at || 0) && Date.now() <= (e.until || 0));
    if (!entries.length) { bump('noentry', { at: Date.now(), tail: post.tail3, prefix: post.prefix6 || null }); return 0; }

    /* البوست بيوصل من telegram.js باسم prefix6/tail3، والمطابقة بتشتغل على prefix/tail */
    const key = { prefix: post.prefix6 || post.prefix || null, tail: post.tail3 || post.tail || null, head3: post.head3 || null };
    const hits = entries.filter((e) => matches(key, e));
    if (!hits.length) {
      bump('skip', { at: Date.now(), tail: post.tail3, prefix: post.prefix6 || null });
      LOG('otp-skip', `no match ${post.prefix6 || '?'}..${post.tail3} id=${post.id || "-"} active=${entries.length}`);
      /* لو البريفكس بتاعنا واختلف آخر ٣ بس، ده معناه إن فهمنا للبريفكس غلط */
      const near = entries.filter((e) => key.prefix && String(e.prefix6) === String(key.prefix));
      if (near.length) LOG('otp-near', `prefix ${key.prefix} matched, tail ${post.tail3} vs ours ${near.map((e) => e.tail3).join('/')}`);
      return 0;
    }

    let n = 0;
    for (const h of hits) {
      const key = `${h.chat}:${post.msgId || code}`;
      if (sent.has(key)) continue;
      sent.add(key);
      if (sent.size > 1000) sent.clear();
      const ok = await send(h.chat, h.number, code, h.serviceId || null);
      if (ok) {
        state.dropNumber(h.chat, h.number);
        state.setLastCode(h.chat, code);
        bump('relayed', { at: Date.now(), chat: masked(h.chat), prefix: post.prefix6 || null, tail: post.tail3, via: 'channel' });
        LOG('code', `channel ${post.prefix6}..${post.tail3} → ${h.chat}`);
        n += 1;
      }
    }
    return n;
  } catch (e) {
    ERR('channel', e);
    return 0;
  }
};

/* نفس شروط deliverCode بالظبط، من غير أي إرسال — عشان الاختبار الجاف يطابق الإنتاج */
export const wouldDeliver = ({ number, code, at } = {}) => {
  try {
    if (!number || !code) return { matched: false, why: 'missing' };
    const c = String(code).replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(c)) return { matched: false, why: 'bad-code' };
    if (state.isKnownToken(c)) return { matched: false, why: 'known-token' };
    const d = String(number).replace(/\D/g, '');
    const entries = state.handoutEntries().filter((e) => String(e.number) === d && Date.now() <= (e.until || 0));
    if (!entries.length) return { matched: false, why: 'no-open-request', active: state.handoutEntries().length };
    if (at && Number(at) < Number(entries[0].at || 0)) return { matched: false, why: 'code-older' };
    return { matched: true, chat: entries[0].chat, via: 'handouts' };
  } catch (e) { return { matched: false, why: 'error' }; }
};

/* من شات البوت (لو الكود ظهر هناك بنص كامل): لازم رقم كامل مطابق لتسليم */
export const deliverCode = async ({ number, code, serviceId, at } = {}) => {
  try {
    if (!number || !code) return false;
    const c = String(code).replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(c)) return false;
    if (state.isKnownToken(c)) { LOG('skip', `token not code`); return false; }

    const d = String(number).replace(/\D/g, '');
    const entries = state.handoutEntries().filter((e) => String(e.number) === d && Date.now() <= (e.until || 0));
    if (!entries.length) { LOG('skip', `no handout for ${d.slice(-4)}`); return false; }
    if (at && Number(at) < Number(entries[0].at || 0)) { LOG('skip', 'code older than handout'); return false; }

    const h = entries[0];
    const ok = await send(h.chat, h.number, c, serviceId || h.serviceId || null);
    if (ok) {
      state.dropNumber(h.chat, h.number);
      state.setLastCode(h.chat, c);
      bump('relayed', { at: Date.now(), chat: masked(h.chat), tail: d.slice(-3), via: 'bot' });
      LOG('code', `bot → ${h.chat}`);
    }
    return ok;
  } catch (e) {
    ERR('deliver', e);
    return false;
  }
};
