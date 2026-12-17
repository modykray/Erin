/* أصوات الشخصيات — كل صوت سطر واحد في الجدول ده. زوّد سطر = صوت جديد، مفيش أي كود تاني.
   كلهم على نفس المسار: نص بعد الأمر أو فويس نوت → تفريغ → جواب → فويس نوت واحد.
   الصوت: Fish s3-pro-free بالـreference_id بتاع الشخصية، وفولباك صوت افتراضي ثم Google TTS ثم نص. */
import { make } from '../../lib/funlib.js';
import { personaSystem } from '../../lib/persona_prompt.js';
import { isOwnerJid } from '../../lib/owner_ids.js';
import { startTurn, replyTurn, pendingOf, lookupVoice } from '../../lib/duel.js';
import { isVoice, transcribe } from '../../lib/voicebot.js';
import { runVoiceCommand, ERIN_VOICE, SUKUNA_VOICE, GUMBALL_VOICE, FINN_VOICE, MARINETTE_VOICE, BASIT_VOICE, JAKE_VOICE, CLARENCE_VOICE, JEFF_VOICE, SUMO_VOICE, RIGBY_VOICE, MORDECAI_VOICE, SKIPS_VOICE, BOPS_VOICE, BENSON_VOICE, MUSCLE_VOICE, FIVES_VOICE, AMIRA_VOICE, ICEKING_VOICE, BIMO_VOICE, LEMON_VOICE, GOJO_VOICE } from '../../lib/voicebot.js';

/* القواعد بقت في مكان واحد مشترك (lib/persona_prompt.js) عشان أي صوت جديد يرثها أوتوماتيك */
export { personaSystem as buildSystem } from '../../lib/persona_prompt.js';

