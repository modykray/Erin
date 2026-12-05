/* .كشف — تشغيل/قفل كشف المسح في الشات.
   لما يكون شغال: أي حد يمسح رسالة، البوت يمنشن اللي مسحها ويقول إنه مسح رسالة ويبعت محتواها
   (ولو كانت ميديا بيبعتها تاني). الحالة بتتحفظ وبتفضل بعد الريستارت. */

const isAllowed = async (m) => {
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  try { if (globalThis.erinSwear?.isGroupAdmin) return await globalThis.erinSwear.isGroupAdmin(m); } catch {}
  return false;
};

const handler = async (m, { text }) => {
  const api = globalThis.erinKashf;
  if (!api) return m.reply('❌ كشف المسح مش جاهز دلوقتي، جرب بعد شوية.');
  if (!(await isAllowed(m))) return m.reply('❌ الأمر ده للمطور أو أدمن الجروب بس.');

  const arg = String(text || '').trim().toLowerCase();
  const chat = m.chat;
  const now = api.isOn(chat);

  if (arg === 'تشغيل' || arg === 'on' || arg === '1') {
    api.set(chat, true);
    return m.reply('✅ كشف المسح اتشغّل هنا.\n> أي حد يمسح رسالة هقول اسمه وأبعت اللي كان مكتوب فيها.');
  }
  if (arg === 'ايقاف' || arg === 'إيقاف' || arg === 'off' || arg === '0') {
    api.set(chat, false);
    return m.reply('🔇 كشف المسح اتقفل هنا.');
  }
  if (arg && arg !== 'حالة') {
    return m.reply('*❲ 👁️ ❳ طريقة الاستخدام:*\n.كشف → تشغيل/قفل\n.كشف تشغيل\n.كشف ايقاف');
  }

  api.set(chat, !now);
  return m.reply(now
    ? '🔇 كشف المسح اتقفل هنا.'
    : '✅ كشف المسح اتشغّل هنا.\n> أي حد يمسح رسالة هقول اسمه وأبعت اللي كان مكتوب فيها.');
};

handler.usage = ['كشف'];
handler.category = 'admin';
handler.command = ['كشف'];
export default handler;
