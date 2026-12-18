/* .صنع — تجهيز طلب الأغنية من نص المستخدم:
   - فاضي → ستايل عشوائي وكلمات يكتبها الموديل (sample_mode)
   - كلمة ستايل لوحدها (حزين/رومانسي/مهرجان/راب) → نفس الحكاية بالستايل ده
   - أي نص تاني → النص هو الكلمات
   المزوّد نفسه في provider.js، والحد في limit.js. */
import { pickStyle, randomStyle, DEFAULT_STYLE, styleKeys } from './styles.js';
import { generate, isConfigured } from './provider.js';

export { styleKeys };

const MAX_LYRICS = 1200;
/* المساحة بتحجز ٦٠ ثانية كوتة للنداء، وأطول من كده مش مسموح */
export const MAX_DURATION = () => Math.max(10, Math.min(60, Number(process.env.SONG_MAX_DURATION || 60)));
const dur = (v) => Math.min(MAX_DURATION(), Math.max(10, Number(v || 45)));

export const buildRequest = (text, { rnd = Math.random } = {}) => {
  const raw = String(text || '').trim();
  if (!raw) {
    const st = randomStyle(rnd);
    return {
      mode: 'random',
      style: st.key,
      mood: st.mood,
      body: {
        sample_mode: true,
        sample_query: st.caption + ', arabic vocals',
        vocal_language: 'ar',
        audio_format: 'mp3',
        audio_duration: dur(st.duration),
        bpm: st.bpm,
        batch_size: 1,
        thinking: true,
      },
    };
  }
  const st = pickStyle(raw);
  if (st) {
    return {
      mode: 'style',
      style: st.key,
      mood: st.mood,
      body: {
        sample_mode: true,
        sample_query: st.caption + ', arabic vocals',
        vocal_language: 'ar',
        audio_format: 'mp3',
        audio_duration: dur(st.duration),
        bpm: st.bpm,
        batch_size: 1,
        thinking: true,
      },
    };
  }
  return {
    mode: 'lyrics',
    style: 'custom',
    mood: DEFAULT_STYLE.mood,
    body: {
      prompt: DEFAULT_STYLE.caption,
      lyrics: raw.slice(0, MAX_LYRICS),
      use_format: true,
      vocal_language: 'ar',
      audio_format: 'mp3',
      audio_duration: dur(DEFAULT_STYLE.duration),
      batch_size: 1,
      thinking: true,
    },
  };
};

/* كابشن قصير للرسالة اللي بتتبعت مع الأغنية */
export const captionFor = (req, metas = {}) => {
  const parts = ['🎵 أغنية'];
  if (req.mood && req.mood !== 'عادي') parts.push(req.mood);
  if (req.mode === 'lyrics') parts.push('من كلماتك');
  const bits = [];
  if (metas.bpm) bits.push(`${Math.round(Number(metas.bpm))} BPM`);
  if (metas.duration) bits.push(`${Math.round(Number(metas.duration))} ثانية`);
  return parts.join(' · ') + (bits.length ? `\n${bits.join(' · ')}` : '');
};

export const makeSong = async (text, deps = {}) => {
  if (!isConfigured(deps.env || process.env)) {
    const e = new Error('not-configured');
    e.code = 'not-configured';
    throw e;
  }
  const req = buildRequest(text, deps);
  const out = await generate(req.body, deps);
  return { ...out, request: req, caption: captionFor(req, out.metas) };
};
