/* .بيت — تقرير للمالك في الخاص بس: الاتصال الأساسي (وأي بوت فرعي متصل)،
   جروبات كل واحد فيهم، وهل لينك الدعوة متاح ولا لأ.
   غير المالك: مفيش أي رد خالص. جوه الجروب: رفض قصير من غير أي بيانات. */
import { politeError } from '../../lib/err_reply.js';
import { collectFrom, formatReport, subInstances } from '../../lib/bayt.js';

const isOwnerOnly = (m) => {
  try { if (typeof globalThis.erinIsOwnerMsg === 'function' && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  return m?.isOwner === true;
};

const run = async (m, { conn }) => {
  if (!isOwnerOnly(m)) return;
  const dm = !String(m.chat || '').endsWith('@g.us');
  if (!dm) return m.reply('*الأمر ده في الخاص بس* 🔒').catch(() => {});
  try {
    const instances = [];
    try {
      instances.push(await collectFrom({ sock: conn, label: 'الاتصال الأساسي' }));
    } catch (e) { console.error('[ERIN-ERR] bayt main', e?.message); }

    const subs = subInstances(global.subBots);
    for (const s of subs.live) {
      if (!s.sock) continue;
      try {
        instances.push(await collectFrom({ sock: s.sock, label: `بوت فرعي${s.phone ? '' : ' (بدون رقم)'}`, connected: true }));
      } catch (e) { console.error('[ERIN-ERR] bayt sub', e?.message); }
    }
    if (!instances.length) return m.reply('*مفيش اتصال قادر أقرأ منه دلوقتي* 🏠').catch(() => {});

    const text = formatReport(instances, { subTotal: subs.total, subConnected: subs.connected });
    console.log('[ERIN-BAYT]', JSON.stringify({ inst: instances.length, groups: instances.reduce((a, i) => a + i.groups.length, 0), subs: subs.total, subOn: subs.connected }));
    await conn.sendMessage(m.chat, { text }, { quoted: m });
  } catch (e) {
    await politeError(m, e, 'BAYT');
  }
};

run.command = ['بيت'];
run.usage = ['بيت'];
run.category = 'owner';
run.owner = true;
run.noSub = true;
export default run;
