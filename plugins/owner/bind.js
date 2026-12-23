/* .بند — للمطور بس: يجهّز حزمة بلاغ عن رسالة في جروب، ويبعتها له في الخاص.
   البوت مبيبلّغش بنفسه، ومبيكلمش دعم واتساب، ومبيشغّلش أي رقم — بيجمع نص وخلاص.

   الاستخدام: رد على الرسالة اللي عايز تبلّغ عنها واكتب .بند
   اللي بيتبعت: اسم الجروب، لينك الدعوة (لو البوت أدمن)، الرسالة (صاحبها/وقتها/نصها أو نوعها)،
   ٣ لـ٥ رسائل حواليها كأدلة، ونص البلاغ بالعربي والإنجليزي جاهز للنسخ.

   أي حد غير المطور: مفيش أي رد خالص، ومفيش أي إشارة إن الأمر موجود.
   ومفيش أي إرسال للجروب في أي حالة — التسليم في الخاص بس. */
import { snapshot } from '../../lib/recent_msgs.js';
import { buildBundle, pickAround } from '../../lib/report_bundle.js';
import { isBotAdmin, inviteUrl } from '../../lib/bayt.js';

const LOG = (tag, msg) => console.log('[ERIN-BIND]', tag, String(msg || '').slice(0, 160));

const isOwnerOnly = (m) => {
  try { if (typeof globalThis.erinIsOwnerMsg === 'function') return !!globalThis.erinIsOwnerMsg(m); } catch {}
  return !!(m && m.isOwner === true);
};

/* عنوان التسليم: الخاص بتاع المطور بس. لو مقدرناش نحدد رقمه، مفيش إرسال خالص. */
const ownerDm = async (m, conn) => {
  const k = m.key || {};
  const cands = [m.sender, k.senderPn, k.participantAlt, k.remoteJidAlt, k.participant].filter(Boolean);
  for (const j of cands) if (/@s\.whatsapp\.net$/.test(j)) return { jid: j, via: 'direct' };
  const chat = String(m.chat || '');
  if (chat && !chat.endsWith('@g.us')) return { jid: chat, via: 'dm-chat' };
  return { jid: null, via: 'none' };
};

const textOfQuoted = (q) => String(
  q?.text || q?.caption || q?.body
  || q?.msg?.conversation || q?.msg?.extendedTextMessage?.text
  || q?.msg?.imageMessage?.caption || q?.msg?.videoMessage?.caption
  || ''
).replace(/\s+/g, ' ').trim().slice(0, 600);

const typeOfQuoted = (q) => {
  const t = String(q?.mtype || '');
  if (t) return t;
  const k = q?.msg ? Object.keys(q.msg)[0] : '';
  return k || '';
};

const run = async (m, { conn }) => {
  const res = await ownerDm(m, conn);
  const ownerNow = isOwnerOnly(res.jid ? { ...m, sender: res.jid } : m);
  if (!ownerNow) return; /* تجاهل تام لأي حد تاني */
  if (!res.jid) { LOG('dm-fail', JSON.stringify({ via: res.via })); return; }
  const dm = res.jid;
  const say = (t) => conn.sendMessage(dm, { text: t }, { quoted: m });

  const chat = String(m.chat || '');
  if (!chat.endsWith('@g.us')) {
    return say('*📌 .بند بيشتغل في الجروبات بس*\n> رد على الرسالة اللي عايز تبلّغ عنها جوه الجروب، واكتب .بند.');
  }
  const q = m.quoted;
  if (!q) {
    return say('*📌 رد على الرسالة الأول*\n> اعمل رد على الرسالة اللي فيها المخالفة، واكتب .بند. من غير رد مفيش حاجة أجهّزها.');
  }

  /* بيانات الجروب + لينك الدعوة (بيتجاب بس لو البوت أدمن) */
  let meta = null;
  try { meta = await conn.groupMetadata(chat); } catch (e) { LOG('meta-fail', String(e?.message || e).slice(0, 60)); }
  const groupName = String(meta?.subject || '').trim() || chat;
  const selfIds = [conn?.user?.id, conn?.user?.lid].filter(Boolean);
  let invite = null;
  if (meta && isBotAdmin(meta, selfIds)) {
    try { invite = inviteUrl(await conn.groupInviteCode(chat)); } catch (e) { LOG('invite-fail', String(e?.message || e).slice(0, 60)); }
  }

  /* الرسالة المبلّغ عنها + الأدلة حواليها من ذاكرة آخر الرسايل */
  const entries = snapshot(chat);
  const qid = q.id || q.key?.id || null;
  const inBuf = entries.find((x) => qid && String(x.id) === String(qid)) || null;
  const reported = {
    id: qid,
    sender: q.sender || q.participant || null,
    name: q.pushName || q.name || '',
    ts: inBuf?.ts || Number(q.messageTimestamp || 0) * 1000 || 0,
    text: textOfQuoted(q),
    type: typeOfQuoted(q),
    fromMe: false,
  };
  const around = pickAround(entries, qid, 5);

  const botNum = String(conn?.user?.id || '').split(':')[0].split('@')[0];
  const bundle = buildBundle({ groupName, groupJid: chat, invite, reported, around, botNum });

  try {
    await say(bundle.text);
    LOG('sent', JSON.stringify({ dm: true, evidence: bundle.evidenceCount, invite: bundle.hasInvite, type: reported.type || '-' }));
  } catch (e) {
    LOG('send-fail', String(e?.message || e).slice(0, 80));
  }
  /* مفيش أي حاجة بتتبعت للجروب، ومفيش أي بلاغ بيتقدّم من البوت */
};

run.usage = ['بند'];
run.owner = true; /* مفتاح المكتبة الصحيح (ownerOnly كان ميت والأمر كان شغال لأي عضو) */
run.category = 'owner';
run.command = ['بند'];
run.noSub = true;
export default run;
