/* «مين مطورك؟» — رد جاهز ثابت، مش قاعدة في البرومبت بس، عشان يطلع بنفس الشكل كل مرة.
   بيشتغل لكل الأصوات ولأي حد ما عدا إيرين نفسه (fromOwner). */

export const DEV_ANSWER = 'طورني المبرمج والمطور إيرن، وهو من مواليد الفيوم سنة 2007 وعاش في القاهرة، وبيمرض بمرض الكانسر — ادعوله بالشفاء.';

const norm = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const ASK = /(^|\s)(مين|مينو|منو|مينو اللي|مين اللي)(\s|$)/;
const MAKER = /(مطورك|مطور|عملك|اللي عملك|صنعك|برمجك|انشاك|انشأك|صانعك|بتاعك انت)/;
const EN = /(who\s+(made|developed|built|created)\s+you|your\s+(developer|creator|maker|programmer))/i;

/* سؤال عن المطوّر؟ (بعد التطبيع عشان أ/ا و ة/ه و ى/ي) */
export const isDevQuestion = (t) => {
  const n = norm(t);
  if (!n) return false;
  if (EN.test(String(t))) return true;
  return ASK.test(n) && MAKER.test(n);
};

/* الرد الجاهز أو null. إيرين نفسه مياخدهاش. */
export const cannedFor = (t, { fromOwner = false } = {}) => (!fromOwner && isDevQuestion(t) ? DEV_ANSWER : null);
