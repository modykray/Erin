import fs from 'fs';
import crypto from 'crypto';

/* ============================================================
   .اختيار — سؤال مسابقة عشوائي كاستطلاع (poll) + 30 ثانية
   بعد الـ30 ثانية البوت بيعلن الإجابة الصح، ولو عرف يقرأ الأصوات
   بيعلن أسماء اللي جاوبوا صح.

   ملاحظة مهمة: نسخة مكتبة واتساب اللي شغالة هنا مابتقرأ أصوات
   الاستطلاع (الكود بتاعها معلّق عندهم)، فبنفك تشفير الصوت بنفسنا
   بالسر اللي بنبعته مع الاستطلاع.
   ============================================================ */

const STATE_DIRS = ['/data', '/tmp'];
let STATE_FILE = '/data/erin_quiz.json';
const TIMER_MS = 30 * 1000;

/* ===== بنك الأسئلة: كل سؤال { q: السؤال، o: الاختيارات، a: رقم الصح } ===== */
const BANK = [
  { q: 'عاصمة مصر إيه؟', o: ['القاهرة', 'الإسكندرية', 'الجيزة', 'أسوان'], a: 0 },
  { q: 'أكبر كوكب في المجموعة الشمسية؟', o: ['المشتري', 'زحل', 'الأرض', 'نبتون'], a: 0 },
  { q: 'السنة الكبيسة كام يوم؟', o: ['366', '365', '364', '367'], a: 0 },
  { q: 'العنصر اللي رمزه الكيميائي O؟', o: ['أكسجين', 'ذهب', 'حديد', 'هيدروجين'], a: 0 },
  { q: 'أطول نهر في أفريقيا؟', o: ['النيل', 'الكونغو', 'النيجر', 'الزمبيزي'], a: 0 },
  { q: 'كام عدد قارات العالم؟', o: ['7', '6', '5', '8'], a: 0 },
  { q: 'أكبر محيط في العالم؟', o: ['الهادي', 'الأطلسي', 'الهندي', 'المتجمد'], a: 0 },
  { q: 'عاصمة اليابان؟', o: ['طوكيو', 'بكين', 'سيول', 'بانكوك'], a: 0 },
  { q: 'كام لاعب في فريق الكورة داخل الملعب؟', o: ['11', '10', '12', '9'], a: 0 },
  { q: 'مين كسب كأس العالم 2022؟', o: ['الأرجنتين', 'فرنسا', 'البرازيل', 'ألمانيا'], a: 0 },
  { q: 'أكبر صحراء حارة في العالم؟', o: ['الصحراء الكبرى', 'الربع الخالي', 'غوبي', 'كالاهاري'], a: 0 },
  { q: 'المثلث كام ضلع؟', o: ['3', '4', '5', '6'], a: 0 },
  { q: 'النبات بياخد أنهي غاز في البناء الضوئي؟', o: ['ثاني أكسيد الكربون', 'الأكسجين', 'النيتروجين', 'الهيدروجين'], a: 0 },
  { q: 'عاصمة فرنسا؟', o: ['باريس', 'روما', 'مدريد', 'برلين'], a: 0 },
  { q: 'كام لاعب في فريق كرة السلة داخل الملعب؟', o: ['5', '6', '7', '4'], a: 0 },
  { q: 'أسرع حيوان بري؟', o: ['الفهد', 'الأسد', 'الحصان', 'الغزال'], a: 0 },
  { q: 'أكبر عضو في جسم الإنسان؟', o: ['الجلد', 'الكبد', 'الرئة', 'القلب'], a: 0 },
  { q: 'كام حرف في اللغة العربية؟', o: ['28', '26', '29', '27'], a: 0 },
  { q: 'عاصمة السعودية؟', o: ['الرياض', 'جدة', 'مكة', 'الدمام'], a: 0 },
  { q: 'الكوكب الأحمر؟', o: ['المريخ', 'الزهرة', 'عطارد', 'المشتري'], a: 0 },
  { q: 'الدقيقة كام ثانية؟', o: ['60', '100', '30', '90'], a: 0 },
  { q: 'أكبر دولة عربية مساحة؟', o: ['الجزائر', 'السعودية', 'السودان', 'ليبيا'], a: 0 },
  { q: 'عاصمة إيطاليا؟', o: ['روما', 'ميلانو', 'نابولي', 'تورينو'], a: 0 },
  { q: 'كام عظمة في جسم الإنسان البالغ؟', o: ['206', '200', '300', '150'], a: 0 },
  { q: 'الحيوان اللي بيتلقب بسفينة الصحراء؟', o: ['الجمل', 'الحصان', 'الحمار', 'الفيل'], a: 0 },
  { q: 'عاصمة ألمانيا؟', o: ['برلين', 'ميونخ', 'هامبورغ', 'فرانكفورت'], a: 0 },
  { q: 'السنة كام شهر؟', o: ['12', '10', '11', '13'], a: 0 },
  { q: 'الكوكب الأقرب للشمس؟', o: ['عطارد', 'الزهرة', 'الأرض', 'المريخ'], a: 0 },
  { q: 'كام لاعب في فريق الكرة الطائرة داخل الملعب؟', o: ['6', '5', '7', '8'], a: 0 },
  { q: 'عاصمة تركيا؟', o: ['أنقرة', 'إسطنبول', 'إزمير', 'بورصة'], a: 0 },
  { q: 'مين كاتب رواية الحرافيش؟', o: ['نجيب محفوظ', 'توفيق الحكيم', 'يوسف إدريس', 'طه حسين'], a: 0 },
  { q: 'العنكبوت كام رجل؟', o: ['8', '6', '10', '4'], a: 0 },
  { q: 'لو خلطنا أزرق وأصفر بيطلع أنهي لون؟', o: ['أخضر', 'برتقالي', 'بنفسجي', 'بني'], a: 0 },
  { q: 'عاصمة إسبانيا؟', o: ['مدريد', 'برشلونة', 'فالنسيا', 'إشبيلية'], a: 0 },
  { q: 'أكبر جزيرة في العالم؟', o: ['جرينلاند', 'مدغشقر', 'بورنيو', 'أستراليا'], a: 0 },
  { q: 'فبراير كام يوم في السنة العادية؟', o: ['28', '29', '30', '31'], a: 0 },
  { q: 'المعدن السائل في درجة حرارة الغرفة؟', o: ['الزئبق', 'الحديد', 'الرصاص', 'النحاس'], a: 0 },
  { q: 'عاصمة المغرب؟', o: ['الرباط', 'الدار البيضاء', 'مراكش', 'فاس'], a: 0 },
  { q: 'كام حاسة أساسية عند الإنسان؟', o: ['5', '4', '6', '7'], a: 0 },
  { q: 'أكبر دولة في العالم مساحة؟', o: ['روسيا', 'كندا', 'الصين', 'أمريكا'], a: 0 },
  { q: 'الأخطبوط عنده كام قلب؟', o: ['3', '1', '2', '4'], a: 0 },
  { q: 'عاصمة الإمارات؟', o: ['أبوظبي', 'دبي', 'الشارقة', 'عجمان'], a: 0 },
  { q: 'أنهي فيتامين بناخده من الشمس؟', o: ['د', 'سي', 'أ', 'ب12'], a: 0 },
  { q: 'المربع كام ضلع؟', o: ['4', '3', '5', '6'], a: 0 },
  { q: 'عاصمة الأردن؟', o: ['عمان', 'إربد', 'الزرقاء', 'العقبة'], a: 0 },
  { q: 'أنهي كوكب مشهور بحلقاته؟', o: ['زحل', 'المشتري', 'أورانوس', 'نبتون'], a: 0 },
  { q: 'البرازيل كسبت كأس العالم كام مرة؟', o: ['5', '4', '6', '3'], a: 0 },
  { q: 'عاصمة الصين؟', o: ['بكين', 'شنغهاي', 'هونغ كونغ', 'قوانغتشو'], a: 0 },
  { q: 'أنهي عضو بيضخ الدم في الجسم؟', o: ['القلب', 'الكبد', 'الرئة', 'الكلى'], a: 0 },
  { q: 'كام سنان عند الإنسان البالغ؟', o: ['32', '28', '30', '36'], a: 0 },
  { q: 'أكبر قارة في العالم؟', o: ['آسيا', 'أفريقيا', 'أوروبا', 'أمريكا الشمالية'], a: 0 },
  { q: 'عاصمة لبنان؟', o: ['بيروت', 'طرابلس', 'صيدا', 'جبيل'], a: 0 },
  { q: 'الساعة كام دقيقة؟', o: ['60', '30', '100', '90'], a: 0 },
  { q: 'الحيوان اللي بيغيّر لونه؟', o: ['الحرباء', 'الأرنب', 'القط', 'الحصان'], a: 0 },
  { q: 'عاصمة روسيا؟', o: ['موسكو', 'سانت بطرسبرغ', 'كازان', 'نوفوسيبيرسك'], a: 0 },
  { q: 'الغاز اللي بنتنفسه؟', o: ['الأكسجين', 'النيتروجين', 'ثاني أكسيد الكربون', 'الهيليوم'], a: 0 },
  { q: 'كام كوكب في المجموعة الشمسية؟', o: ['8', '9', '7', '10'], a: 0 },
  { q: 'أكبر مدينة في مصر سكانًا؟', o: ['القاهرة', 'الإسكندرية', 'الجيزة', 'المنصورة'], a: 0 },
  { q: 'مين اخترع المصباح الكهربائي؟', o: ['توماس إديسون', 'نيوتن', 'أينشتاين', 'أرخميدس'], a: 0 },
  { q: 'عاصمة كندا؟', o: ['أوتاوا', 'تورونتو', 'مونتريال', 'فانكوفر'], a: 0 },
  { q: 'الساعة كام ثانية؟', o: ['3600', '360', '600', '36000'], a: 0 },
  { q: 'أكبر حيوان على الأرض؟', o: ['الحوت الأزرق', 'الفيل', 'الزرافة', 'القرش'], a: 0 },
  { q: 'عاصمة العراق؟', o: ['بغداد', 'البصرة', 'الموصل', 'أربيل'], a: 0 },
  { q: 'كام حرف في اللغة الإنجليزية؟', o: ['26', '24', '25', '27'], a: 0 },
  { q: 'عاصمة الكويت؟', o: ['الكويت', 'الأحمدي', 'حولي', 'الجهراء'], a: 0 },
  { q: 'الأسبوع كام يوم؟', o: ['7', '6', '8', '5'], a: 0 },
  { q: 'عاصمة قطر؟', o: ['الدوحة', 'الوكرة', 'الخور', 'الريان'], a: 0 },
  { q: 'اليد الواحدة كام صباع؟', o: ['5', '4', '6', '3'], a: 0 },
  { q: 'أكبر دولة عربية سكانًا؟', o: ['مصر', 'الجزائر', 'السعودية', 'المغرب'], a: 0 },
  { q: 'عاصمة تونس؟', o: ['تونس', 'صفاقس', 'سوسة', 'بنزرت'], a: 0 },
  { q: 'السنة كام فصل؟', o: ['4', '3', '5', '6'], a: 0 },
  { q: 'عاصمة اليمن؟', o: ['صنعاء', 'عدن', 'تعز', 'الحديدة'], a: 0 },
  { q: 'أطول نهر في أوروبا؟', o: ['الفولغا', 'الدانوب', 'الراين', 'السين'], a: 0 },
  { q: 'عاصمة سوريا؟', o: ['دمشق', 'حلب', 'حمص', 'اللاذقية'], a: 0 },
  { q: 'مين أول رئيس لمصر بعد ثورة 1952؟', o: ['محمد نجيب', 'جمال عبد الناصر', 'أنور السادات', 'حسني مبارك'], a: 0 },
  { q: 'كام سورة في القرآن الكريم؟', o: ['114', '100', '120', '99'], a: 0 },
  { q: 'أطول سورة في القرآن؟', o: ['البقرة', 'آل عمران', 'النساء', 'المائدة'], a: 0 },
  { q: 'كام صلاة مفروضة في اليوم؟', o: ['5', '3', '4', '6'], a: 0 },
  { q: 'عاصمة ليبيا؟', o: ['طرابلس', 'بنغازي', 'مصراتة', 'سبها'], a: 0 },
  { q: 'أول شهر في السنة الهجرية؟', o: ['محرم', 'رمضان', 'شعبان', 'صفر'], a: 0 },
  { q: 'صلاة الفجر كام ركعة؟', o: ['2', '3', '4', '1'], a: 0 },
  { q: 'عاصمة السودان؟', o: ['الخرطوم', 'أم درمان', 'بورتسودان', 'كسلا'], a: 0 },
  { q: 'أكبر قارة من حيث السكان؟', o: ['آسيا', 'أفريقيا', 'أوروبا', 'أمريكا'], a: 0 },
  { q: 'لو خلطنا أحمر وأزرق بيطلع أنهي لون؟', o: ['بنفسجي', 'أخضر', 'برتقالي', 'أصفر'], a: 0 },
  { q: 'عاصمة البحرين؟', o: ['المنامة', 'المحرق', 'الرفاع', 'سترة'], a: 0 },
  { q: 'عاصمة عُمان؟', o: ['مسقط', 'صلالة', 'صحار', 'نزوى'], a: 0 },
  { q: 'شهر رمضان كام يوم؟', o: ['29 أو 30', '28', '31', '27'], a: 0 },
  { q: 'أعمق بحيرة في العالم؟', o: ['بايكال', 'فيكتوريا', 'سوبيريور', 'تانغانيكا'], a: 0 },
  { q: 'عاصمة الجزائر؟', o: ['الجزائر', 'وهران', 'قسنطينة', 'عنابة'], a: 0 },
  { q: 'الشكل السداسي كام ضلع؟', o: ['6', '5', '7', '8'], a: 0 },
  { q: 'مين اللي اكتشف الجاذبية؟', o: ['نيوتن', 'أينشتاين', 'غاليليو', 'كبلر'], a: 0 },
  { q: 'كام كلية في جسم الإنسان؟', o: ['2', '1', '3', '4'], a: 0 },
  { q: 'عاصمة باكستان؟', o: ['إسلام آباد', 'كراتشي', 'لاهور', 'بيشاور'], a: 0 },
  { q: 'كام حلقة في علم الأولمبياد؟', o: ['5', '4', '6', '7'], a: 0 },
  { q: 'عاصمة الهند؟', o: ['نيودلهي', 'مومباي', 'كولكاتا', 'تشيناي'], a: 0 },
  { q: 'النملة كام رجل؟', o: ['6', '8', '4', '10'], a: 0 },
  { q: 'عاصمة إندونيسيا؟', o: ['جاكرتا', 'بالي', 'سورابايا', 'باندونغ'], a: 0 },
  { q: 'أنهي كوكب بيتلقب بالكوكب الأزرق؟', o: ['الأرض', 'نبتون', 'أورانوس', 'المشتري'], a: 0 },
  { q: 'عاصمة البرازيل؟', o: ['برازيليا', 'ريو دي جانيرو', 'ساو باولو', 'سلفادور'], a: 0 },
  { q: 'القرن كام سنة؟', o: ['100', '10', '1000', '50'], a: 0 },
  { q: 'عاصمة المكسيك؟', o: ['مكسيكو سيتي', 'غوادالاخارا', 'مونتيري', 'بويبلا'], a: 0 },
  { q: 'أسرع طائر في العالم؟', o: ['الصقر الشاهين', 'النسر', 'الغراب', 'الحمامة'], a: 0 },
  { q: 'عاصمة السويد؟', o: ['ستوكهولم', 'غوتنبرغ', 'مالمو', 'أوبسالا'], a: 0 },
  { q: 'الدائرة كام درجة؟', o: ['360', '180', '270', '100'], a: 0 },
  { q: 'أنهي حيوان بيغطي جسمه الريش؟', o: ['الطيور', 'الأسماك', 'الزواحف', 'البرمائيات'], a: 0 },
  { q: 'الشمس بتشرق من أنهي جهة؟', o: ['الشرق', 'الغرب', 'الشمال', 'الجنوب'], a: 0 },
  { q: 'كام لاعب في فريق الكريكيت؟', o: ['11', '9', '15', '7'], a: 0 },
];

