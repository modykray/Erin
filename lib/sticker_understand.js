/* هوك الاستيكر: حد رد على رسالة من البوت باستيكر → نفهم الاستيكر ونرد بأسلوب الشخصية.
   الرد بيروح بنفس مسار الصوت (runVoiceCommand)، فلو الصوت فشل بيرد نص. مفيش تخزين دائم. */
import { ERIN_VOICE, runVoiceCommand, transcribe } from './voicebot.js';
import { ERIN_PERSONA, personaSystem } from './persona_prompt.js';
import { isOwnerJid, mentionsOwnerNum } from './owner_ids.js';
import { isStickerMsg, isReplyToVoice, voiceReplyRec, describeSticker, stickerQuestion } from './sticker_reply.js';
import { quotedId, getTurns } from './voice_thread.js';

export const makeStickerUnderstandHook = ({ log = () => {}, describe = describeSticker, reply = runVoiceCommand } = {}) => async (m) => {
  try {
    if (globalThis.erinOff) return false;
    if (m.key?.fromMe) return false;
    if (!isStickerMsg(m)) return false;
    /* سياق الأصوات بس: الرسالة المردود عليها لازم تكون فويس من شخصية */
    if (!isReplyToVoice(m)) return false;

    const chat = String(m.chat || m.key?.remoteJid || '');
    if (!chat) return false;

    const qid = quotedId(m);
    const rec = voiceReplyRec(m);
    const tag = rec?.tag || 'ERIN';
    const voiceId = rec?.voiceId || ERIN_VOICE();
    /* مفيش سياق محفوظ: نفس قاعدة الهوية — الاسم بيتحققن بس لصاحب الرقم */
    let sysFallback = null;
    if (!rec?.system) {
      let fromOwner = false, ownerMention = false;
      try {
        const k = m?.key || {};
        /* الرقم بس — قايمة المطوّرين مش هوية */
        fromOwner = isOwnerJid([m?.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJid, k.remoteJidAlt]);
        ownerMention = !fromOwner && mentionsOwnerNum(`${m?.text || ''} ${m?.body || ''}`);
      } catch {}
      sysFallback = personaSystem(ERIN_PERSONA, { fromOwner, ownerMention });
    }
    const system = rec?.system || sysFallback;
    /* آخر رد للبوت في نفس المحادثة: سياق اللي الاستيكر بيرد عليه */
    let lastAnswer = '';
    try {
      const turns = rec ? getTurns(chat, rec.user) : [];
      lastAnswer = [...turns].reverse().find((t) => t.role === 'assistant')?.text || '';
    } catch {}

    let s = null;
    try { if (typeof m.client === 'function') s = await m.client(); } catch {}
    const sticker = m.message?.stickerMessage || {};
    log('[ERIN-STKR] hit', JSON.stringify({ tag, animated: !!(sticker.isAnimated || sticker.isVideo), hasQuote: !!qid }));

    let buf = null;
    try { buf = await m.download(); } catch (e) { log('[ERIN-STKR] dl-fail', String(e?.message || e).slice(0, 60)); }
    if (!buf?.length) {
      /* مش عارف أنزّل: مش بنسكت */
      log('[ERIN-STKR] no-buffer');
      try { await m.reply('*مش عارف أشوف الاستيكر ده 😅 ابعتو تاني*'); } catch {}
      return true;
    }

    let desc = '';
    let meta = { hasAudio: false, audioOk: false };
    try {
      const r = await describe(buf, { sticker, transcribe, log });
      desc = typeof r === 'string' ? r : String(r?.desc || '');
      meta = (typeof r === 'object' && r?.meta) || meta;
    } catch (e) { log('[ERIN-STKR] desc-fail', String(e?.message || e).slice(0, 60)); }
    log('[ERIN-STKR] described', JSON.stringify({ chars: desc.length, desc: String(desc).slice(0, 140), animated: !!(sticker.isAnimated || sticker.isVideo), audio: !!meta.hasAudio, audioOk: !!meta.audioOk }));

    /* فيه صوت بس مش سامعه: بنقول للعضو بدل ما نتعامل كأنه ساكت */
    if (meta.hasAudio && !meta.audioOk) {
      log('[ERIN-STKR] audio-unheard');
      try { await m.reply('*الاستيكر ده فيه صوت ومش سامعه 😅 ابعت الكلام كتابة أو فويس*'); } catch {}
      return true;
    }

    await reply(m, { conn: s, text: stickerQuestion(desc, lastAnswer), system, voiceId, tag });
    return true;
  } catch (e) {
    console.error('[ERIN-ERR] sticker-understand', e?.message);
    return false;
  }
};
