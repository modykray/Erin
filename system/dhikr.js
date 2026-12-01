/* ذكر دوري: "صلي على النبي" كل 30 دقيقة لكل الجروبات (مظبوط على :00 و :30)، بمسافة 10 ثواني بين كل جروب.
   فيه مفتاح تشغيل/إيقاف محفوظ في /data، وبيتخطى الدقايق اللي حوالين الأذان والقفل. */
import fs from 'fs';
import { nextPrayer, ADHAN_CHAT } from './adhan.js';

const DATA_DIR = process.env.DATA_DIR || '/data';
const FILE = DATA_DIR + '/erin_dhikr.json';
const LOCK_FILE = DATA_DIR + '/erin_adhan_lock.json';
const INTERVAL_MS = Number(process.env.DHIKR_INTERVAL_MS) || 30 * 60 * 1000;
const SPACING_MS = Number(process.env.DHIKR_SPACING_MS) || 10000;
const PRAYER_GUARD_MS = Number(process.env.DHIKR_PRAYER_GUARD_MS) || 10 * 60 * 1000;

/* الذكر الدوري اتلغى بطلب المستخدم. الكود موجود، بس مفيش إرسال إلا لو DHIKR_ENABLED=1 */
const ENABLED = process.env.DHIKR_ENABLED === '1';
const state = { on: false, lastSlot: null };
const load = () => {
  try {
    const r = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
    if (typeof r.on === 'boolean') state.on = r.on;
    if (r.lastSlot) state.lastSlot = r.lastSlot;
  } catch {}
};
const save = () => {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify({ on: state.on, lastSlot: state.lastSlot })); }
  catch (e) { console.error('[ERIN-ERR] dhikr save', e?.message); }
};

/* صيغ قصيرة متبدلة عشان الرسالة ماتبقاش نسخة متطابقة كل مرة */
const VARIANTS = [
  'اللهم صل وسلم على نبينا محمد ﷺ',
  'صلي على النبي ﷺ',
  'صلوا على النبي ﷺ',
  'اللهم صل على محمد وعلى آل محمد ﷺ',
  'اللهم صل وسلم وبارك على نبينا محمد ﷺ',
];
export const pickText = () => VARIANTS[Math.floor(Math.random() * VARIANTS.length)];
export const VARIANTS_LIST = VARIANTS;

export const isOn = () => state.on;
export const setOn = (v) => { state.on = ENABLED && !!v; save(); console.log('[ERIN-DHIKR] switch ->', state.on); return state.on; };

/* نتخطى لو إحنا في نافذة أذان أو قفل جروب */
export const adhanBusy = () => {
  try {
    const n = nextPrayer();
    const at = n?.at ? new Date(n.at).getTime() : NaN;
    if (Number.isFinite(at) && Math.abs(at - Date.now()) <= PRAYER_GUARD_MS) return true;
  } catch {}
  try {
    const raw = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')) || {};
    const pend = raw.pending || {};
    const now = Date.now();
    for (const k of Object.keys(pend)) if ((pend[k]?.reopenAt || 0) > now - 5 * 60 * 1000) return true;
  } catch {}
  return false;
};

const groupsOf = async (conn) => {
  const set = new Set([ADHAN_CHAT]);
  try {
    const all = await conn.groupFetchAllParticipating();
    for (const id of Object.keys(all || {})) if (id.endsWith('@g.us')) set.add(id);
  } catch (e) { console.error('[ERIN-ERR] dhikr group list', e?.message); }
  return [...set];
};

export const round = async (conn) => {
  if (!ENABLED || !state.on) return { skipped: 'off' };
  if (globalThis.erinOff) return { skipped: 'bot-off' };
  if (adhanBusy()) { console.log('[ERIN-DHIKR] skipped (adhan window)'); return { skipped: 'adhan' }; }
  const chats = await groupsOf(conn);
  let ok = 0;
  for (let i = 0; i < chats.length; i++) {
    try { await conn.sendMessage(chats[i], { text: pickText() }); ok++; }
    catch (e) { console.error('[ERIN-ERR] dhikr send', chats[i], e?.message); }
    if (i < chats.length - 1) await new Promise((r) => setTimeout(r, SPACING_MS));
  }
  console.log('[ERIN-DHIKR] round', JSON.stringify({ groups: chats.length, ok }));
  return { groups: chats.length, ok };
};

export const startDhikr = async (conn) => {
  load();
  if (!ENABLED) { state.on = false; save(); console.log('[ERIN-DHIKR] disabled (cancelled by user), nothing will be sent'); return; }
  /* أول شريحة بعد الريستارت تتسجّل كأنها اتبعتت، عشان الريستارت ما يبعتش ذكر على طول
     والذكر يفضل على ميعاد :00/:30 */
  state.lastSlot = Math.floor(Date.now() / INTERVAL_MS);
  save();
  console.log('[ERIN-DHIKR] start', JSON.stringify({ on: state.on, intervalMin: Math.round(INTERVAL_MS / 60000), spacingSec: Math.round(SPACING_MS / 1000) }));
  const tick = async () => {
    try {
      const slot = Math.floor(Date.now() / INTERVAL_MS);
      if (state.lastSlot === slot) return;          // نفس الشريحة = اتبعت خلاص (حتى بعد ريستارت)
      state.lastSlot = slot; save();
      await round(conn);
    } catch (e) { console.error('[ERIN-ERR] dhikr tick', e?.message); }
  };
  const msToBoundary = INTERVAL_MS - (Date.now() % INTERVAL_MS);
  setTimeout(() => tick().catch(() => {}), msToBoundary + 5000).unref?.();
  setInterval(() => tick().catch(() => {}), 30 * 1000).unref?.();
};
