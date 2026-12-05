/* ملصق صوتي (S7): واتساب بيبعت الملصق اللي معاه صوت كرسالة فيها حقل بروتوكول جديد رقم 134
   اسمه audioStickerMessage. المكتبة اللي البوت شغال بيها (Baileys 7.0.0-rc14) لسه مش عارفاه
   وبترميه، فبنكتب بايتات الحقل ده بإيدينا وقت الإرسال — من غير أي تعديل في node_modules
   ومن غير أي مكتبة زيادة. لو واتساب غيّر الفورمات، الملصق هيوصل ساكت أو الرسالة تفشل،
   والبوت نفسه مش بيتأثر. */
import { createCipheriv, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { proto, getMediaKeys, prepareWAMessageMedia, generateWAMessage } from '@whiskeysockets/baileys';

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

/* بايتات الحقل 134: FutureProofMessage { message { stickerMessage { ..., audioMessage } } }
   field24: واتساب نفسه بيبعت جوّه الـstickerMessage حقل 24 بقيمة 0 — بنقلده في الوضع التجريبي */
export const buildWrapper = (sticker, audio, { field24 = false } = {}) => {
  const head = proto.Message.StickerMessage.encode(sticker).finish();
  const marker = field24 ? Buffer.from([0xc0, 0x01, 0x00]) : Buffer.alloc(0); /* field 24, varint, 0 */
  const stickerBytes = Buffer.concat([
    head,
    marker,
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
    const inner = message && message.deviceSentMessage && message.deviceSentMessage.message;
    const target = inner && inner[MARK] ? inner : message;
    const wrapper = target && target[MARK];
    if (!wrapper) return original.call(proto.Message, message, writer);
    const rest = { ...target };
    delete rest[MARK];
    delete rest.stickerMessage; /* موجودة بس عشان المكتبة تعرف إن دي ملصق، والملصق نفسه جوّه 134 */
    let toEncode = rest;
    if (target !== message) { toEncode = { ...message }; delete toEncode.deviceSentMessage; }
    const out = original.call(proto.Message, toEncode, writer);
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
export const sendSoundSticker = async (sock, jid, { sticker, audio, durationMs, quoted, native = false, audioMime = 'audio/ogg; codecs=opus' }) => {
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
  const sound = await prepareWAMessageMedia({
    audio,
    mimetype: audioMime,
    seconds: Math.max(1, Math.round(durationMs / 1000)),
    ptt: false,
  }, opts);
  const audioMessage = sound.audioMessage;
  if (!audioMessage?.mediaKey || !audioMessage.fileEncSha256) throw new Error('media prepare failed');
  /* زي المكتبة الشغالة: generateWAMessage بيبني رسالة الميديا الكاملة (enc mediatype=sticker + deviceSentMessage) */
  const built = await generateWAMessage(jid, {
    sticker: stamped, width: 512, height: 512, isAnimated: true, mimetype: 'image/webp',
  }, { userJid: sock.user.id, upload: sock.waUploadToServer, quoted, mediaUploadTimeoutMs: 60000 });
  const content = built?.message;
  const holder = content?.deviceSentMessage?.message || content;
  const stk = holder?.stickerMessage;
  if (!stk || !built.key?.id) throw new Error('message build failed');
  stk.isAnimated = true;
  stk.stickerSentTs = Date.now();
  stk.premium = 0;
  stk.emojis = '🔊';
  holder[MARK] = buildWrapper(stk, audioMessage, { field24: native });

  installEncoder();
  /* بصمة اللي إحنا بنبعته عشان نقارنه بالملصق الحقيقي */
  try {
    logChunks('[S7-MINE]', {
      webp: webpCompact(stamped),
      audioLen: audio.length,
      audioShaB64: soundSha,
      native,
      mimetype: audioMessage.mimetype,
      seconds: audioMessage.seconds,
      ptt: audioMessage.ptt ?? null,
      fileLength: Number(audioMessage.fileLength || 0),
      hasSidecar: !!audioMessage.streamingSidecar,
    });
  } catch {}
  /* تشخيص مؤقت: كل محاولة إرسال بحالتها — الميديا، البصمات، ومسار الرفع */
  try {
    const h16 = (b) => createHash('sha256').update(Buffer.from(b || [])).digest('hex').slice(0, 16);
    const b12 = (b) => (b ? Buffer.from(b).toString('base64').slice(0, 12) : '');
    const wire = proto.Message.encode(content).finish();
    const top = scanFields(wire);
    const rep = webpReport(stamped);
    logChunks('[S7-SEND]', {
      jid: /@g\.us$/.test(String(jid)) ? 'group' : 'dm',
      msgId: built.key.id,
      stk: { bytes: stamped.length, sha: h16(stamped), exif: !!rep.exifMeta },
      aud: { bytes: audio.length, sha: h16(audio), sec: audioMessage.seconds, mime: audioMessage.mimetype, ptt: audioMessage.ptt ?? null },
      audM: { f: b12(audioMessage.fileSha256), e: b12(audioMessage.fileEncSha256), p: String(audioMessage.directPath || '').slice(0, 32), k: h16(audioMessage.mediaKey), n: Number(audioMessage.fileLength || 0) },
      stkM: { f: b12(stk.fileSha256), e: b12(stk.fileEncSha256), p: String(stk.directPath || '').slice(0, 32), k: h16(stk.mediaKey), n: Number(stk.fileLength || 0) },
      wire: { len: wire.length, top: top.map((f) => [f.field, f.value ? f.value.length : f.varint]) },
    });
  } catch (e) { console.error('[ERIN-ERR] s7 sendlog', e?.message); }
  await sock.relayMessage(jid, content, { messageId: built.key.id });
  return built.key.id;
};

/* ===== استقبال: فك الحقل 134 عشان نقدر نبصّ على ملصق صوتي حقيقي ونقارنه باللي بنبعته ===== */
export const SOUND_INFO = Symbol.for('erin.soundsticker.info');

const readVarint = (buf, off) => {
  let result = 0, shift = 0, i = off;
  while (i < buf.length) {
    const b = buf[i++];
    result += (b & 0x7f) * Math.pow(2, shift);
    if (!(b & 0x80)) return { value: result, next: i };
    shift += 7;
    if (shift > 63) break;
  }
  return null;
};

/* ترتيب الحقول زي ما جاية على السلك بالظبط */
export const scanFields = (buf) => {
  const out = [];
  let off = 0;
  while (off < buf.length) {
    const t = readVarint(buf, off);
    if (!t) break;
    off = t.next;
    const field = Math.floor(t.value / 8);
    const wire = t.value % 8;
    if (wire === 0) { const v = readVarint(buf, off); if (!v) break; out.push({ field, wire, varint: v.value }); off = v.next; }
    else if (wire === 2) { const l = readVarint(buf, off); if (!l) break; off = l.next; out.push({ field, wire, value: buf.subarray(off, off + l.value) }); off += l.value; }
    else if (wire === 5) { out.push({ field, wire }); off += 4; }
    else if (wire === 1) { out.push({ field, wire }); off += 8; }
    else break;
  }
  return out;
};

const hex = (b) => Buffer.from(b || []).toString('hex');
const num = (v) => (v && typeof v === 'object' && 'low' in v ? v.low : Number(v || 0));
const sha = (b) => createHash('sha256').update(Buffer.from(b || [])).digest('hex').slice(0, 32);

/* تقرير عن ملف WebP: ترتيب الـchunks + محتوى EXIF بتاع واتساب */
export const webpReport = (buf) => {
  try {
    const chunks = readChunks(buf);
    const exif = chunks.find((c) => c.fourcc === 'EXIF');
    let meta = null;
    if (exif && exif.data.length > 26 && exif.data.readUInt16BE(10) === 0x5741) {
      const len = exif.data.readUInt32BE(14);
      const off = exif.data.readUInt32BE(18);
      meta = exif.data.subarray(off, off + len).toString('utf8');
    }
    const vp8x = chunks.find((c) => c.fourcc === 'VP8X');
    return {
      bytes: buf.length,
      chunks: chunks.map((c) => c.fourcc),
      vp8xFlags: vp8x ? vp8x.data[0] : null,
      exifMeta: meta,
      exifHead: exif ? hex(exif.data.subarray(0, 40)) : null,
    };
  } catch (e) { return { error: e?.message }; }
};

let decoderInstalled = false;
export const installDecoder = () => {
  if (decoderInstalled) return;
  const original = proto.Message.decode;
  const patched = function decode(...args) {
    const out = original.apply(proto.Message, args);
    try {
      const a0 = args[0];
      const buf = Buffer.isBuffer(a0) ? a0
        : (a0 instanceof Uint8Array ? Buffer.from(a0.buffer, a0.byteOffset, a0.byteLength) : null);
      if (!buf) return out;
      const top = scanFields(buf);
      let cur = top, depth = 0;
      const wrapPath = [];
      let f134 = cur.find((f) => f.field === 134 && f.wire === 2);
      /* 134 ممكن تكون جوّه غلاف (ephemeral / viewOnce / deviceSent) */
      const WRAP = [3, 31, 37, 44, 46];
      while (!f134 && depth < 4) {
        const w = cur.find((f) => WRAP.includes(f.field) && f.wire === 2);
        if (!w) break;
        wrapPath.push(w.field);
        const wf = scanFields(w.value);
        const i1 = wf.find((f) => f.field === 1 && f.wire === 2);
        cur = i1 ? scanFields(i1.value) : wf;
        f134 = cur.find((f) => f.field === 134 && f.wire === 2);
        depth++;
      }
      const nums = top.map((f) => f.field);
      const kinds = Object.keys(out).filter((k) => out[k] != null && k !== 'messageContextInfo');
      /* diagnostics: log every inbound decode so we can see the real wire shape */
      console.log('[S7-IN] ' + JSON.stringify({
        bytes: buf.length,
        fields: nums,
        sizes: top.map((f) => (f.value ? f.value.length : f.varint ?? 0)),
        kinds,
        wrapPath,
        f134: !!f134,
        f134inner: f134 ? scanFields(f134.value).map((f) => f.field) : null,
      }));
      if (!f134) return out;
      const wrap = scanFields(f134.value);
      const f1 = wrap.find((f) => f.field === 1 && f.wire === 2);
      if (!f1) return out;
      const inner = scanFields(f1.value);
      const f26 = inner.find((f) => f.field === 26 && f.wire === 2);
      if (!f26) return out;
      const stkFields = scanFields(f26.value);
      const stk = proto.Message.StickerMessage.decode(f26.value);
      const aField = stkFields.find((f) => f.field === 26 && f.wire === 2);
      let audio = null, aFields = [];
      if (aField) {
        aFields = scanFields(aField.value);
        try { audio = proto.Message.AudioMessage.decode(aField.value); } catch {}
      }
      const f24 = stkFields.find((f) => f.field === 24);
      const f25 = stkFields.find((f) => f.field === 25 && f.wire === 2);
      const info = {
        top: top.map((f) => f.field),
        wrapper: wrap.map((f) => f.field),
        inner: inner.map((f) => f.field),
        sticker: stkFields.map((f) => f.field),
        stickerVals: { isAnimated: !!stk.isAnimated, isAvatar: !!stk.isAvatar, isAiSticker: !!stk.isAiSticker, isLottie: !!stk.isLottie, mimetype: stk.mimetype, w: stk.width, h: stk.height, fileLength: num(stk.fileLength), stickerSentTs: num(stk.stickerSentTs) },
        f24: f24 ? f24.varint : null,
        f25: f25 ? Buffer.from(f25.value).toString('utf8') : null,
        audio: aFields.map((f) => f.field),
        audioVals: audio ? {
          mimetype: audio.mimetype,
          seconds: audio.seconds,
          ptt: audio.ptt,
          fileLength: num(audio.fileLength),
          sha256: hex(audio.fileSha256),
          encSha256: hex(audio.fileEncSha256),
          mediaKeyLen: (audio.mediaKey || []).length,
          mediaKeySha: sha(audio.mediaKey),
          directPath: String(audio.directPath || '').slice(0, 40),
          sidecarLen: (audio.streamingSidecar || []).length,
          sidecarSha: sha(audio.streamingSidecar),
        } : null,
      };
      out.stickerMessage = stk;
      if (audio) stk.audioMessage = audio;
      stk[SOUND_INFO] = info;
      const dumpLine = '[S7-DUMP] ' + JSON.stringify(info);
      /* Railway بيقص السطور الطويلة، فبنقسّم على أجزاء */
      for (let i = 0; i < dumpLine.length; i += 280) console.log(dumpLine.slice(i, i + 280));
    } catch (e) { console.error('[ERIN-ERR] s7 decode', e?.message); }
    return out;
  };
  proto.Message.decode = patched;
  decoderInstalled = true;
};

/* ===== أدوات التشخيص: سطور قصيرة + بصمة ===== */
export const logChunks = (tag, obj) => {
  let line = '';
  try { line = tag + ' ' + JSON.stringify(obj); } catch { line = tag + ' <unserializable>'; }
  for (let i = 0; i < line.length; i += 280) console.log(line.slice(i, i + 280));
};

export const digestB64 = (buf) => createHash('sha256').update(Buffer.from(buf || [])).digest('base64');

/* تقرير مختصر عن الWebP: عدد كل chunk + ميتا الEXIF كاملة */
export const webpCompact = (buf) => {
  try {
    const r = webpReport(buf);
    const counts = {};
    for (const c of (r.chunks || [])) counts[c] = (counts[c] || 0) + 1;
    return { bytes: r.bytes, counts, vp8xFlags: r.vp8xFlags, exifMeta: r.exifMeta, exifHead: r.exifHead };
  } catch (e) { return { error: e?.message }; }
};
