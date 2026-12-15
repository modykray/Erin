/* .مسح N — يمسح آخر N رسالة قبل الأمر في نفس الجروب، من رسايل الأعضاء والمشرفين (مش رسايل البوت).
   الأمر نفسه للمشرفين والمطورين بس.
   N=1 (أو بدون رقم) بيمسح على طول. N>1 بيعرض كارت فيه العدد + زرين «تأكيد» و«تعديل».
   التأكيد متقفل على: نفس الشخص، نفس الجروب، نفس مفاتيح الرسايل المتجمّدة، مدة قصيرة، ومرة واحدة.
   مفيش أي توسيع للاختيار لو المسح فشل، ومفيش مسح من شات تاني. */
import crypto from 'node:crypto';
import { snapshot, drop, keyOf } from '../../lib/recent_msgs.js';

const TTL_MS = 90 * 1000;
const MAX_N = 50;
const pending = new Map(); // chat -> { token, who, entries, count, requested, exp, stage, promptId, editExp }

const norm = (s) => String(s || '').replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/[\u064B-\u0652\u0640]/g, '').trim().toLowerCase();

const allowed = async (m) => {
  if (m.isOwner || m.isAdmin) return true;
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  try { if (globalThis.erinSwear?.isGroupAdmin && await globalThis.erinSwear.isGroupAdmin(m)) return true; } catch {}
  return false;
};

const delOne = async (conn, chat, e) => {
  try {
    await conn.sendMessage(chat, { delete: keyOf(chat, e) });
    drop(chat, [e.id]);
    console.log('[ERIN-MAS7] del ok', chat, e.type, e.fromMe ? 'bot' : 'member');
    return true;
  } catch (err) {
    console.log('[ERIN-MAS7] del fail', chat, e.type, e.fromMe ? 'bot' : 'member', String(err?.message || err).slice(0, 60));
    return false;
  }
};

const runDeletes = async (conn, chat, entries) => {
  let ok = 0, fail = 0;
  for (const e of entries) {
    if (await delOne(conn, chat, e)) ok++; else fail++;
  }
  return { ok, fail, total: entries.length };
};

const report = (m, r, label) => {
  const head = r.fail === 0
    ? `✅ ${label}: اتمسح ${r.ok} من ${r.total}`
    : (r.ok === 0
      ? `❌ ${label}: مفيش رسالة اتمسحت (${r.fail} من ${r.total} فشلوا)`
      : `⚠️ ${label}: اتمسح ${r.ok} من ${r.total}، و${r.fail} فشلوا`);
  const tail = r.fail ? '\n> الفشل غالباً لأن البوت مش مشرف، أو الرسالة قديمة وواتساب مش بيسمح بمسحها.' : '';
  return m.reply(head + tail);
};