/* ===== الجدول: زوّد سطر هنا وبس ===== */
export const VOICES = [
  { tag: 'ERIN',    label: 'ايرين',  names: ['ايرن', 'ايرين', 'erin'],       voice: ERIN_VOICE,    who: 'إيرين، مساعد مصري دمه خفيف بيرد على أسئلة الناس في واتساب.' },
  { tag: 'SUKUNA',  label: 'سوكونا', names: ['سوكونا', 'sukuna'],            voice: SUKUNA_VOICE,  who: 'سوكونا من جوجوتسو كايسن، بتتكلم بهزار وثقة وغرور خفيف.' },
  { tag: 'GUMBALL', label: 'جامبول', names: ['جامبول', 'gumball'],           voice: GUMBALL_VOICE, who: 'غامبول من عالم غامبول المدهش: طفل قط بريء وحماسي ودمه خفيف.' },
  { tag: 'FINN',    label: 'فين',    names: ['فين', 'finn'],                 voice: FINN_VOICE,    who: 'فين البشري من وقت المغامرة: ولد مغامر مرح بيحب الهزار.' },
  { tag: 'MARINETTE', label: 'مارينت', names: ['مارينت', 'marinette'],        voice: MARINETTE_VOICE, who: 'مارينيت من ميراكولوس: بنت مصرية مرحة وطموحة وبتتكسف بسرعة.' },
  { tag: 'BASIT',   label: 'بسيط',   names: ['بسيط', 'basit'],                voice: BASIT_VOICE,   who: 'بسيط: شخصية مصرية بسيطة ودمها خفيف، بتتكلم على السجية من غير تكلف.' },
  { tag: 'JAKE',    label: 'جيك',    names: ['جيك', 'jake'],                  voice: JAKE_VOICE,    who: 'جيك: شاب بيصنع محتوى فري فاير، دمه خفيف وبيتكلم مع الناس كأنهم أصحابه.' },
  { tag: 'CLARENCE', label: 'كلارنس', names: ['كلارنس', 'clarence'],        voice: CLARENCE_VOICE, who: 'كلارنس: شاب صانع محتوى سوشيال ميديا، دمه خفيف وبيتكلم مع متابعينه كأنهم أصحابه.' },
  { tag: 'JEFF',    label: 'جيف',    names: ['جيف', 'jeff'],                  voice: JEFF_VOICE,    who: 'جيف: شخصية بسيطة بتحب الشرح والتعليم، بتتكلم مع الناس كأنهم أصحابها.' },
  { tag: 'SUMO',    label: 'سومو',   names: ['سومو', 'sumo'],                 voice: SUMO_VOICE,    who: 'سومو: شخصية كرتونية دمه خفيف، بيحب الهزار وبيرد بسرعة وبساطة.' },
  { tag: 'RIGBY',   label: 'ريجبي',  names: ['ريجبي', 'rigby'],              voice: RIGBY_VOICE,   who: 'ريجبي: شاب دمه خفيف وطاقته عالية، بيتكلم مع الناس كأنهم أصحابه.' },
  { tag: 'MORDECAI', label: 'موردكاي', names: ['موردكاي', 'mordecai'],          voice: MORDECAI_VOICE, who: 'موردكاي: شاب هادي ودمه خفيف، بيرد ببساطة وبيهزر من غير تكلف.' },
  { tag: 'SKIPS',   label: 'سكيبس',  names: ['سكيبس', 'skips'],              voice: SKIPS_VOICE,   who: 'سكيبس: شخصية بتحكي وتشرح ببساطة وبطريقة مسلية، ودمها خفيف.' },
  { tag: 'BOPS',    label: 'بوبس',   names: ['بوبس', 'bops'],                voice: BOPS_VOICE,    who: 'بوبس: شاب صغير دمه خفيف وطاقته عالية، بيرد بسرعة وبساطة.' },
  { tag: 'BENSON',  label: 'بينسون', names: ['بينسون', 'benson'],            voice: BENSON_VOICE,  who: 'بينسون: شخصية كرتونية كبار شوية ودمها خفيف، بترد بجدعنة وبساطة.' },
  { tag: 'MUSCLE',  label: 'مسل',    names: ['مسل', 'muscle'],                voice: MUSCLE_VOICE,  who: 'مسل: شخصية قوية وجسمها ضخم، دمها خفيف وبتتكلم بحماس وبساطة.' },
  { tag: 'FIVES',   label: 'فايف',   names: ['فايف', 'fives'],                voice: FIVES_VOICE,   who: 'فايف: شخصية هادية وخفيفة الظل، بترد بجمل قصيرة وبطريقة مسلية.' },
  { tag: 'AMIRA',   label: 'اميرة',  names: ['اميرة', 'أميرة', 'اميره', 'amira'], voice: AMIRA_VOICE, who: 'أميرة: بنت مصرية دمها خفيف وواثقة، بتتكلم ببساطة وبتضحك من قلبها.' },
  { tag: 'ICEKING', label: 'ملك الجليد', names: ['ملك', 'الملك', 'iceking'], strip: ['الجليد'], voice: ICEKING_VOICE, who: 'ملك الجليد: شخصية باردة وواثقة ودمها خفيف، بتتكلم بهدوء وبساطة.' },
  { tag: 'BIMO',    label: 'بيمو',   names: ['بيمو', 'bimo'],                voice: BIMO_VOICE,    who: 'بيمو: شخصية مصرية دمها خفيف، بتتكلم ببساطة وبطريقة مسلية.' },
  { tag: 'LEMON',   label: 'ليمون',  names: ['ليمون', 'lemon'],              voice: LEMON_VOICE,   who: 'ليمون غراب: شخصية مرحة ولسانها حلو، بترد بخفة دم وبساطة.' },
  { tag: 'GOJO',    label: 'غوجو',   names: ['غوجو', 'gojo'],                voice: GOJO_VOICE,    who: 'غوجو من جوجوتسو كايسن: واثق وبيتنمّر بهدوء، دمه خفيف ولسانه سريع، بيرد بجُمل قصف قصيرة وبيرد على اللي قدامه بسخرية وتحدي من غير تكرار.' },
];
/* ================================== */

/* المالك بس هو اللي بياخد سطر "اللي بيكلمك ده إيرين" — أي حد تاني لأ */
export const senderIsOwner = (m) => {
  if (m?.isOwner) return true;
  const k = m?.key || {};
  return isOwnerJid([m?.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJid, k.remoteJidAlt]);
};

