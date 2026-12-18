/* تنزيل صوت Suno من غير حساب ومن غير ما ناكل داونلود:
   الملف suno_audio_impl.cjs هو نفس المسار اللي اتراجع من مشروع qxb3/suno-downloader
   (AES-GCM على المفاتيح + AES-CTR على الصوت) ومتروك زي ما هو عشان يفضل مرجعه واضح.
   هنا بس بنلفّه: بنفك التشفير بالـimpl وبنحوّل m4a → mp3 بـffmpeg-static (مش ffmpeg النظام،
   لأن الحاوية عندها ffmpeg-static بس). */
import { createRequire } from 'node:module';
import { toMp3 } from './convert.js';

const require = createRequire(import.meta.url);

const loadImpl = () => {
  const m = require('./suno_audio_impl.cjs');
  if (!m || typeof m.clipInfo !== 'function' || typeof m.decryptClip !== 'function') throw new Error('suno impl missing');
  return m;
};

export const clipIdOf = (clip) => {
  if (!clip) return '';
  if (typeof clip === 'string') return clip.trim();
  return String(clip.id || clip.clipId || clip.clip_id || '').trim();
};

/* downloadClipAudio(clip, {env, fetchImpl, impl}) → {buf, info}
   clip: معرّف المقطع أو الكائن اللي جاي من سونو. مفيش أي كوكيز ولا توكن ولا كريدت. */
export const downloadClipAudio = async (clip, { impl = null, bitrate = '128k', convert = toMp3 } = {}) => {
  const id = clipIdOf(clip);
  if (!id) { const e = new Error('no-clip-id'); e.code = 'no-clip-id'; throw e; }
  const lib = impl || loadImpl();
  const info = await lib.clipInfo(id);
  const media = (info?.media_urls || [])[0];
  const m4a = await lib.decryptClip(id, media && media.url);
  if (!m4a?.length) { const e = new Error('download-empty'); e.code = 'download-empty'; throw e; }
  const mp3 = await convert(m4a, { bitrate });
  return { buf: mp3, info };
};

export default downloadClipAudio;
