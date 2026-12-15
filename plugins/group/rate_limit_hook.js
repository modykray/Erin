/* هوك الحد: بيعدّ أوامر كل عضو في الجروبات المفعّلة بس، ويسيب رسالة تنبيه واحدة كل دقيقة. */
import { check } from '../../lib/ratelimit.js';

export default async function before(m) {
  try {
    const chat = m.chat || m.key?.remoteJid;
    if (!chat || !String(chat).endsWith('@g.us')) return false;
    const body = String(m.body || m.text || '').trim();
    if (!/^[./!]/.test(body)) return false;
    const r = check(chat, m.sender);
    if (r.allowed) return false;
    if (r.notice) {
      try {
        await m.reply(`⏱️ *استنى شوية*\n> الحد ${r.limit} أمر في الدقيقة. جرّب تاني بعد شويّة.`);
      } catch {}
    }
    console.log('[ERIN-RL] block', JSON.stringify({ chat, count: r.count, limit: r.limit }));
    return true;
  } catch (e) {
    console.error('[ERIN-RL] hook', e?.message);
    return false;
  }
}
