/* .اورفا — مساعد بيشرح ويقترح أوامر البوت. بيشتغل على كتالوج الأوامر الحقيقي من السجل نفسه.
   ممنوع تماماً: تنفيذ أي أمر، أو ادعاء إنه نفّذ حاجة، أو الوصول لأي محادثة تانية.
   الحالة: stateless — مفيش ذاكرة محادثة، كل سؤال مستقل، ومفيش أي تخزين لرسايل. */
import { geminiText } from '../../lib/gemini.js';

let ask = geminiText; /* قابل للاستبدال في الاختبارات بس */
export const __setAsk = (fn) => { ask = fn; };

const MAX_Q = 500;
const MAX_CATALOG = 3500;
const BUDGET_MS = 25000;
const COOLDOWN_MS = 12 * 1000;

const SYS = 'أنت "أورفا"، مساعد بيشرح أوامر بوت واتساب اسمه إيرن. '
  + 'قواعدك: (١) القايمة اللي هتوصلك هي المصدر الوحيد لأوامر البوت — ممنوع تخترع أمر مش فيها، ولو مش موجود قول "الأمر ده مش موجود". '
  + '(٢) إنت مش بتنفّذ أي أمر، وممنوع تقول إنك نفّذت أو هتنفّذ حاجة — بس تشرح وتقترح، وتقول للمستخدم يكتب الأمر بنفسه. '
  + '(٣) متطلبش بيانات شخصية ومتتكلمش عن أي محادثة تانية. '
  + '(٤) رد قصير بالعربي المصري، أقصى ٥ أسطر، ونجمة واحدة للتغميق بس، من غير جداول ولا أكواد.';

const namesOf = (c) => {
  if (Array.isArray(c.command)) return c.command.filter((x) => typeof x === 'string');
  if (typeof c.command === 'string') return [c.command];
  return [];
};

const catalogOf = (bot) => {
  let all = [];
  try { all = (bot?.getAllCommands ? bot.getAllCommands() : []) || []; } catch { all = []; }
  const rows = [];
  for (const c of all) {
    if (!c || c.hidden || c.command instanceof RegExp) continue;
    const names = namesOf(c);
    if (!names.length) continue;
    const use = Array.isArray(c.usage) ? c.usage[0] : (typeof c.usage === 'string' ? c.usage : '');
    rows.push(`${names[0]}${c.category ? ` (${c.category})` : ''}${use ? `: ${use}` : ''}`);
  }
  rows.sort();
  let out = '';
  for (const r of rows) {
    if (out.length + r.length + 1 > MAX_CATALOG) break;
    out += r + '\n';
  }
  return { text: out.trim(), total: rows.length, shown: out.trim() ? out.trim().split('\n').length : 0 };
};

const cool = new Map(); /* sender → آخر وقت */

const handler = async (m, { bot, args }) => {
  const q = String((args || []).join(' ')).trim();
  if (!q) {
    return m.reply('*🤖 اورفا*\n> اسألني عن أي أمر في البوت وأنا أشرحه وأقولك تكتبه إزاي.\n> مثال: *.اورفا ازاي أمسح رسايل*\n\n> أنا بشرح وبقترح بس — مش بنفّذ أوامر.');
  }
  if (/^[./!]/.test(q)) {
    return m.reply('*🙅 أنا مش بنفّذ أوامر*\n> اكتب الأمر نفسه لو عايز تشغّله، وأنا هنا للشرح بس.');
  }
  if (q.length > MAX_Q) return m.reply(`*❌ السؤال طويل، خليه أقل من ${MAX_Q} حرف*`);

  const who = m.sender || 'anon';
  const wait = Math.ceil((COOLDOWN_MS - (Date.now() - (cool.get(who) || 0))) / 1000);
  if (wait > 0) return m.reply(`*⏳ استنى ${wait} ثانية بين كل سؤال*`);

  const cat = catalogOf(bot);
  if (!cat.text) return m.reply('*❌ مش قادر أقرا قايمة الأوامر دلوقتي*');

  cool.set(who, Date.now());
  try {
    const r = await ask({
      system: SYS,
      user: `قايمة أوامر البوت (${cat.shown} من ${cat.total}):\n${cat.text}\n\nسؤال المستخدم: ${q}`,
      maxTokens: 350,
      temperature: 0.3,
      timeout: BUDGET_MS
    });
    const text = String(r?.text || '').trim();
    if (!text) throw new Error('empty');
    console.log('[ERIN-ORVA] ok ms=' + (r?.ms || 0) + ' chars=' + text.length);
    return m.reply(`${text}\n\n> للتنفيذ اكتب الأمر بنفسك — أنا بشرح بس.`);
  } catch (e) {
    console.log('[ERIN-ORVA] fail', String(e?.message || e).slice(0, 60));
    return m.reply('*❌ مش قادر أجاوب دلوقتي، جرب بعد شوية*');
  }
};

handler.usage = ['اورفا ازاي أمسح رسايل'];
handler.category = 'ai';
handler.command = ['اورفا', 'orva'];

export default handler;
