/* Gemini helper: مزود مجاني (المفتاح اللي إيرن جابه أصلاً) بديل لـ OpenAI */
const MODELS = () => [process.env.GEMINI_MODEL_FAST || 'gemini-flash-lite-latest', process.env.GEMINI_MODEL || 'gemini-3-flash-preview'];
export const geminiReady = () => !!process.env.GEMINI_API_KEY;
export const geminiText = async ({ system, user, json = false, maxTokens = 400, temperature = 0.7, timeout = 30000 } = {}) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  let lastErr = null;
  for (const model of MODELS()) {
    const t0 = Date.now();
    try {
      const body = {
        contents: [{ role: 'user', parts: [{ text: String(user || '') }] }],
        generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) },
      };
      if (system) body.systemInstruction = { parts: [{ text: String(system) }] };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
      });
      const d = await r.json().catch(() => null);
      const text = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (r.ok && text) return { text, model, ms: Date.now() - t0 };
      lastErr = new Error(`gemini ${model} ${r.status} ${(d?.error?.message || '').slice(0, 120)}`);
    } catch (e) { lastErr = new Error(`gemini ${model} ${e?.name || ''}: ${e?.message || ''}`.slice(0, 160)); }
    console.log('[ERIN-GEMINI]', lastErr?.message);
  }
  throw lastErr || new Error('gemini failed');
};
