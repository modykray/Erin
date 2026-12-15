/* Groq — مزوّد نص رسمي (OpenAI-compatible). المفتاح من lib/keys.js، مش في الكود ولا اللوج.
   بيرجّع نص أو يرمي خطأ واضح. مفيش أي تخزين لرسايل. */
import { getKey } from './keys.js';

const BASE = 'https://api.groq.com/openai/v1';
export const groqReady = () => !!getKey('groq');

const req = async (path, opts = {}) => {
  const key = getKey('groq');
  if (!key) throw new Error('no key');
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), opts.timeout || 30000);
  try {
    const r = await fetch(BASE + path, {
      method: opts.method || 'GET',
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ac.signal
    });
    const text = await r.text();
    if (!r.ok) {
      const e = new Error('groq ' + r.status);
      e.status = r.status;
      e.detail = text.slice(0, 200);
      throw e;
    }
    return text ? JSON.parse(text) : {};
  } finally { clearTimeout(t); }
};

export const listModels = async () => {
  const d = await req('/models', { timeout: 20000 });
  return (d?.data || []).map((m) => m.id).filter(Boolean);
};

export const groqChat = async ({ system, user, model, maxTokens = 500, temperature = 0.6, timeout = 30000 }) => {
  const m = model || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: String(user || '') });
  const d = await req('/chat/completions', { method: 'POST', timeout, body: { model: m, messages, max_tokens: maxTokens, temperature } });
  const text = d?.choices?.[0]?.message?.content || '';
  return { text: String(text).trim(), model: d?.model || m };
};