const sendCard = async (conn, m, p, note) => {
  const body = `⚙️ *إيرن ييغر* 〈\n\n🧹 *مسح الرسايل*\n\n📌 *هلمس ${p.count} رسالة* — آخر الرسايل قبل الأمر\n`
    + (p.requested !== p.count ? `> طلبت ${p.requested}، والموجود في ذاكرة البوت قبل الأمر ${p.count} بس (الذاكرة بتبدأ من آخر تشغيل).\n` : '')
    + (note ? note + '\n' : '')
    + `\n⏱️ الكارت صالح دقيقة ونص، وبيمسح مرة واحدة بس.\nاختار من الأزرار:`;
  await conn.sendButton(m.chat, {
    bodyText: body,
    footerText: 'إيرن ييغر',
    buttons: [
      { name: 'quick_reply', params: { display_text: '✅ تأكيد', id: `.مسح تأكيد ${p.token}` } },
      { name: 'quick_reply', params: { display_text: '✏️ تعديل', id: `.مسح تعديل ${p.token}` } }
    ],
    mentions: [m.sender],
    newsletter: { name: 'إيرن ييغر', jid: globalThis.CH_JID },
    interactiveConfig: { buttons_limits: 10, list_title: 'إيرن ييغر', button_title: 'Click Here', canonical_url: 'https://example.com' }
  }, m);
};

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (!String(chat).endsWith('@g.us')) return m.reply('*❌ الأمر ده جوه الجروبات بس*');
  if (!(await allowed(m))) return m.reply('*❌ الأمر ده للمشرفين والمطورين بس*');

  const a0 = norm(args && args[0]);
  const a1 = String((args && args[1]) || '').trim();
  const p = pending.get(chat);

  if (a0 === 'تاكيد') {
    if (!p) return m.reply('*❌ مفيش تأكيد معلّق. اكتب .مسح N من جديد*');
    if (p.token !== a1) return m.reply('*❌ ده مش آخر كارت اتبعت. اكتب .مسح N من جديد*');
    if (p.who !== m.sender) return m.reply('*❌ الكارت ده للي طلب المسح بس*');
    if (Date.now() > p.exp) { pending.delete(chat); return m.reply('*⏱️ التأكيد انتهت مدته. اكتب .مسح N من جديد*'); }
    pending.delete(chat); /* مرة واحدة بس: ضغطة تانية مش هتلاقي حاجة */
    const r = await runDeletes(conn, chat, p.entries);
    const label = p.requested > p.count ? `المسح (طُلب ${p.requested}، والموجود كان ${p.count})` : 'المسح';
    return report(m, r, label);
  }

  if (a0 === 'تعديل') {
    if (!p) return m.reply('*❌ مفيش تأكيد معلّق. اكتب .مسح N من جديد*');
    if (p.token !== a1) return m.reply('*❌ ده مش آخر كارت اتبعت. اكتب .مسح N من جديد*');
    if (p.who !== m.sender) return m.reply('*❌ الكارت ده للي طلب المسح بس*');
    if (Date.now() > p.exp) { pending.delete(chat); return m.reply('*⏱️ التأكيد انتهت مدته. اكتب .مسح N من جديد*'); }
    p.stage = 'edit';
    p.editExp = Date.now() + TTL_MS;
    const sent = await conn.sendMessage(chat, {
      text: `✏️ *تعديل العدد*\n> ابعت العدد الجديد كـ **رد على الرسالة دي** (مش أي رقم في الشات).\n> أقل من ${p.count}: همسح آخر (العدد الجديد) من نفس الدفعة على طول.\n> أكبر من ${p.count}: هعرض عليك تأكيد جديد قبل أي مسح.\n> إرسال الرقم معناه إنك موافق على المسح.\n> صالح دقيقة ونص.`
    }, { quoted: m });
    p.promptId = sent?.key?.id || null;
    console.log('[ERIN-MAS7] edit prompt', chat, 'frozen=', p.count, 'promptId=', p.promptId ? 'set' : 'none');
    return;
  }

  if (['الغاء'].includes(a0)) {
    if (p && (p.who === m.sender || m.isOwner)) { pending.delete(chat); return m.reply('*✅ اتلغى، مفيش حاجة هتتمسح*'); }
    return m.reply('*مفيش تأكيد معلّق*');
  }

  const raw = String((args && args[0]) || '').trim();
  if (!raw) {
    return m.reply('*🧹 مسح الرسايل*\n> *.مسح 1* — يمسح آخر رسالة قبل الأمر\n> *.مسح 30* — يمسح آخر ٣٠ بعد تأكيد\n> بيمسح رسايل أعضاء الجروب والمشرفين، مش رسايل البوت.\n> الأمر للمشرفين والمطورين بس، ومفيش أي مسح من غير رقم صريح.');
  }
  if (!/^\d{1,2}$/.test(raw)) return m.reply('*❌ اكتب: .مسح 1 أو .مسح 30*');
  const n = parseInt(raw, 10);
  if (n < 1) return m.reply('*❌ أقل عدد 1*');
  if (n > MAX_N) return m.reply(`*❌ أقصى عدد ${MAX_N}*`);

  const cmdId = m.key?.id;
  const cutoffAt = Date.now(); /* نقطة القطع: أي رسالة بعد كده مش داخلة في أي دفعة */
  const all = snapshot(chat).filter((x) => x.id !== cmdId && x.ts <= cutoffAt);
  const take = all.slice(-n);
  if (!take.length) return m.reply('*❌ مفيش رسايل قبل الأمر في ذاكرتي. الذاكرة بتبدأ من آخر تشغيل للبوت*');

  if (n === 1) {
    const r = await runDeletes(conn, chat, take);
    return report(m, r, 'المسح');
  }

  const token = crypto.randomBytes(4).toString('hex');
  const fresh = { token, who: m.sender, entries: take, count: take.length, requested: n, cutoffAt, exp: Date.now() + TTL_MS, stage: 'confirm', promptId: null };
  pending.set(chat, fresh);
  console.log('[ERIN-MAS7] card', chat, 'requested=', n, 'frozen=', take.length);
  await sendCard(conn, m, fresh, '');
};

