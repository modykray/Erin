/* رتب الفيلق: ثيم Attack on Titan خيالي (مش رتب عسكرية رسمية)، بحدود نقط متزايدة */
export const LEVELS = [
  { min: 0, max: 99, name: '🪖 مجنّد' },
  { min: 100, max: 249, name: '🥾 متدرب' },
  { min: 250, max: 499, name: '⚔️ جندي' },
  { min: 500, max: 799, name: '🕊️ عضو فيلق الاستطلاع' },
  { min: 800, max: 1199, name: '🗡️ جندي نخبة' },
  { min: 1200, max: 1699, name: '🧭 كشّاف الفيلق' },
  { min: 1700, max: 2299, name: '🪝 خبير المناورة' },
  { min: 2300, max: 2999, name: '🎯 قناص النخبة' },
  { min: 3000, max: 3799, name: '🛡️ قائد فرقة' },
  { min: 3800, max: 4699, name: '🧥 قائد سرية' },
  { min: 4700, max: 5699, name: '🏰 قائد حامية' },
  { min: 5700, max: 6799, name: '🐎 قائد كتيبة' },
  { min: 6800, max: 7999, name: '⚡ قائد ميداني' },
  { min: 8000, max: 9299, name: '📜 قائد العمليات' },
  { min: 9300, max: 10699, name: '🥇 عقيد' },
  { min: 10700, max: 12199, name: '🌩️ جنرال' },
  { min: 12200, max: 13799, name: '👑 القائد الأعلى للجيش' },
  { min: 13800, max: 15499, name: '🛡️ قائد الحرس الملكي' },
  { min: 15500, max: 17499, name: '🏛️ عضو المجلس الأعلى' },
  { min: 17500, max: 19999, name: '🔥 حامي الجدران الثلاثة' },
  { min: 20000, max: Infinity, name: '🕊️ قائد الفيلق' },
];

export const FIRST_RANK = LEVELS[0].name;

/* رقم المستوى من مجموع النقط */
export const levelIndexFor = (xp) => {
  const n = Number(xp) || 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (n >= LEVELS[i].min && n <= LEVELS[i].max) return i;
  }
  return LEVELS.length - 1;
};

/* اسم الرتبة من مجموع النقط */
export const rankFor = (xp) => LEVELS[levelIndexFor(xp)].name;

/* النقط المطلوبة للمستوى الجاي (للعرض في البروفايل) */
export const nextLevelXp = (level) => {
  const nxt = LEVELS[Number(level) + 1];
  return nxt ? nxt.min : LEVELS[LEVELS.length - 1].min;
};

export default { LEVELS, FIRST_RANK, levelIndexFor, rankFor, nextLevelXp };
