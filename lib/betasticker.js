/* بيتا: كشف سرقة الاستيكرات.
   كل استيكر بيتسجل صاحبه الأول بهاش الملف (fileSha256)، وأي حد تاني يبعت
   نفس الهاش بيتقال عليه إنه سرقه. نفس الشخص يبعته تاني = عادي. */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_beta_stickers.json';
const MAX_PER_GROUP = 800;

let data = { groups: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object' && j.groups) data = j; } catch {}
if (!data.groups) data.groups = {};

let saveTimer = null;
const save = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] beta save', e?.message); }
  }, 1500);
};

const group = (chat, create) => {
  let g = data.groups[chat];
  if (!g && create) g = data.groups[chat] = { on: false, stickers: {} };
  if (g && !g.stickers) g.stickers = {};
  return g || null;
};

export const isOn = (chat) => !!(group(chat) || {}).on;
export const count = (chat) => Object.keys((group(chat) || {}).stickers || {}).length;

export const setOn = (chat, on) => {
  const g = group(chat, true);
  g.on = !!on;
  save();
  console.log('[ERIN-BETA]', on ? 'on' : 'off', chat, 'known', Object.keys(g.stickers).length);
  return g.on;
};

export const ownerOf = (chat, hash) => ((group(chat) || {}).stickers || {})[hash] || null;

export const record = (chat, hash, jid, name) => {
  const g = group(chat, true);
  if (!g.stickers[hash]) {
    const keys = Object.keys(g.stickers);
    if (keys.length >= MAX_PER_GROUP) for (const k of keys.slice(0, keys.length - MAX_PER_GROUP + 1)) delete g.stickers[k];
    g.stickers[hash] = { jid, name: String(name || '').slice(0, 40), at: Date.now() };
    save();
  }
  return g.stickers[hash];
};

/* كل استيكر مسروق بيتقال عليه مرة كل ١٥ دقيقة لكل واحد، عشان ما يبقاش سبام */
const cooldowns = new Map();
export const cool = (key, ms = 15 * 60 * 1000) => {
  const now = Date.now();
  const last = cooldowns.get(key) || 0;
  if (now - last < ms) return true;
  cooldowns.set(key, now);
  if (cooldowns.size > 2000) {
    for (const [k, t] of cooldowns) if (now - t > ms) cooldowns.delete(k);
  }
  return false;
};
