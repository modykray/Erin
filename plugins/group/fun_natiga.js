/* نتيجة: نتايج ماتشات كورة النهاردة من ESPN (مجاني وبدون مفتاح)
   + الماتشات الجاية لفريق معين من TheSportsDB (مجاني، مفتاح تجريبي) */
import { make, say } from '../../lib/funlib.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const CAIRO = 2 * 3600e3;
const cache = new Map();   /* يوم -> { t, events } */

/* أسماء عربية شائعة -> الاسم الإنجليزي اللي ESPN/TheSportsDB بيستخدموه */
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

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const cairoDay = () => new Date(Date.now() + CAIRO).toISOString().slice(0, 10).replace(/-/g, '');
const hhmm = (iso) => {
  const d = new Date(new Date(iso).getTime() + CAIRO);
  return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
};
const arDate = () => {
  const d = new Date(Date.now() + CAIRO);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const arDateOf = (iso) => {
  const d = new Date(new Date(iso).getTime() + CAIRO);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

const mapEvent = (e) => {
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
    slug: e.season?.slug || '',
    state: st?.type?.state || 'pre',
    done: !!st?.type?.completed,
    desc: st?.type?.description || '',
    clock: st?.displayClock || '',
    comps
  };
};

const espnGet = async (path) => {
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${path}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000)
  });
  if (!r.ok) throw new Error('espn ' + r.status);
  return await r.json();
};

