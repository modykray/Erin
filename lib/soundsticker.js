/* ملصق صوتي (S7): واتساب بيبعت الملصق اللي معاه صوت كرسالة فيها حقل بروتوكول جديد رقم 134
   اسمه audioStickerMessage. المكتبة اللي البوت شغال بيها (Baileys 7.0.0-rc14) لسه مش عارفاه
   وبترميه، فبنكتب بايتات الحقل ده بإيدينا وقت الإرسال — من غير أي تعديل في node_modules
   ومن غير أي مكتبة زيادة. لو واتساب غيّر الفورمات، الملصق هيوصل ساكت أو الرسالة تفشل،
   والبوت نفسه مش بيتأثر. */
import { createCipheriv, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { proto, getMediaKeys, prepareWAMessageMedia, generateWAMessageFromContent } from '@whiskeysockets/baileys';

const F_STICKER = 26;        /* Message.stickerMessage */
const F_STICKER_AUDIO = 26;  /* StickerMessage.<audio> — مش موجود في البروتو بتاعنا */
const F_WRAPPER = 134;       /* Message.audioStickerMessage — مش موجود في البروتو بتاعنا */
const F_FUTURE = 1;          /* FutureProofMessage.message */
const CHUNK = 64 * 1024;

export const MARK = Symbol.for('erin.soundsticker');
/* ===== EXIF بتاع واتساب =====
   الملصق لازم يبقى جوّاه chunk اسمه EXIF فيه TIFF بعلامة 0x5741 ("WA") وجوّاها JSON
   فيه بصمة الصوت sound-sha256. من غيرها واتساب بيشغّل الملصق بس بيقول "تعذر تشغيل صوت الملصق". */
const writeU24LE = (buf, off, v) => { buf[off] = v & 0xff; buf[off + 1] = (v >> 8) & 0xff; buf[off + 2] = (v >> 16) & 0xff; };
const readU24LE = (buf, off) => buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16);

const makeChunk = (fourcc, data) => {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const pad = payload.length & 1;
  const out = Buffer.alloc(8 + payload.length + pad);
  out.write(fourcc, 0, 4, 'ascii');
  out.writeUInt32LE(payload.length, 4);
  payload.copy(out, 8);
  return out;
};

const readChunks = (buf) => {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('not a webp');
  }
  const out = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (off + 8 + size > buf.length) break;
    out.push({ fourcc, data: buf.subarray(off + 8, off + 8 + size) });
    off += 8 + size + (size & 1);
  }
  return out;
};

const buildExif = (meta) => {
  const json = Buffer.from(JSON.stringify(meta), 'utf8');
  const h = Buffer.alloc(26);
  h[0] = 0x4d; h[1] = 0x4d; h[2] = 0x00; h[3] = 0x2a;  /* TIFF big-endian */
  h.writeUInt32BE(8, 4);
  h.writeUInt16BE(1, 8);
  h.writeUInt16BE(0x5741, 10);      /* "WA" */
  h.writeUInt16BE(7, 12);           /* UNDEFINED */
  h.writeUInt32BE(json.length, 14);
  h.writeUInt32BE(26, 18);
  h.writeUInt32BE(0, 22);
  return Buffer.concat([h, json]);
};

export const injectExif = (webp, meta) => {
  const chunks = readChunks(webp);
  const exif = buildExif(meta);
  const vp8x = chunks.find((c) => c.fourcc === 'VP8X');
  const anim = chunks.some((c) => c.fourcc === 'ANIM') && chunks.some((c) => c.fourcc === 'ANMF');
  const alpha = vp8x ? Boolean(vp8x.data[0] & 0x10) : chunks.some((c) => c.fourcc === 'ALPH' || c.fourcc === 'VP8L');
  const width = vp8x ? readU24LE(vp8x.data, 4) + 1 : 512;
  const height = vp8x ? readU24LE(vp8x.data, 7) + 1 : 512;
  const keep = chunks.filter((c) => !['EXIF', 'VP8X', 'XMP '].includes(c.fourcc));
  const head = Buffer.alloc(10);
  head[0] = 0x08 | (anim ? 0x02 : 0) | (alpha ? 0x10 : 0);  /* EXIF + animation + alpha */
  writeU24LE(head, 4, width - 1);
  writeU24LE(head, 7, height - 1);
  const body = Buffer.concat([makeChunk('VP8X', head), ...keep.map((c) => makeChunk(c.fourcc, c.data)), makeChunk('EXIF', exif)]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 4, 'ascii');
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([riff, body]);
};

