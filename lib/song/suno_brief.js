/* وصف غني لسونو في الوضع البسيط (simple) + عنوان حقيقي للأغنية.
   الوصف لازم يحتوي دايمًا: كلمة «مصري» + نوع الأغنية + المزاج + وصف الصوت — ده اللي
   بيفرض إن الأغنية عربية مصرية ومتغنية، مش موسيقى بس.
   لو الموديل وقع، فيه وصف وعنوان محليين بنفس الشكل (من غير أي كريدت زيادة). */
import { STYLES } from './styles.js';

const VOICE = 'صوت رجالي أجش ومعبّر، إنتاج حديث ونضيف';

const GENRES = [
  { k: ['راب', 'ريب', 'rap'], g: 'راب', beat: '٨٠٨ عميق وهاتس سريع' },
  { k: ['مهرجان', 'مهرجانات', 'مهرجنات'], g: 'مهرجان شعبي', beat: 'إيقاع مهرجان سريع وباس تقيل' },
  { k: ['رومانسي', 'رومنسي', 'حب', 'عشق'], g: 'رومانسي', beat: 'لحن دافي وجيتار خفيف' },
  { k: ['حزين', 'حزينة', 'حزن', 'دمعة'], g: 'حزين', beat: 'بيانو ووتر بطيء' },
  { k: ['طرب', 'كلاسيك'], g: 'طربي', beat: 'توزيع شرقي كامل' },
];

const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '');

export const detectGenre = (text) => {
  const t = norm(text).toLowerCase();
  for (const g of GENRES) if (g.k.some((k) => t.includes(norm(k).toLowerCase()))) return g;
  return { g: 'بوب', beat: 'لحن حديث وكورس واضح' };
};

const cleanTitle = (s) => String(s || '').replace(/["'«»]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);

/* وصف وعنوان من غير موديل: مبني على كلام المستخدم نفسه */
export const localBrief = (text) => {
  const raw = String(text || '').trim();
  const g = detectGenre(raw);
  const topic = raw ? raw.split(/[\n.!؟]/)[0].trim().slice(0, 60) : 'الحياة والصحاب';
  const description = `أغنية ${g.g} مصري ${g.beat} عن ${topic}، ${VOICE}`;
  const title = cleanTitle(topic) || 'أغنية مصرية';
  return { description, title, genre: g.g, via: 'local' };
};

const SYSTEM = 'انت منتج أغاني مصري. بتاخد طلب المستخدم وترجعه JSON بس، من غير أي كلام تاني.';

export const buildBrief = async (text, { geminiText } = {}) => {
  const local = localBrief(text);
  const raw = String(text || '').trim();
  if (!raw) return local;
  let ask = geminiText;
  try { if (!ask) ask = (await import('../gemini.js')).geminiText; } catch { return local; }
  if (!ask) return local;
  const user = 'طلب المستخدم: ' + raw.slice(0, 400) + '\n\n'
    + 'اكتب JSON فيه مفتاحين:\n'
    + 'title: عنوان أغنية قصير بالعامية المصرية (٢–٥ كلمات) بيعبّر عن الموضوع، مش وصف للطلب.\n'
    + 'description: وصف عربي غني لسونو في سطر واحد، لازم يحتوي: كلمة «مصري» + نوع الأغنية + المزاج + وصف الصوت (مثال: أغنية راب مصري حزين عن صحاب الشارع والحلم بمستقبل، ٨٠٨ عميق وهاتس سريع، صوت رجالي أجش).';
  let out = null;
  try {
    const r = await ask({ system: SYSTEM, user, maxTokens: 220, temperature: 0.8, timeout: 12000 });
    const t = String(r?.text || '').trim().replace(/^```[a-z]*\n?|```$/g, '').trim();
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    out = j;
  } catch { return local; }
  const description = String(out?.description || '').trim();
  const title = cleanTitle(out?.title);
  if (description.length < 20 || !/مصري/.test(description)) return { ...local, why: 'weak' };
  return { description: description.slice(0, 300), title: title || local.title, genre: detectGenre(raw).g, via: 'model' };
};

/* هل النص ده كلمات المستخدم نفسه ولا وصف طلب؟ */
export const looksLikeLyrics = (text) => {
  const raw = String(text || '').trim();
  if (!raw) return false;
  if (/\[(verse|chorus|bridge|intro|outro|darb)\]/i.test(raw)) return true;
  const lines = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3) return true;
  return /(^|\n)\s*(كلمات|الكلمات)\s*[:\-]/.test(raw);
};

export const styleTags = (text) => {
  const g = detectGenre(text);
  const st = Object.values(STYLES).find((s) => norm(s.mood) && norm(text).includes(norm(s.mood)));
  return [g.g === 'بوب' ? 'arabic pop' : `${g.g} egyptian`, st ? st.caption : '', 'male vocal', 'arabic vocals']
    .filter(Boolean).join(', ').slice(0, 200);
};
