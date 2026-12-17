/* الفريق المفضل لكل صوت: نادي مصري + نادي أوروبي + منتخب.
   بيتحفظ على الفوليوم في erin_teams.json، فأي تعديل بيفضل ثابت ومش بيتغير كل مرة.
   الجدول اللي تحت هو البذرة الأولى بس — لو الملف موجود بيتم اللي فيه. */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_teams.json';

export const DEFAULT_TEAMS = {
  ERIN:     { eg: 'الأهلي',          eu: 'برشلونة',        nat: 'مصر' },
  SUKUNA:   { eg: 'الزمالك',         eu: 'ريال مدريد',     nat: 'الأرجنتين' },
  GUMBALL:  { eg: 'الإسماعيلي',      eu: 'مانشستر يونايتد', nat: 'مصر' },
  FINN:     { eg: 'بيراميدز',        eu: 'ليفربول',        nat: 'البرازيل' },
  MARINETTE:{ eg: 'الأهلي',          eu: 'باريس سان جيرمان', nat: 'مصر' },
  BASIT:    { eg: 'الاتحاد السكندري', eu: 'أتلتيكو مدريد',  nat: 'المغرب' },
  JAKE:     { eg: 'الزمالك',         eu: 'مانشستر سيتي',   nat: 'مصر' },
  CLARENCE: { eg: 'المصري',          eu: 'تشيلسي',         nat: 'نيجيريا' },
  JEFF:     { eg: 'سموحة',           eu: 'أرسنال',         nat: 'مصر' },
  SUMO:     { eg: 'بيراميدز',        eu: 'توتنهام',        nat: 'اليابان' },
  RIGBY:    { eg: 'الإسماعيلي',      eu: 'ليفربول',        nat: 'مصر' },
  MORDECAI: { eg: 'الأهلي',          eu: 'إشبيلية',        nat: 'مصر' },
  SKIPS:    { eg: 'الاتحاد السكندري', eu: 'إشبيلية',        nat: 'السنغال' },
  BOPS:     { eg: 'الزمالك',         eu: 'برشلونة',        nat: 'مصر' },
  BENSON:   { eg: 'المصري',          eu: 'أتلتيكو مدريد',  nat: 'مصر' },
  MUSCLE:   { eg: 'الاتحاد السكندري', eu: 'تشيلسي',         nat: 'الكاميرون' },
  FIVES:    { eg: 'سموحة',           eu: 'أتلتيك بلباو',   nat: 'مصر' },
  AMIRA:    { eg: 'الأهلي',          eu: 'ريال مدريد',     nat: 'مصر' },
  ICEKING:  { eg: 'الزمالك',         eu: 'مانشستر سيتي',   nat: 'الأرجنتين' },
  BIMO:     { eg: 'بيراميدز',        eu: 'أرسنال',         nat: 'مصر' },
  LEMON:    { eg: 'الإسماعيلي',      eu: 'تشيلسي',         nat: 'المغرب' },
  GOJO:     { eg: 'بيراميدز',        eu: 'برشلونة',        nat: 'البرازيل' },
  MOZAN:    { eg: 'الأهلي',          eu: 'مانشستر يونايتد', nat: 'المغرب' },
  BUGZ:     { eg: 'الزمالك',         eu: 'توتنهام',        nat: 'مصر' },
  DAFFY:    { eg: 'الإسماعيلي',      eu: 'أتلتيكو مدريد',  nat: 'البرازيل' },
};

let data = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) data = j;
} catch {}

/* البذرة: بنكمّل الأصوات اللي مش متسجلة، وبنسيب أي تعديل موجود زي ما هو */
let seeded = false;
for (const [tag, v] of Object.entries(DEFAULT_TEAMS)) {
  const cur = data[tag];
  if (!cur || !cur.eg || !cur.eu || !cur.nat) { data[tag] = { ...v }; seeded = true; }
}
if (seeded) { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] teams save', e?.message); } }

export const teamsOf = (tag) => {
  const t = data[String(tag || '').toUpperCase()];
  return t && t.eg && t.eu && t.nat ? t : null;
};

/* السطر اللي بيدخل في برومبت الشخصية */
export const teamLine = (tag) => {
  const t = teamsOf(tag);
  if (!t) return '';
  return `فريقك المفضل ثابت ومحدد: ${t.eg} في مصر، و${t.eu} في أوروبا، ومنتخب ${t.nat}. `
    + 'لو حد سألك بتشجع مين، أو عن أي دوري أو منتخب، لازم تسمّي فريقك بالاسم من التلاتية دي في سطر قصير بأسلوبك. '
    + 'ممنوع تمامًا ترد بـ«بشجع نفسي» أو «مش بشجع حد» أو «مش مهم» أو تلف وتدور. '
    + 'ولو السؤال «أهلي ولا زمالك» اختار واحد منهم على طول وعلّق عليه بأسلوبك.';
};
