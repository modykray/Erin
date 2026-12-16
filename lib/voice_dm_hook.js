/* فويس نوت في الخاص من غير أي أمر → إيرين يرد بصوت.
   في الجروبات مفيش رد أوتوماتيك: لازم الأمر .ايرين (مع نص أو رد على فويس) عشان ميزعجش حد. */
import { isVoice, runVoiceCommand, ERIN_VOICE } from './voicebot.js';
import { personaSystem } from './persona_prompt.js';
import { isOwnerJid } from './owner_ids.js';

const WHO = 'إيرين، مساعد مصري دمه خفيف بيرد على أسئلة الناس في واتساب.';
const systemFor = (m) => {
  const k = m?.key || {};
  const owner = !!m?.isOwner || isOwnerJid([m?.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJid, k.remoteJidAlt]);
  return personaSystem(WHO, { owner });
};

export const makeVoiceDmHook = ({ sock, log = () => {} } = {}) => async (m) => {
  try {
    if (globalThis.erinOff) return false;
    const chat = String(m.chat || m.key?.remoteJid || '');
    if (!chat || chat.endsWith('@g.us')) return false;
    /* شات البوت مع نفسه: فويس نوت من رقم البوت نفسه بيتعامل زي رسالة مستخدم
       (بس مش الردود اللي إحنا بعتيناها — الفلتر ده بيتم قبلنا في index.js) */
    if (m.key?.fromMe && !m.selfChat) return false;
    if (!isVoice(m) && !isVoice(m.msg)) return false;
    /* الرد لازم يطلع من نفس الرقم اللي جاله الشات: للبوت الفرعي سوكتها هي،
       ومش سوكت البوت الأم. m.client() هي اللي المكتبة بتحطها في الرسالة. */
    let s = null;
    try { if (typeof m.client === 'function') s = await m.client(); } catch {}
    if (!s?.sendMessage) s = (typeof sock === 'function' ? sock() : sock) || globalThis.__erinSock;
    if (!s?.sendMessage) return false;
    log('[ERIN-VOICE] dm-note');
    await runVoiceCommand(m, { conn: s, text: '', system: systemFor(m), voiceId: ERIN_VOICE(), log, tag: 'ERIN-DM' });
    return true;
  } catch (e) { log('[ERIN-VOICE] dm-hook-fail', String(e?.message || e).slice(0, 70)); return false; }
};