const fetchDay = async (day) => {
  const c = cache.get(day);
  if (c && Date.now() - c.t < 60e3) return c.events;
  const d = await espnGet(`all/scoreboard?dates=${day}`);
  const events = (d?.events || []).map(mapEvent).filter((e) => e.comps.length === 2);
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

/* ===== الماتشات الجاية: ESPN (نفس المصدر، بدون مفتاح) ===== */
const teamCache = new Map();   /* كويري -> { t, team } */
const monthCache = new Map();  /* دوري|شهر -> { t, events } */

/* اسم الدوري عند TheSportsDB -> كود الدوري عند ESPN */
const LEAGUES = {
  'spanish la liga': 'esp.1', 'copa del rey': 'esp.copa_del_rey', 'supercopa de espana': 'esp.super_copa',
  'english premier league': 'eng.1', 'english fa cup': 'eng.fa', 'efl cup': 'eng.league_cup', 'english league cup': 'eng.league_cup',
  'italian serie a': 'ita.1', 'coppa italia': 'ita.coppa_italia',
  'german bundesliga': 'ger.1', 'dfb pokal': 'ger.dfb_pokal',
  'french ligue 1': 'fra.1', 'coupe de france': 'fra.coupe_de_france',
  'uefa champions league': 'uefa.champions', 'uefa europa league': 'uefa.europa',
  'uefa europa conference league': 'uefa.europa.conf', 'fifa club world cup': 'fifa.cwc',
  'dutch eredivisie': 'ned.1', 'portuguese primeira liga': 'por.1', 'turkish super lig': 'tur.1',
  'saudi pro league': 'ksa.1', 'egyptian premier league': 'egy.1', 'american major league soccer': 'usa.1',
  'brazilian serie a': 'bra.1', 'argentinian liga profesional': 'arg.1'
};

const TSDB = 'https://www.thesportsdb.com/api/v1/json/123';
const tsGet = async (path) => {
  const r = await fetch(TSDB + path, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('tsdb ' + r.status);
  return await r.json();
};

const findTeam = async (name) => {
  const key = norm(name);
  const c = teamCache.get(key);
  if (c && Date.now() - c.t < 24 * 3600e3) return c.team;
  const d = await tsGet(`/searchteams.php?t=${encodeURIComponent(name)}`);
  const teams = (d?.teams || []).filter((t) => t && String(t.strSport || '').toLowerCase() === 'soccer');
  let team = null;
  if (teams.length) {
    team = teams.find((t) => norm(t.strTeam) === key)
      || teams.find((t) => norm(t.strTeamShort) === key)
      || teams.find((t) => norm(t.strTeamAlternate || '').split(' ').includes(key))
      || teams[0];
  }
  teamCache.set(key, { t: Date.now(), team });
  return team;
};

const monthOf = (offset = 0) => {
  const d = new Date(Date.now() + CAIRO);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7).replace('-', '');
};

const fetchMonth = async (slug, month) => {
  const k = slug + '|' + month;
  const c = monthCache.get(k);
  if (c && Date.now() - c.t < 10 * 60e3) return c.events;
  const d = await espnGet(`${slug}/scoreboard?dates=${month}&limit=1000`);
  const events = (d?.events || []).map(mapEvent).filter((e) => e.comps.length === 2);
  monthCache.set(k, { t: Date.now(), events });
  return events;
};

const teamLeagues = (team) => {
  const slugs = [];
  for (const n of [team?.strLeague, team?.strLeague2, team?.strLeague3].filter(Boolean)) {
    const s = LEAGUES[norm(n)];
    if (s && !slugs.includes(s)) slugs.push(s);
  }
  return slugs;
};

const nextFixtures = async (team, q) => {
  const slugs = teamLeagues(team);
  const months = [monthOf(0)];
  const grab = async (month) => {
    const lists = slugs.length
      ? await Promise.all(slugs.slice(0, 3).map((s) => fetchMonth(s, month).catch(() => [])))
      : [await fetchMonth('all', month).catch(() => [])];
    return lists.flat();
  };
  const now = Date.now();
  const isWomen = (e) => /-f$/.test(String(e.slug || '')) || /women/i.test(String(e.slug || ''));
  const pick = (events) => {
    const fut = events.filter((e) => new Date(e.date).getTime() > now - 3600e3 && !isWomen(e));
    /* الاسم المطابق بالظبط أولاً، عشان فرق بنفس الاسم (فريق تاني/فريق نساء) ما تتلخبطش */
    const exact = fut.filter((e) => e.comps.some((x) => norm(x.long) === q));
    const src = exact.length ? exact : fut;
    return src.filter((e) => e.comps.some((x) => norm(x.long + ' ' + x.name).includes(q)));
  };
  let out = pick(await grab(months[0]));
  if (out.length < 3) out = out.concat(pick(await grab(monthOf(1))));
  out.sort((a, b) => new Date(a.date) - new Date(b.date));
  const seen = new Set();
  return out.filter((e) => {
    const k = e.date + '|' + e.comps.map((c) => c.long).sort().join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

const fixLine = (e, q) => {
  const mine = e.comps.find((x) => norm(x.long + ' ' + x.name).includes(q));
  const other = e.comps.find((x) => x !== mine) || e.comps[1];
  const home = mine ? mine.home : false;
  return `• ${arDateOf(e.date)} — ${hhmm(e.date)} ضد *${other?.name || '؟'}*${home ? ' (على أرضك)' : ' (بره)'}`;
};

export default make('natiga', 20000, async (m, { conn, text }) => {
  const raw = String(text || '').trim();
  const q = raw ? (ALIAS[norm(raw)] || norm(raw)) : '';
  let events = [];
  try { events = await fetchDay(cairoDay()); } catch (e) { console.error('[ERIN-ERR] natiga', e?.message); }

  const all = q ? events.filter((e) => e.comps.some((x) => norm(x.long + ' ' + x.name).includes(q))) : events;

  const now = Date.now();
  const done = all.filter((e) => e.done).sort((x, y) => new Date(x.date) - new Date(y.date));
  const live = all.filter((e) => !e.done && e.state === 'in');
  const pre = all.filter((e) => e.state === 'pre' && new Date(e.date).getTime() > now - 10 * 60e3)
    .sort((x, y) => new Date(x.date) - new Date(y.date));

  const parts = [];
  const today = [`⚽ *نتايج كورة النهاردة* — ${arDate()}`];
  if (done.length) today.push(`✅ *خلصوا*\n${done.slice(0, 12).map(line).join('\n')}${done.length > 12 ? `\n_وفيه ${done.length - 12} ماتش تاني خلص_` : ''}`);
  if (live.length) today.push(`🔴 *شغالين دلوقتي*\n${live.slice(0, 8).map(line).join('\n')}`);
  if (pre.length) today.push(`⏰ *جاي بعدين*\n${pre.slice(0, 6).map(line).join('\n')}${pre.length > 6 ? `\n_وفيه ${pre.length - 6} ماتش تاني النهاردة_` : ''}`);
  if (done.length || live.length || pre.length) parts.push(today.join('\n\n'));

  /* الماتشات الجاية — بس لما يكون فيه فريق مطلوب */
  let team = null, fixtures = [];
  if (raw) {
    /* لو مصدر أسماء الفرق وقع أو حدّد طلباته، بنجيب الماتشات من ESPN على طول */
    try { team = await findTeam(q); } catch (e) { console.error('[ERIN-ERR] natiga team', e?.message); }
    try { fixtures = await nextFixtures(team, q); } catch (e) { console.error('[ERIN-ERR] natiga fixtures', e?.message); }
  }

  /* ماتش النهاردة بيتعرض فوق في نتايج النهاردة، فمش بنكرره تحت */
  if (parts.length && fixtures.length) {
    const todayKey = new Date(Date.now() + CAIRO).toISOString().slice(0, 10);
    fixtures = fixtures.filter((e) => new Date(new Date(e.date).getTime() + CAIRO).toISOString().slice(0, 10) !== todayKey);
  }

  if (fixtures.length) {
    const name = raw || team.strTeam;
    const head = `📅 *جاي لـ ${name}*\n${fixtures.slice(0, 5).map((e) => fixLine(e, q)).join('\n')}`;
    parts.push(head + (fixtures.length > 5 ? `\n_وفيه ${fixtures.length - 5} ماتش تاني بعديهم_` : ''));
  }

  if (!parts.length) {
    if (!events.length) return say(conn, m, 'مقدرتش أجيب نتايج النهاردة دلوقتي، جرب تاني بعد شوية 🐦');
    return say(conn, m, `مفيش ماتشات كورة النهاردة فيها *${raw}*، ومعرفتش أجيب ماتشات جاية للفريق ده 🤷\n_جرب تكتب الاسم بالإنجليزي كده: .نتيجة Barcelona_`);
  }

  parts.push('_المصدر: ESPN + TheSportsDB_');
  await say(conn, m, parts.join('\n\n'));
}, ['نتيجة', 'نتيجه']);

export const _test = { findTeam, nextFixtures, fixLine, arDateOf, norm, teamLeagues, monthOf };

