/* وضع لوست: البوت يسكت عن الكل ما عدا صاحب البوت (بيتحفظ على الفوليوم) */
import fs from 'fs';
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const FILE = DATA_DIR + '/erin_lost.json';
let on = false;
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); on = !!(j && j.on); } catch {}
/* وضع لوست بقى لكل بوت: البوت الأساسي هو اللي بيتحفظ في الملف، وأي بوت فرعي
   ليه علم في الذاكرة لوحده — صاحب بوت فرعي مايقدرش يسكّت البوت على الكل. */
const MAIN = String(process.env.ERIN_MAIN_NUMBER || '201554302724').replace(/\D/g, '');
const bots = new Map();   /* botNum -> true */
const keyOf = (sock) => String(sock?.user?.id || sock?.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
const isMain = (sock) => { const k = keyOf(sock); return !k || k === MAIN; };
export const isLost = (sock) => (isMain(sock) ? on : bots.has(keyOf(sock)));
export const lostAny = () => on || bots.size > 0;
export const setLost = (v, sock) => {
  const k = keyOf(sock);
  if (isMain(sock)) {
    on = !!v;
    try { fs.writeFileSync(FILE, JSON.stringify({ on, at: Date.now() })); } catch (e) { console.error('[ERIN-ERR] lost save', e?.message); }
    console.log('[ERIN-LOST]', on ? 'ON' : 'OFF');
    return on;
  }
  if (v) bots.set(k, true); else bots.delete(k);
  console.log('[ERIN-LOST] bot', JSON.stringify({ bot: k, on: !!v }));
  return !!v;
};
export const toggleLost = (sock) => setLost(!isLost(sock), sock);
