/* .ملصقات <اسم أو موضوع> — يجيب ملصقات واتساب مطابقة للكلمة وبيبعتهم في الشات.
   الكلمة اللي بعد الأمر هي البحث: .ملصقات جورجينا / .ملصقات كريستيانو / .ملصقات مضحكة */
import { buildPack } from '../../lib/stickers.js';

const MAX_Q = 60;
const COOLDOWN_MS = 20000;
const last = new Map();
const busy = new Set();
const BUDGET_MS = 45000;

/* الأمر ده للمالك بس — بفحص صريح للمالك، مش "أدمن أو أعلى".
   أي حد تاني (أدمن/مطوّر/عضو) بياخد نفس اللي بياخده أي أمر مش موجود: مفيش أي رد خالص،
   عشان مفيش رسالة تكشف إن الأمر ده موجود لحد تاني. */
const isOwnerOnly = (m) => {
  try { if (typeof globalThis.erinIsOwnerMsg === 'function') return !!globalThis.erinIsOwnerMsg(m); } catch {}
  return !!(m && m.isOwner === true);
};

const run = async (m, { conn, text }) => {
  if (!isOwnerOnly(m)) return;
  const term = String(text || '').trim().replace(/\s+/g, ' ');
  if (!term) {
    return m.reply('*اكتب الاسم أو الموضوع بعد الأمر:*\n.ملصقات جورجينا\n.ملصقات كريستيانو\n.ملصقات مضحكة');
  }
  if (term.length > MAX_Q) return m.reply('*الكلمة طويلة قوي، اختصرها*');

  const chat = m.chat;
  if (busy.has(chat)) return m.reply('*استنى، لسه بجيب اللي قبله*');
  const now = Date.now();
  if (now - (last.get(chat) || 0) < COOLDOWN_MS) {
    return m.reply('⏳ استنى ' + Math.ceil((COOLDOWN_MS - (now - last.get(chat))) / 1000) + ' ثانية');
  }
  last.set(chat, now);

  busy.add(chat);
  try { m.react('🔎'); } catch {}
  let pack = null;
  try {
    pack = await Promise.race([
      buildPack(term),
      new Promise((_, rej) => setTimeout(() => rej(new Error('budget')), BUDGET_MS)),
    ]);
  } catch (e) {
    console.log('[ERIN-STK] build-fail', String(e?.message || e).slice(0, 120));
  } finally { busy.delete(chat); }

  if (!pack || !pack.buffers.length) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ مالقيتش ملصقات للكلمة دي. جرّب كلمة تانية أو أبسط.');
  }

  try {
    await conn.sendMessage(chat, { text: `🔍 *${term}* — ${pack.buffers.length} ملصقات` }, { quoted: m });
    for (const buf of pack.buffers) {
      await conn.sendMessage(chat, { sticker: buf });
    }
    try { m.react('✅'); } catch {}
    console.log('[ERIN-STK] sent', JSON.stringify({ chat: '…' + String(chat).slice(-6), n: pack.buffers.length, term: term.slice(0, 24) }));
  } catch (e) {
    console.log('[ERIN-STK] send-fail', String(e?.message || e).slice(0, 120));
    try { m.react('❌'); } catch {}
  }
};

run.usage = ['ملصقات'];
run.ownerOnly = true; /* مبيظهرش في القائمة لحد غير المالك */
run.category = 'tools';
run.command = ['ملصقات', 'ستيكرات', 'stickers'];
export default run;