/* الرد برقم على رسالة التعديل: لازم نفس الشخص، نفس الجروب، ورد مباشر على نفس الرسالة */
handler.before = async (m, { conn }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (!String(chat).endsWith('@g.us')) return false;
  const p = pending.get(chat);
  if (!p || p.stage !== 'edit') return false;
  const quotedId = m.quoted?.id || m.msg?.contextInfo?.stanzaId || m.message?.extendedTextMessage?.contextInfo?.stanzaId;
  if (!quotedId || quotedId !== p.promptId) return false;
  if (m.sender !== p.who) return false;
  const txt = String(m.text || m.body || '').trim();
  if (!/^\d{1,2}$/.test(txt)) return false;
  if (Date.now() > (p.editExp || 0)) { pending.delete(chat); return false; }
  if (!(await allowed(m))) { pending.delete(chat); await m.reply('*❌ مش مسموح*'); return true; }

  const n = parseInt(txt, 10);
  if (n < 1) { await m.reply('*❌ أقل عدد 1*'); return true; }

  if (n > p.count) {
    /* التوسيع مش بيحصل بصمت: دفعة جديدة بتتقفل من نفس نقطة القطع الأصلية، مش من رسايل جديدة */
    const cut = Number(p.cutoffAt) || Date.now();
    const exclude = new Set([m.key?.id, p.promptId].filter(Boolean));
    const take = snapshot(chat).filter((x) => !exclude.has(x.id) && x.ts <= cut).slice(-Math.min(n, MAX_N));
    if (!take.length) { pending.delete(chat); await m.reply('*❌ مفيش رسايل قبل نقطة القطع الأصلية في ذاكرتي*'); return true; }
    const token = crypto.randomBytes(4).toString('hex');
    const fresh = { token, who: m.sender, entries: take, count: take.length, requested: n, cutoffAt: cut, exp: Date.now() + TTL_MS, stage: 'confirm', promptId: null };
    pending.set(chat, fresh);
    await sendCard(conn, m, fresh, `> العدد الجديد (${n}) أكبر من الدفعة اللي اتقفلت (${p.count})، دي دفعة جديدة من نفس نقطة القطع الأصلية ومحتاجة تأكيد.`);
    return true;
  }

  pending.delete(chat);
  const sub = p.entries.slice(-n); /* آخر n من نفس الدفعة المتجمّدة، من غير أي إضافة */
  const r = await runDeletes(conn, chat, sub);
  await report(m, r, n < p.count ? `المسح بعد التعديل لـ ${n} (الدفعة الأصلية كانت ${p.count})` : 'المسح');
  return true;
};

handler.usage = ['مسح', 'مسح 1', 'مسح 30'];
handler.category = 'admin';
handler.command = ['مسح'];

export default handler;
