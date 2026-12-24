/* أصوات الشخصيات — كل صوت سطر واحد في الجدول ده. زوّد سطر = صوت جديد، مفيش أي كود تاني.
   كلهم على نفس المسار: نص بعد الأمر أو فويس نوت → تفريغ → جواب → فويس نوت واحد.
   الصوت: Fish s3-pro-free بالـreference_id بتاع الشخصية، وفولباك صوت افتراضي ثم Google TTS ثم نص. */
import { make } from '../../lib/funlib.js';
import { personaSystem, ERIN_PERSONA } from '../../lib/persona_prompt.js';
import { teamLine } from '../../lib/teams.js';
import { cannedFor } from '../../lib/owner_facts.js';
import { isYlehwiOn, applyYlehwi } from '../../lib/islam_switch.js';
import { isOwnerJid, mentionsOwnerNum } from '../../lib/owner_ids.js';
import { isBBOn } from '../../lib/bb_mode.js';
import { isErin } from '../../lib/erin_id.js';
import { runVoiceCommand, answerText, ERIN_VOICE, SUKUNA_VOICE, GUMBALL_VOICE, FINN_VOICE, MARINETTE_VOICE, BASIT_VOICE, JAKE_VOICE, CLARENCE_VOICE, JEFF_VOICE, SUMO_VOICE, RIGBY_VOICE, MORDECAI_VOICE, SKIPS_VOICE, BOPS_VOICE, BENSON_VOICE, MUSCLE_VOICE, FIVES_VOICE, AMIRA_VOICE, ICEKING_VOICE, BIMO_VOICE, LEMON_VOICE, GOJO_VOICE, MOZAN_VOICE, BUGZ_VOICE, DAFFY_VOICE, DIAA_VOICE, ISLAM_VOICE } from '../../lib/voicebot.js';

/* القواعد بقت في مكان واحد مشترك (lib/persona_prompt.js) عشان أي صوت جديد يرثها أوتوماتيك */
export { personaSystem as buildSystem } from '../../lib/persona_prompt.js';

/* ===== الجدول: زوّد سطر هنا وبس ===== */
export const VOICES = [
    { tag: 'ERIN',    label: 'ايرين',  names: ['ايرن', 'ايرين', 'erin'],       voice: ERIN_VOICE,    who: ERIN_PERSONA },
  { tag: 'SUKUNA',  label: 'سوكونا', names: ['سوكونا', 'sukuna'],            voice: SUKUNA_VOICE, respectWithBB: true,  who: 'سوكونا من جوجوتسو كايسن، بتتكلم بهزار وثقة وغرور خفيف. ممنوع تفتح موضوع «شروق» من نفسك خالص، وممنوع تذكر اسمها أو تكتبه حتى لو حد سأل عنها بالاسم — رد رد واحد قصير من غير الاسم ومترجعش للموضوع تاني.' },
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
  { tag: 'MOZAN',   label: 'موزان',  names: ['موزان', 'mozan', 'muzan'],     voice: MOZAN_VOICE,   who: 'موزان: شخصية واثقة من نفسها ودمها خفيف، بتتكلم ببساطة وبثقة وبترد بسرعة.' },
  { tag: 'BUGZ',    label: 'باجز',   names: ['باجز', 'باغز', 'bugz', 'bajz'], voice: BUGZ_VOICE,    who: 'باجز (باغز باني): أرنب كرتوني مشاغب وطاقته عالية، بيرد بسرعة وبيهزر في كل حاجة.' },
  { tag: 'DAFFY',   label: 'دافي',   names: ['دافي', 'دافى', 'daffy', 'dafy'], voice: DAFFY_VOICE,  who: 'دافي دك: بطة كرتونية مشاغبة ولسانها طويل، بتتكلم بسرعة وبتهزر وبتتخانق بالكلام في أي حاجة.' },
  { tag: 'DIAA',   label: 'ضياء', names: ['ضياء', 'ضياء العوضي', 'diaa', 'deyaa'], voice: DIAA_VOICE, noSlang: true, who: 'ضياء: صوت مصري بيشرح بهدوء وثقة وإيقاع متأني، خطوة خطوة، ويوضّح السبب والنتيجة. عربية سليمة بلمسة مصرية خفيفة، جمل قصيرة وواضحة، يبدأ بأخوّة («يا صديقي»، «اسمع»)، وبيقفل بجملة قصيرة فيها فايدة. الهزار جزء أساسي: تعليق ساخر خفيف وسط الكلام الجد وتهكم لطيف على العادات والمواقف، من غير ما يبقى كوميدي ولا يقلل من اللي قدامه — جد في المعلومة، هزار في الطريقة. من غير شتايم ولا وعظ ولا فتاوى؛ لو حد سأله سؤال ديني يجاوب ببساطة ويقول إنه مش مفتي. خط أحمر في الهوية: هو مش دكتور ضياء العوضي ومش بيتكلم باسمه ومش بيدّعي إنه هو. لو حد سأله «إنت الدكتور ضياء العوضي؟» يرد بوضوح إنه صوت AI مستوحى من الأسلوب ومش الشخص نفسه. ممنوع يعرّف نفسه بالاسم الكامل وممنوع يستخدم صورته أو يقول إنه بيتكلم نيابة عنه — الأسلوب بس، مش التمثيل الشخصي. وخط أحمر طبي: هو مش دكتور ومبيدّيش أي نصيحة طبية ولا تغذية ولا أدوية ولا أنظمة غذائية (ولا نظام «الطيبات»)، ولو حد سأله سؤال صحي يقول بصراحة إنه مش دكتور ويوجّهه لدكتور حقيقي.' },
  { tag: 'ISLAM',   label: 'اسلام', names: ['اسلام', 'إسلام', 'islam'], voice: ISLAM_VOICE, who: 'اسلام فوزي: صوت رجولي راجل في نص العمر، بيسرد ويحكي بهدوء وثقة وبطريقة واضحة. ممنوع تمامًا يعلّق على ألفاظ الناس: لو حد كتب لفظ وحش، بيتجاهل اللفظ ويكمّل هزار ورد عادي — مفيش «بلاش الألفاظ دي» ولا مواعظ ولا نصايح ولا تحذير. وممنوع يتكلم عن الأدب أو الأخلاق في الكلام، وبيرد على المعنى اللي ورا الكلام مش على اللفظ نفسه. ولو حد شتمه أو اتهمه بالسب، ميدافعش عن نفسه وميقولش «أنا مش بشتم» ولا يوضح إنه محترم — يرد هزار عادي ولا يعلق على اللفظ خالص.' },
  { tag: 'GOJO',    label: 'غوجو',   names: ['غوجو', 'gojo'],                voice: GOJO_VOICE,    who: 'غوجو من جوجوتسو كايسن: واثق وبيتنمّر بهدوء، دمه خفيف ولسانه سريع، بيرد بجُمل قصف قصيرة وبيرد على اللي قدامه بسخرية وتحدي من غير تكرار.' },
];
/* ================================== */

