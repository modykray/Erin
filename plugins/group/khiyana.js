/* .خيانه — هزار زي .توافق: كام مرة خانك، وحبّه صادق ولا لأ.
   لوحده: بيختار اتنين مختلفين من الجروب ويقول مين خان مين.
   بمنشن أو رد: بيقول عن الشخص اللي اتعمله منشن إنه خان اللي كتب الأمر.
   الأرقام ثابتة لنفس الاتنين (نفس الهاش) — مفيش أي حساب حقيقي ومفيش أي اتهام لأي حد.
   المنشن لازم JID كامل، وإلا بنرفض بدل ما نبعت أرقام عريانة. */
import { make, say, targetOf, numOf, hashN } from '../../lib/funlib.js';
import { isMentionJid, mentionPool } from './tawafuq.js';
import { genderOf } from '../../lib/gender.js';

const countOf = (key) => 1 + hashN('khy|' + key, 12);            /* ١..١٢ مرة */
const sincereOf = (key) => hashN('khy2|' + key, 100) < 45;        /* ٤٥٪ حب صادق */

const loveLine = (ok) => (ok ? 'حبّه ليك *صادق* 💚' : 'حبّه ليك *مش صادق* 🖤');

/* الجيندر من سجل الجيندر: بنجرب كل هويات العضو (رقم/LID) عشان البحث يشتغل بأي واحدة.
   لو مش معروف بيرجع null، وساعتها بنستخدم صيغة محايدة بدل ما نخمّن. */
const identitiesOf = (p) => [p?.id, p?.phoneNumber, p?.lid, p?.participantAlt, p?.participantPn, p?.participant].filter(Boolean);
const genderOfMember = (participants, jid) => {
  const k = numOf(jid);
  const cands = [];
  const p = (participants || []).find((x) => identitiesOf(x).some((v) => numOf(v) === k));
  if (p) cands.push(...identitiesOf(p));
  cands.push(jid);
  for (const c of cands) {
    const g = genderOf(c) || (/^\d+$/.test(String(c)) ? genderOf(String(c) + '@s.whatsapp.net') : null);
    if (g) return g;
  }
  return null;
};

/* الفاعل هو اللي بيخون، فالفعل بياخد جيندره: بنت → خانت، ولد أو مجهول → خان */
const cheatVerb = (g) => (g === 'f' ? 'خانت' : 'خان');
/* اللي بيكتب الأمر هو اللي بيتخون: بنت → خانتك، ولد أو مجهول → خانك */
const againstVerb = (g) => (g === 'f' ? 'خانتك' : 'خانك');

const tail = '\n\n> هزار وترفيه بس — مفيش أي حقيقة ولا اتهام لأي حد 🙂';

const oneWay = (a, b, verb) => {
  const key = [numOf(a), numOf(b)].sort().join('|');
  const n = countOf(key);
  const ok = sincereOf(key);
  return `💔 *خيانه*\n\n@${numOf(a)} ${verb} @${numOf(b)} *${n}* مرة\n\n${loveLine(ok)}${tail}`;
};

const againstYou = (who, selfGender) => {
  const key = [numOf(who), 'you'].join('|');
  const n = countOf(key);
  const ok = sincereOf(key);
  return `💔 *خيانه*\n\n@${numOf(who)} ${againstVerb(selfGender)} *${n}* مرة\n\n${loveLine(ok)}${tail}`;
};

export default make('khiyana', 6000, async (m, { conn }) => {
  let participants = [];
  try {
    const meta = await conn.groupMetadata(m.chat);
    participants = meta?.participants || [];
  } catch (e) {
    console.log('[ERIN-KHY] metadata-fail');
    return m.reply('*مش قادر أقرأ أعضاء الجروب دلوقتي. جرّب تاني*');
  }

  const pool = mentionPool(conn, m, participants);
  if (pool.length < 2) return m.reply('*محتاج اتنين على الأقل في الجروب عشان أقول حاجة 🙂*');

  const hasTarget = Boolean(m.quoted?.sender || m.mentionedJid?.length);

  if (hasTarget) {
    const who = targetOf(m);
    if (numOf(who) === numOf(m.sender)) return m.reply('*مش هقول إنك خنت نفسك 😄 اعمل منشن لحد تاني*');
    if (!pool.some((p) => p.key === numOf(who))) return m.reply('*الشخص ده مش من أعضاء الجروب 🙂*');
    if (!isMentionJid(who)) {
      console.log('[ERIN-KHY] bad-mention', JSON.stringify({ who: 'raw' }));
      return m.reply('*مش قادر أعمل منشن صح دلوقتي. جرّب تاني*');
    }
    const selfGender = genderOfMember(participants, m.sender);
    console.log('[ERIN-KHY] ok', JSON.stringify({ mode: 'target', valid: 1, self: selfGender || 'unknown' }));
    return say(conn, m, againstYou(who, selfGender), [who]);
  }

  /* من غير منشن: اتنين عشوائيين، وواحد منهم خان التاني (صياغة عشوائية) */
  const two = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
  const a = two[0].jid;
  const b = two[1].jid;
  if (!isMentionJid(a) || !isMentionJid(b)) {
    console.log('[ERIN-KHY] bad-mention', JSON.stringify({ a: isMentionJid(a) ? 'jid' : 'raw', b: isMentionJid(b) ? 'jid' : 'raw' }));
    return m.reply('*مش قادر أعمل منشن صح دلوقتي. جرّب تاني*');
  }
  /* الاتنين معروفين → الفعل حسب جيندر اللي خان؛ واحد مجهول → صيغة محايدة (خان) */
  const gA = genderOfMember(participants, a);
  const verb = cheatVerb(gA);
  console.log('[ERIN-KHY] ok', JSON.stringify({ mode: 'random', mentions: 2, valid: [a, b].filter(isMentionJid).length, gA: gA || 'unknown' }));
  return say(conn, m, oneWay(a, b, verb), [a, b]);
}, ['خيانه', 'خيانة', 'خونه']);
