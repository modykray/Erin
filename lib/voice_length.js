/* طول الرد بيتبع طول رسالة العضو: رسالة قصيرة → رد قصير، رسالة طويلة أو فويس طويل → رد أطول.
   الملف ده بيحسب ميزانية الرد (توكنز + حروف) وبيحقنها في البرومبت كآخر تعليم. */

const WORDS = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/* tier: short | medium | long — الحروف والتوكنز لكل درجة */
export const TIERS = {
  short: { maxTokens: 90, maxChars: 170 },
  medium: { maxTokens: 200, maxChars: 380 },
  long: { maxTokens: 340, maxChars: 700 },
};

const HINTS = {
  short: 'طول الرد هنا: جملة أو جملتين قصيرتين، على قد سؤاله بالظبط.',
  medium: 'طول الرد هنا: جملتين لتلاتة، فكّر السؤال بشرح بسيط من غير حشو.',
  long: 'طول الرد هنا: ٣-٤ جمل تشرح وتكمّل الفكرة، وده أهم من قاعدة الاختصار اللي فوق.',
};

/* من رسالة العضو لدرجة الطول. الفويس الطويل بيرفع الدرجة حتى لو النص اللي اتفرّغ قصير. */
export const budgetFor = (question, opts = {}) => {
  const q = String(question || '').trim();
  const chars = q.length;
  const words = WORDS(q);
  const voiceIn = !!opts.isVoiceIn;
  const voiceSec = Number(opts.voiceSeconds || 0);

  let tier = 'short';
  if ((voiceIn && (voiceSec >= 12 || chars >= 70)) || chars >= 220 || words >= 40) tier = 'long';
  else if (voiceIn || chars >= 90 || words >= 16) tier = 'medium';

  const t = TIERS[tier];
  return { tier, maxTokens: t.maxTokens, maxChars: t.maxChars, hint: HINTS[tier] };
};

/* بيحط ميزانية الطول في آخر البرومبت: بيعوّض سقف الحروف المكتوب في القواعد وبيضيف سطر الطول */
export const withBudget = (system, budget) => {
  const s = String(system || '');
  const capped = s.replace(/أقصى\s*[\d\u0660-\u0669]+\s*حرف/g, `أقصى ${budget.maxChars} حرف`);
  return `${capped} ${budget.hint}`;
};
