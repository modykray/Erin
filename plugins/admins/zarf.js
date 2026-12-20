/* .زرف — إزالة كل أعضاء الجروب مرة واحدة (بما فيهم المشرفين)، بأمر من صاحب الجروب.
   خطوتين عشان الغلطة ما تحصلش بالغلط: .زرف يسأل ويستنى، و.زرف_تأكيد ينفذ.
   المسموح: مشرف الجروب أو صاحب البوت/المطور. البوت نفسه واللي بعت الأمر مايتشالش.
   مفيش تبريد بين الإزالات — الطلب كان دفعة واحدة بأسرع ما المكتبة تسمح. */

import { botIsAdmin } from '../../lib/bot_admin.js';

const PENDING = new Map(); /* chat -> { by, at, count } */
const TTL_MS = 120000; /* دقيقتين وبعدها التأكيد بيبقى لاغي */
const CHUNK = 10; /* حجم الدفعة الواحدة في نداء واحد للمكتبة */

const bare = (id) => String(id || '').split(':')[0].split('@')[0];
const selfIds = (conn) => {
  const u = conn?.user || {};
  return new Set([u.id, u.lid].filter(Boolean).map(bare));
};

/* مشرف حقيقي في الجروب ده بالتحديد، من ميتاداتا واتساب — مش من علم المالك/المطور.
   البوت في ٨٩ جروب؛ من غير الشرط ده أي مطوّر يقدر يفضي جروب مالهوش فيه. */
const isGroupAdminOf = (meta, sender) => {
  const want = bare(sender);
  if (!want) return false;
  const p = (meta?.participants || []).find((x) => bare(x?.id) === want
    || (x?.phoneNumber && bare(x.phoneNumber) === want)
    || (x?.lid && bare(x.lid) === want));
  return !!p && (p.admin === 'admin' || p.admin === 'superadmin');
};

const handler = async (m, { conn, command }) => {
  if (!m.isGroup) return m.reply('الأمر ده في الجروبات بس.');

  const chat = m.chat;
  const who = bare(m.sender);

  /* الصلاحية من ميتاداتا الجروب: لازم يكون مشرف هنا. كونه مالك البوت أو مطوّر
     مايديلوش سلطة على جروب هو مشرفش فيه. */
  let meta0 = null;
  try { meta0 = await conn.groupMetadata(chat); } catch {}
  if (!isGroupAdminOf(meta0, m.sender)) return m.reply('*🔒 لازم تكون مشرف في الجروب ده بالتحديد*');

  /* لازم البوت نفسه يبقى مشرف، وإلا كل الإزالات هترجع مرفوضة */
  let botAdmin = false;
  try { botAdmin = await botIsAdmin(conn, chat); } catch {}
  if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أشيل حد*');

  if (command === 'زرف') {
    const parts = meta0?.participants || [];
    const keep = selfIds(conn);
    keep.add(who);
    const targets = parts.map((p) => String(p.id)).filter((id) => !keep.has(bare(id)));
    if (!targets.length) return m.reply('مفيش حد يتشال.');
    PENDING.set(chat, { by: who, at: Date.now(), count: targets.length });
    console.log('[ERIN-ZARF] ask', JSON.stringify({ chat: chat.slice(0, 12), by: who.slice(-4), count: targets.length }));
    return m.reply(`*⚠️ متأكد؟*\nهشيل *${targets.length}* عضو من الجروب، بما فيهم المشرفين.\nمش هينفع أرجّعهم.\n\nابعت *زرف_تأكيد* خلال دقيقتين.`);
  }

  if (command === 'زرف_تأكيد') {
    const p = PENDING.get(chat);
    if (!p || p.by !== who) return m.reply('*❌ مفيش طلب زرف مستني* — ابعت *زرف* الأول.');
    if (Date.now() - p.at > TTL_MS) { PENDING.delete(chat); return m.reply('*⌛ الطلب اتأخر* — ابعت *زرف* تاني.'); }
    PENDING.delete(chat);

    let meta = null;
    try { meta = await conn.groupMetadata(chat); } catch { return m.reply('*❌ مش قادر أقرا أعضاء الجروب*'); }
    const keep = selfIds(conn);
    keep.add(who);
    const targets = (meta?.participants || []).map((x) => String(x.id)).filter((id) => !keep.has(bare(id)));
    if (!targets.length) return m.reply('مفيش حد يتشال.');

    console.log('[ERIN-ZARF] start', JSON.stringify({ chat: chat.slice(0, 12), targets: targets.length }));
    let removed = 0;
    let failed = 0;
    let stop = null;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const batch = targets.slice(i, i + CHUNK);
      try {
        const res = await conn.groupParticipantsUpdate(chat, batch, 'remove');
        const arr = Array.isArray(res) ? res : [];
        if (!arr.length) { removed += batch.length; continue; }
        for (const r of arr) {
          const st = String(r?.status ?? '');
          if (st === '200' || st === '') removed++; else failed++;
        }
      } catch (e) {
        /* واتساب بيرفض (403/429...) — بنوقف ونقول اللي حصل بدل ما نضرب الباب.
           الباقي اللي مااتحاولش بيتحسب فشل كمان، عشان المجموع يبقى واضح. */
        failed += targets.length - i;
        stop = String(e?.message || e).slice(0, 60);
        console.log('[ERIN-ZARF] stop', JSON.stringify({ at: i, err: stop }));
        break;
      }
    }
    console.log('[ERIN-ZARF] done', JSON.stringify({ removed, failed, stop: stop ? 'yes' : 'no' }));
    const tail = stop ? '\nاتوقفت لأن واتساب رفض باقي الطلبات.' : '';
    return m.reply(`*✅ خلصت*\nاتشال: *${removed}*\nفشل: *${failed}*${tail}\n\nسيبتك إنت والبوت.`);
  }
};

handler.command = ['زرف', 'زرف_تأكيد'];
handler.admin = false; /* الفحص جوه الهاندلر: مشرف أو مالك/مطور */
handler.group = true;

export default handler;
