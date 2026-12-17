/* المليون: سؤال وأربع إجابات زي «من سيربح المليون»، من بنك جاهز جوه الكود (من غير AI).
   أول واحد يرد بالإجابة الصح بياخد تأكيد. الإجابة بتتقبل بحرف (أ/ب/ج/د) أو رقم (1-4) أو نص الاختيار. */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const SEEN_FILE = DATA_DIR + '/erin_million_seen.json';
let seenMap = {};
try { seenMap = JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')); } catch {}
const saveSeen = () => { try { fs.writeFileSync(SEEN_FILE, JSON.stringify(seenMap)); } catch (e) { console.error('[ERIN-ERR] million seen save', e?.message); } };

const norm = (x) => String(x || '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  .split(' ').filter(Boolean).map((t) => (t.length > 3 && t.startsWith('ال') ? t.slice(2) : t)).join(' ');

const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

/* بنك أسئلة ثابت: a = رقم الإجابة الصح (0..3) */
const BANK = [
  ['إيه أكبر كوكب في المجموعة الشمسية؟', ['المشتري', 'زحل', 'الأرض', 'نبتون'], 0],
  ['السنة الكبيسة فيها كام يوم؟', ['366', '365', '364', '367'], 0],
  ['عاصمة مصر إيه؟', ['القاهرة', 'الإسكندرية', 'الجيزة', 'أسوان'], 0],
  ['إيه أكبر محيط في العالم؟', ['المحيط الهادي', 'المحيط الأطلسي', 'المحيط الهندي', 'المحيط المتجمد'], 0],
  ['المثلث كام ضلع؟', ['3', '4', '5', '6'], 0],
  ['إيه الغاز اللي بنتنفسه؟', ['الأكسجين', 'النيتروجين', 'ثاني أكسيد الكربون', 'الهيدروجين'], 0],
  ['العالم فيه كام قارة؟', ['7', '5', '6', '8'], 0],
  ['إيه أطول نهر في أفريقيا؟', ['النيل', 'الكونغو', 'النيجر', 'الزمبيزي'], 0],
  ['فريق الكورة في الملعب كام لاعب؟', ['11', '10', '12', '9'], 0],
  ['ساعة ونص فيهم كام دقيقة؟', ['90', '60', '120', '75'], 0],
  ['إيه اللي بيتجمد عند صفر مئوية؟', ['المية', 'الزيت', 'الكحول', 'الهوا'], 0],
  ['شهر فبراير في السنة العادية كام يوم؟', ['28', '29', '30', '31'], 0],
  ['إيه أكبر صحراء حارة في العالم؟', ['الصحراء الكبرى', 'الربع الخالي', 'صحراء جوبي', 'صحراء كالاهاري'], 0],
  ['الأبجدية العربية فيها كام حرف؟', ['28', '26', '29', '27'], 0],
  ['إيه أسرع حيوان بري؟', ['الفهد', 'الأسد', 'الحصان', 'الغزال'], 0],
  ['المجموعة الشمسية فيها كام كوكب؟', ['8', '9', '7', '10'], 0],
  ['إيه الكوكب المعروف بالكوكب الأحمر؟', ['المريخ', 'الزهرة', 'المشتري', 'عطارد'], 0],
  ['الدقيقة فيها كام ثانية؟', ['60', '100', '30', '90'], 0],
  ['مجموع زوايا المربع كام درجة؟', ['360', '180', '270', '90'], 0],
  ['الكيلو جرام فيه كام جرام؟', ['1000', '100', '500', '10000'], 0],
  ['إيه أكبر قارة في العالم؟', ['آسيا', 'أفريقيا', 'أوروبا', 'أمريكا الشمالية'], 0],
  ['كام شهر في السنة فيهم 31 يوم؟', ['7', '6', '5', '8'], 0],
  ['العنكبوت ليه كام رجل؟', ['8', '6', '4', '10'], 0],
  ['إيه الكوكب الأقرب للشمس؟', ['عطارد', 'الزهرة', 'الأرض', 'المريخ'], 0],
  ['كام حرف في كلمة «مليون»؟', ['5', '6', '4', '7'], 0],
  ['ناتج 7 × 8 كام؟', ['56', '54', '48', '64'], 0],
  ['الأسبوع فيه كام يوم؟', ['7', '6', '5', '8'], 0],
  ['إيه أكبر دولة عربية في المساحة؟', ['الجزائر', 'السعودية', 'مصر', 'السودان'], 0],
  ['السنة فيها كام شهر؟', ['12', '10', '11', '13'], 0],
  ['إيه الحاسة المرتبطة بالعين؟', ['النظر', 'السمع', 'الشم', 'التذوق'], 0],
  ['جسم الإنسان البالغ فيه كام عظمة؟', ['206', '300', '150', '250'], 0],
  ['المتر المكعب فيه كام لتر؟', ['1000', '100', '10', '10000'], 0],
  ['عاصمة السعودية إيه؟', ['الرياض', 'جدة', 'مكة', 'الدمام'], 0],
  ['إيه الكوكب اللي حواليه حلقات مشهورة؟', ['زحل', 'المريخ', 'الزهرة', 'عطارد'], 0],
  ['المسدس كام ضلع؟', ['6', '5', '7', '8'], 0],
  ['إيه أبرد قارة في العالم؟', ['أنتاركتيكا', 'أوروبا', 'آسيا', 'أمريكا الشمالية'], 0],
  ['ناتج 9 × 9 كام؟', ['81', '72', '99', '91'], 0],
  ['إيه الحيوان المعروف بملك الغابة؟', ['الأسد', 'النمر', 'الفيل', 'الدب'], 0],
].map(([q, o, a]) => ({ q, o, a, on: o.map(norm) }));

const LETTERS = ['أ', 'ب', 'ج', 'د'];
const WIN_MS = 120000;      /* دقيقتين */
if (!global.millionActive) global.millionActive = {};

const pick = (chat) => {
  const used = new Set(seenMap[chat] || []);
  const left = BANK.map((_, i) => i).filter((i) => !used.has(i));
  const idx = left.length ? left[Math.floor(Math.random() * left.length)] : Math.floor(Math.random() * BANK.length);
  const list = (seenMap[chat] = seenMap[chat] || []);
  list.push(idx);
  if (list.length > BANK.length) list.splice(0, list.length - BANK.length);
  saveSeen();
  return BANK[idx];
};

const questionText = (g) => `💰 *من سيربح المليون*\n\n*${g.q}*\n\n${g.o.map((t, i) => `${LETTERS[i]}) ${t}`).join('\n')}\n\n⏱️ معاكم دقيقتين. أول واحد يرد بالحرف (أ/ب/ج/د) أو نص الإجابة`;

const winText = (sender, g) => `✅ *إجابة صح!* @${String(sender || '').split(':')[0].split('@')[0]} 🎉\nالإجابة: *${LETTERS[g.a]}) ${g.o[g.a]}*`;

/* بيحوّل رد العضو لرقم اختيار، أو null لو مش إجابة مفهومة */
const parseChoice = (text) => {
  const t = String(text || '').trim();
  if (!t) return null;
  const n = norm(t);
  const bare = n.replace(/\s+/g, '');
  if (/^(1|2|3|4)$/.test(bare)) return Number(bare) - 1;
  if (/^(a|b|c|d)$/.test(bare)) return 'abcd'.indexOf(bare);
  if (/^[ابجد]$/.test(bare)) return 'ابجد'.indexOf(bare);
  /* «أ)» أو «أ-» أو «الإجابة أ» */
  const letter = /(^|\s)([ابجد])(\s|$)/.exec(n);
  if (letter && n.length <= 12) return 'ابجد'.indexOf(letter[2]);
  return null;
};

const judge = (chat, text, sender) => {
  const st = global.millionActive[chat];
  if (!st || !text) return null;
  const g = st.g;
  let idx = parseChoice(text);
  if (idx === null) {
    /* نص الاختيار نفسه */
    const n = norm(text);
    if (!n) return null;
    const found = g.on.findIndex((o) => o && (o === n || (o.length >= 4 && n.length >= 4 && !n.includes(' ') && lev(n, o) <= 1)));
    if (found < 0) return null;      /* كلام عادي في الجروب: مش بنرد عليه */
    idx = found;
  }
  if (idx === g.a) {
    clearTimeout(st.timeout);
    delete global.millionActive[chat];
    return { win: true, text: winText(sender, g), answer: `${LETTERS[g.a]}) ${g.o[g.a]}` };
  }
  return { win: false, text: `❌ *${LETTERS[idx]}) ${g.o[idx]}* مش صح، جرب تاني` };
};

const handler = async (m, { conn }) => {
  const cur = global.millionActive[m.chat];
  if (cur) return m.reply(`*⏳ فيه سؤال مفتوح فوق*\n${cur.g.q}\n\n> رد بالحرف أو نص الإجابة، أو استنى الوقت يخلص`);
  const g = pick(m.chat);
  let msg;
  try { msg = await conn.sendMessage(m.chat, { text: questionText(g) }, { quoted: m }); }
  catch (e) { console.error('[ERIN-ERR] million send', e?.message); throw e; }
  global.millionActive[m.chat] = {
    g, msgId: msg?.key?.id || '', wrong: new Set(),
    timeout: setTimeout(() => {
      const st = global.millionActive[m.chat];
      if (st && st.msgId === (msg?.key?.id || '')) {
        delete global.millionActive[m.chat];
        conn.sendMessage(m.chat, { text: `⏰ *الوقت خلص* والإجابة كانت: *${LETTERS[g.a]}) ${g.o[g.a]}*` }).catch(() => {});
      }
    }, WIN_MS),
  };
  console.log('[ERIN-MIL] posted', JSON.stringify({ chat: '…' + String(m.chat || '').slice(-6) }));
};

handler.before = async (m, { conn }) => {
  try {
    if (!m?.text || m.key?.fromMe) return;
    const chat = m.chat;
    const st = global.millionActive?.[chat];
    if (!st) return;
    const t = String(m.text || '').trim();
    if (!t || /^[./!#]/.test(t)) return;
    const r = judge(chat, t, m.sender);
    if (!r) return;
    if (r.win) {
      try { m.react('✅'); } catch {}
      await conn.sendMessage(chat, { text: r.text, mentions: [m.sender] }, { quoted: m });
      console.log('[ERIN-MIL] win', JSON.stringify({ chat: '…' + String(chat).slice(-6), answerLen: String(r.answer || '').length }));
      return true;
    }
    /* غلط: بنرد مرة واحدة بس على نفس الشخص عشان الجروب مايتقلش */
    const who = String(m.sender || '');
    if (!st.wrong.has(who)) { st.wrong.add(who); await m.reply(r.text); }
  } catch (e) { console.error('[ERIN-ERR] million', e?.message); }
};

/* للاختبار: جولة واحدة وردود من مرسلين مختلفين (أ غلط، ب صح) */
export const millionTwoSenderProbe = async () => {
  const chat = 'probe2@g.us';
  try { clearTimeout(global.millionActive[chat]?.timeout); } catch {}
  const g = pick(chat);
  global.millionActive[chat] = { g, msgId: 'probe2', wrong: new Set(), timeout: setTimeout(() => {}, 1000) };
  const A = '11111111@s.whatsapp.net';
  const B = '22222222@s.whatsapp.net';
  const w = judge(chat, LETTERS[(g.a + 1) % 4], A);
  const r = judge(chat, LETTERS[g.a], B);
  const closed = !global.millionActive[chat];
  return {
    answer: `${LETTERS[g.a]}) ${g.o[g.a]}`,
    a: { sender: A, win: !!w?.win, text: String(w?.text || ''), mentioned: String(w?.text || '').includes('11111111') },
    b: { sender: B, win: !!r?.win, text: String(r?.text || ''), mentioned: String(r?.text || '').includes('22222222') },
    closed,
  };
};

/* للاختبار من المسار المؤقت بس: سؤال حقيقي + رد بالحرف الغلط + رد بالحرف الصح */
export const millionProbe = async () => {
  const chat = 'probe@g.us';
  try { clearTimeout(global.millionActive[chat]?.timeout); } catch {}
  const g = pick(chat);
  global.millionActive[chat] = { g, msgId: 'probe', wrong: new Set(), timeout: setTimeout(() => {}, 1000) };
  const wrongLetter = LETTERS[(g.a + 1) % 4];
  const wrong = judge(chat, wrongLetter, '1@s.whatsapp.net');
  const right = judge(chat, LETTERS[g.a], '2@s.whatsapp.net');
  const afterWin = judge(chat, LETTERS[g.a], '3@s.whatsapp.net');
  try { clearTimeout(global.millionActive[chat]?.timeout); } catch {}
  delete global.millionActive[chat];
  /* تجربة كل طرق الرد الحقيقية على نفس السؤال (نص الاختيار ورقم وحرف وكلام عادي) */
  const fresh = () => { global.millionActive[chat] = { g, msgId: 'probe', wrong: new Set(), timeout: setTimeout(() => {}, 1000) }; };
  fresh();
  const byText = judge(chat, g.o[g.a], '4@s.whatsapp.net');
  fresh();
  const byDigit = judge(chat, String(g.a + 1), '5@s.whatsapp.net');
  fresh();
  const byLetterEn = judge(chat, 'abcd'[g.a], '6@s.whatsapp.net');
  fresh();
  const wrongText = judge(chat, g.o[(g.a + 1) % 4], '7@s.whatsapp.net');
  fresh();
  const junk = judge(chat, 'ازيك يا جماعة عاملين ايه', '8@s.whatsapp.net');
  try { clearTimeout(global.millionActive[chat]?.timeout); } catch {}
  delete global.millionActive[chat];
  return {
    bank: BANK.length,
    question: g.q,
    options: g.o,
    answer: `${LETTERS[g.a]}) ${g.o[g.a]}`,
    wrongReply: wrong?.text || '',
    winText: right?.text || '',
    closedAfterWin: !afterWin,
    byText: byText?.win === true,
    byDigit: byDigit?.win === true,
    byLetterEn: byLetterEn?.win === true,
    wrongTextReply: wrongText?.text || '',
    junkIgnored: junk === null,
  };
};

handler.usage = ['المليون'];
handler.category = 'games';
handler.command = ['المليون', 'مليون'];
export default handler;
