/* رقم الاقتران: اللي بيتحفظ لازم يكون رقم تليفون حقيقي بصيغة دولية.
   المشكلة اللي كانت بتحصل: التنصيب بياخد m.sender زي ما هو، وواتساب بيبعت
   الـLID في m.sender كتير (رقم داخلي مش رقم تليفون)، فيتحفظ رقم غلط ويطلب
   كود اقتران عليه. ولو الرقم اتكتب محلي (01044013292) كان بيتحفظ بصفر زيادة.

   القاعدة: بنختار أول هوية *PN* حقيقية (@s.whatsapp.net)، ولو مفيش بنحل الـLID،
   وبعدها بنطبّع الرقم (شيل 00، حوّل 0 المحلي لـ20) ونتحقق من الصيغة الدولية.
   لو مفيش رقم صالح → نرفض، مش نحفظ أي حاجة. */
const digits = (s) => String(s || '').replace(/\D/g, '');
const isPn = (j) => /@s\.whatsapp\.net$/i.test(String(j || ''));

export const normalizePairNumber = (raw) => {
  let n = digits(raw);
  if (!n) return { ok: false, why: 'empty' };
  if (n.startsWith('00')) n = n.slice(2);
  /* محلي مصري: 01044013292 (١١ رقم) → 201044013292 */
  if (n.length === 11 && n.startsWith('0')) n = '20' + n.slice(1);
  /* 0 دولي زيادة: 0201554302724 */
  if (n.length === 13 && n.startsWith('0')) n = n.slice(1);
  if (!/^[1-9]\d{9,14}$/.test(n)) return { ok: false, why: 'bad-format', digits: n.length };
  /* مصر: 20 + ١٠ أرقام = ١٢ بالظبط. أي طول تاني يبقى رقم غلط (زي 2001515218871). */
  if (n.startsWith('20') && n.length !== 12) return { ok: false, why: 'bad-eg-length', digits: n.length };
  return { ok: true, number: n };
};

export const pickPairNumber = ({ sender, key, resolved }) => {
  const cands = [sender, key?.participant, key?.participantPn, key?.participantAlt, key?.remoteJidAlt, resolved];
  const pn = cands.find((c) => isPn(c));
  if (!pn) return { ok: false, why: 'no-pn', from: 'lid' };
  const r = normalizePairNumber(String(pn).split('@')[0].split(':')[0]);
  if (!r.ok) return { ...r, from: 'pn' };
  return { ...r, from: 'pn' };
};
