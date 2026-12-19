/* أوامر المغامرة — المرحلة الأولى: النواة + أوامر الكسب البسيطة.
   كل حاجة بعملات لعبة جوه البوت (مش فلوس حقيقية، ومفيش أي دفع)، والحالة على القرص لكل مستخدم.

   الأوامر: .مستوى_آر_بي_جي .حالة_الطاقة .مغامرة .عمل .تسول .جمع_نفايات .استشفاء .مخزون .أسبوعي
   (.بنك و.يومي و.تحدي و.سرقة موجودين قبل كده ومش بنعملهم تاني.) */
import * as R from '../../lib/rpg.js';
import { awardXp } from '../../lib/xp.js';

const LOG = (t, o) => console.log('[ERIN-RPG] ' + t, JSON.stringify(o || {}));
const uid = (m) => String(m.sender || m.key?.participant || m.chat || '');
const GAME_NOTE = '> العملات دي عملات لعبة جوه البوت — مش فلوس حقيقية ومفيش أي دفع.';

const bar = (v, max) => {
  const n = Math.round((v / max) * 10);
  return '█'.repeat(Math.max(0, n)) + '░'.repeat(Math.max(0, 10 - n)) + ` ${v}/${max}`;
};

const award = async (m, xp, coins) => {
  const r = R.addXp(uid(m), xp);
  R.addCoins(uid(m), coins);
  try { await awardXp(null, m, m.sender, xp, { label: 'rpg' }); } catch {}
  return r;
};

/* .مستوى_آر_بي_جي — البطاقة */
const profile = async (m, { conn }) => {
  const u = R.regen(uid(m));
  const body = [
    '🧙 *بطاقتك في المغامرة*',
    '',
    `❤️ الصحة: ${bar(u.hp, R.MAX.hp)}`,
    `⚡ الطاقة: ${bar(u.energy, R.MAX.energy)}`,
    `🔮 المانا: ${bar(u.mana, R.MAX.mana)}`,
    `⭐ المستوى: ${u.level} (${u.xp}/${u.level * R.XP_PER_LEVEL})`,
    `🪙 عملات اللعبة: ${u.coins}`,
    '',
    GAME_NOTE,
  ].join('\n');
  await conn.sendMessage(m.chat, { text: body }, { quoted: m });
  LOG('profile', { lvl: u.level });
};
profile.usage = ['مستوى_آر_بي_جي']; profile.category = 'rpg'; profile.command = ['مستوى_آر_بي_جي'];

/* .حالة_الطاقة */
const energy = async (m, { conn }) => {
  const u = R.regen(uid(m));
  await conn.sendMessage(m.chat, { text: `⚡ طاقتك: ${bar(u.energy, R.MAX.energy)}\n❤️ صحتك: ${bar(u.hp, R.MAX.hp)}\n> الطاقة بترجع ١ كل ٣ دقايق.` }, { quoted: m });
};
energy.usage = ['حالة_الطاقة']; energy.category = 'rpg'; energy.command = ['حالة_الطاقة'];

/* .مغامرة — صرف طاقة مقابل خبرة وعملات (بخسارة صحة أحيانًا) */
const ADVENTURES = [
  'لقيت صندوق قديم في الخرابة', 'طلعت جبل ورجعت بتعب', 'ساعدت تاجر في الطريق',
  'دخلت كهف وطلعت بسرعة', 'قابلت كلب ضال ورافقتك لحد البيت', 'شربت شاي عند عم صابر',
];
const adventure = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'adv', 10 * 60 * 1000);
  if (wait) return m.reply(`⏳ استنى ${R.fmtWait(wait)} قبل مغامرة تانية`);
  R.regen(id);
  if (!R.spendEnergy(id, 15)) return m.reply('⚡ طاقتك مش كفاية (محتاج ١٥). استنى شوية أو اكتب .استشفاء');
  R.touch(id, 'adv');
  const xp = 15 + Math.floor(Math.random() * 20);
  const coins = 20 + Math.floor(Math.random() * 40);
  const hurt = Math.random() < 0.3 ? 5 + Math.floor(Math.random() * 10) : 0;
  if (hurt) R.damage(id, hurt);
  const r = await award(m, xp, coins);
  const line = ADVENTURES[Math.floor(Math.random() * ADVENTURES.length)];
  await conn.sendMessage(m.chat, {
    text: `🗺️ ${line}\n\n+${xp} خبرة · +${coins} عملة${hurt ? `\n-${hurt} صحة` : ''}${r.ups ? `\n🎉 طلعت للمستوى ${r.level}!` : ''}\n\n${GAME_NOTE}`,
  }, { quoted: m });
  LOG('adv', { xp, coins, hurt });
};
adventure.usage = ['مغامرة']; adventure.category = 'rpg'; adventure.command = ['مغامرة'];

