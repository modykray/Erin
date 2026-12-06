/* ============================================================
   تمرير الأكواد — الكود بييجي من قناة @IPRN_OTP_1 (أو من شات البوت)،
   بنطابقه بالأرقام اللي سلّمناها للشات، وبنبعته على واتساب.

   القواعد اللي مش بتتكسر:
   - مفيش إرسال غير لرقم إحنا سلّمناه فعلًا للشات ده.
   - البوست لازم يكون نزل بعد التسليم، والتسليم لسه في مدته (٢٠ دقيقة).
   - المطابقة: آخر ٣ أرقام + البريفكس (أول ٦). آخر ٣ لوحدهم مش كفاية.
   - كل رقم بيتبعت كوده مرة واحدة.
   ============================================================ */

import * as state from './state.js';
import { matches } from './otp.js';
import { services } from './adapter.js';

const LOG = (tag, msg) => console.log('[ERIN-NUM]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] num-relay', tag, String(e?.message || e || '').slice(0, 200));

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
    const code = String(post.code || '').replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(code)) return 0;
    if (!post.tail3) return 0;

    const t = Number(post.at) || Date.now();
    if (t > Date.now() + 60000) return 0;

    const entries = state.handoutEntries().filter((e) => t >= (e.at || 0) && Date.now() <= (e.until || 0));
    if (!entries.length) return 0;

    /* البوست بيوصل من telegram.js باسم prefix6/tail3، والمطابقة بتشتغل على prefix/tail */
    const key = { prefix: post.prefix6 || post.prefix || null, tail: post.tail3 || post.tail || null, head3: post.head3 || null };
    const hits = entries.filter((e) => matches(key, e));
    if (!hits.length) {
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
      LOG('code', `bot → ${h.chat}`);
    }
    return ok;
  } catch (e) {
    ERR('deliver', e);
    return false;
  }
};
