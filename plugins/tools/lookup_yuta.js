/* أوامر استعلام عامة — بيانات عامة بس من واجهات مجانية بدون مفتاح وبدون تسجيل دخول:
   روبلوكس (بحث + بروفايل)، جيثب، NPM، جينشين (Enka)، ويوتيوب (بحث قنوات).
   مفيش أي رقم تليفون ولا إيميل ولا بيانات خاصة في الرد.

   مش موجود هنا (بقرار): واتساب/إنستغرام/فيسبوك/تويتر/تيك توك (كشط خلف تسجيل دخول أو API مدفوع)،
   وديسكورد (محتاج توكن بوت)، وفري فاير (مفيش واجهة عامة). */
const UA = 'ErinBot/1.0';
const T = 15000;
const COOLDOWN_MS = 5000;
const last = new Map();

const get = async (url, opts = {}) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), opts.timeout || T);
  try {
    const r = await fetch(url, { ...opts, headers: { 'user-agent': UA, accept: 'application/json', ...(opts.headers || {}) }, signal: ac.signal });
    const type = String(r.headers.get('content-type') || '');
    const body = type.includes('json') ? await r.json() : await r.text();
    return { ok: r.ok, status: r.status, body };
  } finally { clearTimeout(t); }
};

const post = async (url, data) => get(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

const cool = (chat) => {
  const now = Date.now();
  if (now - (last.get(chat) || 0) < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (now - (last.get(chat) || 0))) / 1000);
  last.set(chat, now);
  return 0;
};

const fmt = (ts) => { try { return new Date(ts).toLocaleDateString('ar-EG'); } catch { return '—'; } };

/* ===== روبلوكس ===== */
const robloxSearch = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.بحث_روبلوكس* اكتب اسم المستخدم');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  const r = await post('https://users.roblox.com/v1/usernames/users', { usernames: [q], excludeBannedUsers: false });
  const hit = r.body?.data?.[0];
  if (!r.ok || !hit) return m.reply('🔎 مفيش لاعب بالاسم ده في روبلوكس.');
  await conn.sendMessage(m.chat, {
    text: `🎮 *${hit.displayName}* (@${hit.name})\n🆔 ${hit.id}${hit.hasVerifiedBadge ? '\n✅ موثّق' : ''}\n> roblox.com/users/${hit.id}`,
  }, { quoted: m });
  console.log('[ERIN-LOOK] roblox-search', JSON.stringify({ ok: true }));
};
robloxSearch.usage = ['بحث_روبلوكس']; robloxSearch.category = 'tools'; robloxSearch.command = ['بحث_روبلوكس'];

const robloxProfile = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.تجسس_روبلوكس* اكتب اسم المستخدم');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  const s = await post('https://users.roblox.com/v1/usernames/users', { usernames: [q], excludeBannedUsers: false });
  const hit = s.body?.data?.[0];
  if (!s.ok || !hit) return m.reply('🔎 مفيش لاعب بالاسم ده.');
  const [info, followers] = await Promise.all([
    get(`https://users.roblox.com/v1/users/${hit.id}`),
    get(`https://friends.roblox.com/v1/users/${hit.id}/followers/count`).catch(() => ({ body: {} })),
  ]);
  const u = info.body || {};
  const lines = [
    `🎮 *${u.displayName || hit.displayName}* (@${u.name || hit.name})`,
    `🆔 ${u.id || hit.id}${u.hasVerifiedBadge ? ' ✅ موثّق' : ''}`,
    `📅 انضم: ${u.created ? fmt(u.created) : '—'}`,
    followers.body?.count != null ? `👥 متابعين: ${followers.body.count}` : '',
    u.description ? `\n📝 ${String(u.description).slice(0, 300)}` : '',
  ].filter(Boolean);
  await conn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-LOOK] roblox-profile', JSON.stringify({ ok: true }));
};
robloxProfile.usage = ['تجسس_روبلوكس']; robloxProfile.category = 'tools'; robloxProfile.command = ['تجسس_روبلوكس'];

