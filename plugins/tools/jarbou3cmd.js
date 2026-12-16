/* أوامر أصل "جربوع" — للمالك بس، وفي الخاص بس.
   .جربوع        → بيبعت الملصق الصوتي المتسجل (تسمعه وتتأكد إنه هو)
   .جربوع_حذف    → بيمسح الأصل، فمش هيرد على الكلمة لحد ما يسجل واحد جديد
   أي حد غير المالك: مفيش أي رد خالص (زي أي أمر مش موجود). */
import { make } from '../../lib/funlib.js';
import { hasAsset, loadAsset, clearAsset } from '../../lib/jarbou3.js';
import { sendSoundSticker } from '../../lib/soundsticker.js';

const isOwnerOnly = (m) => {
  try { if (typeof globalThis.erinIsOwnerMsg === 'function' && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  return m?.isOwner === true;
};

/* اسم الأمر من نص الرسالة نفسه (مفيش ctx.command) */
const cmdOf = (m) => String(m.text || m.body || '').trim().replace(/^[.#/!]+/, '').split(/\s+/)[0] || '';

const isClear = (name) => /^(جربوع_حذف|جربوع_مسح|مسح_جربوع|حذف_جربوع)$/.test(name);

export default make('jarbou3cmd', 3000, async (m, { conn }) => {
  if (!isOwnerOnly(m)) return;
  const dm = !String(m.chat || '').endsWith('@g.us');
  if (!dm) return m.reply('*الأمر ده في الخاص بس* 🔒').catch(() => {});
  const name = cmdOf(m);

  if (isClear(name)) {
    const removed = clearAsset();
    console.log('[ERIN-JRB] clear', JSON.stringify({ removed }));
    return m.reply(removed
      ? '*🗑️ اتمسح — مش هيرد على «جربوع» لحد ما تسجل واحد جديد*'
      : '*مفيش أصل متسجل عشان يتمسح* 🎧').catch(() => {});
  }

  if (!hasAsset()) return m.reply('*مفيش ملصق متسجل لسه* 🎧\n_رد على فيديو فيه صوت واكتب .S7 وهو هيتسجل_').catch(() => {});
  const a = loadAsset();
  if (!a) return m.reply('*مفيش ملصق متسجل لسه* 🎧').catch(() => {});
  try {
    await sendSoundSticker(conn, m.chat, { sticker: a.sticker, audio: a.audio, durationMs: a.durationMs, quoted: m, native: a.native, audioMime: a.mime });
    console.log('[ERIN-JRB] confirm-sent', JSON.stringify({ bytes: a.sticker.length, audio: a.audio.length, at: a.at }));
  } catch (e) {
    console.error('[ERIN-ERR] jarbou3 confirm', e?.message);
    try { await m.reply('*الأصل متسجل، بس مش قادر أبعته دلوقتي* 🎧'); } catch {}
  }
}, ['جربوع', 'جربوع_حذف', 'مسح_جربوع', 'جربوع_مسح', 'حذف_جربوع'], 'جربوع', { dm: true });