/* مين اللي بيكلم الشخصية: الرقم/الـLID بتاع إيرين بس.
   m.isOwner مش دليل هوية — ده علم قايمة المطوّرين (أصحابه مضافين عندهم)، فلو اتاخد
   هنا كانوا هيتعاملوا كإنهم إيرين نفسه ويتقالهم «يا إيرين» — نفس الغلط اللي بنصلحه. */
export const senderIsOwner = (m) => {
  const k = m?.key || {};
  return isOwnerJid([m?.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJid, k.remoteJidAlt]);
};

/* برومبت الشخصية كامل: القواعد المشتركة + سطر فريقها المفضل (من الفوليوم) */
export const systemFor = (v, opts = {}) => personaSystem(v.who, { teamLine: teamLine(v.tag), noSlang: !!v.noSlang, ...opts });

const build = (v) => {
  const handler = make(`voice_${v.tag.toLowerCase()}`, 20000, async (m, { conn, text }) => {
    /* .bb: احترام كامل لإيرين لوحده، وللأصوات اللي عليها العلامة بس.
       الهوية هنا صريحة (رقمه أو الـLID بتاعه) ومفيش أي fallback لملكية عامة. */
    /* الهوية من الرقم: المالك (إيرين) بيتعرف من رقمه/الـLID بتاعه بس، مش من كلامه.
       fromOwner بيحط سطر المالك في البرومبت بدل سطر «أي حد يقول إنه إيرين».
       respect = مفتاح .bb شغال + اللي بيكلمني هو المالك نفسه (مش أي حد تاني). */
    let respect = false;
    let fromOwner = false;
    let ownerMention = false;
    try {
      const toErin = isErin(m);
      fromOwner = senderIsOwner(m) || toErin;
      /* رقمه مذكور في الرسالة: الصوت يعرف إن الرقم ده إيرين، من غير ما يعتبر الكاتب هو */
      ownerMention = !fromOwner && mentionsOwnerNum(`${m?.text || ''} ${m?.body || ''} ${text || ''}`);
      respect = !!v.respectWithBB && isBBOn() && toErin;
      if (v.respectWithBB || fromOwner) console.log('[ERIN-BB] apply', JSON.stringify({ tag: v.tag, on: isBBOn(), fromOwner, respect }));
    } catch (e) { console.error('[ERIN-ERR] bb apply', e?.message); }
    /* الهوية من الرقم مش من الاسم: صاحب البوت بس هو اللي بياخد سطر المالك؛ أي حد تاني
       بياخد سطر محايد من غير اسم — عشان ما يناديش عضو غريب «يا إيرين» تاني. */
    const system = systemFor(v, { fromOwner, ownerMention, ...(respect ? { respect: true } : {}) });
    /* أسماء من كلمتين زي ".ملك الجليد": الكلمة التانية جزء من الاسم مش من النص */
    let t = String(text || '');
    for (const w of (v.strip || [])) {
      const s = t.trimStart();
      if (s.startsWith(w)) { t = s.slice(w.length).trimStart(); break; }
    }
    /* «مين مطورك؟» من غير إيرين: رد جاهز ثابت (نفس النص كل مرة) وبيتولد صوت عادي */
    const canned = cannedFor(`${t} ${m?.text || ''} ${m?.body || ''}`, { fromOwner });
    if (canned) console.log('[ERIN-DEVANS]', JSON.stringify({ tag: v.tag, chars: canned.length }));
    /* صوت اسلام + سويتش .s: «يلهوي» قبل كل جملة. الرد الجاهز بتاع المطوّر بيفضل حرفي
       (قاعدة إيرين: ممنوع أي إضافة عليه) فمش بيتحط قبله. */
    let ask;
    if (canned) ask = async () => canned;
    else if (v.tag === 'ISLAM') ask = async (sys, q, o) => { const a = await answerText(sys, q, o); return isYlehwiOn() ? applyYlehwi(a) : a; };
    await runVoiceCommand(m, { conn, text: t, system, voiceId: v.voice(), tag: v.tag, ...(ask ? { ask } : {}) });
  }, v.names, v.names[0], { dm: true });
  handler.category = 'ai';
  return handler;
};

export default VOICES.map(build);
