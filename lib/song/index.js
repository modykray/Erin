/* .صنع — تجهيز طلب الأغنية من نص المستخدم:
   - فاضي → ستايل عشوائي وكلمات يكتبها الموديل (sample_mode)
   - كلمة ستايل لوحدها (حزين/رومانسي/مهرجان/راب) → نفس الحكاية بالستايل ده
   - أي نص تاني → النص هو الكلمات
   المزوّد نفسه في provider.js، والحد في limit.js. */
import { pickStyle, randomStyle, DEFAULT_STYLE, styleKeys } from './styles.js';
import { generate, isConfigured } from './provider.js';
import { writeLyrics, fallbackLyrics } from './lyrics.js';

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
      fallbackLyrics: fallbackLyrics(st.mood),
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
      fallbackLyrics: fallbackLyrics(st.mood),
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

/* الستايل العشوائي/المطلوب محتاج كلمات: المساحة بتاخد caption + lyrics صريحين،
   فبنكتب الكلمات الأول (موديل) وبنبعت الاتنين. لو الموديل وقع، بنستخدم كلمات جاهزة
   من غير ما نحرق كوتة على أغنية من غير كلام. */
export const withLyrics = async (req, { writeLyricsFn = writeLyrics, log = console.log } = {}) => {
  if (req.mode === 'lyrics') return req;
  let lyrics = '';
  try {
    lyrics = await writeLyricsFn(req);
    log('[ERIN-MAKE] lyrics', JSON.stringify({ via: 'model', chars: lyrics.length }));
  } catch (e) {
    lyrics = '';
    log('[ERIN-MAKE] lyrics', JSON.stringify({ via: 'fallback', why: String(e?.message || e).slice(0, 40) }));
  }
  if (!lyrics) lyrics = req.fallbackLyrics || '';
  const body = { ...req.body, lyrics };
  delete body.sample_mode;
  delete body.sample_query;
  body.prompt = req.body.sample_query || body.prompt || '';
  body.use_format = false;
  return { ...req, lyricsVia: lyrics ? 'ready' : 'none', body };
};

export const makeSong = async (text, deps = {}) => {
  if (!isConfigured(deps.env || process.env)) {
    const e = new Error('not-configured');
    e.code = 'not-configured';
    throw e;
  }
  const base = buildRequest(text, deps);
  const req = await withLyrics(base, deps);
  const out = await generate(req.body, deps);
  return { ...out, request: req, caption: captionFor(req, out.metas) };
};
