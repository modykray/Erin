/* مخزن صغير لكل جروب (ملاحظات/قوانين) على ملف JSON */
import fs from 'fs';
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_group_store.json';
let data = { notes: {}, rules: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j) data = j; } catch {}
if (!data.notes) data.notes = {};
if (!data.rules) data.rules = {};
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] gstore save', e?.message); } };
export const addNote = (chat, text) => {
  const list = data.notes[chat] || (data.notes[chat] = []);
  list.push({ t: String(text).slice(0, 500), at: Date.now() });
  while (list.length > 50) list.shift();
  save();
  return list.length;
};
export const getNotes = (chat) => data.notes[chat] || [];
export const delNote = (chat, i) => {
  const list = data.notes[chat] || [];
  if (i < 0 || i >= list.length) return false;
  list.splice(i, 1); save(); return true;
};
export const setRules = (chat, text) => { data.rules[chat] = String(text).slice(0, 1200); save(); };
export const getRules = (chat) => data.rules[chat] || '';
export const clearRules = (chat) => { delete data.rules[chat]; save(); };
