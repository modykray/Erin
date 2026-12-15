/* رتب نقط الجروبات: مبتدئ → أسطورة.
   دي رتب نظام النقط الجديد بس — منفصلة تماماً عن رتب الألعاب والبروفايل
   في lib/levels.js اللي مالمسناهاش. */
export const GROUP_RANKS = [
  { min: 0, name: '🌱 مبتدئ' },
  { min: 50, name: '📘 متعلم' },
  { min: 150, name: '⚡ نشيط' },
  { min: 350, name: '🎯 متمرس' },
  { min: 700, name: '🧠 محترف' },
  { min: 1200, name: '🔥 خبير' },
  { min: 2000, name: '💡 مبدع' },
  { min: 3200, name: '👑 قائد' },
  { min: 5000, name: '🐉 أسطوري' },
  { min: 8000, name: '🏆 أسطورة' },
];

export const groupRankIndex = (xp) => {
  const n = Number(xp) || 0;
  let idx = 0;
  for (let i = 0; i < GROUP_RANKS.length; i++) if (n >= GROUP_RANKS[i].min) idx = i;
  return idx;
};

export const groupRank = (xp) => GROUP_RANKS[groupRankIndex(xp)].name;

export const nextGroupRank = (xp) => {
  const idx = groupRankIndex(xp);
  const nxt = GROUP_RANKS[idx + 1];
  return nxt ? { name: nxt.name, need: nxt.min - (Number(xp) || 0) } : null;
};

export default { GROUP_RANKS, groupRank, groupRankIndex, nextGroupRank };
