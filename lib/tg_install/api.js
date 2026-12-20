/* عميل Bot API صغير بالـfetch بس — مفيش أي مكتبة تليجرام هنا.
   مش بنستخدم جلسة MTProto خالص، فمفيش أي تعارض مع مسار .رقم. */

const BASE = (token) => `https://api.telegram.org/bot${token}`;

/* ضغطة زرار قديمة: تلجرام بيرفض تأكيدها بعد ~٣٠ ثانية. ده مش عطل — الضغطة نفسها
   بتتنفذ، اللي بيفشل هو تأكيد الزرار، فمش بنلوّث اللوج بيه. */
const EXPIRED_CALLBACK = /query is too old|query ID is invalid/i;
const isExpiredCallback = (method, desc) => method === 'answerCallbackQuery' && EXPIRED_CALLBACK.test(String(desc || ''));

export const createApi = ({ token, log = () => {}, err = () => {} } = {}) => {
  const call = async (method, payload = {}, { timeout = 40000 } = {}) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(`${BASE(token)}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      const j = await r.json().catch(() => null);
      if (!j || j.ok !== true) {
        const desc = String(j?.description || `http ${r.status}`);
        if (!isExpiredCallback(method, desc)) err('[ERIN-ERR] tginstall', method, desc.slice(0, 120));
        /* 429: نحترم اللي تليجرام طلبه بدل ما نلف في حلقة */
        if (j?.error_code === 429 && j?.parameters?.retry_after) {
          await new Promise((res) => setTimeout(res, (Number(j.parameters.retry_after) + 1) * 1000));
        }
        return { ok: false, description: desc, code: Number(j?.error_code) || 0 };
      }
      return { ok: true, result: j.result };
    } catch (e) {
      const desc = String(e?.message || e);
      err('[ERIN-ERR] tginstall', method, desc.slice(0, 120));
      return { ok: false, description: desc, code: 0 };
    } finally {
      clearTimeout(t);
    }
  };

  return {
    call,
    sendMessage: (chat_id, text, extra = {}) => call('sendMessage', { chat_id, text, parse_mode: 'HTML', ...extra }),
    editMessageText: (chat_id, message_id, text, extra = {}) =>
      call('editMessageText', { chat_id, message_id, text, parse_mode: 'HTML', ...extra }),
    answerCallbackQuery: (id, text) => call('answerCallbackQuery', { callback_query_id: id, ...(text ? { text } : {}) }),
    deleteMessage: (chat_id, message_id) => call('deleteMessage', { chat_id, message_id }),
    getMe: () => call('getMe', {}),
  };
};

/* استطلاع طويل: بيرجع أول ما يبقى فيه تحديث أو بعد ٥٠ ثانية */
export const getUpdates = (api, offset, timeoutSec = 50) =>
  api.call('getUpdates', { offset, timeout: timeoutSec, allowed_updates: ['message', 'callback_query'] }, { timeout: (timeoutSec + 15) * 1000 });
