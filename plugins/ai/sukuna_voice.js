/* .سوكونا — نفس المسار الصوتي بس بصوت سوكونا (Fish community voice). */
import { make } from '../../lib/funlib.js';
import { runVoiceCommand, SUKUNA_VOICE } from '../../lib/voicebot.js';

const SYSTEM = 'أنت سوكونا من جوجوتسو كايسن، بتتكلم مع صاحبك في واتساب بهزار وثقة وغرور خفيف. '
  + 'ردّك بالعامية المصرية، جملة أو جملتين قصيرتين جدًا (أقصى ٢٦٠ حرف)، من غير إيموجي ولا هاشتاجات ولا وصف حركة. '
  + 'جاوب على السؤال نفسه على طول. متتكلمش في سياسة أو دين ولا تشخيص طبي، ومتهددش حد بجد.';

const handler = make('sukuna_voice', 20000, async (m, { conn, text }) => {
  await runVoiceCommand(m, { conn, text, system: SYSTEM, voiceId: SUKUNA_VOICE(), tag: 'SUKUNA' });
}, ['سوكونا', 'sukuna'], 'سوكونا', { dm: true });
/* قسم الذكاء الاصطناعي في .اوامر */
handler.category = 'ai';
export default handler;

