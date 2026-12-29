// Turns sound into an MP3 file, with the title, tempo and key written inside it.
importScripts('../vendor/lame.js');
const RATE = 256; // kbit/s

// song details at the start of the file (ID3v2.3)
function details(t) {
  const frame = (id, text) => {
    const b = new Uint8Array(13 + text.length * 2), v = new DataView(b.buffer);
    for (let i = 0; i < 4; i++) b[i] = id.charCodeAt(i);
    v.setUint32(4, 3 + text.length * 2); b[10] = 1; b[11] = 255; b[12] = 254;
    for (let i = 0; i < text.length; i++) v.setUint16(13 + i * 2, text.charCodeAt(i), true);
    return b;
  };
  const parts = Object.entries(t).filter(x => x[1]).map(([id, text]) => frame(id, String(text)));
  const n = parts.reduce((a, b) => a + b.length, 0);
  return [new Uint8Array([73, 68, 51, 3, 0, 0, n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]), ...parts];
}

// A silent first frame that tells players how much padding to skip, so the file starts and ends exactly where the song does
function infoFrame(like, frames, bytes, samples) {
  const size = Math.floor(144 * RATE * 1000 / 44100), b = new Uint8Array(size), v = new DataView(b.buffer);
  b.set(like.subarray(0, 4)); b[1] |= 1; b[2] &= ~2;
  let o = 36; const text = s => { for (let i = 0; i < s.length; i++) b[o++] = s.charCodeAt(i) };
  text('Info'); v.setUint32(o, 15); v.setUint32(o + 4, frames); v.setUint32(o + 8, bytes + size); o += 12;
  for (let i = 0; i < 100; i++) b[o++] = Math.floor(i * 2.56);
  o += 4; text('LAME3.98r'); o += 12;
  const delay = 576, pad = Math.max(0, Math.min(4095, frames * 1152 - samples - delay));
  b[o] = delay >> 4; b[o + 1] = (delay & 15) << 4 | pad >> 8; b[o + 2] = pad & 255;
  return b;
}

self.onmessage = e => {
  try {
    const { channels, sampleRate, tags } = e.data, n = channels[0].length, enc = new lamejs.Mp3Encoder(2, sampleRate, RATE), out = [], step = 1152 * 64;
    const whole = (c, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const s = c[i]; o[i - a] = s >= 1 ? 32767 : s <= -1 ? -32768 : Math.round(s * 32767) } return o };
    for (let i = 0; i < n; i += step) { const to = Math.min(n, i + step), d = enc.encodeBuffer(whole(channels[0], i, to), whole(channels[1] || channels[0], i, to)); if (d.length) out.push(new Uint8Array(d)); if ((i / step) % 4 === 0) postMessage({ p: i / n }) }
    const last = enc.flush(); if (last.length) out.push(new Uint8Array(last));
    // count the frames from their headers
    const all = new Uint8Array(out.reduce((a, b) => a + b.length, 0)); let o = 0; for (const p of out) { all.set(p, o); o += p.length }
    let frames = 0; for (let i = 0; i + 4 <= all.length && all[i] === 255; frames++) i += Math.floor(144 * RATE * 1000 / sampleRate) + (all[i + 2] >> 1 & 1);
    const file = [...details(tags || {}), ...(sampleRate === 44100 ? [infoFrame(all, frames, all.length, n)] : []), all];
    const data = new Uint8Array(file.reduce((a, b) => a + b.length, 0)); o = 0; for (const p of file) { data.set(p, o); o += p.length }
    postMessage({ data }, [data.buffer]);
  } catch (err) { postMessage({ error: String(err && err.message || err) }) }
};
