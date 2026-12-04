/* وصفة: وصفة أكلة بالمصري — TheMealDB (مجاني) ولو مش موجودة يكتبها Gemini المجاني */
import { make, say } from '../../lib/funlib.js';
import { geminiText, geminiReady } from '../../lib/gemini.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const cache = new Map();   /* mealId -> { t, text } */

/* أسماء عربي -> الاسم عند TheMealDB */
const ALIAS = {
  'كشري': 'koshari', 'كشرى': 'koshari',
  'ملوخية': 'mulukhiyah', 'ملوخيه': 'mulukhiyah',
  'فول': 'ful medames', 'فول مدمس': 'ful medames',
  'طعمية': 'tamiya', 'طعميه': 'tamiya', 'فلافل': 'tamiya',
  'فتة': 'fatteh', 'فته': 'fatteh',
  'فطير': 'feteer', 'فطيرة': 'feteer', 'فطيره': 'feteer',
  'شكشوكة': 'shakshuka', 'شكشوكه': 'shakshuka',
  'شاورما': 'shawarma',
  'بيتزا': 'pizza', 'برجر': 'burger', 'برجر لحم': 'burger',
  'مكرونة': 'pasta', 'باستا': 'pasta', 'شوربة': 'soup', 'سلطة': 'salad',
  'كبسة': 'kabsa', 'مندي': 'mandi', 'كسكس': 'couscous', 'برياني': 'biryani',
  'كيك': 'cake', 'بان كيك': 'pancakes', 'بانكيك': 'pancakes'
};
const HAVE = ['كشري', 'ملوخية', 'فول', 'طعمية', 'فتة', 'فطير', 'شكشوكة', 'شاورما'];

const norm = (s) => String(s || '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim().toLowerCase();

const fetchMeal = async (q) => {
  const r = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`, {
    headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000)
  });
  if (!r.ok) throw new Error('mealdb ' + r.status);
  const d = await r.json();
  const m = (d?.meals || [])[0];
  if (!m) return null;
  const ing = [];
  for (let i = 1; i <= 20; i++) {
    const a = m['strIngredient' + i], b = m['strMeasure' + i];
    if (a && String(a).trim()) ing.push(`${b ? String(b).trim() + ' ' : ''}${String(a).trim()}`);
  }
  return {
    id: m.idMeal, name: m.strMeal, area: m.strArea || '', img: m.strMealThumb || '',
    src: m.strSource || '', ing, steps: String(m.strInstructions || '').trim()
  };
};

const SYS = [
  'انت شيف مصري بتكتب وصفات باللهجة المصرية.',
  'لو وصلك نص وصفة، ترجمه للمصري من غير ما تزوّد أو تنقص أي مكوّن أو مقدار، وممنوع تخترع حاجة مش في الأصل.',
  'اكتب بالشكل ده بالظبط:',
  '🧺 المكونات',
  '- كل مكوّن في سطر',
  '',
  '👨‍🍳 الطريقة',
  '1. كل خطوة في سطر مرقّم',
  'خليها مختصرة وواضحة، من غير مقدمات ولا كلام زيادة.'
].join('\n');

const SYS_WRITE = [
  'انت شيف مصري خبرة، بتكتب وصفات بالمصري.',
  'اكتب وصفة الأكلة اللي هتطلبه، لـ 4 أفراد، بمقادير واقعية.',
  'اكتب بالشكل ده بالظبط:',
  '🧺 المكونات',
  '- كل مكوّن في سطر مع المقدار',
  '',
  '👨‍🍳 الطريقة',
  '1. كل خطوة في سطر مرقّم',
  'من غير مقدمات ولا كلام زيادة.'
].join('\n');

const translate = async (meal) => {
  const c = cache.get(meal.id);
  if (c && Date.now() - c.t < 24 * 3600e3) return c.text;
  const user = `اسم الأكلة: ${meal.name}\nالدولة: ${meal.area}\n\nالمكونات:\n${meal.ing.join('\n')}\n\nطريقة التحضير:\n${meal.steps}`;
  const g = await geminiText({ system: SYS, user, maxTokens: 900, temperature: 0.2, timeout: 30000 });
  const text = String(g.text || '').trim();
  if (text) cache.set(meal.id, { t: Date.now(), text });
  return text;
};

export default make('wasfa', 15000, async (m, { conn, text }) => {
  const raw = String(text || '').trim();
  if (!raw) return m.reply(`*اكتب كده: .وصفة كشري*\n_عندي جاهز: ${HAVE.join('، ')} — وأي أكلة تانية هكتبهالك_`);

  const q = ALIAS[norm(raw)] || raw;
  let meal = null;
  try { meal = await fetchMeal(q); } catch (e) { console.error('[ERIN-ERR] wasfa mealdb', e?.message); }
  if (!meal && q !== raw) { try { meal = await fetchMeal(raw); } catch {} }

  if (meal) {
    let body = '';
    if (geminiReady()) {
      try { body = await translate(meal); } catch (e) { console.error('[ERIN-ERR] wasfa gemini', e?.message); }
    }
    const tail = meal.src ? `\n\n🔗 المصدر: ${meal.src}` : '';
    if (!body) {
      const eng = `🧺 Ingredients\n${meal.ing.map((x) => `- ${x}`).join('\n')}\n\n👨‍🍳 Steps\n${meal.steps}`;
      return say(conn, m, `🍲 *${meal.name}*\n_الترجمة مش متاحة دلوقتي، دي الوصفة زي ما هي_${tail}\n\n${eng}`);
    }
    if (meal.img) {
      try { await conn.sendMessage(m.chat, { image: { url: meal.img }, caption: `🍲 *${meal.name}*` }, { quoted: m }); }
      catch (e) { console.error('[ERIN-ERR] wasfa img', e?.message); }
    }
    return say(conn, m, `🍲 *${meal.name}*\n\n${body}${tail}`);
  }

  /* مش موجودة عند المصدر: تتكتب بالمصري من الموديل، ومكتوب إنها من الذكاء الاصطناعي */
  if (!geminiReady()) return say(conn, m, `مش لاقي وصفة لـ *${raw}* 🤷\n_عندي جاهز: ${HAVE.join('، ')}_`);
  let made = '';
  try {
    const g = await geminiText({ system: SYS_WRITE, user: raw, maxTokens: 900, temperature: 0.4, timeout: 30000 });
    made = String(g.text || '').trim();
  } catch (e) { console.error('[ERIN-ERR] wasfa write', e?.message); }
  if (!made) return say(conn, m, `مش لاقي وصفة لـ *${raw}* دلوقتي، جرب تاني بعد شوية 🐦`);
  await say(conn, m, `🍲 *${raw}*\n_🤖 وصفة مكتوبة بالذكاء الاصطناعي — راجعها قبل ما تطبخ_\n\n${made}`);
}, ['وصفة', 'وصفه']);
