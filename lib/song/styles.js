/* ستايلات أمر .صنع: كل كلمة عربية بتتحول لوصف إنجليزي + مزاج + إعدادات مناسبة.
   ACE-Step بياخد caption إنجليزي وبيغنّي الكلمات العربية زي ما هي (vocal_language=ar). */
export const STYLES = {
  'حزين': {
    caption: 'arabic sad ballad, slow tempo, emotional male vocal, piano and strings, minor key, wide reverb',
    bpm: 70, duration: 45, mood: 'حزين',
  },
  'رومانسي': {
    caption: 'arabic romantic pop, soft warm male vocal, acoustic guitar and light strings, gentle groove',
    bpm: 88, duration: 45, mood: 'رومانسي',
  },
  'مهرجان': {
    caption: 'egyptian mahraganat, festival party, heavy 808 bass, fast percussion, energetic group vocal',
    bpm: 105, duration: 45, mood: 'مهرجان',
  },
  'راب': {
    caption: 'arabic rap, boom bap beat, punchy drums, deep bass, confident male flow',
    bpm: 92, duration: 45, mood: 'راب',
  },
};

export const DEFAULT_STYLE = {
  caption: 'arabic pop song, catchy melody, warm male vocal, modern production, radio ready',
  bpm: 96, duration: 45, mood: 'عادي',
};

const norm = (s) => String(s || '')
  .trim()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .toLowerCase();

/* نفس المفاتيح بلهجات شائعة: حزينة / رومنسي / طرب... */
const ALIASES = {
  'حزين': 'حزين', 'حزينه': 'حزين', 'حزن': 'حزين',
  'رومانسي': 'رومانسي', 'رومنسي': 'رومانسي', 'رومانسه': 'رومانسي',
  'مهرجان': 'مهرجان', 'مهرجانات': 'مهرجان', 'فرح': 'مهرجان',
  'راب': 'راب', 'ريب': 'راب',
};

export const pickStyle = (word) => {
  const k = ALIASES[norm(word)];
  return k ? { key: k, ...STYLES[k] } : null;
};

export const randomStyle = (rnd = Math.random) => {
  const keys = Object.keys(STYLES);
  const k = keys[Math.floor(rnd() * keys.length) % keys.length];
  return { key: k, ...STYLES[k] };
};

export const styleKeys = () => Object.keys(STYLES);