/* ===== جيثب ===== */
const github = async (m, { conn, text }) => {
  const q = String(text || '').trim().replace(/^@/, '');
  if (!q) return m.reply('*.تجسس_جيثب* اكتب اسم المستخدم');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  const r = await get(`https://api.github.com/users/${encodeURIComponent(q)}`);
  if (!r.ok || !r.body?.login) return m.reply('🔎 مفيش حساب جيثب بالاسم ده.');
  const u = r.body;
  const lines = [
    `🐙 *${u.name || u.login}* (@${u.login})`,
    u.bio ? `📝 ${String(u.bio).slice(0, 250)}` : '',
    `📦 مستودعات: ${u.public_repos} · 👥 متابعين: ${u.followers} · متابع: ${u.following}`,
    `📅 انضم: ${fmt(u.created_at)}`,
    `🔗 ${u.html_url}`,
  ].filter(Boolean);
  await conn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-LOOK] github', JSON.stringify({ ok: true }));
};
github.usage = ['تجسس_جيثب']; github.category = 'tools'; github.command = ['تجسس_جيثب'];

/* ===== NPM ===== */
const npm = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.تجسس_نبيإم* اكتب اسم الحزمة');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  const r = await get(`https://registry.npmjs.org/${encodeURIComponent(q)}`);
  if (!r.ok || !r.body?.name) return m.reply('🔎 مفيش حزمة بالاسم ده على npm.');
  const p = r.body;
  const latest = p['dist-tags']?.latest || '—';
  const lines = [
    `📦 *${p.name}*`,
    `🏷️ آخر إصدار: ${latest}`,
    p.description ? `📝 ${String(p.description).slice(0, 250)}` : '',
    p.license ? `⚖️ الترخيص: ${p.license}` : '',
    p.time?.[latest] ? `📅 آخر نشر: ${fmt(p.time[latest])}` : '',
    `🔗 npmjs.com/package/${p.name}`,
  ].filter(Boolean);
  await conn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-LOOK] npm', JSON.stringify({ ok: true }));
};
npm.usage = ['تجسس_نبيإم']; npm.category = 'tools'; npm.command = ['تجسس_نبيإم'];

/* ===== جينشين (Enka.Network) ===== */
const genshin = async (m, { conn, text }) => {
  const uid = String(text || '').trim().replace(/\D/g, '');
  if (!uid) return m.reply('*.تجسس_جينشين* اكتب الـUID (أرقام)');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  const r = await get(`https://enka.network/api/uid/${uid}`, { timeout: 20000 });
  const p = r.body?.playerInfo;
  if (!r.ok || !p) return m.reply('🔎 مفيش بيانات للـUID ده (لازم يكون البروفايل عام في اللعبة).');
  const lines = [
    `⚔️ *${p.nickname}*`,
    `🆔 ${uid} · المستوى ${p.level} · عالم ${p.worldLevel ?? '—'}`,
    `🏆 إنجازات: ${p.finishAchievementNum ?? '—'}`,
    p.signature ? `\n📝 ${String(p.signature).slice(0, 200)}` : '',
  ].filter(Boolean);
  await conn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-LOOK] genshin', JSON.stringify({ ok: true }));
};
genshin.usage = ['تجسس_جينشين']; genshin.category = 'tools'; genshin.command = ['تجسس_جينشين'];

/* ===== يوتيوب: بحث قنوات ===== */
const youtube = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.تجسس_يوتيوب* اكتب اسم القناة');
  const w = cool(String(m.chat || '')); if (w) return m.reply(`⏳ استنى ${w} ثانية`);
  let res = null;
  try {
    const mod = await import('yt-search');
    const yt = mod.default || mod;
    res = await yt(q);
  } catch (e) {
    console.log('[ERIN-LOOK] yt fail', String(e?.message || e).slice(0, 60));
    return m.reply('⚠️ مش قادر أوصل يوتيوب دلوقتي.');
  }
  const ch = (res?.channels || [])[0];
  if (!ch) return m.reply('🔎 مفيش قناة بالاسم ده.');
  const lines = [
    `📺 *${ch.name}*`,
    ch.subCount ? `👥 مشتركين: ${ch.subCount.toLocaleString('en-US')}` : '',
    ch.videoCount ? `🎬 فيديوهات: ${ch.videoCount}` : '',
    ch.description ? `\n📝 ${String(ch.description).slice(0, 200)}` : '',
    ch.url ? `🔗 ${ch.url}` : '',
  ].filter(Boolean);
  await conn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-LOOK] youtube', JSON.stringify({ ok: true }));
};
youtube.usage = ['تجسس_يوتيوب']; youtube.category = 'tools'; youtube.command = ['تجسس_يوتيوب'];

export default [robloxSearch, robloxProfile, github, npm, genshin, youtube];
