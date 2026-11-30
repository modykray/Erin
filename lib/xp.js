import { getUserOf } from './member.js';
import levelCheck from '../plugins/bank/level.js';

/* نقط الألعاب -> نقط بروفايل حقيقية (وبيعلن الترقية فورًا لو عدّى حد) */
export async function awardXp(conn, m, jid, amount, opts = {}) {
  const n = Math.floor(Number(amount) || 0);
  if (!n) return null;
  const cookies = Math.floor(Number(opts.cookies) || 0);
  try {
    const { key, user } = await getUserOf(conn, m, jid);
    const before = Number(user.level || 0);
    user.xp = Math.max(0, Number(user.xp || 0) + n);
    if (cookies) user.cookies = Math.max(0, Number(user.cookies || 0) + cookies);
    const fake = { ...(m || {}), sender: key, chat: m?.chat };
    try { await levelCheck(fake, { conn }); } catch (e) { console.log('[ERIN-XP] level check failed:', e?.message); }
    const after = Number(user.level || 0);
    console.log('[ERIN-XP]', JSON.stringify({ key, amount: n, cookies, xp: user.xp, before, after, label: opts.label || '' }));
    return { key, user, xp: user.xp, level: after, levelUp: after > before };
  } catch (e) {
    console.log('[ERIN-XP] failed:', e?.message);
    return null;
  }
}

export default awardXp;
