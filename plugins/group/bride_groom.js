/* .عروسة و .عريس — اختيار عشوائي من أعضاء الجروب نفسه.
   نفس نمط أوامر الجواز الموجودة في البوت (.زواج و .جوزني): الاختيار من participants
   الجروب، مع منشن، ومن غير أي صور أو أشخاص من بره الجروب. */
const num = (j) => (j || '').split(':')[0].split('@')[0];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const pool = (conn, m, participants) => {
  const botIds = new Set([num(conn.user?.id), num(conn.user?.lid)].filter(Boolean));
  const mine = new Set([num(m.sender)]);
  const me = participants.find((p) => num(p.id) === num(m.sender) || num(p.phoneNumber) === num(m.sender) || num(p.lid) === num(m.sender));
  if (me?.id) mine.add(num(me.id));
  if (me?.phoneNumber) mine.add(num(me.phoneNumber));
  if (me?.lid) mine.add(num(me.lid));
  return participants.filter((p) => {
    const ids = [p.id, p.phoneNumber, p.lid].map(num).filter(Boolean);
    return ids.length && !ids.some((i) => botIds.has(i) || mine.has(i));
  });
};

const LINES_BRIDE = [
  'مبروك يا معلم، دي عروستك النهاردة 👰🏻‍♀️',
  'القسمة كده، خد عروستك وامشي 🎉',
  'الجواز قسمة ونصيب… وده نصيبك 👰🏻‍♀️',
];
const LINES_GROOM = [
  'مبروك يا ست الكل، ده عريسك النهاردة 🤵🏻',
  'القسمة كده، خدي عريسك ومتسيبيهوش 🎉',
  'الجواز قسمة ونصيب… وده نصيبك 🤵🏻',
];

const make = (kind) => async (m, { conn }) => {
  const isGroup = String(m.chat || '').endsWith('@g.us');
  if (!isGroup) return m.reply('*الأمر ده بيشتغل في الجروب بس — مفيش ناس أختار منها هنا* 🙂');
  let participants = [];
  try {
    const meta = await conn.groupMetadata(m.chat);
    participants = meta?.participants || [];
  } catch (e) {
    console.log('[ERIN-BG] metadata-fail', String(e?.message || e).slice(0, 120));
    return m.reply('*مش قادر أقرأ أعضاء الجروب دلوقتي. جرّب تاني*');
  }
  const list = pool(conn, m, participants);
  if (!list.length) return m.reply('*مفيش حد تاني في الجروب أختار منه* 🙂');

  const chosen = pick(list).id;
  const line = pick(kind === 'bride' ? LINES_BRIDE : LINES_GROOM);
  const label = kind === 'bride' ? '👰🏻‍♀️ *العروسة:*' : '🤵🏻 *العريس:*';
  const text = `*${line}*\n\n${label} @${num(chosen)}`;
  console.log('[ERIN-BG]', JSON.stringify({ kind, ok: true }));
  return conn.sendMessage(m.chat, { text, mentions: [chosen] }, { quoted: m });
};

const bride = make('bride');
bride.usage = ['عروسة'];
bride.category = 'group';
bride.command = ['عروسة'];

const groom = make('groom');
groom.usage = ['عريس'];
groom.category = 'group';
groom.command = ['عريس'];

/* اللودر بيقرا default بس: لو فيه أكتر من أمر في ملف واحد لازم يكون مصفوفة */
export default [bride, groom];
