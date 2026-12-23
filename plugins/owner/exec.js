export default {
  /* أوامر المالك مبتشتغلش على بوت فرعي (نفس العملية ونفس نظام الأوامر). */
  noSub: true,
  command: ["$"],
  description: "تنفيذ أمر في السيرفر (للمطور فقط)",
  category: "owner",
  usage: ["$"],
  owner: true,
  usePrefix: false,
  async execute(m, { text }) {
    if (!text || !String(text).trim()) return m.reply('اكتب الأمر بعد العلامة، مثال:\n.$ node -v');
    try { await m.react("⚡"); } catch {}
    try {
      const { execSync } = await import('child_process');
      /* مهلة 20 ثانية عشان الأمر ما يعلّقش البوت، والمخرجات بتتقص عشان الرسالة تتبعت */
      const out = execSync(String(text), { encoding: 'utf-8', timeout: 20000, maxBuffer: 8 * 1024 * 1024 });
      try { await m.react("🟢"); } catch {}
      return m.reply(String(out || '(مفيش مخرجات)').slice(0, 3500));
    } catch (error) {
      try { await m.react("🔴"); } catch {}
      const msg = String(error?.stderr || error?.message || 'فشل').slice(0, 3500);
      return m.reply(msg);
    }
  }
}
