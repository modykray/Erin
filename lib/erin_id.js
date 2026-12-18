/* هوية إيرين الصريحة والمقفولة — للحاجات اللي لازم تكون لإيرين هو بس (زي مفتاح .bb).
   رقمه بالظبط + الـLID المربوط بنفس الرقم. أي هوية تانية = مش إيرين، ومفيش أي fallback
   بيعتبر أي حد «مالك» لما المطابقة تفشل. */

const digits = (s) => String(s || '').replace(/\D/g, '');
const numOf = (j) => String(j || '')
  .replace(/[\u200e\u200f\u061c\u202a-\u202e\ufeff]/g, '')
  .split(':')[0]
  .split('@')[0];

/* رقم إيرين الشخصي والـLID بتاعه (زي 168659775398062@lid اللي بيظهر في اللوج) */
export const ERIN_NUMS = new Set([digits(process.env.ERIN_SELF_NUMBER || '201044013292')].filter(Boolean));
export const ERIN_LIDS = new Set([digits(process.env.ERIN_SELF_LID || '168659775398062')].filter(Boolean));

/* كل الهويات اللي ممكن تحمل الشخص في الرسالة الواحدة */
export const idsOf = (m) => {
  const k = m?.key || {};
  return [m?.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJidAlt, k.remoteJid]
    .filter(Boolean)
    .map(String);
};

/* true بس لو واحدة من الهويات دي رقم إيرين أو الـLID بتاعه. الجروبات مش هوية شخص. */
export const isErin = (m) => {
  for (const jid of idsOf(m)) {
    if (/@g\.us$|@newsletter$|@broadcast$/i.test(jid)) continue;
    const n = numOf(jid);
    if (n && (ERIN_NUMS.has(n) || ERIN_LIDS.has(n))) return true;
  }
  return false;
};
