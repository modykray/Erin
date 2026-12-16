/* .ايرين — مساعد صوتي: سؤال مكتوب أو فويس نوت، والرد فويس نوت واحد بصوت إيرين.
   الصوت: Fish s3-pro-free + reference_id (community voice)، وفولباك صوت افتراضي وبعده Google TTS، وبعدهم نص. */
import { make } from '../../lib/funlib.js';
import { runVoiceCommand, ERIN_VOICE } from '../../lib/voicebot.js';

const SYSTEM = 'أنت إيرين، مساعد مصري دمه خفيف بيرد على أسئلة الناس في واتساب. '
  + 'ردّك بالعامية المصرية، جملة أو جملتين قصيرتين جدًا (أقصى ٢٦٠ حرف)، من غير إيموجي ولا هاشتاجات ولا وصف حركة، '
  + 'ومفيش مقدمات زي "أكيد" أو "سؤال جميل". جاوب على السؤال نفسه على طول. '
  + 'لو السؤال مش واضح اسأله سؤال توضيحي قصير. متتكلمش في سياسة أو دين أو تشخيص طبي.';

const handler = make('erin_voice', 20000, async (m, { conn, text }) => {
  await runVoiceCommand(m, { conn, text, system: SYSTEM, voiceId: ERIN_VOICE(), tag: 'ERIN' });
}, ['ايرين', 'ايرن', 'erin'], 'ايرين', { dm: true });
/* قسم الذكاء الاصطناعي في .اوامر */
handler.category = 'ai';
export default handler;

