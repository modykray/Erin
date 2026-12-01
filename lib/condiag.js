/* تشخيص الاتصال: عدد محدود من الأحداث، بيانات مُعدَّدة فقط — من غير أي نص حر أو أسرار */
const STATES = new Set(['open', 'close', 'connecting']);
const NAMES = new Set(['Boom', 'Error', 'TypeError', 'DisconnectReason']);
const STATUS_LABEL = { 401: 'logged_out', 403: 'forbidden', 405: 'unknown_405', 408: 'connection_lost', 411: 'multidevice_mismatch', 428: 'connection_closed', 440: 'connection_replaced', 500: 'bad_session', 503: 'unavailable_service', 515: 'restart_required' };
const TAG = /^[a-z0-9_.:-]{1,32}$/i;

const label = (code) => (Number.isFinite(code) ? (STATUS_LABEL[code] || 'code_' + code) : null);
const tag = (v) => (typeof v === 'string' && TAG.test(v) ? v : null);

export function installConnDiag(client, { maxEvents = 20, maxMs = 10 * 60 * 1000 } = {}) {
  const started = Date.now();
  let sent = 0, done = false, attached = null;

  const emit = (row) => {
    if (done) return;
    if (sent >= maxEvents || Date.now() - started >= maxMs) { done = true; return; }
    sent++;
    try { console.log('[ERIN-CONNDIAG]', JSON.stringify(row)); } catch {}
    if (sent >= maxEvents) done = true;
  };

  const attach = (sock) => {
    if (done || !sock || sock === attached || !sock.ev?.on) return;
    attached = sock;
    try {
      sock.ev.on('connection.update', (u) => {
        const err = u?.lastDisconnect?.error;
        const code = err?.output?.statusCode;
        emit({
          conn: STATES.has(u?.connection) ? u.connection : null,
          status: Number.isFinite(code) ? code : null,
          label: label(code),
          name: NAMES.has(err?.name) ? err.name : (err ? 'other' : null),
          tag: tag(err?.data?.reason) || tag(err?.data?.content?.reason),
        });
      });
      console.log('[ERIN-CONNDIAG] attached', JSON.stringify({ maxEvents, maxMs }));
    } catch (e) { console.log('[ERIN-CONNDIAG] attach failed', e?.name || 'error'); }
  };

  /* اللصق بيحصل لحظة ما المكتبة تسند this.sock — يعني قبل أول close */
  try {
    let cur = client.sock;
    Object.defineProperty(client, 'sock', {
      configurable: true,
      enumerable: true,
      get() { return cur; },
      set(v) { cur = v; attach(v); },
    });
    if (cur) attach(cur);
  } catch (e) {
    console.log('[ERIN-CONNDIAG] defineProperty failed', e?.name || 'error');
  }

  /* شبكة أمان: لو الخاصية مش قابلة للتعريف، نلحق بالـ sock بسرعة */
  const poll = setInterval(() => {
    if (done) { clearInterval(poll); return; }
    attach(client?.sock);
    if (Date.now() - started >= maxMs) { done = true; clearInterval(poll); }
  }, 250);
  if (poll.unref) poll.unref();

  return { stop: () => { done = true; clearInterval(poll); }, stats: () => ({ sent, done }) };
}
