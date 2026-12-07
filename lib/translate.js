/* ============================================================
   ترجمة للعربية — بيمشي على نفس مسار الموديلات المجاني:
   جوجل الأول، ولو رفض (حصة/حد) بيروح للمزوّد غير-جوجل تلقائيًا.
   ============================================================ */
import { geminiText } from './gemini.js';

const SYSTEM = 'أنت مترجم محترف. ترجم النص للعربية الفصحى المبسطة، وحافظ على المعنى والنبرة والأسماء. لو النص عربي أصلًا رجّعه زي ما هو بالظبط. رد JSON بس بالشكل: {"lang":"اسم لغة النص بالعربي أو \\"\\" لو مش واضحة","ar":"الترجمة"}';

export const translateToArabic = async (raw) => {
  const text = String(raw || '').trim().slice(0, 1500);
  if (!text) throw new Error('empty');
  const r = await geminiText({ system: SYSTEM, user: text, json: true, maxTokens: 700, temperature: 0, timeout: 25000 });
  const m = String(r?.text || '').match(/\{[\s\S]*\}/);
  if (!m) {
    /* مفيش JSON: بنعتبر النص نفسه ترجمة بدل ما نضيّع رد الموديل */
    return { ar: String(r?.text || '').trim(), lang: '', model: r?.model || '' };
  }
  let j = {};
  try { j = JSON.parse(m[0]); } catch { j = {}; }
  const ar = String(j.ar || '').trim();
  if (!ar) return { ar: String(r?.text || '').trim(), lang: '', model: r?.model || '' };
  const lang = String(j.lang || '').trim();
  return { ar, lang: /^عربي/.test(lang) ? '' : lang, model: r?.model || '' };
};
