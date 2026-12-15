/* طابور تنفيذ محدود للأوامر التقيلة.
   الهدف: الأمر التقيل ميزوّقش البوت لباقي الناس — حد لتزامن، حد لطول الطابور، مهلة لكل شغل،
   وعدالة بين الجروبات (دور بين الجروبات مش First-Come-First-Served).
   كله في الذاكرة، مفيش أي تخزين دائم ولا أي محتوى رسايل. مقفول افتراضياً بـERIN_CMD_QUEUE. */

export const DEFAULTS = {
  maxConcurrent: 2,      /* عدد الأوامر التقيلة اللي بتشتغل في نفس الوقت */
  maxQueue: 12,          /* أقصى عدد مستني — فوقه بنرفض بأدب */
  timeoutMs: 25000,      /* مهلة الشغل الواحد */
  perChatConcurrent: 1,  /* جروب واحد ميعملش شغلين تقيلين في نفس الوقت */
};

export const createQueue = (opts = {}) => {
  const cfg = { ...DEFAULTS, ...opts };
  const chats = new Map();   /* chat -> [jobs] */
  const running = new Map(); /* chat -> عدد الشغل الشغال */
  const stats = { started: 0, done: 0, failed: 0, timedOut: 0, rejected: 0, maxWaitMs: 0, total: 0 };
  let active = 0;
  let seq = 0;

  const queued = () => {
    let n = 0;
    for (const q of chats.values()) n += q.length;
    return n;
  };

  /* عدالة دورية: بنخدم الجروب اللي اتخدم أقل من غيره، مش اللي جه الأول */
  const lastServed = new Map();
  let serveSeq = 0;

  const pickNext = () => {
    let best = null;
    let bestKey = Infinity;
    for (const [chat, q] of chats) {
      if (!q.length) continue;
      if ((running.get(chat) || 0) >= cfg.perChatConcurrent) continue;
      const k = lastServed.has(chat) ? lastServed.get(chat) : -1;
      if (k < bestKey) { bestKey = k; best = chat; }
    }
    if (!best) return null;
    lastServed.set(best, ++serveSeq);
    return chats.get(best).shift();
  };

  const pump = () => {
    while (active < cfg.maxConcurrent) {
      const job = pickNext();
      if (!job) return;
      active++;
      running.set(job.chat, (running.get(job.chat) || 0) + 1);
      const waited = Date.now() - job.enqueuedAt;
      if (waited > stats.maxWaitMs) stats.maxWaitMs = waited;
      stats.started++;
      stats.total++;
      let timer = null;
      const timeout = new Promise((_, rej) => {
        timer = setTimeout(() => rej(Object.assign(new Error('queue-timeout'), { code: 'ETIMEOUT' })), cfg.timeoutMs);
      });
      Promise.race([Promise.resolve().then(job.fn), timeout])
        .then((v) => { stats.done++; job.resolve(v); })
        .catch((e) => {
          if (e?.code === 'ETIMEOUT') stats.timedOut++; else stats.failed++;
          job.reject(e);
        })
        .finally(() => {
          clearTimeout(timer);
          active--;
          const left = (running.get(job.chat) || 1) - 1;
          if (left <= 0) running.delete(job.chat); else running.set(job.chat, left);
          pump();
        });
    }
  };

  /* بيرجّع { ok:true, promise } أو { ok:false, reason } لو الطابور مليان */
  const push = (chat, fn) => {
    if (queued() >= cfg.maxQueue) { stats.rejected++; return { ok: false, reason: 'busy' }; }
    const key = String(chat || '');
    if (!chats.has(key)) chats.set(key, []);
    chats.get(key).push({ id: ++seq, chat: key, fn, enqueuedAt: Date.now(), resolve: null, reject: null });
    const item = chats.get(key)[chats.get(key).length - 1];
    const promise = new Promise((resolve, reject) => { item.resolve = resolve; item.reject = reject; });
    pump();
    return { ok: true, promise };
  };

  return { push, config: cfg, snapshot: () => ({ ...stats, active, queued: queued(), chats: chats.size }) };
};

/* ===== قياس: كم كل أمر بياخد وقت فعلاً ===== */
const buckets = new Map(); /* cmd -> { n, total, max, over1s, over5s } */
export const recordTiming = (cmd, ms) => {
  const k = String(cmd || 'unknown');
  const b = buckets.get(k) || { n: 0, total: 0, max: 0, over1s: 0, over5s: 0 };
  b.n++; b.total += ms; if (ms > b.max) b.max = ms;
  if (ms > 1000) b.over1s++;
  if (ms > 5000) b.over5s++;
  if (buckets.size < 400 || buckets.has(k)) buckets.set(k, b);
};