/* ===== تخزين الأسئلة اللي كل شات شافها ===== */
const loadState = () => {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {}; } catch { return {}; }
};
let STATE = loadState();
let saveTimer = null;
const saveState = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    for (const d of STATE_DIRS) {
      try { fs.writeFileSync(`${d}/erin_quiz.json`, JSON.stringify(STATE)); STATE_FILE = `${d}/erin_quiz.json`; return; }
      catch (e) { if (d === STATE_DIRS[STATE_DIRS.length - 1]) console.error('[ERIN-ERR] quiz save', e?.message); }
    }
  }, 800);
  if (saveTimer.unref) saveTimer.unref();
};

const pickQuestion = (chat) => {
  const st = STATE[chat] && typeof STATE[chat] === 'object' ? STATE[chat] : (STATE[chat] = { used: [], last: -1 });
  if (!Array.isArray(st.used)) st.used = [];
  const used = new Set(st.used || []);
  let pool = BANK.map((_, i) => i).filter((i) => !used.has(i) && i !== st.last);
  if (!pool.length) {
    /* البنك خلص: نبدأ دورة جديدة من غير السؤال الأخير */
    st.used = [];
    pool = BANK.map((_, i) => i).filter((i) => i !== st.last);
  }
  const id = pool[Math.floor(Math.random() * pool.length)];
  st.used.push(id);
  st.last = id;
  STATE[chat] = st;
  saveState();
  return id;
};

