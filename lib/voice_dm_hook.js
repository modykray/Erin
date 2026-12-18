/* فويس نوت في الخاص من غير أي أمر → إيرين يرد بصوت.
   في الجروبات مفيش رد أوتوماتيك: لازم الأمر .ايرين (مع نص أو رد على فويس) عشان ميزعجش حد. */
import { isVoice, runVoiceCommand, ERIN_VOICE } from './voicebot.js';
import { personaSystem, ERIN_PERSONA } from './persona_prompt.js';

const WHO = ERIN_PERSONA;
const systemFor = () => personaSystem(WHO);

export const makeVoiceDmHook = ({ sock, log = () => {} } = {}) => async (m, a) => {
  try {
    if (globalThis.erinOff) return false;
    const chat = String(m.chat || m.key?.remoteJid || '');
    if (!chat || chat.endsWith('@g.us')) return false;
    /* شات البوت مع نفسه: فويس نوت من رقم البوت نفسه بيتعامل زي رسالة مستخدم
       (بس مش الردود اللي إحنا بعتيناها — الفلتر ده بيتم قبلنا في index.js) */
    if (m.key?.fromMe && !m.selfChat) return false;
    if (!isVoice(m) && !isVoice(m.msg)) return false;
    /* في الخاص: مفيش رد تلقائي على فويس عادي — لازم الأمر نفسه (.ايرين أو أي أمر في الريجستري).
       ده بيقلل الإرسال وخطر التقييد، والرد على فويس البوت نفسه بيتعامل في voice_thread. */
    const txt = String(m.text || m.body || '').trim();
    if (!/^[.#!\/]/.test(txt)) {
      log('[ERIN-DM] skip', JSON.stringify({ reason: 'no-command' }));
      return false;
    }
    /* الرد لازم يطلع من نفس الرقم اللي جاله الشات: للبوت الفرعي سوكتها هي،
       ومش سوكت البوت الأم. m.client() هي اللي المكتبة بتحطها في الرسالة. */
    let s = null;
    try { if (typeof m.client === 'function') s = await m.client(); } catch {}
    if (!s?.sendMessage) s = (typeof sock === 'function' ? sock(m, a) : sock) || globalThis.__erinSock || globalThis.erinSock;
    if (!s?.sendMessage) return false;
    log('[ERIN-VOICE] dm-note');
    await runVoiceCommand(m, { conn: s, text: '', system: systemFor(m), voiceId: ERIN_VOICE(), log, tag: 'ERIN-DM' });
    return true;
  } catch (e) { log('[ERIN-VOICE] dm-hook-fail', String(e?.message || e).slice(0, 70)); return false; }
};