export const timingSnapshot = ({ min = 1, sortBy = 'total' } = {}) => {
  const out = [];
  for (const [cmd, b] of buckets) {
    if (b.n < min) continue;
    out.push({ cmd, n: b.n, avgMs: Math.round(b.total / b.n), maxMs: b.max, over1s: b.over1s, over5s: b.over5s });
  }
  out.sort((a, b) => (sortBy === 'max' ? b.maxMs - a.maxMs : b.total - a.total));
  return out;
};

export const resetTiming = () => buckets.clear();

/* قائمة مبدئية للأوامر التقيلة — تتظبط بالقياس الحقيقي بعد أول تشغيل */
export const HEAVY_DEFAULT = new Set([
  'ارسم', 'فلاتر', 'فلتر', 'قص', 'دمج', 'pdf', 'توجيف', 'توصوت', 'tomp3', 'اغنية', 'يوتيوب',
  'تحميل', 'انمي', 'تفسير', 'talkhis', 'شرح', 'تلخيص', 'ai', 'جيمناي', 'gemini', 'سؤال',
]);

/* ===== ربط اختياري بالبوت =====
   القياس: هوك قبل الأمر + معالج بعد الأمر — من غير أي تغيير في تسجيل الأوامر.
   الطابور: بيشتغل بس لو ERIN_CMD_QUEUE مفعّل، وبيلف الأوامر التقيلة المحددة بس. */

export const wrapCommandFunction = (fn, { queue, heavy, enabled, record = recordTiming } = {}) => {
  if (typeof fn !== 'function') return null;
  if (fn.__erinQueueWrapped) return fn;
  const names = Array.isArray(fn.command) ? fn.command.map(String) : [String(fn.command || '')];
  const isHeavy = !!enabled && names.some((x) => heavy && heavy.has(x));

  const wrapped = async (m, ...rest) => {
    const t0 = Date.now();
    try {
      if (!isHeavy) return await fn(m, ...rest);
      const res = queue.push(String(m?.chat || 'unknown'), () => fn(m, ...rest));
      if (!res.ok) {
        try { await m?.reply?.('*⏳ في شغل تاني شغال دلوقتي*\n> جرّب تاني بعد لحظة.'); } catch {}
        return undefined;
      }
      return await res.promise;
    } finally {
      try { record(names[0], Date.now() - t0); } catch {}
    }
  };
  for (const k of Object.keys(fn)) { try { wrapped[k] = fn[k]; } catch {} }
  wrapped.command = fn.command;
  wrapped.__erinQueueWrapped = true;
  wrapped.__erinOrig = fn;
  return wrapped;
};

/* القياس على كل الأوامر من غير أي لمس للتسجيل */
export const installMetrics = ({ cs, record = recordTiming } = {}) => {
  if (!cs || !Array.isArray(cs.beforeHandlers) || !Array.isArray(cs.afterHandlers)) return false;
  const starts = new Map();
  cs.beforeHandlers.push(async (m) => {
    try { const id = m?.key?.id || m?.id; if (id) starts.set(id, Date.now()); } catch {}
    return false;
  });
  cs.afterHandlers.push(async (m, info) => {
    try {
      const id = m?.key?.id || m?.id;
      const t0 = id ? starts.get(id) : 0;
      if (t0) { starts.delete(id); const cmd = info?.command; record(Array.isArray(cmd) ? cmd[0] : (cmd || 'unknown'), Date.now() - t0); }
      if (starts.size > 2000) starts.clear();
    } catch {}
  });
  return true;
};

/* لو الطابور مقفول: مفيش أي إعادة تسجيل ومفيش أي تغيير */
export const installQueue = ({ client, queue, heavy, enabled } = {}) => {
  const out = { enabled: !!enabled, wrapped: [], skipped: 0 };
  if (!enabled || !client || typeof client.getAllCommands !== 'function' || !queue) return out;
  const all = client.getAllCommands() || [];
  for (const fn of all) {
    if (typeof fn !== 'function') { out.skipped++; continue; }
    const names = Array.isArray(fn.command) ? fn.command.map(String) : [String(fn.command || '')];
    if (!names.some((n) => heavy && heavy.has(n))) { out.skipped++; continue; }
    const wrapped = wrapCommandFunction(fn, { queue, heavy, enabled });
    if (!wrapped || wrapped === fn) { out.skipped++; continue; }
    try {
      if (typeof client.unregisterCommand === 'function') client.unregisterCommand(names[0]);
      client.registerCommand(wrapped);
      out.wrapped.push(names[0]);
    } catch (e) {
      console.log('[ERIN-Q] re-register failed', names[0], String(e?.message || e).slice(0, 80));
      out.skipped++;
    }
  }
  return out;
};
