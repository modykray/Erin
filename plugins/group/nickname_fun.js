/* اسم: لقب مضحك عشوائي لعضو (بمنشن أو رد، ومن غير هدف للكاتب نفسه) */
const numOf = (j) => String(j || '').split(':')[0].split('@')[0];
const TITLES = [
  'ملك النوم 😴', 'وزير الرغي 🗣️', 'سلطان الأكل 🍗', 'قائد الفرقة المتأخرة ⏰', 'خبير تعطيل المشاريع 🛠️',
  'دكتور الهزار 🩺', 'أمير الصامتين 🤐', 'نجم السهر 🌙', 'رئيس نادي الكسالى 🛋️', 'مهندس الأعذار 📐',
  'بطل الستيكرات 🎭', 'عمدة الجروب 🏛️', 'صائد الرسايل المقروءة 👀', 'شيخ الغايبين 🕌', 'مدير العلاقات العامة 📞',
  'فيلسوف آخر الليل 🤔', 'باشا الجروب 👑', 'صاحب أطول قعدة على الموبايل 📱', 'كبير مشجعي أي حاجة 📣', 'الحمامة الزاجلة 🕊️',
  'خبير نصايح من غير ما حد يسأل 💡', 'أسطورة الريأكشنات 😂', 'سفير الفضفضة 🎤', 'جوكر الشلة 🃏', 'حارس الجروب الليلي 🔦',
];
const cd = new Map();
const handler = async (m, { conn }) => {
  const last = cd.get(m.chat) || 0;
  if (Date.now() - last < 6000) return;
  cd.set(m.chat, Date.now());
  const who = m.quoted?.sender || m.mentionedJid?.[0] || m.sender;
  const t = TITLES[Math.floor(Math.random() * TITLES.length)];
  await conn.sendMessage(m.chat, { text: `🎖️ لقب @${numOf(who)} النهاردة:\n*${t}*\n\n_للهزار بس 🐦_`, mentions: [who] }, { quoted: m });
};
handler.usage = ['اسم'];
handler.category = 'group';
handler.command = ['اسم'];
export default handler;
