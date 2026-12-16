/* "بيت إيرن": تقرير عن الاتصالات الفعلية (الاتصال الأساسي + أي بوت فرعي متصل)،
   والجروبات اللي كل واحد فيهم، وهل لينك الدعوة متاح ولا لأ (اللينك بيتجاب بس لو البوت أدمن).
   كل الدوال هنا نقية/مستقلة عن الشات عشان تتختبر من غير شبكة. */

const numOf = (j) => String(j || '').split(':')[0].split('@')[0];

export const inviteUrl = (code) => (code ? `https://chat.whatsapp.com/${code}` : null);

/* هل البوت نفسه أدمن في الجروب ده؟ */
export const isBotAdmin = (meta, selfIds) => {
  const want = new Set((selfIds || []).map(numOf).filter(Boolean));
  if (!want.size) return false;
  for (const p of meta?.participants || []) {
    if (!want.has(numOf(p?.id))) continue;
    const a = p?.admin;
    if (a === 'admin' || a === 'superadmin' || a === true) return true;
  }
  return false;
};

/* بنجمع بيانات اتصال واحد. اللينكات بتتجاب للأدمن بس، وبحد أقصى maxInvites عشان الوقت. */
export const collectFrom = async ({ sock, label, connected = true, maxInvites = 25 }) => {
  const selfIds = [sock?.user?.id, sock?.user?.lid].filter(Boolean);
  const phone = numOf(selfIds[0]);
  let all = {};
  let error = '';
  try { all = (await sock.groupFetchAllParticipating()) || {}; }
  catch (e) { error = String(e?.message || e).slice(0, 60); }
  const groups = [];
  let invitesLeft = maxInvites;
  for (const [jid, meta] of Object.entries(all)) {
    const admin = isBotAdmin(meta, selfIds);
    let link = null;
    let note = '';
    if (!admin) note = 'اللينك مش متاح (مش أدمن)';
    else if (invitesLeft <= 0) note = 'اللينك اتأجل (عدد الجروبات كبير)';
    else {
      invitesLeft--;
      try { link = inviteUrl(await sock.groupInviteCode(jid)); }
      catch { note = 'اللينك مش متاح دلوقتي'; }
    }
    groups.push({
      name: String(meta?.subject || 'جروب بدون اسم').replace(/\s+/g, ' ').trim().slice(0, 40),
      members: (meta?.participants || []).length,
      admin, link, note,
    });
  }
  /* اللي فيه لينك الأول، وبعده الأكبر */
  groups.sort((a, b) => (b.link ? 1 : 0) - (a.link ? 1 : 0) || b.members - a.members);
  return { label, phone, connected, groups, error };
};

const SHOW_MAX = 30;

/* التقرير النصي: سطر ملخص، وبعده قايمة مقروءة. مفيش أي jid خام. */
export const formatReport = (instances = [], { subTotal = 0, subConnected = 0 } = {}) => {
  const out = ['🏠 *بيت إيرن*', ''];
  let totalGroups = 0, totalLinks = 0;
  for (const inst of instances) {
    const gs = inst.groups || [];
    totalGroups += gs.length;
    totalLinks += gs.filter((g) => g.link).length;
    out.push(`${inst.connected === false ? '🔴' : '🟢'} *${inst.label}*${inst.phone ? ` — ${inst.phone}` : ''}`);
    if (inst.error) out.push(`⚠️ مش قادر أقرأ جروباته دلوقتي`);
    out.push(`📊 ${gs.length} جروب، ${gs.filter((g) => g.link).length} لينك دعوة`);
    const show = gs.slice(0, SHOW_MAX);
    for (const g of show) {
      const who = g.members ? ` — ${g.members} عضو` : '';
      const tail = g.link ? ` — 🔗 ${g.link}` : (g.note ? ` — ⚠️ ${g.note}` : '');
      out.push(`• *${g.name}*${who}${tail}`);
    }
    if (gs.length > show.length) out.push(`_...و ${gs.length - show.length} جروب كمان_`);
    out.push('');
  }
  out.push(`🤖 *البوتات الفرعية*: ${subTotal} مثبت، ${subConnected} متصل`);
  if (!subTotal) out.push('_مفيش بوتات فرعية مثبتة دلوقتي_');
  out.push('');
  out.push(`> المجموع: ${instances.length} اتصال • ${totalGroups} جروب • ${totalLinks} لينك`);
  return out.join('\n');
};

/* قايمة البوتات الفرعية المتصلة اللي نقدر نسألها عن جروباتها */
export const subInstances = (subBots) => {
  const list = (() => { try { return subBots?.list?.() || []; } catch { return []; } })();
  return {
    total: list.length,
    connected: list.filter((b) => b?.connected).length,
    live: list.filter((b) => b?.connected).map((b) => {
      let sock = null;
      try { sock = subBots.get?.(b.id)?.sock || null; } catch {}
      return { id: b.id, phone: b.phone, sock, messages: b.messages || 0 };
    }),
  };
};
