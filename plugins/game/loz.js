/* لغز: البوت يبعت لغز من بنك جاهز (من غير أي AI)، وأول واحد يرد بالإجابة الصح بياخد تأكيد.
   مفيش نقط هنا — ده الأمر البسيط اللي إيرين طلبه؛ النقط والترتيب لسه في .اختبر ذكاءك. */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const SEEN_FILE = DATA_DIR + '/erin_loz_seen.json';
let seenMap = {};
try { seenMap = JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')); } catch {}
const saveSeen = () => { try { fs.writeFileSync(SEEN_FILE, JSON.stringify(seenMap)); } catch (e) { console.error('[ERIN-ERR] loz seen save', e?.message); } };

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

/* بنك ألغاز ثابت: الإجابة الأولى هي اللي بتتعرض، والباقي صيغ مقبولة */
const BANK = [
  ['إيه الحاجة اللي كل ما تاخد منها بتكبر؟', ['الحفرة', 'حفرة']],
  ['بتمشي من غير رجلين وبتعيط من غير عينين، إيه هي؟', ['السحابة', 'سحابة', 'سحاب', 'الغيمة', 'غيمة', 'غيم', 'الغيوم']],
  ['ليها أسنان ومبتعضش، إيه هي؟', ['المشط', 'مشط']],
  ['بيتكلم كل اللغات ومحدش علمه، إيه هو؟', ['الصدى', 'صدى']],
  ['بتنشّف الناس وهي اللي دايماً مبلولة، إيه هي؟', ['المنشفة', 'منشفة', 'الفوطة', 'فوطة']],
  ['بيطلع وبينزل من غير ما يتحرك من مكانه، إيه هو؟', ['السلم', 'سلم']],
  ['ليها عين واحدة ومبتشوفش بيها، إيه هي؟', ['الإبرة', 'ابرة', 'إبرة']],
  ['ليها رقبة ومعندهاش راس، إيه هي؟', ['الزجاجة', 'زجاجة', 'القزازة', 'قزازة', 'الازازة', 'ازازة']],
  ['كل ما يزيد بينقص، إيه هو؟', ['العمر', 'عمر']],
  ['لو نطقت اسمها اتكسرت، إيه هي؟', ['الصمت', 'صمت', 'السكوت', 'سكوت']],
  ['إيه اللي في نص مصر؟', ['ص', 'حرف الصاد', 'الصاد']],
  ['بيكتب ومبيقراش، إيه هو؟', ['القلم', 'قلم']],
  ['بيت ملوش باب ولا شباك، جواه أصفر وأبيض، إيه هو؟', ['البيضة', 'بيضة', 'بيضه']],
  ['بياكل ومبيشربش، إيه هو؟', ['النار', 'نار']],
  ['بيشرب ومبيشبعش، إيه هو؟', ['الإسفنجة', 'اسفنجة', 'اسفنج', 'الأرض', 'ارض']],
  ['بيمشي وراك في الشمس ومبيتكلمش، إيه هو؟', ['الظل', 'ظل', 'الضل', 'ضل']],
  ['ليها ضهر ومبتمشيش، وكل الناس بتسند عليها، إيه هي؟', ['الكرسي', 'كرسي']],
  ['حاجة هي ملكك بس الناس بتستخدمها أكتر منك، إيه هي؟', ['اسمك', 'الاسم', 'اسم']],
  ['كل ما عاشت بتقصر، إيه هي؟', ['الشمعة', 'شمعة', 'شمعه']],
  ['ليها وش وعقارب ومبتلدغش، إيه هي؟', ['الساعة', 'ساعة', 'ساعه']],
  ['بيقع من السما ومبيتوجعش، إيه هو؟', ['المطر', 'مطر', 'الشتا', 'شتا']],
  ['ليه مفاتيح ومفيش قفل، إيه هو؟', ['البيانو', 'بيانو', 'الأورج', 'اورج', 'كيبورد']],
  ['بيدخل المية ومبيتبلش، إيه هو؟', ['الضوء', 'ضوء', 'النور', 'نور']],
  ['بتبص فيها بتشوف نفسك ومبتتكلمش، إيه هي؟', ['المراية', 'مراية', 'المرآة', 'مرآة']],
  ['بيمشي وبيجري طول اليوم ومبيتعبش، إيه هو؟', ['المية', 'مية', 'النهر', 'نهر', 'المياه']],
  ['بيشيل بيته على ضهره، إيه هو؟', ['السلحفاة', 'سلحفاة', 'الحلزون', 'حلزون']],
  ['بيصحّي الناس الصبح ومحدش شافه، إيه هو؟', ['الديك', 'ديك']],
  ['لو رميته في المية مابيغرقش، إيه هو؟', ['الخشب', 'خشب', 'الفلين', 'فلين']],
  ['بيتكلم من غير لسان، إيه هو؟', ['التليفون', 'تليفون', 'الهاتف', 'هاتف', 'الموبايل', 'موبايل']],
  ['بيشرب من المية وبيرجع يعطش، إيه هو؟', ['الأرض', 'ارض']],
  ['بيطير ومالوش جناح، إيه هو؟', ['الوقت', 'وقت']],
  ['عنده أوراق كتير ومش شجرة، إيه هو؟', ['الكتاب', 'كتاب']],
  ['إيه اللي بيبقى أخضر في الأرض وأسود في السوق وأحمر في البيت؟', ['الشاي', 'شاي']],
  ['فيها مية ومفيش سمك، وفيها مدن ومفيش بيوت، إيه هي؟', ['الخريطة', 'خريطة']],
  ['ليها جناح ومبتطيرش، إيه هي؟', ['المروحة', 'مروحة']],
  ['بتطلع بالنهار وبتختفي بالليل، ودايماً بتسخّن الدنيا، إيه هي؟', ['الشمس', 'شمس']],
  ['بتبان صغيرة وهي بعيدة جداً، إيه هي؟', ['النجمة', 'نجمة', 'النجوم', 'نجوم', 'القمر', 'قمر']],
].map(([q, a]) => ({ q, a, n: a.map(norm) }));

const WIN_MS = 180000;      /* ٣ دقايق */
const HINT_AFTER = 2;       /* بعد محاولتين غلط: أول حرف وطول الإجابة */
const INTROS = ['🧩 *لغز يا جماعة*', '🤔 *شغل مخك شوية*', '🎯 *لغز سهل بس محتاج تركيز*', '🧠 *مين هيعرفها؟*'];

if (!global.lozActive) global.lozActive = {};

const isRight = (text, g) => {
  const n = norm(text);
  if (!n) return false;
  const padded = ' ' + n + ' ';
  return g.n.some((a) => {
    if (!a) return false;
    if (n === a || padded.includes(' ' + a + ' ')) return true;
    /* تسامح بسيط في الحروف بس للكلمات الطويلة، عشان الإجابات القصيرة متبقاش سهلة الغلط */
    return a.length >= 4 && n.length >= 4 && !n.includes(' ') && !a.includes(' ') && lev(n, a) <= 1;
  });
};

const pick = (chat) => {
  const used = new Set(seenMap[chat] || []);
  const left = BANK.map((_, i) => i).filter((i) => !used.has(i));
  const idx = left.length ? left[Math.floor(Math.random() * left.length)] : Math.floor(Math.random() * BANK.length);
  const list = (seenMap[chat] = seenMap[chat] || []);
  list.push(idx);
  if (list.length > BANK.length) list.splice(0, list.length - BANK.length);
  saveSeen();
  return { g: BANK[idx], idx };
};

const questionText = (g) => `${INTROS[Math.floor(Math.random() * INTROS.length)]}\n\n${g.q}\n\n⏱️ معاكم ٣ دقايق. أول واحد يرد بالإجابة الصح 👇`;

const hintText = (g) => {
  const a = g.a[0].replace(/^ال/, '');
  return `❌ غلط. تلميحة: الإجابة بتبدأ بحرف "${a[0]}" وطولها ${a.replace(/\s/g, '').length} حروف`;
};

const winText = (sender, g) => `✅ *صح!* @${String(sender || '').split(':')[0].split('@')[0]} جابها 🎉\nالإجابة: *${g.a[0]}*`;

/* ===== الحكم على الإجابة: نفس الدالة بيستخدمها الأمر والاختبار ===== */
const judge = (chat, text, sender) => {
  const st = global.lozActive[chat];
  if (!st || !text) return null;
  if (isRight(text, st.g)) {
    clearTimeout(st.timeout);
    delete global.lozActive[chat];
    return { win: true, text: winText(sender, st.g), answer: st.g.a[0] };
  }
  st.tries++;
  if (st.tries >= HINT_AFTER && !st.hint) {
    st.hint = true;
    return { win: false, hint: true, text: hintText(st.g) };
  }
  return { win: false, hint: false, text: null };
};

const handler = async (m, { conn, text }) => {
  const cur = global.lozActive[m.chat];
  if (cur) {
    return m.reply(`*⏳ فيه لغز مفتوح فوق*\n${cur.g.q}\n\n> رد بالإجابة في الجروب، أو استنى الوقت يخلص`);
  }
  const { g } = pick(m.chat);
  let msg;
  try { msg = await conn.sendMessage(m.chat, { text: questionText(g) }, { quoted: m }); }
  catch (e) { console.error('[ERIN-ERR] loz send', e?.message); throw e; }
  global.lozActive[m.chat] = {
    g, msgId: msg?.key?.id || '', tries: 0, hint: false,
    timeout: setTimeout(() => {
      const st = global.lozActive[m.chat];
      if (st && st.msgId === (msg?.key?.id || '')) {
        delete global.lozActive[m.chat];
        conn.sendMessage(m.chat, { text: `⏰ *الوقت خلص* والإجابة كانت: *${g.a[0]}*` }).catch(() => {});
      }
    }, WIN_MS),
  };
  console.log('[ERIN-LOZ] posted', JSON.stringify({ chat: '…' + String(m.chat || '').slice(-6), len: questionText(g).length }));
};

handler.before = async (m, { conn }) => {
  try {
    if (!m?.text || m.key?.fromMe) return;
    const chat = m.chat;
    if (!global.lozActive?.[chat]) return;
    /* لو فيه جولة .اختبر ذكاءك شغالة في نفس الجروب، سيبها هي اللي تحكم */
    const iq = global.iqActive?.[chat];
    if (iq && iq.msgId && m.quoted?.id === iq.msgId) return;
    const t = String(m.text || '').trim();
    if (!t || /^[./!#]/.test(t)) return;       /* أوامر تانية مش إجابات */
    const r = judge(chat, t, m.sender);
    if (!r) return;
    if (r.win) {
      try { m.react('✅'); } catch {}
      await conn.sendMessage(chat, { text: r.text, mentions: [m.sender] }, { quoted: m });
      console.log('[ERIN-LOZ] win', JSON.stringify({ chat: '…' + String(chat).slice(-6), answerLen: String(r.answer || '').length }));
      return true;
    }
    if (r.hint) { await m.reply(r.text); }
  } catch (e) { console.error('[ERIN-ERR] loz', e?.message); }
};

/* للاختبار من المسار المؤقت بس: بيبدأ لغز وهمي وبيجرب إجابة غلط وصح بنفس دالة الحكم */
export const lozProbe = async () => {
  const chat = 'probe@g.us';
  try { clearTimeout(global.lozActive[chat]?.timeout); } catch {}
  const { g } = pick(chat);
  global.lozActive[chat] = { g, msgId: 'probe', tries: 0, hint: false, timeout: setTimeout(() => {}, 1000) };
  const wrong1 = judge(chat, 'كلام فاضي مش إجابة', '1@s.whatsapp.net');
  const wrong2 = judge(chat, 'لسه بجرب', '1@s.whatsapp.net');
  const win = judge(chat, g.a[0], '2@s.whatsapp.net');
  const afterWin = judge(chat, g.a[0], '3@s.whatsapp.net');
  try { clearTimeout(global.lozActive[chat]?.timeout); } catch {}
  delete global.lozActive[chat];
  return {
    bank: BANK.length,
    question: g.q,
    answer: g.a[0],
    aliasOk: g.a[1] ? isRight(g.a[1], g) : true,
    wrongSilent: !wrong1.text,
    hintAfterTwo: !!wrong2?.hint,
    winText: win?.text || '',
    closedAfterWin: !afterWin,
  };
};

handler.usage = ['لغز'];
handler.category = 'games';
handler.command = ['لغز', 'حزورة', 'حزوره'];
export default handler;
