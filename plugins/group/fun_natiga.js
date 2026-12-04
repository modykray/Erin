/* نتيجة: نتايج ماتشات كورة النهاردة من ESPN (مجاني وبدون مفتاح) */
import { make, say } from '../../lib/funlib.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const CAIRO = 2 * 3600e3;
const cache = new Map();   /* يوم -> { t, events } */

/* أسماء عربية شائعة -> الاسم الإنجليزي اللي ESPN بيستخدمه */
const ALIAS = {
  'ريال': 'real madrid', 'ريال مدريد': 'real madrid', 'برشلونه': 'barcelona', 'برشلونة': 'barcelona',
  'ليفربول': 'liverpool', 'مانشستر': 'manchester', 'مانيو': 'manchester united', 'تشيلسي': 'chelsea',
  'ارسنال': 'arsenal', 'أرسنال': 'arsenal', 'توتنهام': 'tottenham', 'بايرن': 'bayern', 'دورتموند': 'dortmund',
  'يوفنتوس': 'juventus', 'ميلان': 'milan', 'انتر': 'inter', 'باريس': 'paris', 'سان جيرمان': 'paris',
  'الهلال': 'al hilal', 'النصر': 'al nassr', 'الاتحاد': 'al ittihad', 'الاهلي': 'al ahly', 'الزمالك': 'zamalek'
};

const norm = (s) => String(s || '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim().toLowerCase();

const cairoDay = () => new Date(Date.now() + CAIRO).toISOString().slice(0, 10).replace(/-/g, '');
const hhmm = (iso) => {
  const d = new Date(new Date(iso).getTime() + CAIRO);
  return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
};
const arDate = () => {
  const d = new Date(Date.now() + CAIRO);
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
};

const fetchDay = async (day) => {
  const c = cache.get(day);
  if (c && Date.now() - c.t < 60e3) return c.events;
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${day}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000)
  });
  if (!r.ok) throw new Error('espn ' + r.status);
  const d = await r.json();
  const events = (d?.events || []).map((e) => {
    const c0 = (e.competitions || [])[0] || {};
    const st = c0.status || e.status || {};
    const comps = (c0.competitors || []).map((x) => ({
      home: x.homeAway === 'home',
      name: x.team?.shortDisplayName || x.team?.displayName || x.team?.name || '?',
      long: x.team?.displayName || x.team?.name || '',
      score: x.score ?? ''
    }));
    return {
      date: e.date || c0.date,
      state: st?.type?.state || 'pre',
      done: !!st?.type?.completed,
      desc: st?.type?.description || '',
      clock: st?.displayClock || '',
      comps
    };
  }).filter((e) => e.comps.length === 2);
  cache.set(day, { t: Date.now(), events });
  return events;
};

const line = (e) => {
  const h = e.comps.find((x) => x.home) || e.comps[0];
  const a = e.comps.find((x) => !x.home) || e.comps[1];
  if (e.state === 'pre') return `• ${hhmm(e.date)} ${h.name} × ${a.name}`;
  const tail = e.done ? '' : ` (${e.clock || e.desc})`;
  return `• ${h.name} ${h.score} - ${a.score} ${a.name}${tail}`;
};

export default make('natiga', 15000, async (m, { conn, text }) => {
  const raw = String(text || '').trim();
  const q = raw ? (ALIAS[norm(raw)] || norm(raw)) : '';
  let events = [];
  try { events = await fetchDay(cairoDay()); } catch (e) { console.error('[ERIN-ERR] natiga', e?.message); }
  if (!events.length) return say(conn, m, 'مقدرتش أجيب نتايج النهاردة دلوقتي، جرب تاني بعد شوية 🐦');

  const all = q ? events.filter((e) => e.comps.some((x) => norm(x.long + ' ' + x.name).includes(q))) : events;
  if (!all.length) return say(conn, m, `مفيش ماتشات كورة النهاردة فيها *${raw}* 🤷`);

  const now = Date.now();
  const done = all.filter((e) => e.done).sort((x, y) => new Date(x.date) - new Date(y.date));
  const live = all.filter((e) => !e.done && e.state === 'in');
  const pre = all.filter((e) => e.state === 'pre' && new Date(e.date).getTime() > now - 10 * 60e3)
    .sort((x, y) => new Date(x.date) - new Date(y.date));

  const parts = [`⚽ *نتايج كورة النهاردة* — ${arDate()}`];
  if (done.length) parts.push(`✅ *خلصوا*\n${done.slice(0, 12).map(line).join('\n')}${done.length > 12 ? `\n_وفيه ${done.length - 12} ماتش تاني خلص_` : ''}`);
  if (live.length) parts.push(`🔴 *شغالين دلوقتي*\n${live.slice(0, 8).map(line).join('\n')}`);
  if (pre.length) parts.push(`⏰ *جاي بعدين*\n${pre.slice(0, 6).map(line).join('\n')}${pre.length > 6 ? `\n_وفيه ${pre.length - 6} ماتش تاني النهاردة_` : ''}`);
  if (!done.length && !live.length && !pre.length) parts.push('مفيش ماتشات فاضلة النهاردة 🤷');
  parts.push('_المصدر: ESPN_');
  await say(conn, m, parts.join('\n\n'));
}, ['نتيجة', 'نتيجه']);
