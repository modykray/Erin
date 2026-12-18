/* كلمات الأغاني للستايل العشوائي/المطلوب: المساحة بتاخد lyrics صريح، فبنكتبه الأول.
   لو الموديل وقع، فيه كلمات عربية جاهزة لكل ستايل عشان الأغنية تطلع بكلام مش صمت. */
import { STYLES } from './styles.js';

const FALLBACK = {
  'حزين': '[Verse]\nقلبي تعبان والليل طويل\nبدور على ذكراك في كل مكان\n[Darb]\nوالدمعة في عيني بتحكي عن سنين\n[Chorus]\nرجعت لك تاني وانت مش هنا',
  'رومانسي': '[Verse]\nشوفتك في الصبح وقلبي ابتسم\nوكل حاجة حلوة بقت في مكانها\n[Chorus]\nخليك جنبي ولو الدنيا زحمت\nانا مليش غيرك في الحكاية دي',
  'مهرجان': '[Verse]\nيلا نولع الليلة ونجري\nالصحاب معايا والكلام كتير\n[Chorus]\nدوس بنزين على الحلوة\nمهرجان وطول الليل معانا',
  'راب': '[Verse]\nمن الشارع بدأت الحكاية\nخطوة ورا خطوة والحلم قدامي\n[Chorus]\nانا مش بوقف لو الطريق طويل\nبكمل لآخر نفس في الليل',
  'عادي': '[Verse]\nفات يوم وجا يوم وانا بكمل\nبحلم بحاجة تخصني انا\n[Chorus]\nلو الدنيا ضاقت بيا\nهفضل غني وهفضل معايا',
};

export const fallbackLyrics = (mood) => FALLBACK[mood] || FALLBACK['عادي'];

const SYSTEM = 'انت كاتب أغاني مصري. اكتب كلمات أغنية عربية قصيرة (٨ لصور كتير) بنفس المزاج المطلوب. '
  + 'استخدم [Verse] و[Chorus] كعناوين. كلمات بس من غير أي شرح ولا مقدمة ولا علامات اقتباس.';

export const writeLyrics = async (req, { geminiText } = {}) => {
  const mood = req.mood && req.mood !== 'عادي' ? req.mood : '';
  const style = req.style && STYLES[req.style] ? STYLES[req.style].caption : 'arabic pop song';
  const ask = geminiText || (await import('../gemini.js')).geminiText;
  const r = await ask({
    system: SYSTEM,
    user: `الستايل: ${style}${mood ? '\nالمزاج: ' + mood : ''}\nاكتب الكلمات دلوقتي.`,
    maxTokens: 320,
    temperature: 0.9,
    timeout: 20000,
  });
  const text = String(r?.text || '').trim().replace(/^```[\s\S]*?\n|```$/g, '').trim();
  if (text.length < 30) throw new Error('short-lyrics');
  return text.slice(0, 900);
};
