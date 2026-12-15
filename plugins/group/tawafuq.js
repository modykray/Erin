/* .توافق — نسبة توافق هزار بين اتنين.
   لوحده: بيختار اتنين مختلفين من نفس الجروب.
   بمنشن أو رد: بين اللي كتب الأمر والشخص التاني.
   النسبة هزار بحت وثابتة لنفس الاتنين في نفس الجروب — مفيش أي حساب حقيقي
   ولا أي كلام عن صفات أو علاقة حقيقية. */
import { make, say, tag, members, targetOf, numOf, hashN } from '../../lib/funlib.js';

const BANDS = [
  { min: 90, line: 'توافق خرافي 🧨 — كأنكم اتخلقتوا لبعض' },
  { min: 70, line: 'توافق حلو 💚 — بينكم كيمياء هزار' },
  { min: 50, line: 'نص نص 🤝 — تعرفوا بعض بالسلام والكلام' },
  { min: 30, line: 'توافق ضعيف 🥲 — بتختلفوا حتى على الأكل' },
  { min: 0, line: 'توافق في الأرض 🕳️ — متفقوش حتى على نوع الشاي' },
];

const bar = (pct) => {
  const full = Math.max(1, Math.min(10, Math.round(pct / 10)));
  return '█'.repeat(full) + '░'.repeat(10 - full);
};

const verdict = (pct) => (BANDS.find((b) => pct >= b.min) || BANDS[BANDS.length - 1]).line;

export default make('tawafuq', 6000, async (m, { conn }) => {
  const pool = [...new Set((await members(conn, m)).map(numOf))];
  if (pool.length < 2) return m.reply('*محتاج اتنين على الأقل في الجروب عشان أحسب حاجة 🙂*');

  const hasTarget = Boolean(m.quoted?.sender || m.mentionedJid?.length);
  let a;
  let b;
  if (hasTarget) {
    b = targetOf(m);
    a = m.sender;
    if (numOf(a) === numOf(b)) return m.reply('*مش هحسب توافقك مع نفسك 😄 اعمل منشن لحد تاني*');
    if (!pool.includes(numOf(b))) return m.reply('*الشخص ده مش من أعضاء الجروب 🙂*');
  } else {
    const two = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
    a = two[0];
    b = two[1];
  }

  const key = [numOf(a), numOf(b)].sort().join('|');
  const pct = 5 + hashN('twf|' + key, 96);
  const text = `💞 *نسبة التوافق*\n\n${tag(a)} 💚 ${tag(b)}\n\`${bar(pct)}\` *${pct}%*\n\n${verdict(pct)}\n\n> نسبة هزار، ملهاش أي حساب حقيقي 🙂`;
  await say(conn, m, text, [a, b]);
}, ['توافق']);
