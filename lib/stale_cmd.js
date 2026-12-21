/* رسايل وصلت والبوت واقع: مش بنردّ عليها بعد ما يرجع.
   قرار صاحب البوت (21/12): أي أمر أقدم من دقيقتين وقت الرجوع بيتسقط،
   والبوت يبدأ نضيف بدل ما ينفّذ طابور قديم مرة واحدة.

   القاعدة بسيطة عن قصد: عمر الرسالة وقت الاستلام. مفيش اعتماد على وقت الإقلاع
   نفسه، لأن الكونتينر ممكن ياخد دقيقة كاملة لحد ما البوتات تحمّل. */

export const STALE_MS = () => Math.max(30000, Number(process.env.ERIN_STALE_CMD_MS || 120000));

/* messageTimestamp بييجي ثواني، وساعات بيبقى Long object */
export const tsMs = (v) => {
  if (!v) return 0;
  if (typeof v === 'object' && typeof v.toNumber === 'function') { try { return v.toNumber() * 1000; } catch { return 0; } }
  if (typeof v === 'object' && typeof v.low === 'number') { try { return (v.low >>> 0) * 1000; } catch { return 0; } }
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n * 1000 : 0;
};

export const isStale = (tsMsValue, nowMs, staleMs) => {
  const t = Number(tsMsValue) || 0;
  if (!t) return false;              /* مفيش وقت = منسيبها للهوكس التانية */
  return Number(nowMs) - t > Number(staleMs);
};

/* هوك جاهز يتحط في أول سلسلة beforeHandlers */
export const makeStaleHook = ({ now = () => Date.now(), staleMs = STALE_MS(), log = console.log } = {}) => async (m) => {
  try {
    const age = now() - tsMs(m?.messageTimestamp);
    if (isStale(tsMs(m?.messageTimestamp), now(), staleMs)) {
      log('[ERIN-STALE] drop ageSec=' + Math.round(age / 1000) + ' limitSec=' + Math.round(staleMs / 1000));
      return true;                   /* true = اترمت */
    }
    return false;
  } catch { return false; }
};
