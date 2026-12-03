/* أوامر النسب (صفات): نفس القالب، نسبة ثابتة طول اليوم لكل شخص */
import { make, say, tag, pick, targetOf, hashN, dayKey, numOf } from './funlib.js';
export const traitCmd = ({ key, cmds, title, emoji, lines, verdicts, ms = 7000 }) => make(key, ms, async (m, { conn }) => {
  const w = targetOf(m);
  const p = hashN(m.chat + dayKey() + key + numOf(w), 101);
  const v = p >= 80 ? verdicts[0] : p >= 55 ? verdicts[1] : p >= 30 ? verdicts[2] : verdicts[3];
  await say(conn, m, `${emoji} *${title} ${tag(w)}*\n\nالنسبة: *${p}%*\n\n${pick(lines)}\n${v}\n\n_للهزار بس 🐦_`, [w]);
}, cmds);
