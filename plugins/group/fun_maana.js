/* معنى: معنى كلمة بالمصري — Gemini المجاني + معنى من ويكاموس (مجاني) */
import { make, say } from '../../lib/funlib.js';
import { geminiText, geminiReady } from '../../lib/gemini.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const cache = new Map(); /* word -> { t, text } */

const strip = (h) => String(h || '')
  .replace(/<[^>]*>/g, '')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

const clean = (s) => String(s || '')
  .replace(/^[.،!؟\s]+/, '')
  .replace(/^(معنى|معني|يعني|كلمة|كلمه)\s+/u, '')
  .replace(/[«»"'“”]/g, '')
  .replace(/\s+/g, ' ').trim();

/* معاني الكلمة العربية من ويكاموس الإنجليزي (بالإنجليزي) */
const wiki = async (w) => {
  const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w)}`, {
    headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000)
  });
  if (!r.ok) return [];
  const d = await r.json();
  const out = [];
  for (const [lang, groups] of Object.entries(d || {})) {
    if (lang !== 'ar') continue;
    for (const g of groups || []) {
      for (const def of (g.definitions || [])) {
        const t = strip(def.definition);
        if (!t) continue;
        if (/^(form of|verbal noun|plural of|gerund|alternative form|obsolete)/i.test(t)) continue;
        if (/(passive of|participle|person (singular|plural)|imperative of|inflection)/i.test(t)) continue;
        if (/\/[^/]*\//.test(t)) continue;
        if (!out.includes(t)) out.push(t);
      }
    }
  }
  return out.slice(0, 3);
};

const SYS = [
  'انت معجم مصري بسيط بيكتب باللهجة المصرية.',
  'هتجيلك كلمة، تكتب معناها بالمصري.',
  'لو الكلمة ليها معنى فصيح ومعنى مصري عامي مختلف (زي: جدع، شقاوة، فرفشة)، اكتب الاتنين ووضّح الفرق.',
  'لو ليها أكتر من معنى، اكتب أهم اتنين باختصار شديد.',
  'ممنوع أي مقدمة، وممنوع تعيد الكلمة في أول السطر. اكتب المعنى على طول.',
  'وفي الآخر حط سطر واحد بس فيه مثال قصير بالشكل: مثال: «...»',
  'الرد كله 5 سطور كتير عليه.'
].join('\n');

const meaning = async (w) => {
  const c = cache.get(w);
  if (c && Date.now() - c.t < 24 * 3600e3) return c.text;
  const g = await geminiText({ system: SYS, user: w, maxTokens: 320, temperature: 0.3, timeout: 30000 });
  const text = String(g.text || '').trim();
  if (text) cache.set(w, { t: Date.now(), text });
  return text;
};

export default make('maana', 12000, async (m, { conn, text }) => {
  const w = clean(text);
  if (!w) return m.reply('*اكتب كده: .معنى جدع*\n_أي كلمة عربي أو مصري، وأنا أقولك معناها_');
  if (w.length > 40) return say(conn, m, 'كلمة طويلة أوي 😅 اكتب كلمة واحدة بس');
  if (w.split(' ').length > 4) return say(conn, m, 'اكتب كلمة أو جملة قصيرة بس، عشان أقدر أشرحها صح');

  const [g, wk] = await Promise.allSettled([
    geminiReady() ? meaning(w) : Promise.resolve(''),
    wiki(w)
  ]);
  const ar = g.status === 'fulfilled' ? String(g.value || '').trim() : '';
  const gloss = wk.status === 'fulfilled' ? wk.value : [];
  if (g.status === 'rejected') console.error('[ERIN-ERR] maana gemini', g.reason?.message);
  if (wk.status === 'rejected') console.error('[ERIN-ERR] maana wiki', wk.reason?.message);

  if (!ar && !gloss.length) {
    return say(conn, m, `مش لاقي معنى لـ *${w}* 🤷\n_جرب تكتبها صح أو بكلمة تانية_`);
  }

  let out = `📖 *معنى «${w}»*\n\n`;
  if (ar) out += ar;
  if (gloss.length) out += `${ar ? '\n\n' : ''}🏛️ *في المعجم (بالإنجليزي):*\n${gloss.map((x) => `- ${x}`).join('\n')}`;
  if (!ar) out += `\n\n_المعنى العربي مش متاح دلوقتي، دي معاني المعجم زي ما هي_`;
  else if (!gloss.length) out += '\n\n_الكلمة دي مش في المعجم، فالمعنى مكتوب بالذكاء الاصطناعي_';

  return say(conn, m, out);
}, ['معنى', 'معني', 'يعني']);
