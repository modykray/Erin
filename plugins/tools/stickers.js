/* .ملصقات <اسم أو موضوع> — يجيب ملصقات واتساب مطابقة للكلمة وبيبعتهم في الشات.
   الكلمة اللي بعد الأمر هي البحث: .ملصقات جورجينا / .ملصقات كريستيانو / .ملصقات مضحكة */
import { buildNewPack } from '../../lib/stickers.js';
import { buildWastickers, WM_TITLE, WM_AUTHOR } from '../../lib/gi_pack.js';
import { toPn, knownPn } from '../../lib/member.js';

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

/* عنوان التسليم: الخاص بتاع المالك بس. لو مش قادرين نحدد رقمه، مفيش إرسال خالص —
   ممنوع أي fallback للجروب اللي اتكتب فيه الأمر. */
const ownerDm = async (m, conn) => {
  const k = m.key || {};
  const cands = [m.sender, k.senderPn, k.participantAlt, k.remoteJidAlt, k.participant].filter(Boolean);
  for (const j of cands) if (/@s\.whatsapp\.net$/.test(j)) return { jid: j, via: 'direct' };
  /* LID: بنحاول نعرف الرقم الحقيقي من الكاش اللي البوت اتعلمه، وبعده من بيانات الرسالة/الجروب */
  for (const j of cands) { const p = knownPn(j); if (p && /@s\.whatsapp\.net$/.test(p)) return { jid: p, via: 'known' }; }
  for (const j of cands) {
    try { const p = await toPn(conn, m, j); if (p && /@s\.whatsapp\.net$/.test(p)) return { jid: p, via: 'toPn' }; } catch {}
  }
  /* لو الرسالة نفسها في شات خاص (مش جروب) ومقدرناش نجيب الرقم، الشات نفسه هو الخاص بتاعه —
     آمن إننا نبعت فيه لأنه مش جروب. الجروب عمره ما هيرجع من هنا. */
  const chat = String(m.chat || '');
  if (chat && !chat.endsWith('@g.us')) return { jid: chat, via: 'dm-chat' };
  return { jid: null, via: 'none', n: cands.length };
};

const run = async (m, { conn, text }) => {
  /* بنحدد الرقم الحقيقي الأول، وبعدين بنفحص المالك بالرقم ده — لأن الرسالة بتيجي
     من جروب بـLID، والفحص بالـLID كان بيرجع false للمالك نفسه. */
  const res = await ownerDm(m, conn);
  const ownerNow = isOwnerOnly(res.jid ? { ...m, sender: res.jid } : m);
  if (!ownerNow) return;
  if (!res.jid) {
    /* مفيش رقم خاص اتحدد: بنسجل بصوت عالي ومبنبعتش حاجة للجروب */
    console.log('[ERIN-STK] dm-fail', JSON.stringify({ via: res.via, cands: res.n }));
    return;
  }
  console.log('[ERIN-STK] dm-ok', JSON.stringify({ via: res.via }));
  const dm = res.jid;
  const say = (t) => conn.sendMessage(dm, { text: t }, { quoted: m });

  let term = String(text || '').trim().replace(/\s+/g, ' ');
  /* .ملصقات <كلمة> من_جديد — يصفّر ذاكرة الكلمة دي لو عايز يشوفها تاني من الأول */
  let forceReset = false;
  if (/\s+من_جديد$/.test(term)) { forceReset = true; term = term.replace(/\s+من_جديد$/, '').trim(); }
  if (!term) {
    return say('*اكتب الاسم أو الموضوع بعد الأمر:*\n.ملصقات جورجينا\n.ملصقات كريستيانو\n.ملصقات مضحكة');
  }
  if (term.length > MAX_Q) return say('*الكلمة طويلة قوي، اختصرها*');

  if (busy.has(dm)) return say('*استنى، لسه بجيب اللي قبله*');
  const now = Date.now();
  if (now - (last.get(dm) || 0) < COOLDOWN_MS) {
    return say('⏳ استنى ' + Math.ceil((COOLDOWN_MS - (now - last.get(dm))) / 1000) + ' ثانية');
  }
  last.set(dm, now);

  busy.add(dm);
  let pack = null;
  try {
    pack = await Promise.race([
      buildNewPack(term, { forceReset }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('budget')), BUDGET_MS)),
    ]);
  } catch (e) {
    console.log('[ERIN-STK] build-fail', String(e?.message || e).slice(0, 120));
  } finally { busy.delete(dm); }

  if (pack && pack.exhausted) {
    return say(`*خلصت الملصقات الجديدة للكلمة دي*\n> بعتلك ${pack.seen || 0} ملصق قبل كده، ومفيش جديد دلوقتي.\n> جرّب كلمة تانية، أو اكتب:\n> .ملصقات ${term} من_جديد`);
  }
  if (!pack || !pack.buffers.length) {
    return say('❌ مالقيتش ملصقات للكلمة دي. جرّب كلمة تانية أو أبسط.');
  }

  try {
    await say(`🔍 *${term}* — ${pack.buffers.length} ملصقات جديدة (${pack.anim?.length || 0} متحرك)`);
    for (const buf of pack.buffers) {
      await conn.sendMessage(dm, { sticker: buf });
    }
    console.log('[ERIN-STK] sent', JSON.stringify({ dm: true, n: pack.buffers.length, anim: pack.anim?.length || 0 }));
  } catch (e) {
    console.log('[ERIN-STK] send-fail', String(e?.message || e).slice(0, 120));
  }

  /* الباك: Sticker Maker بيرفض أقل من ٣، وبنسيبه في الخاص برضه. فشل الباك ميمنعش
     إن الملصقات نفسها تكون اتبعتت — بنسجل وبس. */
  let packBytes = 0;
  if (pack.buffers.length >= 3) {
    try {
      const zip = await buildWastickers(pack.buffers, WM_TITLE, WM_AUTHOR);
      await conn.sendMessage(dm, { document: zip, mimetype: 'application/octet-stream', fileName: `ErinPack-${pack.buffers.length}.wastickers` }, {});
      packBytes = zip.length;
      await say(`📦 الباك جاهز — ${pack.buffers.length} استيكر في ملف واحد. افتحه بتطبيق استيكر (Sticker Maker) وهيضيفهم كلهم مرة واحدة.`);
    } catch (e) {
      console.log('[ERIN-STK] pack-fail', String(e?.message || e).slice(0, 120));
    }
  }
  console.log('[ERIN-STK] done', JSON.stringify({ n: pack.buffers.length, anim: pack.anim?.length || 0, packBytes }));
};

run.usage = ['ملصقات'];
run.owner = true; /* مفتاح المكتبة الصحيح (ownerOnly كان ميت والأمر كان شغال لأي عضو) */
run.category = 'tools';
run.command = ['ملصقات', 'ستيكرات', 'stickers'];
export default run;
