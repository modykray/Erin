/* .بنت و .ولد — هزار: منشن عشوائي من أعضاء الجروب نفسه.
   نفس نمط .عروسة و .عريس: الاختيار من participants الجروب، مع منشن.
   الأمر بيختار الصياغة من اسمه — البوت مش بيخمّن جنس حد:
   .بنت = حد بيتسلى بالشخص المذكور على إنه بنت، و .ولد = العكس.
   كله هزار عام، ومفيش أي حقيقة أو اتهام عن أي حد. */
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

/* هزار عام عن «التسلية مش حب» — مفيش أي كلام عن سلوك شخص بعينه */
const LINES_GIRL = [
  'بيتسلى بيكي يا ست الكل… مش وخداكي حب، ده هيركنك استبن 🛞',
  'الحكاية هزار في هزار… متحسبيهاش قصة حب 😂',
  'الواحدة بتفتكرها جد، وفي الآخر تطلع استبن 🛞',
  'يا ست الكل، مفيش حب هنا… فيه تسلية وهزار بس 😅',
  'الناس بتحب الفرفشة، وإنتي بتحبي تحسبيها جد 🤡',
  'حب إيه بس… ده بيحب الهزار، وإنتي بتحبي الجد 😂',
];
const LINES_BOY = [
  'بتتسلي بيك يا معلم… مش وخداك حب، دي هتركنك استبن 🛞',
  'الحكاية هزار في هزار… متحسبهاش قصة حب 😂',
  'الواحد بيفتكرها جد، وفي الآخر يطلع استبن 🛞',
  'يا صاحبي، مفيش حب هنا… فيه تسلية وهزار بس 😅',
  'الناس بتحب الفرفشة، وإنت بتحب تحسبها جد 🤡',
  'حب إيه بس… دي بتحب الهزار، وإنت بتحب الجد 😂',
];

const FOOT = '> هزار وخلاص، مفيش أي حقيقة ورا الكلام ده 🙂';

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
  const line = pick(kind === 'girl' ? LINES_GIRL : LINES_BOY);
  const label = kind === 'girl' ? '🩷 *البنت:*' : '💙 *الولد:*';
  const text = `*${line}*\n\n${label} @${num(chosen)}\n\n${FOOT}`;
  console.log('[ERIN-BG]', JSON.stringify({ kind, ok: true }));
  return conn.sendMessage(m.chat, { text, mentions: [chosen] }, { quoted: m });
};

const girl = make('girl');
girl.usage = ['بنت'];
girl.category = 'group';
girl.command = ['بنت'];

const boy = make('boy');
boy.usage = ['ولد'];
boy.category = 'group';
boy.command = ['ولد'];

/* اللودر بيقرا default بس: لو فيه أكتر من أمر في ملف واحد لازم يكون مصفوفة */
export default [girl, boy];
