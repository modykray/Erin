import { toPn } from '../../lib/member.js';
/* تحدي مستحيل: كل واحد ليه تحدي مختلف كل يوم، من بنك أفكار كبير */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_challenge.json';
let db = {};
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (e) { console.error('[ERIN-ERR] challenge save', e?.message); } };

const ACTIONS = [
  'ماتقولش كلمة "ماشي" طول اليوم، لو قلتها قول "تمام يا فندم" بدالها',
  'ابعت لأول 3 أرقام في قايمة الشات رسالة "وحشتني"',
  'اعمل {n} سكوات قبل ما تنام',
  'اكتب رسالة لصاحبك من غير ما تستخدم حرف الألف',
  'صور حاجة لونها أزرق في بيتك وابعتها في الجروب',
  'قول "بحبك" لأول واحد يكلمك النهارده',
  'امشي {n} خطوة زيادة عن يومك العادي',
  'اقعد {n} دقايق من غير موبايل خالص',
  'اعمل أكل بإيدك النهارده وابعت صورة',
  'اتكلم بالفصحى لمدة {n} دقايق مع أي حد',
  'اسمع أغنية كاملة وانت واقف مش بتعمل حاجة',
  'ابعت لأمك رسالة شكر من غير مناسبة',
  'غيّر صورة بروفايلك لحاجة مضحكة لمدة يوم',
  'اعمل {n} ضغط في {n2} دقيقة',
  'اكتب 5 حاجات بتحبها في نفسك وابعتهم',
  'قول "لا" لحاجة واحدة النهارده كنت هتقول عليها "ماشي"',
  'اطبخ حاجة عمرك ما طبختها قبل كده',
  'اتكلم مع {n} أشخاص جدد النهارده',
  'صوّر الشارع بتاعك من زاوية مختلفة',
  'اقرا {n} صفحة من كتاب أو مقال',
  'اعمل قايمة بـ{n} حاجة عايز تعملها السنة دي',
  'اسأل {n} من صحابك سؤال غريب وابعت ردودهم',
  'امنع نفسك من السوشيال ميديا {n} ساعة',
  'قول "صباح الخير" لكل اللي تقابله النهارده',
  'اعمل حاجة حسنة واحدة من غير ما تقول لحد',
  'ارسم نفسك في {n} دقايق وابعت الرسمة',
  'اكتب بيت شعر من تأليفك',
  'اشرب {n} كوباية ماية النهارده',
  'نظّم مكان واحد في أوضتك مش نضيف',
  'اتصل بواحد من قرايبك واتكلم {n} دقايق',
  'قول لـ{n} أشخاص حاجة حلوة فيهم',
  'اعمل تمرين {n} دقيقة من غير ما تقعد',
  'اكتب رسالة لنفسك بعد سنة',
  'قلّد صوت حد مشهور في رسالة صوتية',
  'اعمل أحلى وش فيس وابعته',
  'صوّر حاجة في بيتك عمرك ما بصيت لها',
  'اسأل حد من أهلك عن حكاية من طفولتهم',
  'امنع نفسك من الشكوى لمدة يوم كامل',
  'قول "أنا آسف" لحد مستحقها',
  'اعمل {n} مرة حاجة بتحبها وانت ساكت خالص',
];

const MODS = [
  '',
  'من غير ما تضحك',
  'وانت واقف',
  'بصوت عالي',
  'من غير ما تستخدم إيديك',
  'في أقل من 10 دقايق',
  'بصورة أو فيديو إثبات',
  'من غير ما تقول لحد',
  'في {n2} دقيقة بالظبط',
  'وانت ماسك حاجة في إيدك',
];

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const uid = async (m, jid) => { try { return (await toPn(null, m, jid)) || jid; } catch { return jid; } };

const build = (jid) => {
  const day = today();
  const h = hash(jid + '|' + day);
  const act = ACTIONS[h % ACTIONS.length];
  const mod = MODS[(h >>> 7) % MODS.length];
  const n = 3 + ((h >>> 13) % 47);
  const n2 = 5 + ((h >>> 19) % 25);
  let txt = act.replace(/\{n2\}/g, String(n2)).replace(/\{n\}/g, String(n));
  if (mod) txt += '، ' + mod.replace(/\{n2\}/g, String(n2)).replace(/\{n\}/g, String(n));
  const stars = 1 + ((h >>> 23) % 5);
  return { day, txt, stars, num: (h % 900) + 100 };
};

const render = (c, st) => `*🎯 تحدي مستحيل* — رقم #${c.num}
${'⭐'.repeat(c.stars)}

*${c.txt}*

${st && st.done === c.day ? `✅ خلصته النهارده${st.streak > 1 ? ` | 🔥 سلسلة ${st.streak} يوم` : ''}` : `_لما تخلصه اكتب .خلصت_`}`;

const handler = async (m, { command }) => {
  const me = await uid(m, m.sender);
  const c = build(me);
  if (command === 'خلصت') {
    const st = db[me] || { done: null, streak: 0 };
    if (st.done === c.day) return m.reply('*✅ خلصت تحدي النهارده خلاص، استنى بكرة*');
    const yest = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    st.streak = st.done === yest ? (st.streak || 0) + 1 : 1;
    st.done = c.day;
    db[me] = st; save();
    return m.reply(`*🔥 عاش يا وحش، التحدي خلص*\nسلسلة: ${st.streak} يوم متواصل${st.streak >= 3 ? ' 🔥🔥' : ''}\n_تحدي بكرة هيكون جديد_`);
  }
  return m.reply(render(c, db[me]));
};
handler.usage = ['تحدي', 'خلصت'];
handler.category = 'games';
handler.command = ['تحدي', 'التحدي', 'تحدي_مستحيل', 'خلصت'];
export default handler;
