import { toPn } from '../../lib/member.js';
/* بنك وهمي: فلوس وهمية، وظايف، تحويلات، استثمار. مفيش أي فلوس حقيقية */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_bank.json';
let db = {};
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (e) { console.error('[ERIN-ERR] bank save', e?.message); } };

const START = 1000;
const WORK_CD = 30 * 60 * 1000;
const INVEST_CD = 10 * 60 * 1000;
const MIN_TRANSFER = 10;

const JOBS = [
  { name: 'ويتر في مطعم 🍽️', pay: 150 },
  { name: 'دليفري 🛵', pay: 200 },
  { name: 'كاشير سوبرماركت 🏪', pay: 120 },
  { name: 'سواق توك توك 🛺', pay: 180 },
  { name: 'مغني في فرح 🎤', pay: 300 },
  { name: 'مبرمج فريلانس 🧑‍💻', pay: 400 },
  { name: 'مدرس خصوصي 📚', pay: 250 },
  { name: 'موديل تصوير 📸', pay: 220 },
];

const INVEST = [
  { t: 'فتحت محل عصير في الصيف ☀️', m: 0.6, p: 0.22 },
  { t: 'اشتريت أسهم في شركة بتصنع شواحن 🔌', m: 0.35, p: 0.25 },
  { t: 'شريت توك توك واشتغلت بيه 🛺', m: 0.2, p: 0.2 },
  { t: 'عملت مشروع بيبيع كشري 🍚', m: 0.1, p: 0.15 },
  { t: 'دخلت مع صاحبك في مشروع صوص حار 🌶️', m: -0.2, p: 0.1 },
  { t: 'اشتريت عملة رقمية اسمها "كوكي كوين" 🍪', m: -0.5, p: 0.06 },
  { t: 'حطيت فلوسك في شهادة ادخار 📄', m: 0.05, p: 0.02 },
];

const money = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');
const normNum = (t) => (t || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[,\s]/g, '');
const uid = async (m, jid) => {
  try { return (await toPn(null, m, jid)) || jid; } catch { return jid; }
};
const rec = (jid) => {
  if (!db[jid]) db[jid] = { money: START, job: null, lastWork: 0, lastInvest: 0, earned: 0, lost: 0, sent: 0, got: 0 };
  const r = db[jid];
  if (typeof r.money !== 'number') r.money = START;
  return r;
};
const wait = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} ثانية`;
  const mnt = Math.floor(s / 60);
  return `${mnt} دقيقة`;
};

const bankView = (r, name) => `*🏦 بنك إيرن الوهمي*
_فلوس جوه اللعبة بس، مفيش فلوس حقيقية_

👤 *${name}*
💵 *رصيدك:* ${money(r.money)} جنيه
💼 *وظيفتك:* ${r.job || 'لسه من غير شغل، اكتب .شغل'}
⏳ *الشيفت الجاي:* ${r.lastWork ? (Date.now() - r.lastWork < WORK_CD ? `بعد ${wait(WORK_CD - (Date.now() - r.lastWork))}` : 'جاهز، اكتب .اشتغل') : 'جاهز، اكتب .اشتغل'}
📈 *كسبت:* ${money(r.earned)} | 📉 *خسرت:* ${money(r.lost)}
🤝 *حوّلت:* ${money(r.sent)} | *استلمت:* ${money(r.got)}

