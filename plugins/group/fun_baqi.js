/* باقي: كام يوم فاضل على شهر أو مناسبة (رمضان، رأس السنة، تاريخ معين) */
import { make, say } from '../../lib/funlib.js';

const CAIRO = 2 * 3600e3;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
/* رمضان 1448: 8 فبراير 2027 تقديريًا فلكيًا (حسابات معهد الفلك) — الرسمي بيتأكد برؤية الهلال */
const RAMADAN = { y: 2027, m: 2, d: 8 };

const toLatin = (s) => String(s || '')
  .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
const clean = (s) => toLatin(s)
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim();

const cairoToday = () => {
  const d = new Date(Date.now() + CAIRO);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
const dayNum = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
const fmt = (y, m, d) => `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]} ${y}`;

const resolve = (txt) => {
  const t = clean(txt);
  const now = cairoToday();
  const today = dayNum(now.y, now.m, now.d);

  if (/رمضان/.test(t)) {
    if (dayNum(RAMADAN.y, RAMADAN.m, RAMADAN.d) < today) return { err: 'رمضان اللي جاي موعده لسه بيتأكد، مش معايا تاريخه' };
    return { ...RAMADAN, label: 'رمضان', note: 'تقديري فلكيًا، والرسمي بيتأكد برؤية الهلال' };
  }

  if (/(راس\s*السنه|السنه\s*الجديده|سنه\s*جديده|العام\s*الجديد)/.test(t)) {
    return { y: now.y + 1, m: 1, d: 1, label: 'السنة الجديدة' };
  }

  let m = /(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{2,4}))?/.exec(t);
  if (m) {
    const d = +m[1], mo = +m[2];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      let y = m[3] ? +m[3] : now.y;
      if (y < 100) y += 2000;
      if (!m[3] && dayNum(y, mo, d) < today) y += 1;
      return { y, m: mo, d, label: `${d} ${MONTHS[mo - 1]}` };
    }
  }

  let mon = MONTHS.findIndex((name) => t.includes(clean(name))) + 1;
  if (!mon) {
    const n = /(\d{1,2})/.exec(t);
    if (n && +n[1] >= 1 && +n[1] <= 12) mon = +n[1];
  }
  if (mon) {
    let y = now.y;
    if (mon < now.m || (mon === now.m && now.d > 1)) y += 1;
    return { y, m: mon, d: 1, label: `شهر ${mon}` };
  }

  return null;
};

export default make('baqi', 6000, async (m, { conn, text }) => {
  const r = resolve(text);
  if (!r) return m.reply('*اكتب كده: .باقي رمضان أو .باقي شهر 6 أو .باقي 25/12*');
  if (r.err) return m.reply(`*${r.err}*`);
  const now = cairoToday();
  const days = Math.round(dayNum(r.y, r.m, r.d) - dayNum(now.y, now.m, now.d));
  if (days === 0) return say(conn, m, `🎉 *${r.label}* النهارده!`);
  const line = days === 1 ? 'باقي *يوم واحد*' : `باقي *${days} يوم*`;
  const note = r.note ? ` — ${r.note}` : '';
  await say(conn, m, `🗓️ ${line} على *${r.label}*\n_${fmt(r.y, r.m, r.d)}${note}_`);
}, ['باقي', 'باقى']);
