/* .أنثى و .ذكر: تسجيل جنس الأعضاء بالمنشن (٣ إلى ٥٠ منشن).
   للمالك والمشرفين بس، في الجروبات بس. كل عضو بيتسجل بهويته الحقيقية وLID مع بعض. */
import { setGender, genderCount, MIN_MENTIONS, MAX_MENTIONS, clean, isJid } from '../../lib/gender.js';
import dhikr from '../owner/dhikr.js';

const numOf = (j) => clean(j).split('@')[0];

const usage = (g) => `*❲ ${g === 'f' ? '♀️' : '♂️'} ❳* اكتب الأمر ومعاه منشن من ${MIN_MENTIONS} لـ${MAX_MENTIONS} عضو.\nمثال: \`.${g === 'f' ? 'أنثى' : 'ذكر'}\` + المنشنات`;

/* كل هويات العضو من بيانات الجروب: id و lid ورقمه الحقيقي */
const identitiesOf = (participant, fallbackJid) => {
  const out = [];
  const push = (x) => { const j = clean(x); if (isJid(j) && !out.includes(j)) out.push(j); };
  for (const f of [participant?.id, participant?.lid, participant?.phoneNumber, participant?.participant, participant?.participantPn, participant?.jid]) push(f);
  push(fallbackJid);
  return out;
};

export const makeGenderHandler = (g) => async (m, { conn }) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');

  const S = globalThis.erinSwear;
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (S?.isGroupAdmin ? await S.isGroupAdmin(m) : false);
  if (!ok) return m.reply('*🔒 الأمر ده للمالك والمشرفين بس*');

  const mentions = [...new Set((m.mentionedJid || m.mentions || []).map(clean).filter(isJid))];
  /* من غير أي منشن: ده أمر الذكر الدوري القديم، بنفوّضه له بدل ما نخطفه */
  if (!mentions.length && g === 'm' && !String(m.text || m.body || '').includes('@')) {
    try { return await dhikr(m, { conn, args: m.args, text: m.text || m.body }); } catch (e) { console.log('[ERIN-GENDER] dhikr delegate fail', e?.message); }
  }
  if (!mentions.length) return m.reply(usage(g));
  if (mentions.length < MIN_MENTIONS) return m.reply(`*محتاج ${MIN_MENTIONS} منشن على الأقل — إنت عملت ${mentions.length}*`);
  if (mentions.length > MAX_MENTIONS) return m.reply(`*الحد الأقصى ${MAX_MENTIONS} منشن — إنت عملت ${mentions.length}*`);

  let parts = [];
  try {
    const meta = await conn.groupMetadata(chat);
    parts = meta?.participants || [];
  } catch (e) { console.log('[ERIN-GENDER] metadata fail', e?.message); }

  const found = (j) => parts.find((p) => identitiesOf(p).some((x) => x === clean(j) || numOf(x) === numOf(j)));

  let recorded = 0;
  for (const jid of mentions) {
    const ids = identitiesOf(found(jid), jid);
    if (setGender(ids, g)) recorded++;
  }
  if (!recorded) return m.reply('*مفيش حد اتسجل، جرّب تاني*');

  const c = genderCount();
  const label = g === 'f' ? 'أنثى' : 'ذكر';
  return m.reply(`*✅ اتسجل ${recorded} عضو ${label}*\n> الإجمالي: ${c.f} أنثى و${c.m} ذكر`);
};

const female = makeGenderHandler('f');
female.usage = ['أنثى @عضو @عضو @عضو'];
female.category = 'admin';
female.command = ['أنثى', 'انثى'];

const male = makeGenderHandler('m');
male.usage = ['ذكر @عضو @عضو @عضو'];
male.category = 'admin';
male.command = ['ذكر'];

export default [female, male];
