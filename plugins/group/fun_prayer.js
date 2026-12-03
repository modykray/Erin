/* صلاة: مواقيت النهاردة (نفس حساب الأذان: الإسكندرية / القاهرة / أسوان، طريقة 5، توقيت القاهرة) */
import { make, say } from '../../lib/funlib.js';
import { todayTimes, nextPrayer, to12 } from '../../system/adhan.js';
export default make('prayer', 10000, async (m, { conn }) => {
  const t = todayTimes();
  if (!t || !t.length) return m.reply('*⏳ مواقيت النهاردة لسه متجابتش، جرب بعد لحظة*');
  const lines = t[0].times.map((p, i) => {
    const cells = t.map((c) => to12(c.times[i]?.hhmm)).join(' — ');
    return `*${p.ar}:* ${cells}`;
  });
  const n = nextPrayer();
  const nxt = n ? `\n\n⏭️ الصلاة الجاية: *${n.ar}* — ${to12(n.hhmm)}` : '';
  await say(conn, m, `🕌 *مواقيت الصلاة النهاردة*\n_(${t.map((c) => c.ar).join(' / ')} — توقيت القاهرة)_\n\n${lines.join('\n')}${nxt}\n\n> الطريقة: رابطة العالم الإسلامي`);
}, ['صلاة', 'صلاه']);
