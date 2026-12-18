/* فك غلاف الرسائل (view once / ephemeral / ptv) وإعادة إرسال الميديا زي ما هي.
   مستخدم في .عرض: المطور بس، ونفس الشات، ونفس نوع الميديا، من غير أي كابشن زيادة. */

const WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'ephemeralMessage', 'documentWithCaptionMessage', 'editedMessage'];

/* بيرجع { node, type, vo } أو null لو مفيش ميديا جوه الغلاف */
export const unwrapMedia = (quotedMessage = {}) => {
  let qm = quotedMessage || {};
  let vo = false;
  for (let i = 0; i < 6; i++) {
    const w = WRAPPERS.map((k) => qm[k]).find((x) => x?.message);
    if (!w) break;
    if (/^viewOnce/.test(WRAPPERS.find((k) => qm[k] === w) || '')) vo = true;
    qm = w.message;
  }
  const key = Object.keys(qm || {}).find((k) => /^(image|video|audio|document|sticker|ptv)Message$/.test(k));
  if (!key) return null;
  const node = qm[key];
  if (node?.viewOnce) vo = true;
  const type = key === 'ptvMessage' ? 'video' : key.replace('Message', '');
  return { node, type, vo };
};

/* النوع اللي بنبعته بيه */
export const kindOf = (type) => ({ image: 'image', video: 'video', audio: 'audio', document: 'document', sticker: 'sticker' }[type] || '');

/* تنزيل أي عقدة ميديا → Buffer (بيرمي لو فشل) */
export const downloadNode = async (node, type, dl) => {
  if (!node || !dl) throw new Error('no-downloader');
  const stream = await dl(node, type);
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  const buf = Buffer.concat(chunks);
  if (!buf.length) throw new Error('empty');
  return buf;
};

/* الإرسال في نفس الشات بنفس النوع، من غير كابشن */
export const resendSame = async (conn, chat, kind, buf, node = {}, quotedKey = null) => {
  const opts = quotedKey ? { quoted: { key: quotedKey } } : {};
  if (kind === 'image') return conn.sendMessage(chat, { image: buf }, opts);
  if (kind === 'video') return conn.sendMessage(chat, { video: buf }, opts);
  if (kind === 'audio') return conn.sendMessage(chat, { audio: buf, mimetype: node.mimetype || 'audio/ogg; codecs=opus', ptt: !!node.ptt }, opts);
  if (kind === 'sticker') return conn.sendMessage(chat, { sticker: buf }, opts);
  return conn.sendMessage(chat, { document: buf, mimetype: node.mimetype || 'application/octet-stream', fileName: node.fileName || 'media' }, opts);
};
