// Around the Beat This! network (CPJKU, MIT): audio at 22.05 kHz -> log-mel frames, and beat scores -> tempo.
(function (G) {
  const N = 1024, HOP = 441, MELS = 128, SR = 22050;
  const cs = new Float64Array(N / 2), sn = new Float64Array(N / 2), win = new Float64Array(N);
  for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = Math.sin(2 * Math.PI * i / N) }
  for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
  function fft(re, im) {
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
    for (let size = 2; size <= N; size <<= 1) { const h = size >> 1, st = N / size; for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < h; j++, k += st) { const a = i + j, b = a + h, tr = re[b] * cs[k] + im[b] * sn[k], ti = im[b] * cs[k] - re[b] * sn[k]; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti } }
  }
  // Slaney mel scale, triangles of height 1
  const toMel = f => f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27), toHz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27);
  const edge = Array.from({ length: MELS + 2 }, (_, i) => toHz(toMel(30) + (toMel(11000) - toMel(30)) * i / (MELS + 1)));
  const bank = Array.from({ length: MELS }, (_, m) => { const w = []; for (let k = 0; k <= N / 2; k++) { const f = k * SR / N, v = Math.min((f - edge[m]) / (edge[m + 1] - edge[m]), (edge[m + 2] - f) / (edge[m + 2] - edge[m + 1])); if (v > 0) w.push([k, v]) } return w });
  function mel(x) {
    const T = 1 + Math.floor(x.length / HOP), out = new Float32Array(T * MELS), re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2 + 1), L = x.length;
    for (let t = 0; t < T; t++) {
      for (let i = 0; i < N; i++) { let p = t * HOP - N / 2 + i; if (p < 0) p = -p; if (p >= L) p = 2 * L - 2 - p; re[i] = (x[p] || 0) * win[i]; im[i] = 0 }
      fft(re, im); for (let k = 0; k <= N / 2; k++) mag[k] = Math.hypot(re[k], im[k]) / 32;
      for (let m = 0; m < MELS; m++) { let s = 0; for (const [k, v] of bank[m]) s += mag[k] * v; out[t * MELS + m] = Math.log1p(1000 * s) }
    }
    return { data: out, dims: [1, T, MELS] };
  }
  // beat scores at 50 per second -> beats per minute, or 0 when too few beats were heard
  function tempo(b) {
    const p = []; for (let i = 0; i < b.length; i++) { if (!(b[i] > 0)) continue; let top = true; for (let j = Math.max(0, i - 3); j <= Math.min(b.length - 1, i + 3); j++) if (b[j] > b[i]) top = false; if (!top) continue; const a = b[Math.max(0, i - 1)], c = b[i], d = b[Math.min(b.length - 1, i + 1)], e = a - 2 * c + d; p.push(i + (e < 0 ? .5 * (a - d) / e : 0)) }
    if (p.length < 4) return 0;
    const d = p.slice(1).map((v, i) => v - p[i]), m = d.slice().sort((a, b) => a - b)[d.length >> 1], good = d.filter(v => Math.abs(v / m - 1) < .2), mean = good.reduce((a, v) => a + v, 0) / good.length;
    let k = mean;
    if (good.length / d.length > .8) { let n = 0; const xs = p.map((v, i) => i ? n += Math.round(d[i - 1] / m) : 0), mx = xs.reduce((a, v) => a + v, 0) / p.length, mp = p.reduce((a, v) => a + v, 0) / p.length; let u = 0, w = 0; xs.forEach((v, i) => { u += (v - mx) * (p[i] - mp); w += (v - mx) ** 2 }); const q = u / w; if (Math.abs(q / m - 1) < .04) k = q }
    return 3000 / k;
  }

  // ---------- beats of a whole song ----------
  // The network is given 30 seconds at a time; pieces overlap a little because its answer is unsure at the edges.
  const PIECE = 1500, EDGE = 6;
  async function listen(x, run) { // x: mono at 22.05 kHz; run(mel) -> {beat, down} scores
    const { data, dims } = mel(x), T = dims[1], beat = new Float32Array(T).fill(-9), down = new Float32Array(T).fill(-9);
    for (let at = 0; at < T; at += PIECE - 2 * EDGE) {
      const from = Math.max(0, Math.min(at, T - PIECE)), n = Math.min(PIECE, T - from), r = await run({ data: data.slice(from * MELS, (from + n) * MELS), dims: [1, n, MELS] });
      const lo = from ? EDGE : 0, hi = from + n < T ? n - EDGE : n; beat.set(r.beat.subarray(lo, hi), from + lo); down.set(r.down.subarray(lo, hi), from + lo);
      if (from + n >= T) break;
    }
    return { beats: sharpen(peaks(beat), x), downs: peaks(down) };
  }
  // the network answers in steps of 20 ms, so move each beat onto the sharpest rise in loudness close to it
  function sharpen(beats, x) {
    const H = 32, near = Math.round(.05 * SR / H), W = 8, n = Math.floor(x.length / H), sum = new Float64Array(n + 1); for (let i = 0; i < n; i++) { let e = 0; for (let j = i * H; j < i * H + H; j++) e += x[j] * x[j]; sum[i + 1] = sum[i] + e }
    const rise = i => i < W || i + W > n ? 0 : Math.sqrt(sum[i + W] - sum[i]) - Math.sqrt(sum[i] - sum[i - W]);
    return beats.map(t => { const c = Math.round(t * SR / H); let best = c, top = 0; for (let i = c - near; i <= c + near; i++) { const v = rise(i); if (v > top) { top = v; best = i } } const loud = Math.sqrt((sum[Math.min(n, c + 60)] - sum[Math.max(0, c - 60)]) / 15) || 1; return top > .25 * loud ? +(best * H / SR).toFixed(4) : t });
  }
  function peaks(b) {
    const p = [];
    for (let i = 0; i < b.length; i++) { if (!(b[i] > 0)) continue; let top = true; for (let j = Math.max(0, i - 3); j <= Math.min(b.length - 1, i + 3); j++) if (b[j] > b[i] || (b[j] === b[i] && j < i)) top = false; if (!top) continue; const a = b[Math.max(0, i - 1)], c = b[i], d = b[Math.min(b.length - 1, i + 1)], e = a - 2 * c + d; p.push(+((i + (e < 0 ? .5 * (a - d) / e : 0)) / 50).toFixed(4)) }
    return p;
  }
  const middle = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const fit = (t, lo, hi) => { let r = line(t, lo, hi); for (let pass = 0; pass < 2; pass++) r = line(t, lo, hi, r); return r }; // second look leaves out beats far from the line
  const line = (t, lo, hi, old) => { let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; const far = old ? Math.max(.006, middle(Array.from({ length: hi - lo + 1 }, (_, i) => Math.abs(t[lo + i] - old[0] * (lo + i) - old[1]))) * 2.5) : 0; for (let i = lo; i <= hi; i++) { if (old && Math.abs(t[i] - old[0] * i - old[1]) > far) continue; n++; sx += i; sy += t[i]; xx += i * i; xy += i * t[i] } if (n < 3) return old || [t[1] - t[0], t[0]]; const k = (n * xy - sx * sy) / (n * xx - sx * sx); return [k, (sy - k * sx) / n] };

  // An even grid over the whole song at the tempo shown on the page: {t: beat times, bar: true where a bar starts, per: beats in a bar}
  function grid({ beats, downs }, dur, bpm) {
    if (!beats || beats.length < 8) return null;
    // 1. fill the gaps, drop strays
    const typical = middle(beats.slice(1).map((v, i) => v - beats[i])); let t = [beats[0]]; const recent = [typical];
    for (let i = 1; i < beats.length; i++) { const step = middle(recent.slice(-9)), last = t[t.length - 1], gap = beats[i] - last, n = Math.round(gap / step); if (n < 1 || gap < .6 * step) continue; for (let k = 1; k < n; k++) t.push(last + gap * k / n); t.push(beats[i]); if (n === 1) recent.push(gap) }
    // 2. smooth: one straight line if the song keeps strict time, otherwise a short moving fit
    const [k, c] = fit(t, 0, t.length - 1), off = t.map((v, i) => Math.abs(v - k * i - c)).sort((a, b) => a - b), strict = off[Math.floor(off.length * .95)] < .035;
    t = strict ? t.map((_, i) => k * i + c) : t.map((_, i) => { const lo = Math.max(0, Math.min(i - 4, t.length - 9)), hi = Math.min(t.length - 1, lo + 8), [a, b] = fit(t, lo, hi); return a * i + b });
    // 3. reach the start and end of the song
    const first = t[1] - t[0], final = t[t.length - 1] - t[t.length - 2]; let before = 0; while (t[0] - first >= -.02) { t.unshift(t[0] - first); before++ } while (t[t.length - 1] + final < dur) t.push(t[t.length - 1] + final);
    // 4. bars
    const near = v => { let lo = 0, hi = t.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= v) lo = m; else hi = m } return v - t[lo] < t[hi] - v ? lo : hi };
    let marks = [...new Set((downs || []).map(near))].sort((a, b) => a - b); const steps = {}; marks.slice(1).forEach((m, i) => { const d = m - marks[i]; if (d > 1 && d < 8) steps[d] = (steps[d] || 0) + 1 });
    const per = +(Object.entries(steps).sort((a, b) => b[1] - a[1])[0] || [4])[0];
    // 5. follow the tempo on the page when it is half or double what the network heard
    const heard = 60 / middle(t.slice(1).map((v, i) => v - t[i])), f = [.25, .5, 1, 2, 4].find(r => Math.abs(bpm / heard / r - 1) < .1);
    if (!f) { const p = 60 / bpm, a = t[marks[0] || 0], n0 = Math.floor(a / p); t = []; for (let i = -n0; a + i * p < dur; i++) t.push(a + i * p); marks = [n0] }
    else if (f > 1) { const u = []; t.forEach((v, i) => { const e = i + 1 < t.length ? t[i + 1] - v : final; for (let j = 0; j < f; j++) u.push(v + e * j / f) }); t = u; marks = marks.map(m => m * f) }
    else if (f < 1) { const s = 1 / f, votes = Array(s).fill(0); marks.forEach(m => votes[m % s]++); const o = votes.indexOf(Math.max(...votes)); t = t.filter((_, i) => i % s === o); marks = marks.filter(m => m % s === o).map(m => (m - o) / s) }
    const bar = new Array(t.length).fill(false); if (!marks.length) marks = [0];
    // keep marks that agree with the usual bar length, and carry the count between them
    const start = marks.find((m, i) => i + 1 < marks.length && marks[i + 1] - m === per) ?? marks[0]; for (let i = start; i >= 0; i -= per) bar[i] = true;
    for (let i = start; i < t.length;) { bar[i] = true; const next = marks.find(m => m > i && m <= i + per && m - i > 1); i = next && marks.includes(next + per) ? next : i + per }
    return { t, bar, per };
  }
  // where singing starts, how loud it is, from a vocal stem
  function voice(ch, sampleRate) {
    const n = Math.floor(sampleRate / 20), e = []; for (let i = 0; i + n <= ch.length; i += n) { let s = 0; for (let j = i; j < i + n; j += 4) s += ch[j] * ch[j]; e.push(Math.sqrt(s * 4 / n)) }
    const top = e.slice().sort((a, b) => a - b)[Math.floor(e.length * .95)] || 0, on = e.map(v => v > top * .2); let from = on.findIndex((v, i) => v && on.slice(i, i + 8).filter(Boolean).length >= 6); if (from < 0) from = 0;
    const loud = e.filter((v, i) => on[i]); return { from: from / 20, level: Math.sqrt(loud.reduce((a, v) => a + v * v, 0) / (loud.length || 1)) };
  }
  G.BeatNet = { mel, tempo, listen, grid, voice, SR };
})(typeof self !== 'undefined' ? self : globalThis);
