/* كروت تليجرام: نص بإطار + أزرار inline. براندنج إيرن بالكامل، مفيش أي اسم أو شعار تاني. */

export const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const LINE = '━━━━━━━━━━━━━━━';

export const BTN = {
  newAccount: { text: '➕ ربط حساب جديد', callback_data: 'new' },
  accounts: { text: '📱 حساباتي', callback_data: 'accounts' },
  home: { text: '⬅️ الرئيسية', callback_data: 'home' },
  video: (url) => ({ text: '🎬 شرح التنصيب بالفيديو', url }),
  copy: (code) => ({ text: `🔑 نسخ الكود: ${code}`, copy_text: { text: String(code) } }),
};

export const homeText = ({ botName = 'Erin' } = {}) =>
  `🐦 <b>${esc(botName)}</b>\n${LINE}\n\n` +
  `أهلاً بيك 👋\n` +
  `ابعت رقم واتسابك بالكود الدولي (مثال: <code>201554302724</code>) ` +
  `وأنا هبعتلك كود الربط على طول.\n\n` +
  `من هنا كمان: حساباتك المربوطة، أو شرح التنصيب بالفيديو.`;

export const pairText = ({ phone, code, botName = 'Erin' }) =>
  `╭━━━ 🔐 <b>كود الربط</b> ━━━╮\n` +
  `┃\n` +
  `┃ 📱 <b>الرقم:</b> <code>${esc(phone)}</code>\n` +
  `┃\n` +
  `┃ 🔑 <b>الكود:</b> <code>${esc(code)}</code>\n` +
  `┃\n` +
  `╰━━━━━━━━━━━━━━━━━╯\n\n` +
  `📲 <b>الخطوات:</b>\n` +
  `1️⃣ اضغط زرار نسخ الكود تحت\n` +
  `2️⃣ افتح واتساب ← الإعدادات ← الأجهزة المرتبطة\n` +
  `3️⃣ اضغط «ربط جهاز»\n` +
  `4️⃣ اختار «الربط برقم الهاتف» بدلًا من ذلك\n` +
  `5️⃣ الصق الكود وأكّد ✅\n\n` +
  `⏳ <i>الكود صالح لوقت قصير، اربط بسرعة.</i>\n` +
  `> ${esc(botName)}`;

export const successText = ({ phone, commands = [], botName = 'Erin' }) =>
  `✅ <b>تم الاتصال بنجاح</b>\n${LINE}\n\n` +
  `📱 <b>الرقم:</b> <code>${esc(phone)}</code>\n` +
  `> البوت جاهز للاستخدام الآن\n\n` +
  (commands.length ? `🧩 <b>أوامر سريعة:</b>\n${commands.map((c) => `• <code>${esc(c)}</code>`).join('\n')}\n\n` : '') +
  `> ${esc(botName)}`;

export const closedText = ({ phone, botName = 'Erin' }) =>
  `📕 <b>SESSION CLOSED</b>\n${LINE}\n\n` +
  `📱 <code>${esc(phone)}</code>\n\n` +
  `تم تسجيل خروج الحساب.\n` +
  `الجلسات الأخرى لم تتأثر.\n\n` +
  `> ${esc(botName)}`;

export const accountsText = ({ rows = [], botName = 'Erin' }) => {
  if (!rows.length) return `📱 <b>حساباتي</b>\n${LINE}\n\nمفيش أي حساب مربوط من تليجرام لحد الآن.\n\n> ${esc(botName)}`;
  const lines = rows.map((r) => {
    const dot = r.state === 'connected' ? '🟢' : r.state === 'closed' ? '🔴' : '🟡';
    const label = r.state === 'connected' ? 'متصل' : r.state === 'closed' ? 'مقفول' : 'لسه بيتربط';
    return `${dot} <code>${esc(r.phone)}</code> — ${label}`;
  });
  return `📱 <b>حساباتي</b>\n${LINE}\n\n${lines.join('\n')}\n\n> ${esc(botName)}`;
};

export const failText = ({ phone, why, botName = 'Erin' }) =>
  `❌ <b>الربط ماكتملش</b>\n${LINE}\n\n` +
  (phone ? `📱 <code>${esc(phone)}</code>\n\n` : '') +
  `${esc(why)}\n\n` +
  `> ${esc(botName)}`;

export const busyText = ({ botName = 'Erin' }) =>
  `⏳ <b>في تنصيب شغال دلوقتي</b>\n${LINE}\n\nاستنى شوية وجرب تاني.\n\n> ${esc(botName)}`;

export const rateText = ({ why, botName = 'Erin' }) =>
  `🚦 <b>استنى شوية</b>\n${LINE}\n\n${esc(why)}\n\n> ${esc(botName)}`;

/* ---------- لوحات الأزرار ---------- */

const videoRow = (videoUrl) => (videoUrl ? [{ text: BTN.video(videoUrl).text, url: videoUrl }] : []);

export const homeKeyboard = ({ videoUrl } = {}) => ({
  inline_keyboard: [
    [BTN.newAccount],
    [BTN.accounts],
    ...(videoRow(videoUrl).length ? [videoRow(videoUrl)] : []),
  ],
});

export const pairKeyboard = ({ code, videoUrl } = {}) => ({
  inline_keyboard: [
    [BTN.copy(code)],
    ...(videoRow(videoUrl).length ? [videoRow(videoUrl)] : []),
    [BTN.home],
  ],
});

export const successKeyboard = ({ videoUrl } = {}) => ({
  inline_keyboard: [[BTN.accounts], ...(videoRow(videoUrl).length ? [videoRow(videoUrl)] : []), [BTN.home]],
});

export const closedKeyboard = () => ({ inline_keyboard: [[BTN.newAccount], [BTN.accounts]] });

export const accountsKeyboard = ({ videoUrl } = {}) => ({
  inline_keyboard: [[BTN.newAccount], ...(videoRow(videoUrl).length ? [videoRow(videoUrl)] : []), [BTN.home]],
});
