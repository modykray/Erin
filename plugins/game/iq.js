import fs from 'fs';
import { Scrapy } from 'meowsab';
import { awardXp } from '../../lib/xp.js';
import { geminiText } from '../../lib/gemini.js';

/* اختبر ذكاءك: static bank of Egyptian-Arabic riddles and logic questions with points */
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_quiz.json';
let scores = {};
try { scores = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(scores)); } catch (e) { console.error('[ERIN-ERR] quiz save', e?.message); } };

const CUPS_FILE = DATA_DIR + '/erin_quiz_cups.json';
let cups = {};
try { cups = JSON.parse(fs.readFileSync(CUPS_FILE, 'utf8')); } catch {}
const saveCups = () => { try { fs.writeFileSync(CUPS_FILE, JSON.stringify(cups)); } catch (e) { console.error('[ERIN-ERR] quiz cups save', e?.message); } };
const WIN_PTS = 200;
const ordinal = (i) => ['🥇 المركز الأول', '🥈 المركز التاني', '🥉 المركز التالت'][i] || `🎖️ المركز ${i + 1}`;

const norm = (x) => (x || '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  .split(' ').filter(Boolean).map(t => (t.length > 3 && t.startsWith('ال') ? t.slice(2) : t)).join(' ');

const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

const BANK = [
  ['إيه الحاجة اللي كل ما تاخد منها بتكبر؟', ['الحفرة', 'حفرة']],
  ['بتمشي من غير رجلين وبتعيط من غير عينين، إيه هي؟', ['السحابة', 'سحاب', 'غيم', 'الغيمة', 'الغيوم']],
  ['ليها أسنان ومبتعضش، إيه هي؟', ['المشط', 'مشط']],
  ['بيتكلم كل اللغات ومحدش علمه، إيه هو؟', ['الصدى', 'صدى']],
  ['بتنشّف الناس وهي اللي دايماً مبلولة، إيه هي؟', ['المنشفة', 'الفوطة', 'فوطة', 'منشفة']],
  ['بيطلع وبينزل من غير ما يتحرك من مكانه، إيه هو؟', ['السلم', 'سلم']],
  ['ليها عين واحدة ومبتشوفش بيها، إيه هي؟', ['الإبرة', 'ابره', 'إبرة']],
  ['ليها رقبة ومعندهاش راس، إيه هي؟', ['الزجاجة', 'القزازة', 'الازازة', 'زجاجة', 'قزازة', 'ازازة']],
  ['كل ما يزيد بينقص، إيه هو؟', ['العمر', 'عمر']],
  ['لو نطقت اسمها اتكسرت، إيه هي؟', ['الصمت', 'صمت', 'السكوت', 'سكوت']],
  ['إيه اللي في نص مصر؟', ['ص', 'حرف الصاد', 'الصاد']],
  ['بيكتب ومبيقراش، إيه هو؟', ['القلم', 'قلم']],
  ['بيت ملوش باب ولا شباك، جواه أصفر وأبيض، إيه هو؟', ['البيضة', 'بيضة', 'بيضه']],
  ['دكتور جراح شاف مريض وقال: ده ابني! والمريض مش ابن الأب بتاعه. الدكتور ده يبقى مين للمريض؟', ['امه', 'أمه', 'الام', 'ام', 'أمّه', 'والدته', 'مامته', 'ماما']],
  ['عندك 3 تفاحات واخدت منهم 2. معاك كام تفاحة؟', ['2', 'اتنين', 'تفاحتين']],
  ['كام شهر في السنة فيهم 28 يوم؟', ['12', 'كلهم', 'اتناشر', 'اثنا عشر']],
  ['الساعة 12 بالليل والدنيا بتمطر. هل بعد 72 ساعة هتبقى شمس؟', ['لا', 'لأ', 'لاء', 'هتبقي ليل', 'هتبقى ليل', 'بالليل']],
  ['رقم لو قلبته بيزيد 3، إيه هو؟', ['6', 'ستة']],
  ['راجل عنده 17 خروف، كلهم ماتوا إلا 9. فاضل كام؟', ['9', 'تسعة', 'تسعه']],
  ['لو عديت اللي في المركز التاني في سباق، بقيت في المركز الكام؟', ['التاني', 'تاني', 'الثاني', 'ثاني', '2', 'المركز التاني']],
  ['لو 5 قطط بتصطاد 5 فيران في 5 دقايق، 100 قطة بتصطاد 100 فار في كام دقيقة؟', ['5', 'خمسة', 'خمس', 'خمس دقايق']],
  ['راجل اشترى حمار بـ 100 جنيه وباعه بـ 120، وبعدين اشتراه تاني بـ 130 وباعه بـ 150. كسب كام؟', ['40', 'اربعين', 'أربعين']],
  ['الساعة 3 بالظبط. الزاوية بين عقرب الساعة والدقايق كام درجة؟', ['90', 'تسعين']],
  ['كام يوم في أسبوعين؟', ['14', 'اربعتاشر', 'أربعة عشر']],
  ['ورد النيل بيتضاعف كل يوم. لو غطى البحيرة كلها في 48 يوم، بيغطي نصها في كام يوم؟', ['47', 'سبعة واربعين']],
  ['لو قصيت حبل مرتين، بيطلع كام حتة؟', ['3', 'تلاتة', 'تلات', 'ثلاثة', 'ثلاث']],
  ['بياكل ومبيشربش، إيه هو؟', ['النار', 'نار']],
  ['بيشرب ومبيشبعش، إيه هو؟', ['الإسفنجة', 'اسفنجة', 'اسفنج', 'الأرض', 'ارض', 'الارض', 'ليفة']],
  ['بيمشي وراك في الشمس ومبيتكلمش، إيه هو؟', ['الظل', 'ظل', 'ضل', 'الضل']],
  ['ليها ضهر ومبتمشيش، وكل الناس بتسند عليها، إيه هي؟', ['الكرسي', 'كرسي']],
  ['حاجة هي ملكك بس الناس بتستخدمها أكتر منك، إيه هي؟', ['اسمك', 'الاسم', 'اسم']],
  ['كل ما عاشت بتقصر، إيه هي؟', ['الشمعة', 'شمعة', 'شمعه']],
  ['ليها وش ومبتتكلمش، وليها عقارب ومبتلدغش، إيه هي؟', ['الساعة', 'ساعة', 'ساعه']],
  ['بيقع من السما ومبيتوجعش، إيه هو؟', ['المطر', 'مطر', 'الشتا', 'شتا', 'الندى', 'ندى']],
  ['ليه مفاتيح ومفيش قفل، إيه هو؟', ['البيانو', 'بيانو', 'الاورج', 'اورج', 'الأورج', 'كيبورد', 'الكيبورد', 'لوحة المفاتيح']],
  ['بيدخل المية ومبيتبلش، إيه هو؟', ['الضوء', 'ضوء', 'النور', 'نور', 'الشمس', 'شمس']],
  ['أب عنده 4 بنات، وكل بنت ليها أخ واحد. كام ابن وبنت للأب؟', ['5', 'خمسة', 'خمس']],
  ['جد وأب وابن راحوا يصطادوا، وكل واحد صاد سمكة. كام سمكة صادوا؟', ['3', 'تلاتة', 'تلات', 'ثلاثة', 'ثلاث']],
  ['نجار عنده خشبة 10 متر عايز يقطعها حتت 2 متر. كام قصة محتاج؟', ['4', 'اربعة', 'أربعة', 'اربع']],
  ['ساعة بتدق 6 دقات في 5 ثواني. هتدق 12 دقة في كام ثانية؟', ['11', 'احداشر', 'إحدى عشر']],
  ['كمل السلسلة: 2، 4، 8، 16، ؟', ['32', 'اتنين وتلاتين']],
  ['كمل السلسلة: 1، 1، 2، 3، 5، 8، ؟', ['13', 'تلتاشر']],
  ['كمل السلسلة: 1، 4، 9، 16، ؟', ['25', 'خمسة وعشرين']],
  ['كمل الحروف: أ، ب، ج، د، ؟', ['ه', 'هـ', 'هاء']],
  ['لو النهارده السبت، بعد 10 أيام يبقى يوم إيه؟', ['الثلاثاء', 'ثلاثاء', 'التلات', 'تلات', 'يوم التلات']],
  ['الأب عمره 40 والابن 10. بعد كام سنة يبقى عمر الأب ضعف عمر الابن؟', ['20', 'عشرين']],
  ['لو كتبتها غلط بتبقى صح، إيه هي الكلمة؟', ['غلط', 'كلمة غلط']],
  ['نص تفاحة شبه إيه؟', ['النص التاني', 'التاني', 'نص تاني', 'النص الثاني', 'تفاحة']],
  ['3 كلاب و2 قطط. كام رجل ليهم كلهم؟', ['20', 'عشرين']],
  ['اتنين اتولدوا في نفس اليوم من نفس الأم ونفس الأب، ومع ذلك مش توأم. إزاي؟', ['3', 'تلاتة', 'تلات', 'توائم', 'تلات توائم', 'ثلاثة', 'توأم', 'ثلاثي']],
  ['كام مرة تقدر تطرح 5 من 25؟', ['مرة واحدة', 'مرة', 'واحدة', '1', 'واحد']],
  ['رقم لو ضربته في أي رقم بيطلع نفسه، إيه هو؟', ['1', 'واحد']],
  ['رقم لو ضربته في أي رقم بيطلع صفر، إيه هو؟', ['0', 'صفر']],
  ['بتطلع بالنهار وبتختفي بالليل، ودايماً بتسخن الدنيا، إيه هي؟', ['الشمس', 'شمس']],
].map(([q, a]) => ({ q, a, n: a.map(norm) }));

const INTROS = ['🧠 *اختبر ذكاءك يا بطل*', '🤔 *سؤال للعباقرة بس*', '🎯 *شغل مخك يا فنان*', '🧩 *لغز على الماشي*'];
const TIMEOUT_MS = 60000, MAX_WRONG = 5, HINT_AFTER = 2, BASE_PTS = 10, HINT_PTS = 5;
if (!global.iqActive) global.iqActive = {};
const numOf = (j) => (j || '').split(':')[0].split('@')[0];

/* المقارنة بين رد الموديل اللي بيحل والإجابات المقبولة. لو كانت صارمة أوي بنرمي أسئلة سليمة
   واللعبة تنزل على بنك ثابت. التوسيع هنا: كلمات الإجابة كلها موجودة في الرد (أو العكس)،
   ولو الإجابة رقم بنقارن الأرقام نفسها (٤٠ = 40)، والحرف الواحد بيتقبل لو الرد كتب اسمه (ص = صاد). */
const digits = (s) => String(s || '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[^0-9]/g, '');
const matchKind = (text, g) => {
  const n = norm(text);
  if (!n) return null;
  const nt = n.split(' ');
  const padded = ' ' + n + ' ';
  const near = (x, t) => x === t || (t.length >= 4 && x.length >= 4 && lev(x, t) <= 1);
  let kind = null;
  const hit = (a) => {
    if (!a) return false;
    if (n === a || padded.includes(' ' + a + ' ')) { kind = kind || 'exact'; return true; }
    const at = a.split(' ');
    if (at.every((t) => nt.some((x) => near(x, t)))) { kind = kind || 'loose'; return true; }
    if (nt.length <= 4 && nt.every((x) => at.some((t) => near(x, t)))) { kind = kind || 'loose'; return true; }
    const na = digits(n), aa = digits(a);
    if (aa && na && (na === aa || nt.includes(aa))) { kind = kind || 'loose'; return true; }
    if (a.length === 1 && nt.some((x) => x.length >= 3 && x.startsWith(a))) { kind = kind || 'loose'; return true; }
    if (n.length >= 5 && !n.includes(' ') && a.length >= 5 && lev(n, a) <= 1) { kind = kind || 'loose'; return true; }
    return false;
  };
  g.n.some(hit);
  return kind;
};
const isRight = (text, g) => !!matchKind(text, g);

/* ===== unlimited questions: AI generates, a second AI call must solve it, history in /data prevents repeats ===== */
const HIST_FILE = DATA_DIR + '/erin_quiz_hist.json';
let hist = {};
try { hist = JSON.parse(fs.readFileSync(HIST_FILE, 'utf8')); } catch {}
const saveHist = () => { try { fs.writeFileSync(HIST_FILE, JSON.stringify(hist)); } catch (e) { console.error('[ERIN-ERR] quiz hist save', e?.message); } };
const toks = (q) => new Set(norm(q).split(' ').filter(w => w.length > 1));
const sim = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };
const BANK_TOK = BANK.map(b => toks(b.q));
const seen = (chat, q) => {
  const t = toks(q);
  if (BANK_TOK.some(b => sim(t, b) > 0.6)) return true;
  return (hist[chat] || []).some(h => !h.startsWith('S:') && sim(t, new Set(h.split(' '))) > 0.6);
};
const remember = (chat, q) => {
  const h = hist[chat] = hist[chat] || [];
  h.push([...toks(q)].join(' '));
  if (h.length > 1500) h.splice(0, h.length - 1500);
  saveHist();
};
const KINDS = ['لغز كلمات', 'لغز منطقي', 'مسألة حساب ذهني بسيطة', 'سلسلة أرقام أو حروف', 'لغز من حياة المصريين اليومية', 'سؤال ذكاء بحيلة', 'لغز عن حيوان أو أكل أو أداة', 'مسألة أعمار أو أيام أو وقت', 'لغز الأشياء (إيه هو/هي؟)'];
let openaiBadUntil = 0;
const AI_CALL_MS = 25000;   /* أقصى وقت لنداء واحد */
/* موديلات لعبة الذكاء: gemini-3-flash-preview الأول وflash-lite كاحتياطي */
const IQ_MODELS = [process.env.IQ_GEMINI_MODEL || 'gemini-3-flash-preview', process.env.GEMINI_MODEL_FAST || 'gemini-flash-lite-latest'];
let lastAiVia = '?';
let lastAiKey = '?';
const ai = async (system, user, json, maxTokens, extra = {}) => {
  try {
    /* مفتاح لعبة الذكاء لوحده (IQ_GEMINI_KEY) بحصة وكولداون مستقلين عن مفتاح البوت */
    const g = await geminiText({ system, user, json, maxTokens, temperature: json ? 1 : 0, timeout: AI_CALL_MS, apiKey: process.env.IQ_GEMINI_KEY, keyTag: 'iq', models: IQ_MODELS, ...extra });
    if (g?.text) { lastAiVia = g.model || '?'; lastAiKey = g.key || '?'; return g.text; }
  } catch (e) { console.log('[ERIN-IQ] ai chain failed:', String(e?.message || e).slice(0, 80)); }
  const key = process.env.OPENAI_API_KEY;
  /* OpenAI بفلوس: مش بنستخدمه غير لو صاحب البوت فعّله بكلمة منه */
  if (key && process.env.ERIN_ALLOW_PAID_AI === '1' && Date.now() >= openaiBadUntil) {
    try {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gpt-4o-mini', max_tokens: maxTokens, temperature: json ? 1 : 0, ...(json ? { response_format: { type: 'json_object' } } : {}), messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
        signal: AbortSignal.timeout(25000),
      });
      const d = await r.json();
      const out = d?.choices?.[0]?.message?.content?.trim();
      if (out) { lastAiVia = 'openai'; return out; }
      console.log('[ERIN-IQ] openai failed:', d?.error?.code || r.status);
    } catch (e) { console.log('[ERIN-IQ] openai error:', e?.message); }
    openaiBadUntil = Date.now() + 10 * 60 * 1000;
  }
  /* مفيش مزوّد تاني: السلسلة المشتركة جربت جيميني وpollinations وzeroai خلاص */
  throw new Error('ai unavailable');
};
const withBudget = (p, ms, label) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error('budget ' + label)), ms)),
]);
const parseJson = (raw) => { const m = String(raw).match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : raw); };
/* قراءة متسامحة: بتشيل أسوار الكود، وبتجرب الرد كامل، وبعدين من أول { لآخر }،
   وبعدين بتستخرج q/answers بالـ regex لو الرد كان مقصوص في النص */
