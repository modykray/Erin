/* .اضافة: يضيف أرقام للجروب اللي الأمر بيتكتب فيه.
   - الأرقام من نص الأمر: سطور جديدة، مسافات، أو فواصل — كله شغال.
   - تطبيع مصري كامل (01…، +20…، 0020…، ومن غير كود) قبل أي إضافة.
   - بيتأكد إن الرقم على واتساب، ويشيل التكرار، ويضيف بفاصل بسيط عشان ما ياخدش ban.
   - تقرير واحد في الآخر: اتضاف كام، ومين فشل وليه. للمالك والمشرفين بس. */
import { parseNumbers, toJid, MAX_ADD } from '../../lib/phone.js';
import { clean, isJid } from '../../lib/gender.js';

const numOf = (j) => clean(j).split('@')[0];
const META_TTL_MS = 60000;
const ADD_COOLDOWN_MS = 10 * 60 * 1000;
const ADD_LAST = new Map();   /* chat -> آخر مرة اتضاف فيها */
const GAP_MS = 3000;          /* فاصل بين كل رقم والتاني */
const metaCache = new Map();

const partsOf = async (conn, chat) => {
  const c = metaCache.get(chat);
  if (c && Date.now() - c.at < META_TTL_MS) return c.parts;
  try {
    const meta = await conn.groupMetadata(chat);
    const parts = meta?.participants || [];
    metaCache.set(chat, { at: Date.now(), parts });
    if (metaCache.size > 200) metaCache.clear();
    return parts;
  } catch (e) {
    console.log('[ERIN-ADD] metadata fail', String(e?.message || e).slice(0, 50));
    return c?.parts || null;
  }
};

const identities = (p) => [p?.id, p?.lid, p?.phoneNumber, p?.participant, p?.participantPn, p?.jid].filter(Boolean).map(clean).filter(isJid);
const findMember = (parts, jid) => (parts || []).find((p) => identities(p).some((x) => x === clean(jid) || numOf(x) === numOf(jid)));
const isAdminIn = (parts, jid) => {
  const p = findMember(parts, jid);
  return !!p && /admin/i.test(String(p.admin || ''));
};

const safeReply = async (m, conn, text) => {
  try { return await m.reply(text); } catch {
    try { return await conn.sendMessage(m.chat || m.key?.remoteJid, { text }); } catch { return null; }
  }
};

const reasonOf = (r) => {
  const s = String(r?.status ?? r ?? '');
  if (s === '403') return 'الخصوصية بتمنع';
  if (s === '408') return 'مردش على الدعوة';
  if (s === '409') return 'موجود في الجروب بالفعل';
  if (s === '401') return 'مش مسموح';
  if (s === '500') return 'خطأ من واتساب';
  return s ? 'فشل (' + s + ')' : 'فشل';
};

const handler = async (m, { conn }) => {
  const chat = m.chat || m.key?.remoteJid;
  try {
    if (!String(chat || '').endsWith('@g.us')) return safeReply(m, conn, '*الأمر ده في الجروبات بس*');

    /* للمالك بس: الإضافة الجماعية على رقم جديد خطر، فمفيش مشرفين هنا */
    const owner = !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
    if (!owner) return safeReply(m, conn, '*🔒 الأمر ده للمالك بس*');

    /* مرة كل ١٠ دقايق لكل جروب */
    const last = ADD_LAST.get(chat) || 0;
    const waitMs = ADD_COOLDOWN_MS - (Date.now() - last);
    if (waitMs > 0) {
      return safeReply(m, conn, `*استنى ${Math.ceil(waitMs / 60000)} دقيقة قبل ما تضيف تاني في الجروب ده*`);
    }

    const { numbers, bad } = parseNumbers(m.text || m.body || '');
    if (!numbers.length) {
      return safeReply(m, conn, '*اكتب الأرقام بعد الأمر*\n> مثال: .اضافة 01012345678 01123456789\n> أو كل رقم في سطر');
    }
    if (numbers.length > MAX_ADD) {
      return safeReply(m, conn, `*الحد الأقصى ${MAX_ADD} رقم في الأمر الواحد — إنت كتبت ${numbers.length}*`);
    }

    const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
    const parts = (await partsOf(conn, chat)) || [];
    const inGroup = new Set((parts || []).flatMap(identities).map(numOf));

    ADD_LAST.set(chat, Date.now());
    const added = [];
    const failed = [];
    let i = 0;
    for (const n of numbers) {
      i++;
      const jid = toJid(n);
      if (inGroup.has(n)) { failed.push({ n, why: 'موجود في الجروب بالفعل' }); continue; }
      let exists = false;
      try {
        const res = await conn.onWhatsApp(jid);
        exists = Array.isArray(res) ? res.some((x) => x?.exists !== false) : !!res;
      } catch (e) {
        console.log('[ERIN-ADD] onWhatsApp fail', String(e?.message || e).slice(0, 40));
        exists = true;   /* لو الفحص نفسه وقع، منمنعش الإضافة بسببه */
      }
      if (!exists) { failed.push({ n, why: 'مش على واتساب' }); continue; }
      try {
        const r = await conn.groupParticipantsUpdate(chat, [jid], 'add');
        const st = String((Array.isArray(r) ? r[0]?.status : r) ?? '');
        if (st === '200' || st === '') added.push(n);
        else failed.push({ n, why: reasonOf(Array.isArray(r) ? r[0] : r) });
      } catch (e) {
        failed.push({ n, why: String(e?.message || e).includes('forbidden') ? 'البوت مش أدمن' : 'فشل الإرسال' });
      }
      /* فاصل بسيط بين الأرقام عشان ما نضربش حد */
      if (i < numbers.length) await new Promise((r) => setTimeout(r, GAP_MS));
    }

    const lines = [`*📥 نتيجة الإضافة*`, `> اتضاف: ${added.length}`, `> فشل: ${failed.length}`];
    if (failed.length) {
      const shown = failed.slice(0, 15).map((f) => `> +${f.n} — ${f.why}`).join('\n');
      lines.push(shown);
      if (failed.length > 15) lines.push(`> و${failed.length - 15} كمان…`);
    }
    if (bad.length) lines.push(`> أرقام مش مفهومة: ${bad.slice(0, 5).join(' , ')}`);
    console.log('[ERIN-ADD]', JSON.stringify({ added: added.length, failed: failed.length, bad: bad.length, asked: numbers.length }));
    return safeReply(m, conn, lines.join('\n'));
  } catch (e) {
    console.log('[ERIN-ADD] fail', String(e?.message || e).slice(0, 80));
    return safeReply(m, conn, '*حصلت مشكلة وأنا بضيف، جرّب تاني*');
  }
};

handler.command = ['اضافة', 'اضافه', 'أضف', 'add'];
handler.category = 'admin';
handler.usage = ['اضافة 01012345678 01123456789'];
export default handler;
