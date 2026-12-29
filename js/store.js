// Keeps finished songs in this browser (IndexedDB), so they reopen without splitting again.
// `songs` holds the details shown in the list; `parts` holds the song file and one entry per stem.
(function (G) {
  let opening = null;
  const open = () => opening || (opening = new Promise((res, rej) => {
    const r = indexedDB.open('song-splitter', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'id' }); r.result.createObjectStore('parts') };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null }; res(r.result) }; r.onerror = () => { opening = null; rej(r.error) };
  }));
  const act = async (mode, work) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(['songs', 'parts'], mode), out = work(t.objectStore('songs'), t.objectStore('parts')); t.oncomplete = () => res(out && 'result' in out ? out.result : undefined); t.onerror = t.onabort = () => rej(t.error || new Error('storage failed')) }) };
  const range = id => IDBKeyRange.bound([id, ''], [id, '\uffff']);
  const breathe = () => new Promise(r => setTimeout(r, 0));

  // 16-bit samples, left then right, with the scale needed to undo it
  async function pack([L, R]) {
    let top = 1; for (const x of [L, R]) for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > top) top = a }
    const n = L.length, out = new Int16Array(n * 2), k = 32767 / top; for (let i = 0; i < n; i++) { out[i] = Math.round(L[i] * k); out[n + i] = Math.round(R[i] * k) }
    await breathe(); return { n, scale: top / 32767, pcm: out.buffer };
  }
  // plain buffers, because Safari cannot store Blobs in private windows; songs saved by earlier versions are Blobs
  const bytes = async v => v instanceof ArrayBuffer ? v : v.arrayBuffer();
  async function unpack({ n, scale, pcm }) {
    const x = new Int16Array(await bytes(pcm)), L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = x[i] * scale; R[i] = x[n + i] * scale }
    await breathe(); return [L, R];
  }
  G.Store = {
    list: () => act('readonly', s => s.getAll()),
    // stems: {voc: [left, right], ...}. Everything is written together, so a song is never half saved
    async save(details, file, stems) {
      const parts = { file: { type: file.type, data: await bytes(file) } }; let size = file.size; for (const id in stems) { parts[id] = await pack(stems[id]); size += parts[id].pcm.byteLength }
      const d = { ...details, size, savedAt: Date.now() }; await act('readwrite', (s, p) => { for (const k in parts) p.put(parts[k], [d.id, k]); s.put(d) }); return size;
    },
    update: details => act('readwrite', s => { const r = s.get(details.id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, ...details }) } }),
    async file(id) { const f = await act('readonly', (s, p) => p.get([id, 'file'])); return f && f.data ? new Blob([f.data], { type: f.type }) : f },
    async stem(id, part) { const v = await act('readonly', (s, p) => p.get([id, part])); return v ? unpack(v) : null },
    remove: id => act('readwrite', (s, p) => { s.delete(id); p.delete(range(id)) }),
  };
})(typeof self !== 'undefined' ? self : globalThis);