const packId = (name, publisher) => {
  const h = createHash('sha256').update(`erin|${name}|${publisher}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};


const varint = (value) => {
  const out = [];
  let v = value;
  do { let b = v % 128; v = Math.floor(v / 128); if (v) b |= 0x80; out.push(b); } while (v);
  return Buffer.from(out);
};

const lengthField = (field, payload) => Buffer.concat([varint(field * 8 + 2), varint(payload.length), payload]);

/* بايتات الحقل 134: FutureProofMessage { message { stickerMessage { ..., audioMessage } } } */
export const buildWrapper = (sticker, audio) => {
  const stickerBytes = Buffer.concat([
    proto.Message.StickerMessage.encode(sticker).finish(),
    lengthField(F_STICKER_AUDIO, proto.Message.AudioMessage.encode(audio).finish()),
  ]);
  return lengthField(F_FUTURE, lengthField(F_STICKER, stickerBytes));
};

let installed = false;
/* بنلف proto.Message.encode: الرسالة المعلّمة بتروح بالحقل 134، وأي رسالة تانية بتعدي زي ما هي */
export const installEncoder = () => {
  if (installed) return;
  const original = proto.Message.encode;
  const patched = function encode(message, writer) {
    const wrapper = message && message[MARK];
    if (!wrapper) return original.call(proto.Message, message, writer);
    const rest = { ...message };
    delete rest[MARK];
    delete rest.stickerMessage; /* موجودة بس عشان المكتبة تعرف إن دي ملصق، والملصق نفسه جوّه 134 */
    const out = original.call(proto.Message, rest, writer);
    out.uint32(F_WRAPPER * 8 + 2).bytes(wrapper);
    return out;
  };
  proto.Message.encode = patched;
  installed = true;
};

/* streamingSidecar: HMAC-SHA256 مقطوع 10 بايت لكل 64 كيلو من الملف المشفّر، متسلسل */
export const createSidecar = async (audio, mediaKey, fileEncSha256) => {
  const { iv, cipherKey, macKey } = await getMediaKeys(Buffer.from(mediaKey), 'audio');
  if (!iv || !cipherKey || !macKey) throw new Error('media keys');
  const cipher = createCipheriv('aes-256-cbc', cipherKey, iv);
  const enc = Buffer.concat([cipher.update(audio), cipher.final()]);
  const mac = createHmac('sha256', macKey).update(iv).update(enc).digest().subarray(0, 10);
  const hash = createHash('sha256').update(enc).update(mac).digest();
  const want = Buffer.from(fileEncSha256);
  if (hash.length !== want.length || !timingSafeEqual(hash, want)) throw new Error('audio hash mismatch');
  const parts = [];
  for (let start = 0; start < enc.length; start += CHUNK) {
    const prev = start === 0 ? iv : enc.subarray(start - 16, start);
    const chunk = enc.subarray(start, start + CHUNK);
    parts.push(createHmac('sha256', macKey).update(prev).update(chunk).digest().subarray(0, 10));
  }
  return Buffer.concat(parts);
};

/* بيرفع الملصق والصوت، يبني الرسالة بصوتها، ويبعتها. بيرجع id الرسالة */
export const sendSoundSticker = async (sock, jid, { sticker, audio, durationMs, quoted }) => {
  if (!sock?.user?.id) throw new Error('socket not ready');
  if (typeof sock.relayMessage !== 'function' || typeof sock.waUploadToServer !== 'function') throw new Error('socket lacks relayMessage/upload');
  const opts = { upload: sock.waUploadToServer, mediaUploadTimeoutMs: 60000 };
  /* بصمة الصوت لازم تتحسب على نفس البايتات اللي بتترفع، وبتتحط جوّه الملصق قبل الرفع */
  const soundSha = createHash('sha256').update(audio).digest('base64');
  const PACK = 'ايرن';
  const PUB = 'Erin Bot';
  const stamped = injectExif(sticker, {
    'sticker-pack-id': packId(PACK, PUB),
    'sticker-pack-name': PACK,
    'sticker-pack-publisher': PUB,
    emojis: ['🔊'],
    'sound-sha256': soundSha,
  });
  const visual = await prepareWAMessageMedia({ sticker: stamped, isAnimated: true, width: 512, height: 512 }, opts);
  const sound = await prepareWAMessageMedia({
    audio,
    mimetype: 'audio/ogg; codecs=opus',
    seconds: Math.max(1, Math.ceil(durationMs / 1000)),
    ptt: false,
  }, opts);
  const audioMessage = sound.audioMessage;
  if (!visual.stickerMessage || !audioMessage?.mediaKey || !audioMessage.fileEncSha256) throw new Error('media prepare failed');
  audioMessage.streamingSidecar = await createSidecar(audio, audioMessage.mediaKey, audioMessage.fileEncSha256);

  const built = generateWAMessageFromContent(jid, visual, { userJid: sock.user.id, quoted });
  const content = built.message;
  if (!content?.stickerMessage || !built.key?.id) throw new Error('message build failed');
  content.stickerMessage.isAnimated = true;
  content.stickerMessage.stickerSentTs = Date.now();
  content.stickerMessage.premium = 0;
  content.stickerMessage.emojis = '🔊';
  content[MARK] = buildWrapper(content.stickerMessage, audioMessage);

  installEncoder();
  await sock.relayMessage(jid, content, { messageId: built.key.id });
  return built.key.id;
};
