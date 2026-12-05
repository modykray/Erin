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
  const visual = await prepareWAMessageMedia({ sticker, isAnimated: true, width: 512, height: 512 }, opts);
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
  content.stickerMessage.premium = 0;
  content.stickerMessage.emojis = '🔊';
  content[MARK] = buildWrapper(content.stickerMessage, audioMessage);

  installEncoder();
  await sock.relayMessage(jid, content, { messageId: built.key.id });
  return built.key.id;
};
