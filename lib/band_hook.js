/* هوك البند: أي جروب في قائمة البند — البوت يحاول يخرج منه مرة واحدة ويتجاهل كل رسائله. */
import { isBanned, ban } from './band.js';

const leaveTried = new Set();

export const makeBandHook = ({ log = () => {} } = {}) => async (m) => {
  try {
    if (globalThis.erinOff) return false;
    /* مقفول مع الأمر: مفيش خروج تلقائي من أي جروب غير لما المفتاح يتفتح */
    if (process.env.ERIN_BAND_ENABLED !== '1') return false;
    const chat = String(m?.chat || m?.key?.remoteJid || '');
    if (!chat.endsWith('@g.us')) return false;
    if (!isBanned(chat)) return false;
    /* متجاهلين الرسالة، ومحاولة خروج واحدة بس لكل جروب */
    if (!leaveTried.has(chat)) {
      leaveTried.add(chat);
      try {
        const conn = typeof m.client === 'function' ? await m.client() : null;
        if (conn) {
          await conn.groupLeave(chat);
          log('[ERIN-BAND] left', JSON.stringify({ ok: true }));
        }
      } catch (e) {
        log('[ERIN-BAND] leave-fail', String(e?.message || e).slice(0, 60));
      }
    }
    return true;
  } catch (e) { console.error('[ERIN-ERR] band hook', e?.message); }
  return false;
};

export const _resetLeaveTried = () => leaveTried.clear();
