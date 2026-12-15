/* .توافق — نسبة توافق هزار بين اتنين.
   لوحده: بيختار اتنين مختلفين من نفس الجروب.
   بمنشن أو رد: بين اللي كتب الأمر والشخص التاني.
   النسبة هزار بحت وثابتة لنفس الاتنين — مفيش أي حساب حقيقي
   ولا أي كلام عن صفات أو علاقة حقيقية.

   مهم: المنشن لازم يتبعت بـJID كامل (…@s.whatsapp.net أو …@lid) في mentions،
   وإلا واتساب بيطبع الرقم الخام بدل ما يعمل منشن. لو مفيش JID صالح، بنرفض
   بدل ما نبعت أرقام عريانة. */
import { make, say, targetOf, numOf, hashN } from '../../lib/funlib.js';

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

/* JID صالح للمنشن */
export const isMentionJid = (j) => /^[0-9A-Za-z._:-]+@(s\.whatsapp\.net|lid)$/.test(String(j || '').trim());

/* مرشّحين للمنشن: JID كامل لكل عضو، من غير البوت ولا اللي كتب الأمر */
export const mentionPool = (conn, m, participants) => {
  const botIds = new Set([numOf(conn.user?.id), numOf(conn.user?.lid)].filter(Boolean));
  const mine = new Set([numOf(m.sender)]);
  const me = (participants || []).find(
    (p) => numOf(p.id) === numOf(m.sender) || numOf(p.phoneNumber) === numOf(m.sender) || numOf(p.lid) === numOf(m.sender)
  );
  if (me) for (const v of [me.id, me.phoneNumber, me.lid]) if (v) mine.add(numOf(v));

  const out = [];
  const seen = new Set();
  for (const p of participants || []) {
    const jid = [p.id, p.phoneNumber, p.lid].find((v) => isMentionJid(v));
    if (!jid) continue;
    const key = numOf(jid);
    if (!key || seen.has(key) || botIds.has(key) || mine.has(key)) continue;
    seen.add(key);
    out.push({ jid, key });
  }
  return out;
};

export default make('tawafuq', 6000, async (m, { conn }) => {
  let participants = [];
  try {
    const meta = await conn.groupMetadata(m.chat);
    participants = meta?.participants || [];
  } catch (e) {
    console.log('[ERIN-TWF] metadata-fail');
    return m.reply('*مش قادر أقرأ أعضاء الجروب دلوقتي. جرّب تاني*');
  }

  const pool = mentionPool(conn, m, participants);
  if (pool.length < 2) return m.reply('*محتاج اتنين على الأقل في الجروب عشان أحسب حاجة 🙂*');

  const hasTarget = Boolean(m.quoted?.sender || m.mentionedJid?.length);
  let a;
  let b;
  if (hasTarget) {
    a = m.sender;
    b = targetOf(m);
    if (numOf(a) === numOf(b)) return m.reply('*مش هحسب توافقك مع نفسك 😄 اعمل منشن لحد تاني*');
    if (!pool.some((p) => p.key === numOf(b))) return m.reply('*الشخص ده مش من أعضاء الجروب 🙂*');
  } else {
    const two = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
    a = two[0].jid;
    b = two[1].jid;
  }

  /* قفل أمان: مفيش إرسال بأي ID خام */
  if (!isMentionJid(a) || !isMentionJid(b)) {
    console.log('[ERIN-TWF] bad-mention', JSON.stringify({ a: isMentionJid(a) ? 'jid' : 'raw', b: isMentionJid(b) ? 'jid' : 'raw' }));
    return m.reply('*مش قادر أعمل منشن صح دلوقتي. جرّب تاني*');
  }

  const key = [numOf(a), numOf(b)].sort().join('|');
  const pct = 5 + hashN('twf|' + key, 96);
  const text = `💞 *نسبة التوافق*\n\n@${numOf(a)} 💚 @${numOf(b)}\n\`${bar(pct)}\` *${pct}%*\n\n${verdict(pct)}\n\n> نسبة هزار، ملهاش أي حساب حقيقي 🙂`;
  /* لوج من غير أي معرّفات: عدد المنشنز وعدد الـjids الصالحة بس */
  console.log('[ERIN-TWF] ok', JSON.stringify({ mentions: [a, b].length, valid: [a, b].filter(isMentionJid).length }));
  await say(conn, m, text, [a, b]);
}, ['توافق']);
