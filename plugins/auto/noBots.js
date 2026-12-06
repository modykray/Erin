/* جروبات مستثناة من البوتات الفرعية.
   القايمة بقت من env باسم ERIN_NOBOTS_GROUPS (أرقام جروبات مفصولة بفاصلة).
   لو مش متظبطة، مفيش أي استثناء. */
const GROUPS = new Set(
  String(process.env.ERIN_NOBOTS_GROUPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

export default async function before(m, { bot }) {
    if (!GROUPS.size) return false;
    if (bot.isSubBot && GROUPS.has(m.chat)) return true;
    return false;
}