*الأوامر:* .شغل .اشتغل .تحويل .استثمار .اغنياء`;

const jobsView = (r) => `*💼 الوظايف المتاحة*\n\n` +
  JOBS.map((j, i) => `*${i + 1})* ${j.name} — ${j.pay} جنيه كل شيفت`).join('\n') +
  `\n\n_رد برقم الوظيفة عشان تشتغلها: .شغل 2_\n` +
  (r.job ? `_وظيفتك الحالية: ${r.job}_` : '');

const handler = async (m, { text, command }) => {
  const me = await uid(m, m.sender);
  const r = rec(me);
  const arg = (text || '').trim();
  const name = m.pushName || me.split('@')[0];

  if (['بنك', 'رصيد', 'رصيدي', 'فلوسي'].includes(command)) {
    return m.reply(bankView(r, name));
  }

  if (command === 'شغل') {
    const n = parseInt(normNum(arg), 10);
    if (!n) return m.reply(jobsView(r));
    const job = JOBS[n - 1];
    if (!job) return m.reply('*❌ مفيش وظيفة بالرقم ده. اكتب .شغل وشوف القايمة*');
    r.job = job.name; save();
    return m.reply(`*✅ اتوظفت: ${job.name}*\n💵 الشيفت بيدفع ${job.pay} جنيه\n_اكتب .اشتغل كل نص ساعة_`);
  }

  if (command === 'اشتغل') {
    if (!r.job) return m.reply('*❌ معندكش وظيفة. اكتب .شغل واختار واحدة*');
    const left = WORK_CD - (Date.now() - r.lastWork);
    if (r.lastWork && left > 0) return m.reply(`*⏳ استنى ${wait(left)} قبل الشيفت الجاي*`);
    const job = JOBS.find((j) => j.name === r.job) || JOBS[0];
    const bonus = Math.random() < 0.12;
    const pay = Math.round(job.pay * (0.9 + Math.random() * 0.2)) * (bonus ? 2 : 1);
    r.money += pay; r.earned += pay; r.lastWork = Date.now(); save();
    return m.reply(`*💼 شيفت خلص في ${job.name}*\n💵 خدت ${money(pay)} جنيه${bonus ? '\n🔥 بونص! الشيفت اتدبل' : ''}\n🏦 رصيدك بقى ${money(r.money)} جنيه`);
  }

  if (command === 'تحويل') {
    const target = (m.quoted?.sender ? await uid(m, m.quoted.sender) : null) || (m.mentionedJid?.[0] ? await uid(m, m.mentionedJid[0]) : null);
    const amount = parseInt(normNum(arg.replace(/@\S+/g, '')), 10);
    if (!target) return m.reply('*❌ رد على رسالة اللي عايز تحوّله أو منشنه*\nمثال: .تحويل 500');
    if (target === me) return m.reply('*❌ مش هتحوّل لنفسك*');
    if (!amount || amount < MIN_TRANSFER) return m.reply(`*❌ اقل مبلغ للتحويل ${MIN_TRANSFER} جنيه*\nمثال: .تحويل 500`);
    if (amount > r.money) return m.reply(`*❌ رصيدك ${money(r.money)} جنيه بس*`);
    const other = rec(target);
    r.money -= amount; r.sent += amount;
    other.money += amount; other.got += amount; save();
    return m.reply(`*✅ تحويل تم*\n💸 حوّلت ${money(amount)} جنيه لـ @${target.split('@')[0]}\n🏦 رصيدك بقى ${money(r.money)} جنيه`);
  }

  if (command === 'استثمار') {
    const amount = parseInt(normNum(arg), 10);
    if (!amount || amount < 50) return m.reply('*❌ اقل مبلغ للاستثمار 50 جنيه*\nمثال: .استثمار 500');
    if (amount > r.money) return m.reply(`*❌ رصيدك ${money(r.money)} جنيه بس*`);
    const left = INVEST_CD - (Date.now() - r.lastInvest);
    if (r.lastInvest && left > 0) return m.reply(`*⏳ استنى ${wait(left)} قبل استثمار جديد*`);
    const roll = Math.random();
    let acc = 0, pick = INVEST[INVEST.length - 1];
    for (const inv of INVEST) { acc += inv.p; if (roll <= acc) { pick = inv; break; } }
    const diff = Math.round(amount * pick.m);
    r.money += diff; r.lastInvest = Date.now();
    if (diff >= 0) r.earned += diff; else r.lost += -diff;
    save();
    return m.reply(`*📈 استثمار*\n${pick.t}\n\n${diff >= 0 ? `💵 كسبت ${money(diff)} جنيه` : `💸 خسرت ${money(-diff)} جنيه`}\n🏦 رصيدك بقى ${money(r.money)} جنيه`);
  }

  if (command === 'اغنياء') {
    const top = Object.entries(db).sort((a, b) => (b[1].money || 0) - (a[1].money || 0)).slice(0, 10);
    if (!top.length) return m.reply('*📭 مفيش حد في البنك لسه*');
    return m.reply(`*🏆 أغنى 10 في البنك*\n\n` + top.map(([jid, v], i) => `*${i + 1})* ${jid.split('@')[0]} — ${money(v.money)} جنيه`).join('\n'));
  }
};

handler.usage = ['بنك', 'شغل', 'اشتغل', 'تحويل', 'استثمار', 'اغنياء'];
handler.category = 'bank';
handler.command = ['بنك', 'رصيد', 'رصيدي', 'فلوسي', 'شغل', 'اشتغل', 'تحويل', 'استثمار', 'اغنياء'];
export default handler;
