import fs from 'fs';

/* بطاقة تعارف: صورة إيرين + كارت فيه اسم العضو وعدد رسايله وترتيبه ولقبه في الجروب */
const IMGS = [];
try {
  const dir = new URL('../../assets/eren/', import.meta.url);
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
    try { IMGS.push(fs.readFileSync(new URL(f, dir))); } catch (e) {}
  }
} catch (e) { console.error('[ERIN-ERR] card imgs', e?.message); }

const num = (j) => String(j || '').split(':')[0].split('@')[0];
const pick = () => (IMGS.length ? IMGS[Math.floor(Math.random() * IMGS.length)] : null);

const TITLES = [
  [400, '🐉 أسطورة الجروب'],
  [150, '👑 من أهل البيت'],
  [60, '🔥 من النشيطين'],
  [20, '🌱 لسه بيسخّن'],
  [1, '🐣 عضو جديد'],
  [0, '👻 لسه مابيتكلمش'],
];
const titleOf = (n) => (TITLES.find(([min]) => n >= min) || TITLES[TITLES.length - 1])[1];

const targetOf = (m) => {
  const q = m.quoted?.sender || m.quoted?.key?.participant;
  if (q) return q;
  const ment = (m.mentionedJid || m.mentions || [])[0];
  if (ment) return ment;
  return m.sender;
};

const handler = async (m, { conn, args }) => {
  const chat = m.chat;
  const jid = targetOf(m);
  const store = globalThis.erinAct?.ACT?.[chat] || {};
  const row = store[String(jid).split(':')[0]] || store[jid] || null;
  const count = Number(row?.n || 0);
  const name = row?.name || '';
  const all = Object.values(store).map((v) => Number(v?.n || 0)).sort((a, b) => b - a);
  const rank = count > 0 ? all.filter((n) => n > count).length + 1 : 0;
  const total = all.reduce((a, b) => a + b, 0);
  const pct = total ? Math.round((count / total) * 100) : 0;

  const lines = [
    '*🪪 بطاقة تعارف*',
    '',
    `👤 الاسم: ${name || '@' + num(jid)}`,
    `💬 الرسايل: *${count}*`,
    rank ? `🏅 الترتيب في الجروب: *${rank}* من ${all.length}` : '🏅 الترتيب: لسه مالوش رسايل',
    `📊 نسبة الكلام: *${pct}%*`,
    `🎖️ اللقب: *${titleOf(count)}*`,
    '',
    '> اكتب *بطاقة* وانت في الجروب عشان تشوف بطاقتك، أو رد على حد واكتبها',
  ];
  const img = pick();
  try {
    if (img) await conn.sendMessage(chat, { image: img, caption: lines.join('\n'), mentions: [jid] }, { quoted: m });
    else await conn.sendMessage(chat, { text: lines.join('\n'), mentions: [jid] }, { quoted: m });
  } catch (e) {
    console.error('[ERIN-ERR] card send', e?.message);
    await conn.sendMessage(chat, { text: lines.join('\n'), mentions: [jid] }, { quoted: m });
  }
};

handler.usage = ['بطاقة'];
handler.category = 'group';
handler.command = ['بطاقة', 'بطاقتي', 'كارت'];

export default handler;
