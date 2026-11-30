import { resolveMember, mentionMap, numOf, norm } from "../../lib/member.js";

/* تهكير: امر هزار — بيعمل سيكوينس "اختراق" وهمي على العضو المستهدف، مفيش أي داتا حقيقية */
const COOLDOWN_MS = 60000;
const last = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STEPS = [
  ["🔓", "جاري فتح باب الحساب", 12],
  ["📸", "جاري سحب الصور", 27],
  ["🎥", "جاري سحب الفيديوهات", 43],
  ["📇", "جاري سحب جهات الاتصال", 61],
  ["💬", "جاري قراءة المحادثات", 78],
  ["🕵️", "جاري تجميع الملف السري", 93],
];

const bar = (p) => {
  const full = Math.round((p / 100) * 10);
  return "▓".repeat(full) + "░".repeat(10 - full);
};

const nameOf = async (conn, m, jid) => {
  const sock = (typeof m.client === "function" ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  try {
    const md = await sock?.groupMetadata?.(m.chat);
    const p = (md?.participants || []).find((x) => [x?.id, x?.lid, x?.phoneNumber, x?.participant, x?.participantPn, x?.jid]
      .filter(Boolean).map(norm).some((f) => numOf(f) === numOf(jid)));
    const n = p?.name || p?.notify || p?.verifiedName;
    if (n) return n;
  } catch {}
  const dbName = global.db?.users?.[jid]?.name;
  return dbName || numOf(jid);
};

const handler = async (m, { conn }) => {
  const rt = await resolveMember(m, conn);
  if (!rt) return m.reply(`*💻 رد على رسالة العضو أو منشن العضو*\nمثال: .تهكير @user`);

  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  last.set(m.sender, now);

  const map = await mentionMap(conn, m, [rt.key]);
  const jid = map.get(rt.key) || rt.pn || rt.lid || rt.key;
  const tag = `@${numOf(jid)}`;
  const name = await nameOf(conn, m, jid);
  const mentions = [jid];

  const head = (icon, label, pct) =>
    `*💻 جاري اختراق ${tag}*\n` +
    `┃ ${bar(pct)} ${pct}%\n` +
    `┃ ${icon} ${label}...`;

  let sent;
  try {
    sent = await conn.sendMessage(m.chat, { text: head(STEPS[0][0], STEPS[0][1], STEPS[0][2]), mentions }, { quoted: m });
  } catch (e) {
    console.log("[TAHKER] send failed:", e?.message);
    last.delete(m.sender);
    return m.reply("*😅 الحكاية باظت، جرب تاني*");
  }

  for (let i = 1; i < STEPS.length; i++) {
    await sleep(1100);
    const [icon, label, pct] = STEPS[i];
    try {
      await conn.sendMessage(m.chat, { text: head(icon, label, pct), mentions, edit: sent?.key });
    } catch (e) {
      console.log("[TAHKER] edit failed:", e?.message);
    }
  }

  await sleep(1200);
  const done =
    `*💻 جاري اختراق ${tag}*\n` +
    `┃ ${bar(100)} 100%\n` +
    `┃ ✅ تم الاختراق بنجاح!\n\n` +
    `*😂 بهزر معاك يا ${name} — ده هزار بس.*\n` +
    `*مفيش أي حاجة حقيقية حصلت: لا صور ولا فيديوهات ولا جهات اتصال اتلمست، ولا في أي داتا اتسحبت. كله تمثيل للضحك 🤡*\n` +
    `> 🐦 إيرن بيحب يهزر، متخافش`;
  try {
    await conn.sendMessage(m.chat, { text: done, mentions, edit: sent?.key });
  } catch (e) {
    console.log("[TAHKER] final edit failed:", e?.message);
    await m.reply(done).catch(() => {});
  }
  console.log("[TAHKER] prank done for", jid);
};

handler.usage = ["تهكير @عضو", "رد على رسالة واكتب .تهكير"];
handler.category = "games";
handler.command = ["تهكير", "هكر", "tahker", "hack"];
export default handler;
