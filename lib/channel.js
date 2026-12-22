/* لينك القناة في مكان واحد: env الأول، وبعده الإعدادات، وبعده اللينك المعروف.
   أي مكان بيحتاج القناة (ترحيب، منيو، كارت) بياخده من هنا. */
export const channelUrl = () =>
  String(process.env.ERIN_CHANNEL_LINK || globalThis.erinChannelUrl || 'https://whatsapp.com/channel/0029Vb8xDV8A2pLCoK6KtH36').trim();

export const channelLine = () => `📢 قناتنا: ${channelUrl()}`;
