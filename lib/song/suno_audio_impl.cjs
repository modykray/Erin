// Suno audio without an account and without spending a download.
//
// Mechanism reviewed from github.com/qxb3/suno-downloader (that project is Rust;
// this is the same flow in Node with only node:crypto + fetch, so it drops into
// the Erin bot with no extra dependency).
//
//   1. GET  /api/clip/<id>            (public)  -> media_urls[0].url (encrypted m4a)
//   2. POST /api/mango/rights         (guest)   -> key, iv, glt
//   3. sha256(glt)                    -> AES-256-GCM key for the envelopes
//   4. unwrap key/iv                  -> AES-128-CTR key + counter for the stream
//   5. GET  the m4a, AES-CTR decrypt  -> valid M4A (Opus)
//   6. ffmpeg                         -> mp3
//
// Verified 2026-12-19 against clips 03e1569f (60.0 s) and ef449739 (130.8 s):
// decrypted audio matches the official download (60.01 s, mean -18.8 dB vs
// -18.4 dB) and the account's download counter did not move.

const crypto = require('crypto');
const { execFileSync } = require('child_process');
const fs = require('fs');

const API = 'https://studio-api.prod.suno.com';
const CDN = 'https://d2lwuy8qc234o3.cloudfront.net/1/clip/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';

function b64url(s) {
  const n = s.trim().replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(n + '='.repeat((4 - (n.length % 4)) % 4), 'base64');
}

async function clipInfo(clipId) {
  const r = await fetch(`${API}/api/clip/${clipId}/`, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!r.ok) throw new Error(`Suno clip ${clipId}: HTTP ${r.status}`);
  return r.json();
}

async function decryptClip(clipId, mediaUrl) {
  const rights = await (await fetch(`${API}/api/mango/rights`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', origin: 'https://suno.com', referer: 'https://suno.com/', 'user-agent': UA },
    body: JSON.stringify({ content_params: { content_id: clipId, content_type: 'clip' } }),
  })).json();
  if (!rights.key || !rights.iv || !rights.glt) throw new Error('Suno rights response is incomplete');

  const gcmKey = crypto.createHash('sha256').update(rights.glt, 'utf8').digest();
  const unwrap = (wrapped) => {
    const raw = b64url(wrapped);
    const d = crypto.createDecipheriv('aes-256-gcm', gcmKey, raw.subarray(0, 12));
    d.setAAD(Buffer.from(clipId, 'utf8'));
    const ct = raw.subarray(12);
    d.setAuthTag(ct.subarray(ct.length - 16));
    return Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  };
  const key = unwrap(rights.key);
  const iv = unwrap(rights.iv);

  const stream = await fetch(mediaUrl || `${CDN}${clipId}.m4a`, { headers: { 'user-agent': UA } });
  if (!stream.ok) throw new Error(`Suno stream: HTTP ${stream.status}`);
  const enc = Buffer.from(await stream.arrayBuffer());
  const d = crypto.createDecipheriv('aes-128-ctr', key, iv);
  return Buffer.concat([d.update(enc), d.final()]);
}

/** Full path: clip id -> mp3 Buffer. Spends no download credit, needs no session. */
async function clipToMp3(clipId, { bitrate = '128k' } = {}) {
  const info = await clipInfo(clipId);
  const media = (info.media_urls || [])[0];
  const m4a = await decryptClip(clipId, media && media.url);
  const tmp = `/tmp/suno-${clipId}.m4a`;
  const out = `/tmp/suno-${clipId}.mp3`;
  fs.writeFileSync(tmp, m4a);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', bitrate,
    '-metadata', `title=${info.title || ''}`, '-metadata', `artist=${info.display_name || ''}`, out]);
  fs.unlinkSync(tmp);
  return { mp3: fs.readFileSync(out), info, path: out };
}

module.exports = { clipToMp3, decryptClip, clipInfo };

if (require.main === module) {
  const id = process.argv[2];
  if (!id) { console.error('usage: node suno_audio.js <clip-id> [out.mp3]'); process.exit(1); }
  clipToMp3(id).then((r) => {
    if (process.argv[3]) fs.copyFileSync(r.path, process.argv[3]);
    console.log(JSON.stringify({ clip: id, title: r.info.title, duration: (r.info.metadata || {}).duration, mp3_bytes: r.mp3.length, file: process.argv[3] || r.path }));
  }).catch((e) => { console.error('ERROR', e.message); process.exit(1); });
}
