/* نواة نظام المغامرة (RPG): ملف لكل مستخدم على القرص.
   الحقول: صحة/طاقة/مانا/خبرة/مستوى/عملات اللعبة/مخزون/معدات + كولداون لكل فعل.
   ملاحظة صريحة: العملات هنا عملات لعبة جوه البوت — مش فلوس حقيقية ومفيش أي دفع.
   الخبرة والمستوى بيتحسبوا هنا كمان، والربط مع نظام النقط الموجود (lib/xp.js) بيتم في الأمر نفسه. */
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = path.join(DIR, 'erin_rpg.json');

let db = {};
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object') db = j; } catch {}
let dirty = false;
let timer = null;
const flush = () => {
  if (!dirty) return;
  dirty = false;
  try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (e) { console.error('[ERIN-ERR] rpg save', e?.message); }
};
const save = () => { dirty = true; if (!timer) timer = setTimeout(() => { timer = null; flush(); }, 1200); };
/* كتابة فورية: للاختبارات وعند إغلاق العملية عشان مفيش بيانات تضيع */
export const flushNow = () => { if (timer) { clearTimeout(timer); timer = null; } flush(); };
try { process.on('SIGTERM', flushNow); process.on('SIGINT', flushNow); } catch {}

export const XP_PER_LEVEL = 100;
export const MAX = { hp: 100, energy: 100, mana: 50 };

const fresh = () => ({
  hp: MAX.hp, energy: MAX.energy, mana: MAX.mana,
  xp: 0, level: 1, coins: 100,
  inv: {}, gear: {},
  cd: {},          /* action → آخر استخدام (ms) */
  created: Date.now(),
});

export const user = (id) => {
  const k = String(id || '');
  if (!db[k]) { db[k] = fresh(); save(); }
  const u = db[k];
  /* ترقية تلقائية للحقول الجديدة */
  for (const [k2, v] of Object.entries(fresh())) if (u[k2] === undefined) u[k2] = v;
  return u;
};

export const addCoins = (id, n) => { const u = user(id); u.coins = Math.max(0, u.coins + Math.round(Number(n) || 0)); save(); return u.coins; };

export const addXp = (id, n) => {
  const u = user(id);
  u.xp += Math.max(0, Math.round(Number(n) || 0));
  let ups = 0;
  while (u.xp >= u.level * XP_PER_LEVEL) { u.xp -= u.level * XP_PER_LEVEL; u.level++; ups++; }
  if (ups) { u.hp = MAX.hp; u.energy = MAX.energy; }
  save();
  return { level: u.level, xp: u.xp, ups };
};

export const cdLeft = (id, action, ms) => {
  const u = user(id);
  const at = Number(u.cd?.[action] || 0);
  return Math.max(0, at + ms - Date.now());
};
export const touch = (id, action) => { const u = user(id); u.cd[action] = Date.now(); save(); };

export const spendEnergy = (id, n) => {
  const u = user(id);
  if (u.energy < n) return false;
  u.energy -= n; save(); return true;
};
export const heal = (id, hp = 0, en = 0, mana = 0) => {
  const u = user(id);
  u.hp = Math.min(MAX.hp, u.hp + hp);
  u.energy = Math.min(MAX.energy, u.energy + en);
  u.mana = Math.min(MAX.mana, u.mana + mana);
  save();
  return u;
};
export const damage = (id, n) => {
  const u = user(id);
  u.hp = Math.max(0, u.hp - Math.abs(Math.round(n)));
  save();
  return u.hp;
};
export const addItem = (id, name, qty = 1) => {
  const u = user(id);
  u.inv[name] = (u.inv[name] || 0) + qty;
  save();
  return u.inv[name];
};
export const takeItem = (id, name, qty = 1) => {
  const u = user(id);
  if ((u.inv[name] || 0) < qty) return false;
  u.inv[name] -= qty;
  if (u.inv[name] <= 0) delete u.inv[name];
  save();
  return true;
};

/* استرجاع الطاقة مع الوقت: ١ كل ٣ دقايق، بيتحسب عند أول قراءة */
export const regen = (id) => {
  const u = user(id);
  const last = Number(u.regenAt || u.created || Date.now());
  const mins = Math.floor((Date.now() - last) / (3 * 60 * 1000));
  if (mins > 0) {
    u.energy = Math.min(MAX.energy, u.energy + mins);
    u.hp = Math.min(MAX.hp, u.hp + mins);
    u.regenAt = Date.now();
    save();
  }
  return u;
};

export const fmtWait = (ms) => {
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s} ثانية`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} دقيقة`;
  return `${Math.ceil(m / 60)} ساعة`;
};
