// Builds WAV and ZIP files in the browser.
(function (G) {
  // 16-bit WAV from one Float32Array per channel, as bytes.
  // loop {beats, per, bpm}: marks the file as a loop, so music software can match its tempo (ACID and sampler chunks)
  function wav(chs, sampleRate, loop) {
    const n = chs[0].length, nc = chs.length, end = 44 + n * nc * 2, bytes = new Uint8Array(end + (loop ? 32 + 68 : 0)), v = new DataView(bytes.buffer);
    const text = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) };
    text(0, 'RIFF'); v.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * nc * 2, true);
    const x = new Int16Array(bytes.buffer, 44);
    for (let c = 0; c < nc; c++) { const y = chs[c]; for (let i = 0, o = c; i < n; i++, o += nc) { const s = y[i] > 1 ? 1 : y[i] < -1 ? -1 : y[i]; x[o] = s < 0 ? s * 32768 : s * 32767 } }
    if (loop) {
      text(end, 'acid'); v.setUint32(end + 4, 24, true); v.setUint16(end + 12, 60, true); v.setUint16(end + 14, 0x8000, true); v.setUint32(end + 20, loop.beats, true); v.setUint16(end + 24, 4, true); v.setUint16(end + 26, loop.per, true); v.setFloat32(end + 28, loop.bpm, true);
      const s = end + 32; text(s, 'smpl'); v.setUint32(s + 4, 60, true); v.setUint32(s + 16, Math.round(1e9 / sampleRate), true); v.setUint32(s + 20, 60, true); v.setUint32(s + 36, 1, true); v.setUint32(s + 56, n - 1, true);
    }
    return bytes;
  }
  const CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c }
  const crc = d => { let c = -1; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0 };
  // uncompressed ZIP: files is [{name, data: Uint8Array}]
  function zip(files) {
    const body = [], index = []; let at = 0;
    for (const { name, data } of files) {
      const nm = new TextEncoder().encode(name), sum = crc(data), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 33, true); h.setUint32(14, sum, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
      d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint16(14, 33, true); d.setUint32(16, sum, true); d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, nm.length, true); d.setUint32(42, at, true);
      body.push(h.buffer, nm, data); index.push(d.buffer, nm); at += 30 + nm.length + data.length;
    }
    const size = index.reduce((a, b) => a + b.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
    return new Blob([...body, ...index, end.buffer], { type: 'application/zip' });
  }
  G.Files = { wav, zip };
})(typeof self !== 'undefined' ? self : globalThis);
