/* هويات المالك في مكان واحد: الرقم والـLID، ومعاهم الرقم التاني لو موجود.
   أي مكان محتاج يعرف "اللي بيكلمني ده إيرين؟" بيستخدم isOwnerJid بدل ما يكرر الأرقام.

   الـLID: مفيش LID مكتوب في الكود. بيتعلم وقت التشغيل من الرسائل نفسها
   (lib/member.js بتحفظ خريطة LID → رقم في الداتابيز)، والمطابقة الأساسية بالرقم
   والـLID بيبقى تأكيد. عشان كده مفيش LID قديم مربوط برقم جديد بالغلط. */
import { knownPn, learnLidPn, numOf } from './member.js';

const digits = (s) => String(s || '').replace(/\D/g, '');

export const OWNER_NUMS = new Set([
  digits(process.env.ERIN_OWNER_NUMBER) || '201044019293',
  digits(process.env.ERIN_OWNER_NUMBER_2),
].filter(Boolean));

export const OWNER_LIDS = new Set([digits(process.env.ERIN_OWNER_LID)].filter(Boolean));

const isLid = (j) => /@lid$/i.test(String(j || ''));
const isPn = (j) => /@s\.whatsapp\.net$/i.test(String(j || ''));

/* رسالة واحدة بتحمل الرقم والـLID مع بعض؟ نسجّل الربط.
   المطابقة الأساسية بالرقم، والـLID بيتحفظ كتأكيد للمرات الجاية. */
export const learnOwnerLid = (jids) => {
  try {
    const list = (Array.isArray(jids) ? jids : [jids]).filter(Boolean).map(String);
    const lids = list.filter(isLid);
    if (!lids.length) return false;
    const ownerPn = list.filter(isPn).map(numOf).find((n) => OWNER_NUMS.has(n));
    if (!ownerPn) return false;
    for (const l of lids) learnLidPn(l, ownerPn + '@s.whatsapp.net');
    return true;
  } catch { return false; }
};

/* بيقبل jid واحد أو مصفوفة */
export const isOwnerJid = (jids) => {
  const list = Array.isArray(jids) ? jids : [jids];
  learnOwnerLid(list);
  for (const raw of list) {
    const n = numOf(raw);
    if (!n) continue;
    if (OWNER_NUMS.has(n) || OWNER_LIDS.has(n)) return true;
    /* LID مش معروف في القايمة: بنحله للرقم الحقيقي ونسأل تاني */
    if (isLid(raw)) {
      const pn = knownPn(raw);
      if (pn && OWNER_NUMS.has(numOf(pn))) return true;
    }
  }
  return false;
};

/* رقم صاحب البوت مذكور في نص الرسالة (منشن @2010... أو مكتوب)؟ الاسم بيتعرف من الرقم بس. */
export const mentionsOwnerNum = (text) => {
  const d = digits(text);
  if (d.length < 8) return false;
  for (const n of [...OWNER_NUMS, ...OWNER_LIDS]) if (n && n.length >= 8 && d.includes(n)) return true;
  return false;
};
