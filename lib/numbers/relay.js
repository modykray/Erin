/* ============================================================
   تمرير الأكواد — لما كود يوصل من مصدر الأرقام، بيتعرف الشات اللي
   طلب الرقم ده وبيتبعتله على طول في واتساب.
   ============================================================ */

import * as state from './state.js';
import { services } from './adapter.js';

const LOG = (tag, msg) => console.log('[ERIN-NUM]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] num-relay', tag, String(e?.message || e || '').slice(0, 200));

let sender = null;

/* conn.sendMessage(chat, { text }) */
export const setSender = (fn) => { sender = typeof fn === 'function' ? fn : null; };

const labelOf = (serviceId) => (services().find((s) => s.id === serviceId) || {}).label || '';

export const deliverCode = async ({ number, code, serviceId, at } = {}) => {
  try {
    if (!number || !code) return false;
    if (!/^\d{4,8}$/.test(String(code))) return false;

    /* passive: لازم الشات يكون طلب كود للرقم ده، والكود يوصل بعد الطلب */
    const w = state.watchFor(number);
    if (!w) { LOG('skip', `no watch for ${String(number).slice(-4)}`); return false; }
    if (at && Number(at) < Number(w.since)) { LOG('skip', 'code older than request'); return false; }
    if (state.isKnownToken(code)) { LOG('skip', `token not code: ${code}`); return false; }

    const chat = w.chat;
    if (!chat) return false;
    if (!sender) { ERR('nosender', 'sender not bound'); return false; }
    state.setLastCode(chat, code);
    state.clearWatch(chat);
    const svc = labelOf(serviceId);
    const text = [
      `🔑 كود${svc ? ' ' + svc : ''} وصل`,
      '',
      `📱 +${String(number).replace(/^\+/, '')}`,
      `🔢 *${code}*`,
      '',
      '> انسخه في التطبيق بسرعة، الأكواد بتخلص',
    ].join('\n');
    await sender(chat, text);
    LOG('code', `delivered to ${chat}`);
    return true;
  } catch (e) {
    ERR('deliver', e);
    return false;
  }
};
