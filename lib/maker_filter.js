/* فلتر خفيف بعد التوليد: بيشيل أي جملة فيها نسب البوت لللي بيكلمه.
   القاعدة اللي في البرومبت مش كفاية لوحدها — الموديل ساعات بيولّد «يا صانعي» من نفسه. */
const CLAIMS = [
  /(?:إنت|انت|أنت)\s*(?:اللي|اللى)\s*(?:عملتني|عاملني|بني(?:ت|ا)ني|صنعتني|سويتني|طورتني)/,
  /(?:إنت|انت|أنت)\s*(?:اللي|اللى)\s*(?:عمل|بنى|بنيت|عملت|صنع|سوى|طور)\s*(?:البوت|الروبوت)/,
  /(?:من|ف)\s*(?:صنعك|صنيعتك|برمجة\s*إيدك)/,
  /(?:إنت|انت|أنت)\s*(?:صانعي|مطوري|مطوّري|اللي\s*عملتني)/,
  /(?:يا)\s*(?:صانعي|مطوري|مطوّري|مبتكري)/,
  /(?:البوت\s*ده\s*)?(?:من)\s*صنعك/,
  /(?:إنت|انت|أنت)\s*(?:اللي|اللى)\s*بناك|(?:أنا|انا)\s*من\s*صنعك/,
];
const SPLIT = /(?<=[.!؟?…\n])\s+/;
const FALLBACK = 'مش بشارك تفاصيل زي دي 🙂';

export const hasMakerClaim = (text) => CLAIMS.some((re) => re.test(String(text || '')));

/* بيرجع النص من غير الجمل اللي فيها نسب، ولو كل النص كده بيرجع بديل محايد */
export const stripMakerClaims = (text) => {
  const src = String(text || '');
  if (!src || !hasMakerClaim(src)) return src;
  const kept = src.split(SPLIT).filter((part) => part && !hasMakerClaim(part));
  const out = kept.join(' ').replace(/\s+/g, ' ').trim();
  return out || FALLBACK;
};

/* نسخة بترجع كمان هل حصل تغيير (عشان اللوج) */
export const filterMakerClaims = (text) => {
  const before = String(text || '');
  const after = stripMakerClaims(before);
  return { text: after, changed: after !== before };
};

export const MAKER_FALLBACK = FALLBACK;
