/* .أنثى و .ذكر: تسجيل جنس الأعضاء بالمنشن (٣ إلى ٥٠ منشن).
   للمالك والمشرفين بس، في الجروبات بس. كل عضو بيتسجل بهويته الحقيقية وLID مع بعض.

   مهم: قراءة بيانات الجروب (groupMetadata) بترجع rate-overlimit لو اتنادت كتير،
   وكانت دي سبب الخطأ العام اللي ظهر للمستخدم. فبنجيبها مرة واحدة ونحفظها دقيقة،
   ومنها بنعرف صلاحية اللي كتب الأمر وهويات الأعضاء في نفس النداء. */
import { setGender, genderCount, MIN_MENTIONS, MAX_MENTIONS, clean, isJid } from '../../lib/gender.js';

const numOf = (j) => clean(j).split('@')[0];

const META_TTL_MS = 60000;
const metaCache = new Map();   /* chat -> { at, parts } */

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
    console.log('[ERIN-GENDER] metadata fail', String(e?.message || e).slice(0, 60));
    return c?.parts || null;   /* آخر نسخة معروفة، أو null لو مفيش */
  }
};

/* كل هويات العضو من بيانات الجروب: id و lid ورقمه الحقيقي */
const identitiesOf = (participant, fallbackJid) => {
  const out = [];
  const push = (x) => { const j = clean(x); if (isJid(j) && !out.includes(j)) out.push(j); };
  for (const f of [participant?.id, participant?.lid, participant?.phoneNumber, participant?.participant, participant?.participantPn, participant?.jid]) push(f);
  push(fallbackJid);
  return out;
};

const findMember = (parts, jid) => (parts || []).find((p) => identitiesOf(p).some((x) => x === clean(jid) || numOf(x) === numOf(jid)));

const isAdminIn = (parts, jid) => {
  const p = findMember(parts, jid);
  return !!p && /admin/i.test(String(p.admin || ''));
};

const usage = (g) => `*❲ ${g === 'f' ? '♀️' : '♂️'} ❳* اكتب الأمر ومعاه منشن من ${MIN_MENTIONS} لـ${MAX_MENTIONS} عضو.\nمثال: \`.${g === 'f' ? 'أنثى' : 'ذكر'}\` + المنشنات`;

/* الرد نفسه ممكن يفشل (rate-overlimit من واتساب على الإرسال) — وده اللي كان بيوصل
   للمستخدم كـ"الأمر فيه خطأ، كلم المطورين" بعد ما التسجيل كان نجح فعلاً.
   فبنلف الرد في حماية، ولو الفشل حصل بنحاول مرة تانية من غير اقتباس، وبنكتب السطر في اللوج. */
const safeReply = async (m, conn, text) => {
  try { return await m.reply(text); } catch (e) {
    console.log('[ERIN-GEND] reply-fail', String(e?.message || e).slice(0, 60));
    try { return await conn.sendMessage(m.chat || m.key?.remoteJid, { text }); } catch (e2) {
      console.log('[ERIN-GEND] reply-fail-2', String(e2?.message || e2).slice(0, 60));
      return null;
    }
  }
};

export const makeGenderHandler = (g) => async (m, ctx) => {
  const conn = ctx?.conn;
  try {
    return await run(g, m, conn);
  } catch (e) {
    console.log('[ERIN-GEND] fail', String(e?.message || e).slice(0, 80));
    return null;
  }
};

const run = async (g, m, conn) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!String(chat).endsWith('@g.us')) return safeReply(m, conn, '*الأمر ده للجروبات بس*');

  const mentions = [...new Set((m.mentionedJid || m.mentions || []).map(clean).filter(isJid))];

  /* الصلاحية: المالك من غير أي شبكة، والمشرف من بيانات الجروب المحفوظة */
  const owner = !!(globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m));
  if (!owner) {
    const parts = await partsOf(conn, chat);
    if (!parts) return safeReply(m, conn, '*مش قادر أتأكد من صلاحيتك دلوقتي، جرّب بعد لحظة*');
    const sender = m.sender || m.key?.participant;
    if (!isAdminIn(parts, sender)) return safeReply(m, conn, '*🔒 الأمر ده للمالك والمشرفين بس*');
  }

  if (!mentions.length) return safeReply(m, conn, usage(g));
  if (mentions.length < MIN_MENTIONS) return safeReply(m, conn, `*محتاج ${MIN_MENTIONS} منشن على الأقل — إنت عملت ${mentions.length}*`);
  if (mentions.length > MAX_MENTIONS) return safeReply(m, conn, `*الحد الأقصى ${MAX_MENTIONS} منشن — إنت عملت ${mentions.length}*`);

  const parts = (await partsOf(conn, chat)) || [];
  let recorded = 0;
  for (const jid of mentions) {
    const ids = identitiesOf(findMember(parts, jid), jid);
    if (setGender(ids, g)) recorded++;
  }
  if (!recorded) return safeReply(m, conn, '*مفيش حد اتسجل، جرّب تاني*');

  const c = genderCount();
  console.log('[ERIN-GEND]', JSON.stringify({ g, recorded, f: c.f, m: c.m }));
  const label = g === 'f' ? 'أنثى' : 'ذكر';
  return safeReply(m, conn, `*✅ اتسجل ${recorded} عضو ${label}*\n> الإجمالي: ${c.f} أنثى و${c.m} ذكر`);
};

const female = makeGenderHandler('f');
female.usage = ['أنثى @عضو @عضو @عضو'];
female.category = 'admin';
female.command = ['أنثى', 'انثى', 'انثي', 'أنثي'];

const male = makeGenderHandler('m');
male.usage = ['ذكر @عضو @عضو @عضو'];
male.category = 'admin';
male.command = ['ذكر', 'زكر'];

export default [female, male];
