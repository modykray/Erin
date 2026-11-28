import fs from 'fs';
const QS = JSON.parse(fs.readFileSync(new URL('../../lib/sarahah.json', import.meta.url), 'utf8'));
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_sarahah.json';
let used = {};
try { used = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(used)); } catch {} };
const handler = async (m) => {
  const chat = m.chat;
  let u = used[chat];
  if (!Array.isArray(u) || u.length >= QS.length) u = used[chat] = [];
  const left = [];
  for (let i = 0; i < QS.length; i++) if (!u.includes(i)) left.push(i);
  const pick = left[Math.floor(Math.random() * left.length)];
  u.push(pick); save();
  return m.reply(`🎯 *صراحة*\n\n${QS[pick]}`);
};
handler.command = ['صراحة', 'صراحه'];
handler.usage = ['صراحة'];
handler.category = 'games';
export default handler;