/* .عمل */
const JOBS = ['وصّل طلبات 🛵', 'اشتغلت في مقهى ☕', 'ساعدت في محل 📦', 'غسلت عربيات 🚿', 'كتبت كود لعميل 🧑‍💻'];
const work = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'work', 30 * 60 * 1000);
  if (wait) return m.reply(`⏳ استنى ${R.fmtWait(wait)} قبل شغل تاني`);
  R.regen(id);
  if (!R.spendEnergy(id, 20)) return m.reply('⚡ محتاج ٢٠ طاقة للشغل. استنى أو اكتب .استشفاء');
  R.touch(id, 'work');
  const coins = 40 + Math.floor(Math.random() * 60);
  const r = await award(m, 10, coins);
  await conn.sendMessage(m.chat, {
    text: `💼 ${JOBS[Math.floor(Math.random() * JOBS.length)]}\n+${coins} عملة · +10 خبرة${r.ups ? `\n🎉 مستوى ${r.level}!` : ''}\n\n${GAME_NOTE}`,
  }, { quoted: m });
  LOG('work', { coins });
};
work.usage = ['عمل']; work.category = 'rpg'; work.command = ['عمل'];

/* .تسول */
const beg = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'beg', 5 * 60 * 1000);
  if (wait) return m.reply(`⏳ استنى ${R.fmtWait(wait)}`);
  R.touch(id, 'beg');
  const luck = Math.random();
  const coins = luck < 0.2 ? 0 : 5 + Math.floor(Math.random() * 25);
  if (coins) R.addCoins(id, coins);
  await conn.sendMessage(m.chat, {
    text: coins ? `🥺 حد رحمك واداك ${coins} عملة.\n\n${GAME_NOTE}` : '🥺 محدش عبرك المرة دي. جرّب بعد شوية.',
  }, { quoted: m });
  LOG('beg', { coins });
};
beg.usage = ['تسول']; beg.category = 'rpg'; beg.command = ['تسول'];

/* .جمع_نفايات */
const collect = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'junk', 8 * 60 * 1000);
  if (wait) return m.reply(`⏳ استنى ${R.fmtWait(wait)}`);
  R.touch(id, 'junk');
  const coins = 10 + Math.floor(Math.random() * 20);
  R.addCoins(id, coins);
  if (Math.random() < 0.35) R.addItem(id, 'خردة', 1);
  await conn.sendMessage(m.chat, { text: `♻️ جمعت نفايات وبعتها.\n+${coins} عملة${''}\n\n${GAME_NOTE}` }, { quoted: m });
  LOG('junk', { coins });
};
collect.usage = ['جمع_نفايات']; collect.category = 'rpg'; collect.command = ['جمع_نفايات'];

/* .استشفاء — مجاني بس بطيء */
const rest = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'rest', 3 * 60 * 1000);
  if (wait) return m.reply(`⏳ استنى ${R.fmtWait(wait)} قبل ما ترتاح تاني`);
  R.touch(id, 'rest');
  const u = R.heal(id, 15, 20, 5);
  await conn.sendMessage(m.chat, { text: `😴 ارتحت شوية.\n❤️ ${u.hp}/${R.MAX.hp} · ⚡ ${u.energy}/${R.MAX.energy}\n\n${GAME_NOTE}` }, { quoted: m });
  LOG('rest', { hp: u.hp, en: u.energy });
};
rest.usage = ['استشفاء']; rest.category = 'rpg'; rest.command = ['استشفاء'];

/* .مخزون */
const inv = async (m, { conn }) => {
  const u = R.user(uid(m));
  const items = Object.entries(u.inv || {});
  if (!items.length) return m.reply('🎒 المخزون فاضي. جرّب .مغامرة أو .جمع_نفايات');
  const body = ['🎒 *مخزونك*', '', ...items.map(([k, v], i) => `${i + 1}) ${k} ×${v}`), '', GAME_NOTE].join('\n');
  await conn.sendMessage(m.chat, { text: body }, { quoted: m });
};
inv.usage = ['مخزون']; inv.category = 'rpg'; inv.command = ['مخزون'];

/* .أسبوعي */
const weekly = async (m, { conn }) => {
  const id = uid(m);
  const wait = R.cdLeft(id, 'weekly', 7 * 24 * 60 * 60 * 1000);
  if (wait) return m.reply(`⏳ المكافأة الأسبوعية بقت جاهزة بعد ${R.fmtWait(wait)}`);
  R.touch(id, 'weekly');
  const coins = 500;
  R.addCoins(id, coins);
  const r = R.addXp(id, 100);
  await conn.sendMessage(m.chat, { text: `📅 مكافأتك الأسبوعية: +${coins} عملة · +100 خبرة${r.ups ? `\n🎉 مستوى ${r.level}!` : ''}\n\n${GAME_NOTE}` }, { quoted: m });
  LOG('weekly', { coins });
};
weekly.usage = ['أسبوعي']; weekly.category = 'rpg'; weekly.command = ['أسبوعي'];

export default [profile, energy, adventure, work, beg, collect, rest, inv, weekly];