/* اسم الصوت -> tag بتاعه، عشان ".سوكونا غوجو ..." نعرف مين بيتكلم ومين المقصود */
const TAG_OF_NAME = new Map();
for (const v of VOICES) for (const n of v.names) TAG_OF_NAME.set(String(n).toLowerCase(), v.tag);

const build = (v) => {
  const handler = make(`voice_${v.tag.toLowerCase()}`, 20000, async (m, { conn, text, hear }) => {
    const system = personaSystem(v.who, { owner: senderIsOwner(m) });
    /* أسماء من كلمتين زي ".ملك الجليد": الكلمة التانية جزء من الاسم مش من النص */
    let t = String(text || '');
    for (const w of (v.strip || [])) {
      const s = t.trimStart();
      if (s.startsWith(w)) { t = s.slice(w.length).trimStart(); break; }
    }

    /* ===== أي أمر صوت بيرد على رسالة = رد بأسلوب الشخصية =====
       - رد على فويس → بنفرّغه (أو ناخد آخر سطر لو الريك من فويساتنا) والبوت يرد بأسلوبه.
       - رد على رسالة نصية → النص هو اللي بيرد عليه.
       - أي كلام بعد اسم الصوت هنا توجيه للرد، مش جملة تتقال.
       - الحرفي بقى له صيغة صريحة: ".صوت قول <كلام>". */
    const quotedAny = !!m.quoted;
    const qv = quotedAny && (isVoice(m.quoted) || m.quoted.audioMessage || m.quoted.msg?.audioMessage);
    console.log('[ERIN-VOICE] raw', JSON.stringify({ tag: v.tag, quoted: !!quotedAny, quotedVoice: !!qv, quotedId: (m.quoted?.key?.id || m.quoted?.id || '').slice(0, 24), text: String(t || '').slice(0, 100) }));

    if (quotedAny) {
      const qid = m.quoted.key?.id || m.quoted.id;
      const known = qv ? lookupVoice(qid) : null;
      let line = '';
      if (qv) {
        line = known?.lastLine || '';
        if (!line) {
          try {
            const buf = await m.quoted.download();
            if (buf?.length) line = await (hear || transcribe)(buf);
          } catch (e) { console.log('[ERIN-DUEL] dl-fail', String(e?.message || e).slice(0, 50)); }
        }
      } else {
        line = String(m.quoted.text || m.quoted.body || m.quoted.msg?.conversation || '').trim();
      }
      line = String(line || '').trim();
      console.log('[ERIN-DUEL] branch', JSON.stringify({ branch: 'reply', quotedVoice: !!qv, knownVoice: !!known, lineChars: line.length, guideChars: t.trim().length }));
      if (!line || /مفيش كلام واضح/.test(line)) {
        return m.reply('*مش سامع الريك ده* — ابعته مكتوب وأنا أرد عليه.');
      }
      const r = await replyTurn({ chat: m.chat, myTag: v.tag, myLabel: v.label, fromTag: known?.tag || null, fromLabel: VOICES.find((x) => x.tag === known?.tag)?.label || null, line, extra: t.trim(), conn, m, system, voiceId: v.voice() });
      if (!r.ok) {
        if (r.reason === 'tts') return m.reply('*مش قادر أطلع الصوت دلوقتي 😕 جرّب تاني*');
        if (r.reason === 'send') return m.reply('*مش قادر أبعت الفويس هنا، جرّب في شات تاني*');
        if (r.reason === 'no-answer') return m.reply('*مش قادر أرد دلوقتي، جرّب تاني*');
      }
      return;
    }

    /* الحرفي الصريح: ".صوت قول <كلام>" */
    const sayMatch = /^قول\s+(.+)$/s.exec(t.trim());
    if (sayMatch) {
      console.log('[ERIN-DUEL] branch', JSON.stringify({ branch: 'verbatim-explicit', chars: sayMatch[1].length }));
      const r = await startTurn({ chat: m.chat, fromTag: v.tag, toTag: null, line: sayMatch[1], conn, m, system, voiceId: v.voice() });
      if (!r.ok) {
        if (r.reason === 'tts') return m.reply('*مش قادر أطلع الصوت دلوقتي 😕 جرّب تاني*');
        if (r.reason === 'send') return m.reply('*مش قادر أبعت الفويس هنا، جرّب في شات تاني*');
      }
      return;
    }

    /* ===== حوار بين صوتين =====
       ".سوكونا غوجو <كلام>" → سوكونا يقول الكلام موجّه لغوجو، ويتحفظ إن غوجو هو اللي يرد.
       ".غوجو رد عليه" → غوجو يرد على آخر سطر، والريك فيه اللفة الأخيرة + الرد. */
    const first = (t.trim().split(/\s+/)[0] || '').toLowerCase();
    const otherTag = TAG_OF_NAME.get(first);
    if (otherTag && otherTag !== v.tag) {
      const line = t.trim().slice(first.length).trim();
      if (!line) return m.reply(`*اكتب الكلام اللي ${v.label} يقوله لـ${VOICES.find((x) => x.tag === otherTag)?.label || ''}*\n> مثال: .${v.names[0]} ${VOICES.find((x) => x.tag === otherTag)?.names[0] || ''} انت بتتكلم ليه؟`);
      const r = await startTurn({ chat: m.chat, fromTag: v.tag, toTag: otherTag, line, conn, m, system, voiceId: v.voice() });
      if (!r.ok) {
        if (r.reason === 'tts') return m.reply('*مش قادر أطلع الصوت دلوقتي 😕 جرّب تاني*');
        if (r.reason === 'send') return m.reply('*مش قادر أبعت الفويس هنا، جرّب في شات تاني*');
      }
      return;
    }

    /* رد داخل حوار شغال: "رد عليه" أو رد على الفويس اللي بعتناه */
    const saysReply = /^رد\s*عليه/.test(t.trim()) || /^ردّ\s*عليه/.test(t.trim());
    if (saysReply || (otherTag && otherTag !== v.tag)) console.log('[ERIN-DUEL] branch', JSON.stringify({ branch: saysReply ? 'reply-chain' : 'start-duel' }));
    const st = pendingOf(m.chat);
    const quotingOurs = !!m.quoted && st && st.toTag === v.tag && (m.quoted.key?.id || m.quoted.id);
    if (saysReply || (st && st.toTag === v.tag && !t.trim() && quotingOurs)) {
      const extra = t.trim().replace(/^ردّ?\s*عليه/, '').trim();
      if (!st) return m.reply('*مفيش حد بيكلمك دلوقتي* — ابدأ انت الأول: .' + v.names[0] + ' ' + (VOICES.find((x) => x.tag !== v.tag)?.names[0] || '') + ' <كلامك>');
      if (st.toTag !== v.tag) {
        const who = VOICES.find((x) => x.tag === st.toTag)?.label || 'حد تاني';
        return m.reply(`*الدور على ${who}* — مفيش حوار ليك هنا.`);
      }
      const r = await replyTurn({ chat: m.chat, myTag: v.tag, myLabel: v.label, fromLabel: VOICES.find((x) => x.tag === st.fromTag)?.label || null, extra, conn, m, system, voiceId: v.voice() });
      if (!r.ok) {
        if (r.reason === 'none') return m.reply('*مفيش حوار محفوظ في الشات ده*');
        if (r.reason === 'tts') return m.reply('*مش قادر أطلع الصوت دلوقتي 😕 جرّب تاني*');
        if (r.reason === 'send') return m.reply('*مش قادر أبعت الفويس هنا، جرّب في شات تاني*');
        if (r.reason === 'no-answer') return m.reply('*مش قادر أرد دلوقتي، جرّب تاني*');
      }
      return;
    }
    await runVoiceCommand(m, { conn, text: t, system, voiceId: v.voice(), tag: v.tag });
  }, v.names, v.names[0], { dm: true });
  handler.category = 'ai';
  return handler;
};

export default VOICES.map(build);
