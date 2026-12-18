/* تست: نفس كارت .بينج الفخم (صورة + ONLINE + البنج + الزرارين) */
import { sendPingCard } from './ping.js';

const handler = async (m, ctx) => sendPingCard(m, ctx);
handler.usage = ['تست'];
handler.category = 'info';
handler.command = ['تست', 'test'];
export default handler;
