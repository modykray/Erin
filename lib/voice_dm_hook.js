/* فويس نوت في الخاص من غير أي أمر → إيرين يرد بصوت.
   في الجروبات مفيش رد أوتوماتيك: لازم الأمر .ايرين (مع نص أو رد على فويس) عشان ميزعجش حد. */
import { isVoice, runVoiceCommand, ERIN_VOICE } from './voicebot.js';

const SYSTEM = 'أنت إيرين، مساعد مصري دمه خفيف بيرد على أسئلة الناس في واتساب. '
  + 'ردّك بالعامية المصرية، جملة أو جملتين قصيرتين جدًا (أقصى ٢٦٠ حرف)، من غير إيموجي ولا هاشتاجات ولا وصف حركة. '
  + 'جاوب على السؤال نفسه على طول. متتكلمش في سياسة أو دين ولا تشخيص طبي.';

export const makeVoiceDmHook = ({ sock, log = () => {} } = {}) => async (m) => {
  try {
    if (globalThis.erinOff) return false;
    const chat = String(m.chat || m.key?.remoteJid || '');
    if (!chat || chat.endsWith('@g.us')) return false;
    if (m.key?.fromMe) return false;
    if (!isVoice(m) && !isVoice(m.msg)) return false;
    const s = (typeof sock === 'function' ? sock() : sock) || globalThis.__erinSock;
    if (!s?.sendMessage) return false;
    log('[ERIN-VOICE] dm-note');
    await runVoiceCommand(m, { conn: s, text: '', system: SYSTEM, voiceId: ERIN_VOICE(), log, tag: 'ERIN-DM' });
    return true;
  } catch (e) { log('[ERIN-VOICE] dm-hook-fail', String(e?.message || e).slice(0, 70)); return false; }
};
