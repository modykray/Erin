/* حزمة البلاغ: نص جاهز بس — مفيش أي إرسال ولا أي مسار بلاغات هنا.
   الدوال نقية عشان تتختبر من غير شبكة، والفكرة إن المطور هو اللي يبعت البلاغ بنفسه. */

const MEDIA = {
  imageMessage: 'صورة',
  videoMessage: 'فيديو',
  audioMessage: 'رسالة صوتية',
  pttMessage: 'رسالة صوتية',
  stickerMessage: 'ملصق',
  documentMessage: 'ملف',
  contactMessage: 'جهة اتصال',
  locationMessage: 'موقع',
  pollCreationMessage: 'استفتاء',
  reactionMessage: 'تفاعل',
};

export const mediaLabel = (type) => {
  const t = String(type || '');
  if (!t) return 'مش معروف';
  if (MEDIA[t]) return MEDIA[t];
  if (/text|conversation/i.test(t)) return 'نص';
  return t.replace(/Message$/, '');
};

const num = (j) => String(j || '').split(':')[0].split('@')[0];

export const fmtTime = (ms) => {
  const t = Number(ms) || 0;
  if (!t) return 'مش معروف';
  try {
    return new Date(t).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }) + ' (القاهرة)';
  } catch { return new Date(t).toISOString(); }
};

const fmtTimeEn = (ms) => {
  const t = Number(ms) || 0;
  if (!t) return 'unknown';
  try {
    return new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }) + ' (Cairo)';
  } catch { return new Date(t).toISOString(); }
};

const who = (e) => {
  if (!e) return '؟';
  if (e.fromMe) return 'البوت';
  const n = num(e.participant);
  const name = String(e.name || '').trim();
  return n ? (name ? `+${n} (${name})` : `+${n}`) : (name || '؟');
};

const line = (e, i) => {
  const body = String(e.text || '').trim();
  const type = mediaLabel(e.type);
  const content = body ? `«${body}»` : `[${type} من غير نص]`;
  return `${i + 1}) ${fmtTime(e.ts)} — ${who(e)}: ${content}`;
};

const lineEn = (e, i) => {
  const body = String(e.text || '').trim();
  const type = mediaLabel(e.type);
  const content = body ? `"${body}"` : `[${type}, no text]`;
  return `${i + 1}) ${fmtTimeEn(e.ts)} — ${who(e)}: ${content}`;
};

/* around: رسائل حوالين الرسالة المبلّغ عنها (3 لـ5 كحد أقصى) */
export const pickAround = (entries, id, want = 5) => {
  const list = Array.isArray(entries) ? entries : [];
  const i = list.findIndex((x) => String(x.id) === String(id));
  if (i < 0) return list.slice(-want);
  const out = [];
  let left = i - 1;
  let right = i + 1;
  while (out.length < want && (left >= 0 || right < list.length)) {
    if (left >= 0) out.unshift(list[left--]);
    if (out.length >= want) break;
    if (right < list.length) out.push(list[right++]);
  }
  return out.slice(-want);
};

export const buildBundle = ({ groupName, groupJid, invite, reported, around, botNum } = {}) => {
  const rep = reported || {};
  const ev = (Array.isArray(around) ? around : []).slice(0, 5);
  const group = String(groupName || groupJid || '؟');
  const sender = rep.fromMe ? 'البوت' : (num(rep.sender) ? `+${num(rep.sender)}` : '؟');
  const senderName = String(rep.name || '').trim();
  const repText = String(rep.text || '').trim();
  const repType = mediaLabel(rep.type);
  const repWhen = fmtTime(rep.ts);
  const repWhenEn = fmtTimeEn(rep.ts);

  const head = [
    '🧾 *حزمة بلاغ جاهزة*',
    '> البوت جهّز النص بس. هو مش بيبلّغ، ومش بيكلم دعم واتساب، ومش بيشغّل أي رقم. ابعت البلاغ انت بنفسك.',
    '',
    `*المجموعة:* ${group}`,
    `*رقم المجموعة:* ${groupJid || '؟'}`,
    `*لينك المجموعة:* ${invite || 'مش متاح (البوت مش أدمن، فمش قادر يجيب اللينك)'}`,
    `*المُبلَّغ عنه:* ${sender}${senderName ? ` (${senderName})` : ''}`,
    `*وقت الرسالة:* ${repWhen}`,
    `*نوع الرسالة:* ${repType}`,
    '*نص الرسالة:*',
    repText ? `«${repText}»` : `[${repType} من غير نص]`,
  ];

  const evidence = ev.length
    ? ['', `*أدلة حواليها (${ev.length}):*`, ...ev.map(line)]
    : ['', '*أدلة حواليها:* مفيش رسائل محفوظة حوالين الرسالة دي (ذاكرة البوت بتبدأ من آخر تشغيل).'];

  const ar = [
    'أبلغ عن مجموعة على واتساب فيها محتوى مخالف.',
    '',
    `اسم المجموعة: ${group}`,
    `لينك المجموعة: ${invite || 'مش متاح'}`,
    `الحساب المُبلَّغ عنه: ${sender}${senderName ? ` (${senderName})` : ''}`,
    `وقت الرسالة: ${repWhen}`,
    `نص الرسالة: ${repText ? `"${repText}"` : `[${repType}]`}`,
    ev.length ? 'رسائل حوالين الرسالة كأدلة:' : 'مفيش أدلة إضافية.',
    ...ev.map((e, i) => `  ${line(e, i)}`),
    '',
    'أطلب مراجعة المجموعة والحساب.',
  ].join('\n');

  const en = [
    'I am reporting a WhatsApp group that contains violating content.',
    '',
    `Group name: ${group}`,
    `Group link: ${invite || 'not available'}`,
    `Reported account: ${sender}${senderName ? ` (${senderName})` : ''}`,
    `Message time: ${repWhenEn}`,
    `Message text: ${repText ? `"${repText}"` : `[${repType}]`}`,
    ev.length ? 'Surrounding messages as evidence:' : 'No additional evidence available.',
    ...ev.map((e, i) => `  ${lineEn(e, i)}`),
    '',
    'Please review the group and the account.',
  ].join('\n');

  const text = [...head, ...evidence, '', '━━━━━━━━━━━━', '*نص البلاغ بالعربي (انسخه وابعته):*', ar, '', '━━━━━━━━━━━━', '*Report text (English):*', en].join('\n');

  return { text, ar, en, evidenceCount: ev.length, hasInvite: !!invite, group, sender, botNum: botNum ? num(botNum) : null };
};
