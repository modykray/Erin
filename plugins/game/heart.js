const handler = async (m) => {
  return m.reply(`💖 *أقرب 3 لقلب المطور إيرين:*

1️⃣ بيبو 🤍
2️⃣ ميمو 💙
3️⃣ شروق 💗

وواحد فيهم المطور بيحبه أوي أوي 😌 وهي كمان بتحبه...
*وهي عارفة نفسها* 🌹🐦`);
};
handler.command = ['قلب'];
handler.usage = ['قلب'];
handler.category = 'games';
export default handler;
