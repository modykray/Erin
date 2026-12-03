/* وضع لوست: البوت يسكت عن الكل ما عدا صاحب البوت (بيتحفظ على الفوليوم) */
import fs from 'fs';
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const FILE = DATA_DIR + '/erin_lost.json';
let on = false;
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); on = !!(j && j.on); } catch {}
export const isLost = () => on;
export const setLost = (v) => {
  on = !!v;
  try { fs.writeFileSync(FILE, JSON.stringify({ on, at: Date.now() })); } catch (e) { console.error('[ERIN-ERR] lost save', e?.message); }
  console.log('[ERIN-LOST]', on ? 'ON' : 'OFF');
  return on;
};
export const toggleLost = () => setLost(!on);
