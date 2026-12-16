/* مساعدات أوامر الهزار الجماعية */
import crypto from 'crypto';
export const numOf = (j) => String(j || '').split(':')[0].split('@')[0];
export const tag = (j) => '@' + numOf(j);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const dayKey = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
export const hashN = (s, mod) => crypto.createHash('sha1').update(s).digest().readUInt32BE(0) % mod;
const cds = new Map();
/* true = ماشي، false = كول داون */
export const cooldown = (name, chat, ms = 8000) => {
  const k = name + '|' + chat; const now = Date.now();
  if (now - (cds.get(k) || 0) < ms) return false;
  cds.set(k, now); return true;
};
/* بتشيل الكول داون لأمر معين في شات معين (للاختبارات، ولما الرد يبقى جزء من حوار) */
export const resetCooldown = (name, chat) => { cds.delete(name + '|' + chat); };
export const members = async (conn, m) => {
  const md = await conn.groupMetadata(m.chat);
  const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
  return (md.participants || []).map((p) => p.id).filter((id) => id && !me.includes(numOf(id)));
};
export const targetOf = (m) => m.quoted?.sender || m.mentionedJid?.[0] || m.sender;
export const groupOnly = (m) => String(m.chat || '').endsWith('@g.us');
export const make = (name, ms, fn, cmds, usage, opts = {}) => {
  const handler = async (m, ctx) => {
    if (!opts.dm && !groupOnly(m)) return m.reply('*الأمر ده للجروبات 🐦*');
    if (!cooldown(name, m.chat, ms)) return;
    try { await fn(m, ctx); } catch (e) { console.error('[ERIN-ERR] fun', name, e?.message); }
  };
  handler.usage = [usage || cmds[0]];
  handler.category = 'group';
  handler.command = cmds;
  return handler;
};
export const say = (conn, m, text, mentions = []) => conn.sendMessage(m.chat, { text, mentions }, { quoted: m });