export const parseLoose = (raw) => {
  const s = String(raw || '').replace(/```(?:json)?/gi, '').trim();
  const tryParse = (t) => { try { const o = JSON.parse(t); return (o && typeof o === 'object') ? o : null; } catch { return null; } };
  let o = tryParse(s);
  if (o) return o;
  const m = s.match(/\{[\s\S]*\}/);
  if (m) { o = tryParse(m[0]); if (o) return o; }
  const cut = s.lastIndexOf('}');
  if (cut > 0) { o = tryParse(s.slice(0, cut + 1)); if (o) return o; }
  const qm = s.match(/"q"\s*:\s*"((?:[^"\\]|\\.)*)"/) || s.match(/"q"\s*:\s*"([\s\S]*)$/);
  /* answers ممكن تكون مقصوصة قبل القوس: بناخد كل النصوص اللي بعد المفتاح */
  const am = s.match(/"answers"\s*:\s*\[([\s\S]*)$/);
  if (qm) {
    const answers = am ? [...am[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]) : [];
    if (answers.length) return { q: qm[1].replace(/\\"/g, '"'), answers };
  }
  throw new Error('bad json');
};
const GEN_SYS = 'أنت بوت واتساب مصري خفيف الدم بتألف ألغاز وأسئلة ذكاء بالعامية المصرية. اكتب سؤال واحد جديد وأصلي، له إجابة واحدة صحيحة ومؤكدة (كلمة واحدة أو رقم، مش جملة)، وأي حد عاقل يحلها يوصل لنفس الكلمة من غير تخمين. قواعد صارمة: ممنوع سؤال إجابته رأي أو «الاتنين» أو «على حسب» أو فيها مقارنة بين حاجتين أو أكتر من إجابة صح. ممنوع سؤال محتاج معلومة نادرة أو تاريخ أو مسافة بين مدن. لو السؤال حساب، احسب الإجابة بحذر. ممنوع: الشتايم، الجنس، الدين والمقدسات، السياسة، العنف، الإساءة لأي فئة. رد بـ JSON فقط بالشكل: {"q":"نص السؤال","answers":["الإجابة الأساسية","صيغة تانية","بدون ال","المفرد والجمع","بالأرقام أو بالحروف لو رقم"]} مع 4 إلى 6 صيغ مقبولة تغطي المفرد والجمع والبدون «ال».';
const generate = async (avoid) => {
  const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
  const prompt = `النوع: ${kind}\nرقم عشوائي للتنويع: ${Math.floor(Math.random() * 100000)}\nمتكررش الأسئلة دي:\n${avoid.join('\n')}`;
  /* رد مقصوص أو JSON مكسور: بنعيد النداء (٣ محاولات) بدل ما نعتبره توليد فاشل */
  let o = null, lastErr = null;
  for (let attempt = 1; attempt <= 3 && !o; attempt++) {
    try {
      /* المحاولة الأولى على جيميني بالسلسلة كاملة. لو رجع JSON مكسور (أو جيميني مزنوق)،
         المحاولات اللي بعدها بتروح على مزود مجاني بيرجع JSON نضيف بدل ما نحرق حصة جيميني على الفاضي */
      const raw = await ai(GEN_SYS, prompt, true, attempt === 1 ? 400 : 500, attempt === 1 ? {} : { skipGemini: true });
      o = parseLoose(raw);
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message || e);
      /* مفيش موديل بيرد خالص: التكرار مش هيفيد، نسيب اللي بره يتعامل معاه */
      if (/ai unavailable|no key|ai empty|quota/i.test(msg)) throw e;
      console.log('[ERIN-IQ] json retry ' + attempt + ':', msg.slice(0, 60));
    }
  }
  if (!o) throw new Error('bad json: ' + String(lastErr?.message || 'empty').slice(0, 40));
  const q = String(o.q || '').trim();
  const a = (Array.isArray(o.answers) ? o.answers : []).map(x => String(x).trim()).filter(Boolean).slice(0, 8);
  if (q.length < 12 || q.length > 400 || !a.length || a[0].length > 40) throw new Error('bad format');
  const g = { q, a, n: a.map(norm), gen: true };
  // verification: a second independent call must solve it and match an accepted answer
  const VSYS = 'حل السؤال التالي. رد بالإجابة النهائية فقط، كلمة أو كلمتين أو رقم، بدون شرح.';
  const VSYS2 = 'حل السؤال التالي في كلمة واحدة بسيطة أو رقم. اكتبها زي ما حد مصري هيقولها في الشات، من غير «ال» التعريف ومن غير شرح.';
  let solved = '';
  try {
    solved = await ai(VSYS, q, false, 40);
  } catch (e) {
    /* التحقق نفسه وقع (السلسلة كلها واقفة): محاولة واحدة على المزودين المجانيين،
       ولو برضه مفيش، السؤال بيترمي وبنك الأسئلة الثابتة بيشتغل.
       مش بنقبل سؤال من غير تحقق: سؤال بإجابة غلط بيخسر عضو نقاط. */
    console.log('[ERIN-IQ] verify unavailable:', String(e?.message || e).slice(0, 60));
    try { solved = await ai(VSYS, q, false, 40, { skipGemini: true }); } catch { solved = ''; }
  }
  if (!solved) throw new Error('verify unavailable: ai');
  if (!isRight(solved, g)) {
    /* محاولة تحقق تانية بصياغة تطلب أبسط صورة للإجابة قبل ما نرمي السؤال.
       أكتر المحاولات الضايعة كانت هنا، والسؤال نفسه ساعات بيكون سليم والموديل بس بيجاوب بصيغة تانية. */
    let solved2 = '';
    try { solved2 = await ai(VSYS2, q, false, 40); } catch { solved2 = ''; }
    if (!solved2 || !isRight(solved2, g)) throw new Error('verify failed');
  }
  return g;
};
const pool = [];
let refilling = false, failUntil = 0, failStreak = 0;
/* السلسلة واقعة: بنبعد بين المحاولات بدل ما نعيد كل دقيقة — 1، 2، 3، 4، 5 دقايق */
const coolDown = () => { failStreak = Math.min(failStreak + 1, 5); failUntil = Date.now() + Math.min(60000 * failStreak, 300000); return failStreak; };
const refill = async (chat) => {
  if (refilling || Date.now() < failUntil || pool.length >= 3) return;
  refilling = true;
  try {
    for (let tries = 0; pool.length < 3 && tries < 6; tries++) {
      try {
        const avoid = pool.map(p => p.q);
        const g = await generate(avoid);
        failStreak = 0;
        if (!seen(chat, g.q) && !pool.some(p => sim(toks(p.q), toks(g.q)) > 0.6)) pool.push(g);
      } catch (e) { console.log('[ERIN-IQ] gen skipped:', e?.message); if (/no key|ai empty|ai unavailable|quota|verify unavailable/.test(e?.message || '')) { coolDown(); break; } }
    }
  } finally { refilling = false; }
};
setTimeout(() => { refill('').catch(() => {}); }, 20000);
const pick = async (chat) => {
  // 1) a generated question nobody in this group has seen; 2) generate one now; 3) unused static; 4) any static
  let g = null;
  for (let i = 0; i < pool.length && !g; i++) if (!seen(chat, pool[i].q)) g = pool.splice(i, 1)[0];
  if (!g && Date.now() >= failUntil) {
    try {
      await withBudget((async () => {
        for (let t = 0; t < 3 && !g; t++) {
          try { const c = await generate([]); failStreak = 0; if (!seen(chat, c.q)) g = c; } catch (e) { console.log('[ERIN-IQ] gen failed:', String(e?.message || e).slice(0, 80)); if (/ai unavailable|verify unavailable/.test(e?.message || '')) { coolDown(); break; } }
        }
      })(), 25000, 'gen');
    } catch (e) { console.log('[ERIN-IQ] gen budget:', String(e?.message || e).slice(0, 60)); coolDown(); }
  }
  if (!g) {
    const u = new Set((hist[chat] || []).filter(x => x.startsWith('S:')).map(x => x.slice(2)));
    const left = BANK.map((b, i) => i).filter(i => !u.has(String(i)));
    const idx = left.length ? left[Math.floor(Math.random() * left.length)] : Math.floor(Math.random() * BANK.length);
    (hist[chat] = hist[chat] || []).push('S:' + idx); saveHist();
    console.log('[ERIN-IQ] bank question (ai ' + (Date.now() < failUntil ? 'cooling' : 'failed') + ')');
    g = BANK[idx];
  } else { remember(chat, g.q); console.log('[ERIN-IQ] gen ok via=' + lastAiVia); }
  refill(chat).catch(() => {});
  return g;
};

const cupsText = (chat, jid) => {
  const c = cups[chat]?.[jid] || { p1: 0, p2: 0, p3: 0, low: 0 };
  const pts = scores[chat]?.[jid] || 0;
  return `🏆 *بطولات @${numOf(jid)}*\n🥇 المركز الأول: *${c.p1}*\n🥈 المركز التاني: *${c.p2}*\n🥉 المركز التالت: *${c.p3}*\n🎖️ مراكز بعدهم: *${c.low}*\n\n🧮 نقطك في الجولة الحالية: *${pts}/${WIN_PTS}*`;
};

// round ends when someone reaches WIN_PTS: rank everyone with points, record cups, reset the round
const finishRound = (chat) => {
  const sc = scores[chat] || {};
  const ranked = Object.entries(sc).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]);
  cups[chat] = cups[chat] || {};
  ranked.forEach(([j], i) => {
    const c = cups[chat][j] = cups[chat][j] || { p1: 0, p2: 0, p3: 0, low: 0 };
    if (i === 0) c.p1++; else if (i === 1) c.p2++; else if (i === 2) c.p3++; else c.low++;
  });
  scores[chat] = {};
  save(); saveCups();
  return ranked;
};

const board = async (m, conn) => {
  const sc = scores[m.chat] || {};
  const top = Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (!top.length) return m.reply('*🏆 لسه محدش كسب نقط. اكتب .اختبر ذكاءك وكون أول واحد*');
  const medals = ['🥇', '🥈', '🥉'];
  const txt = '🏆 *ترتيب العباقرة*\n\n' + top.map(([j, p], i) => `${medals[i] || (i + 1) + '.'} @${numOf(j)} ~ *${p}/${WIN_PTS}* نقطة`).join('\n');
  await conn.sendMessage(m.chat, { text: txt, mentions: top.map(t => t[0]) }, { quoted: m });
};

const handler = async (m, { conn, text }) => {
  const t = norm(text || '');
  if (/^(ترتيب|المتصدرين|لوحه الشرف|الصدارة)/.test(t)) return board(m, conn);
  if (/^(بطوله|بطولتي|بطولات|كاسات|كاس)/.test(t)) {
    return conn.sendMessage(m.chat, { text: cupsText(m.chat, m.sender), mentions: [m.sender] }, { quoted: m });
  }
  if (/^(نقاطي|نقطي|رصيدي)/.test(t)) {
    const p = scores[m.chat]?.[m.sender] || 0;
    return conn.sendMessage(m.chat, { text: `🧮 @${numOf(m.sender)} معاك *${p}* نقطة في الجروب ده`, mentions: [m.sender] }, { quoted: m });
  }
  const cur = global.iqActive[m.chat];
  if (cur) {
    return m.reply('*⏳ فيه سؤال لسه مستني إجابة، رد على رسالة السؤال*');
  }
  global.iqActive[m.chat] = { pending: true, timeout: null };
  if (!pool.length) { try { await conn.sendPresenceUpdate('composing', m.chat); } catch {} }
  let g;
  try { g = await withBudget(pick(m.chat), 60000, 'pick'); }
  catch (e) {
    console.log('[ERIN-IQ] pick budget/fail:', String(e?.message || e).slice(0, 80));
    g = BANK[Math.floor(Math.random() * BANK.length)];
  }
  let msg;
  try { msg = await conn.sendMessage(m.chat, { text: `${INTROS[Math.floor(Math.random() * INTROS.length)]}\n\n${g.q}\n\n⏱️ معاك دقيقة. رد على رسالة السؤال بإجابتك\n💰 الإجابة الصح بـ ${BASE_PTS} نقط` }, { quoted: m }); } catch (e) { delete global.iqActive[m.chat]; throw e; }
  global.iqActive[m.chat] = {
    g, msgId: msg.key.id, wrong: 0, hint: false,
    timeout: setTimeout(() => {
      if (global.iqActive[m.chat]?.msgId === msg.key.id) {
        delete global.iqActive[m.chat];
        conn.sendMessage(m.chat, { text: `⏰ *الوقت خلص* والإجابة كانت: *${g.a[0]}*\nمحدش عرف؟ ده لا مؤاخذة مستوى 😂` }, { quoted: msg });
      }
    }, TIMEOUT_MS),
  };
};

handler.before = async (m, { conn }) => {
  try {
    if (!m.quoted || !m.text || m.key?.fromMe) return;
    const game = global.iqActive?.[m.chat];
    if (!game || m.quoted.id !== game.msgId) return;
    const kind = matchKind(m.text, game.g);
    if (kind) {
      /* تسجيل المطابقة اللينة بس: هي الحاجة الوحيدة اللي اتوسّعت، وبنراجعها من اللوج
         لو حد جاوب صح بالمعنى واتحسب غلط أو العكس */
      if (kind === 'loose') console.log('[ERIN-IQ] right(loose) got=' + String(m.text).slice(0, 40) + ' accepted=' + String(game.g.a[0]).slice(0, 40) + ' gen=' + (game.g.gen ? 1 : 0));
      clearTimeout(game.timeout); delete global.iqActive[m.chat];
      const pts = game.hint ? HINT_PTS : BASE_PTS;
      scores[m.chat] = scores[m.chat] || {};
      scores[m.chat][m.sender] = (scores[m.chat][m.sender] || 0) + pts; save();
      await awardXp(conn, m, m.sender, pts, { label: 'اختبار' });
      if (scores[m.chat][m.sender] >= WIN_PTS) {
        const ranked = finishRound(m.chat);
        const txt = `🎉🏆 *انتهت البطولة!* @${numOf(m.sender)} وصل ${WIN_PTS} نقطة وبقى *البطل* 🥇\n\n` + ranked.map(([j, p], i) => `${ordinal(i)}: @${numOf(j)} (${p} نقطة)`).join('\n') + `\n\nكل واحد خد كاس على مركزه، واكتب *.بطولة* تشوف كاساتك. النقط اتصفرت وجولة جديدة بدأت 🔥`;
        await awardXp(conn, m, m.sender, 100, { label: 'اختبار-بطل' });
        await conn.sendMessage(m.chat, { text: txt + `\n\n⭐ البطل خد كمان *+100* نقطة بروفايل`, mentions: ranked.map(r => r[0]) }, { quoted: m });
        return true;
      }
      await conn.sendMessage(m.chat, { text: `✅ *إجابة صح!* @${numOf(m.sender)} عبقري زمانك 🧠\n+${pts} نقط، رصيدك *${scores[m.chat][m.sender]}*\n⭐ و *+${pts}* نقطة بروفايل على طول\n\n> اكتب *.اختبر ذكاءك* لسؤال تاني أو *.اختبر ترتيب* للمتصدرين`, mentions: [m.sender] }, { quoted: m });
      return true;
    }
    game.wrong++;
    if (game.wrong >= MAX_WRONG) {
      clearTimeout(game.timeout); delete global.iqActive[m.chat];
      await m.reply(`*🙈 5 محاولات غلط! الإجابة كانت: ${game.g.a[0]}*\nمحدش خد النقط المرة دي`);
      return true;
    }
    if (game.wrong >= HINT_AFTER && !game.hint) {
      game.hint = true;
      const a = game.g.a[0].replace(/^ال/, '');
      await m.reply(`*❌ غلط. تلميحة:* الإجابة بتبدأ بحرف "${a[0]}" وطولها ${a.replace(/\s/g, '').length} حروف (النقط بقت ${HINT_PTS})`);
    } else {
      await m.reply(`*❌ غلط يا فنان، جرب تاني* (${MAX_WRONG - game.wrong} محاولات فاضلة)`);
    }
    return true;
  } catch (e) { console.error('[ERIN-ERR] iq', e?.message); }
};

/* للاختبار من المسار المؤقت بس: بيجرّب pick زي ما الأمر بيعمل */
export const iqProbe = async (n = 1) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = Date.now();
    let g = null, err = '';
    try { g = await withBudget(pick('probe:' + Date.now() + ':' + i), 60000, 'pick'); }
    catch (e) { err = String(e?.message || e).slice(0, 80); g = BANK[Math.floor(Math.random() * BANK.length)]; }
    out.push({ ms: Date.now() - t0, gen: !!g.gen, via: g.gen ? lastAiVia : 'bank', key: lastAiKey, q: String(g.q).slice(0, 120), a: String(g.a[0]).slice(0, 40), err });
  }
  return out;
};

handler.usage = ['اختبر ذكاءك'];
handler.category = 'games';
handler.command = ['اختبر', 'اختبار', 'اختبر_ذكاءك', 'ذكاءك', 'ذكائك'];
export default handler;
