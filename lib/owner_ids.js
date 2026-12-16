/* هويات المالك في مكان واحد: الرقم والـLID، ومعاهم الرقم التاني لو موجود.
   أي مكان محتاج يعرف "اللي بيكلمني ده إيرين؟" بيستخدم isOwnerJid بدل ما يكرر الأرقام. */
const digits = (s) => String(s || '').replace(/\D/g, '');
const numOf = (j) => String(j || '').replace(/[\u200e\u200f\u061c\u202a-\u202e\ufeff]/g, '').split(':')[0].split('@')[0];

export const OWNER_NUMS = new Set([
  digits(process.env.ERIN_OWNER_NUMBER) || '201044013292',
  digits(process.env.ERIN_OWNER_NUMBER_2) || '201044019293',
].filter(Boolean));

export const OWNER_LIDS = new Set([
  digits(process.env.ERIN_OWNER_LID) || '168659775398062',
].filter(Boolean));

/* بيقبل jid واحد أو مصفوفة */
export const isOwnerJid = (jids) => {
  for (const raw of (Array.isArray(jids) ? jids : [jids])) {
    const n = numOf(raw);
    if (n && (OWNER_NUMS.has(n) || OWNER_LIDS.has(n))) return true;
  }
  return false;
};
