import { make, say, tag, pick, members } from '../../lib/funlib.js';
export default make('who', 8000, async (m, { conn, text }) => {
  const q = String(text || '').trim().replace(/[؟?]+$/, '');
  const pool = await members(conn, m);
  if (!pool.length) return;
  const w = pick(pool);
  await say(conn, m, `🎯 *مين ${q || 'هو اللي في دماغي'}؟*\n\nالإجابة: ${tag(w)} 😎\n${pick(['ومفيش نقاش', 'والكل عارف', 'بالإجماع', 'ومش هنقول ليه 🤫'])}`, [w]);
}, ['مين']);
