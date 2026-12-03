import { make, say, tag, pick, members } from '../../lib/funlib.js';
const ROLES = ['البطل اللي بيطلع في آخر لحظة 🦸', 'الشرير اللي بيضحك ضحكة طويلة 😈', 'الكومبارس اللي بيموت في أول ٥ دقايق 💀', 'صاحب البطل اللي بينصحه ومحدش بيسمعه 🙃', 'المخرج اللي بيقول "كتر خيرك، تاني" 🎬', 'اللي بيجيب الشاي للفريق ☕', 'الراوي اللي بيحكي القصة كلها وهو مش فاهمها 🎙️', 'اللي بيمسك الكاميرا وبيتصور في كل مشهد 📹'];
export default make('roles', 15000, async (m, { conn }) => {
  const pool = await members(conn, m);
  if (pool.length < 3) return;
  const cast = [...pool].sort(() => Math.random() - 0.5).slice(0, 5);
  const r = [...ROLES].sort(() => Math.random() - 0.5);
  const lines = cast.map((id, i) => `${tag(id)} — ${r[i]}`);
  await say(conn, m, `🎬 *توزيع أدوار فيلم الجروب*\n\n${lines.join('\n')}\n\n_الفيلم من إنتاج الجروب، والإيرادات هتتصرف على الشاي 🐦_`, cast);
}, ['دور', 'ادوار']);