/* ===== فك تشفير صوت الاستطلاع (نفس طريقة واتساب) ===== */
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();
const hmac = (data, key) => crypto.createHmac('sha256', key).update(data).digest();

const parseOptions = (plain) => {
  /* PollVoteMessage: field 1 = repeated bytes (هاش كل اختيار) */
  const hashes = [];
  let i = 0;
  while (i < plain.length) {
    const key = plain[i++];
    const field = key >> 3, wire = key & 7;
    if (wire === 2) {
      let len = 0, shift = 0, b;
      do { b = plain[i++]; len |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
      const val = plain.subarray(i, i + len);
      i += len;
      if (field === 1) hashes.push(Buffer.from(val).toString('hex'));
    } else if (wire === 0) { while (plain[i++] & 0x80); }
    else break;
  }
  return hashes;
};

/* بنجرب كل أشكال الهوية (رقم/LID) لأن واتساب بيستخدم شكل مختلف حسب نوع الجروب،
   والتشفير نفسه هو اللي بيأكد الشكل الصح: لو المفتاح غلط الفك بيرفض. */
const decryptVote = (vote, { pollId, creators, voters, secret }) => {
  const ct = Buffer.from(vote.encPayload || []);
  const iv = Buffer.from(vote.encIv || []);
  if (!ct.length || !iv.length) throw new Error('empty vote payload');
  const enc = ct.subarray(0, ct.length - 16);
  const tag = ct.subarray(ct.length - 16);
  const key0 = hmac(secret, Buffer.alloc(32));
  let lastErr = null;
  for (const creatorJid of creators) {
    for (const voterJid of voters) {
      try {
        const sign = Buffer.concat([
          Buffer.from(pollId), Buffer.from(creatorJid), Buffer.from(voterJid),
          Buffer.from('Poll Vote'), Buffer.from([1]),
        ]);
        const decKey = hmac(sign, key0);
        const aad = Buffer.from(`${pollId}\u0000${voterJid}`);
        const d = crypto.createDecipheriv('aes-256-gcm', decKey, iv);
        d.setAAD(aad);
        d.setAuthTag(tag);
        const plain = Buffer.concat([d.update(enc), d.final()]);
        return { hashes: parseOptions(plain), creatorJid, voterJid };
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr || new Error('no jid form worked');
};

/* ===== حالة الاستطلاعات الشغالة ===== */
const ACTIVE = new Map();     /* pollId -> quiz */
const BY_CHAT = new Map();    /* chat -> pollId */
const HOOKED = new WeakSet(); /* conns اللي ركبنا عليها المستمع */

const norm = (j) => String(j || '').replace(/:\d+@/, '@');

const nameOf = async (conn, chat, jid, pushName) => {
  if (pushName && String(pushName).trim()) return String(pushName).trim();
  try {
    const md = await conn.groupMetadata(chat);
    const p = (md?.participants || []).find((x) => [x.id, x.lid, x.phoneNumber, x.participantAlt, x.jid]
      .filter(Boolean).some((y) => norm(y) === norm(jid)));
    if (p) return p.notify || p.name || p.verifiedName || '';
  } catch (e) { /* مش جروب أو النداء فشل */ }
  return '';
};

const handleVote = async (conn, msg) => {
  const pu = msg?.message?.pollUpdateMessage;
  if (!pu) return;
  const pollId = pu.pollCreationMessageKey?.id;
  const quiz = pollId && ACTIVE.get(pollId);
  if (!quiz) { console.log('[ERIN-QUIZ] vote for unknown/finished poll', String(pollId).slice(0, 18)); return; }
  quiz.seen++;
  const key = msg.key || {};
  const voters = [...new Set([key.participant, key.participantAlt, key.participantPn, key.remoteJid].filter(Boolean).map(norm))];
  try {
    const res = decryptVote(pu.vote || {}, { pollId, creators: quiz.creatorJids, voters, secret: quiz.secret });
    const idx = res.hashes.map((h) => quiz.hashIdx.get(h)).filter((x) => x !== undefined);
    if (!idx.length) { console.log('[ERIN-QUIZ] vote with no matching option', res.hashes.length); return; }
    const name = (await nameOf(conn, quiz.chat, res.voterJid, msg.pushName)) || res.voterJid.split('@')[0];
    quiz.votes.set(res.voterJid, { name, idx: idx[0], at: Date.now() });
    quiz.decoded++;
    console.log('[ERIN-QUIZ] vote ok', name, '->', idx[0], '| combo', res.creatorJid, res.voterJid, '| total', quiz.votes.size);
  } catch (e) {
    quiz.failed++;
    console.error('[ERIN-ERR] quiz vote decrypt', String(e?.message || e).slice(0, 120), '| voters', voters.join(','));
  }
};

const attach = (conn) => {
  try {
    if (!conn?.ev || HOOKED.has(conn)) return;
    HOOKED.add(conn);
    conn.ev.on('messages.upsert', ({ messages }) => {
      for (const msg of messages || []) handleVote(conn, msg).catch((e) => console.error('[ERIN-ERR] quiz vote handler', e?.message));
    });
    /* لو المكتبة بعتت تحديث مفكوك بنفسها (نسخة تانية) نستفيد منه كمان */
    conn.ev.on('messages.update', (ups) => {
      for (const u of ups || []) {
        const quiz = u?.key?.id && ACTIVE.get(u.key.id);
        if (!quiz || !u.update?.pollUpdates) continue;
        for (const p of u.update.pollUpdates) {
          const voterJid = norm(p.pollUpdateMessageKey?.participant || p.pollUpdateMessageKey?.remoteJid || '');
          const sel = p.vote?.selectedOptions || [];
          const idx = sel.map((b) => quiz.hashIdx.get(Buffer.from(b).toString('hex'))).filter((x) => x !== undefined);
          if (idx.length) quiz.votes.set(voterJid, { name: voterJid.split('@')[0], idx: idx[0], at: Date.now() });
        }
      }
    });
    console.log('[ERIN-QUIZ] vote listener attached');
  } catch (e) { console.error('[ERIN-ERR] quiz hook', e?.message); }
};

const shuffle = (arr) => {
  const a = arr.map((v, i) => ({ v, i }));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

const run = async (m, { conn }) => {
  const chat = m.chat;
  const running = BY_CHAT.get(chat);
  if (running && ACTIVE.has(running)) {
    return m.reply('⏳ فيه سؤال شغال دلوقتي، استنى لما يخلص وبعدين اكتب .اختيار تاني.');
  }
  attach(conn);

  console.log('[ERIN-QUIZ] pick start', String(chat).slice(-10));
  const qid = pickQuestion(chat);
  const item = BANK[qid];
  console.log('[ERIN-QUIZ] pick ok', qid);
  const order = shuffle(item.o);
  const values = order.map((x) => x.v);
  const correctIdx = order.findIndex((x) => x.i === item.a);
  const secret = crypto.randomBytes(32);

  let sent = null;
  try {
    console.log('[ERIN-QUIZ] sending poll', values.length);
    sent = await conn.sendMessage(chat, {
      poll: {
        name: `❓ ${item.q}`,
        values,
        selectableCount: 1,
        messageSecret: secret,
      },
    }, { quoted: m });
  } catch (e) {
    console.error('[ERIN-ERR] quiz poll', e?.message);
    return m.reply('❌ مش عارف أبعت الاستطلاع دلوقتي. جرب تاني.');
  }

  const pollId = sent?.key?.id;
  if (!pollId) return m.reply('❌ الاستطلاع مبعتش صح. جرب تاني.');

  const mePns = [conn.user?.id, conn.user?.jid, conn.user?.phoneNumber].filter(Boolean).map(norm);
  const meLids = [conn.user?.lid, conn.user?.lidJid].filter(Boolean).map(norm);
  const creatorJids = [...new Set([...mePns, ...meLids])];
  /* لو السوكيت مش معرّف LID بتاعنا، بنجيبه من أعضاء الجروب (واتساب بقى بيشفّر بالـLID) */
  if (!creatorJids.some((j) => j.endsWith('@lid'))) {
    try {
      const md = await conn.groupMetadata(chat);
      const me = (md?.participants || []).find((p) => [p.id, p.phoneNumber, p.participantAlt, p.jid]
        .filter(Boolean).some((y) => mePns.includes(norm(y))));
      for (const y of [me?.id, me?.lid, me?.phoneNumber]) if (y && String(y).endsWith('@lid')) creatorJids.push(norm(y));
    } catch (e) { console.error('[ERIN-ERR] quiz lid lookup', e?.message); }
  }
  console.log('[ERIN-QUIZ] creators', creatorJids.join(','));
  const quiz = {
    pollId, chat, secret, creatorJids,
    correctIdx, values, question: item.q,
    hashIdx: new Map(values.map((v, i) => [sha256(Buffer.from(v)).toString('hex'), i])),
    votes: new Map(), seen: 0, decoded: 0, failed: 0,
    startedAt: Date.now(),
  };
  ACTIVE.set(pollId, quiz);
  BY_CHAT.set(chat, pollId);
  console.log('[ERIN-QUIZ] started', qid, 'chat', chat.slice(-8), 'poll', pollId);

  try { m.react('⏳'); } catch {}

  const finish = async () => {
    ACTIVE.delete(pollId);
    if (BY_CHAT.get(chat) === pollId) BY_CHAT.delete(chat);
    const answer = values[correctIdx];
    const winners = [...quiz.votes.entries()].filter(([, v]) => v.idx === correctIdx);
    const lines = [`⏰ *خلص الوقت!*`, `✅ الإجابة الصح: *${answer}*`];
    if (winners.length) {
      lines.push(`🏆 اللي جاوبوا صح (${winners.length}):`);
      for (const [, v] of winners.slice(0, 25)) lines.push(`• ${v.name}`);
    } else if (quiz.votes.size) {
      lines.push('😅 محدش جاوب صح المرة دي.');
    } else if (quiz.seen || quiz.failed) {
      lines.push('📭 الأصوات وصلتني بس مش قادر أقراها، فمعرفتش أقول مين جاوب.');
    } else {
      lines.push('📭 محدش جاوب.');
    }
    try {
      await conn.sendMessage(chat, { text: lines.join('\n'), mentions: winners.map(([jid]) => jid) }, { quoted: m });
    } catch (e) { console.error('[ERIN-ERR] quiz result', e?.message); }
    console.log('[ERIN-QUIZ] done', { seen: quiz.seen, decoded: quiz.decoded, failed: quiz.failed, voters: quiz.votes.size, winners: winners.length });
  };

  const t = setTimeout(() => { finish().catch((e) => console.error('[ERIN-ERR] quiz finish', e?.message)); }, TIMER_MS);
  if (t.unref) t.unref();
  quiz.timer = t;

  /* إعلان الوقت في الشات */
  try { await conn.sendMessage(chat, { text: '⏱️ عندكم *30 ثانية* — اختاروا الإجابة الصح!' }, { quoted: m }); } catch {}
};

/* للاختبار المحلي فقط */
export const __quizInternals = { pickQuestion, BANK, STATE, decryptVote };

const handler = async (m, ctx) => {
  try {
    return await run(m, ctx);
  } catch (e) {
    const stack = String(e?.stack || '').split('\n').slice(1, 4).join(' <- ');
    console.error('[ERIN-QUIZ-ERR]', String(e?.message || e).slice(0, 180), '|', stack.slice(0, 400));
    try { await m.reply('❌ حصلت مشكلة وأنا بجهز السؤال، جرب تاني كمان شوية.'); } catch {}
  }
};

handler.usage = ['اختيار'];
handler.category = 'games';
handler.command = ['اختيار'];
export default handler;
