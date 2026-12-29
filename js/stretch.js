// Changes key and speed separately, using the Signalsmith Stretch engine.
// The same file runs in two places: as an AudioWorklet for live playback, and as a Worker for saving files.
// Both need vendor/signalsmith-stretch.js to be loaded first.

class Stretcher {
  static async create(channels, sampleRate) { const wasm = await StretchEngine(); wasm._main(); return new Stretcher(wasm, channels, sampleRate) }
  constructor(wasm, channels, sampleRate) {
    this.wasm = wasm; this.channels = channels; this.sampleRate = sampleRate;
    wasm._presetDefault(channels, sampleRate);
    this.inLatency = wasm._inputLatency(); this.outLatency = wasm._outputLatency();
    this.length = this.inLatency + this.outLatency; // the stretch of input the engine looks at for each block
    this.pointer = wasm._setBuffers(channels, this.length);
  }
  memory() { return this.wasm.exports ? this.wasm.exports.memory.buffer : this.wasm.HEAP8.buffer }
  // read(channel, firstSample, destination) supplies the input; `at` is the input sample to be heard now
  block(read, at, rate, semitones, out, offset, n) {
    const first = Math.round(at) + this.inLatency - this.length;
    this.wasm._setTransposeSemitones(semitones, 8000 / this.sampleRate);
    for (let c = 0; c < this.channels; c++) read(c, first, new Float32Array(this.memory(), this.pointer + 4 * this.length * c, this.length));
    this.wasm._seek(this.length, rate); this.wasm._process(0, n);
    for (let c = 0; c < this.channels; c++) out[c].set(new Float32Array(this.memory(), this.pointer + 4 * this.length * (this.channels + c), n), offset);
  }
}

if (typeof AudioWorkletProcessor === 'function') {
  // Live playback. The page sends the song in small pieces, just ahead of time.
  registerProcessor('song-stretch', class extends AudioWorkletProcessor {
    constructor(options) {
      super(); this.pieces = []; this.plan = [];
      this.port.onmessage = e => this.message(e.data);
      Stretcher.create(options.outputChannelCount[0], sampleRate).then(s => { this.stretcher = s; this.port.postMessage('ready') });
    }
    message(m) {
      if (m.type === 'start') { this.pieces = []; this.plan = [{ time: m.time, input: 0, rate: m.rate, semitones: m.semitones }] }
      else if (m.type === 'change' && this.plan.length) { const last = this.plan[this.plan.length - 1]; this.plan.push({ time: m.time, input: last.input + (m.time - last.time) * last.rate, rate: m.rate, semitones: m.semitones }) }
      else if (m.type === 'audio') this.pieces.push(m);
      else if (m.type === 'stop') { this.pieces = []; this.plan = [] }
    }
    process(_, outputs) {
      const out = outputs[0], s = this.stretcher; if (!s || !this.plan.length || out.length !== s.channels) return true;
      const time = currentTime + s.outLatency / sampleRate; // the engine works slightly ahead of what is heard
      while (this.plan.length > 1 && this.plan[1].time <= time) this.plan.shift();
      const p = this.plan[0], at = (p.input + (time - p.time) * p.rate) * sampleRate, first = Math.round(at) + s.inLatency - s.length;
      while (this.pieces.length && this.pieces[0].from + this.pieces[0].data[0].length < first - sampleRate / 2) this.pieces.shift();
      s.block((c, from, into) => {
        into.fill(0);
        for (const { from: start, data } of this.pieces) { const x = data[c], a = Math.max(from, start), b = Math.min(from + into.length, start + x.length); if (b > a) into.set(x.subarray(a - start, b - start), a - from) }
      }, at, p.rate, p.semitones, out, 0, out[0].length);
      return true;
    }
  });
} else if (typeof importScripts === 'function') {
  // Saving. Takes a whole stem and returns it at the new key and speed.
  // With `beats` it follows another song instead: beats.to[i] is when a beat should be heard, beats.from[i] where it is in the stem.
  onmessage = async e => {
    try {
      const { engine, channels, sampleRate, rate, semitones, beats, seconds } = e.data;
      importScripts(engine);
      const s = await Stretcher.create(channels.length, sampleRate), n = Math.round(beats ? seconds * sampleRate : channels[0].length / rate), N = 256;
      const out = channels.map(() => new Float32Array(n + N)), scratch = channels.map(() => new Float32Array(N));
      const read = (c, from, into) => { const x = channels[c], a = Math.max(0, from), b = Math.min(x.length, from + into.length); into.fill(0); if (b > a) into.set(x.subarray(a, b), a - from) };
      let i = 0; const follow = t => { // output second -> [input second, speed there]
        const { to, from } = beats; while (i < to.length - 2 && to[i + 1] <= t) i++; const r = (from[i + 1] - from[i]) / (to[i + 1] - to[i]); return [from[i] + (t - to[i]) * r, r];
      };
      for (let t = -N * Math.ceil((s.length + s.outLatency) / N); t < n; t += N) {
        const [at, r] = beats ? follow((t + s.outLatency) / sampleRate) : [(t + s.outLatency) / sampleRate * rate, rate];
        s.block(read, at * sampleRate, r, semitones, t < 0 ? scratch : out, Math.max(0, t), N);
      }
      const done = out.map(x => x.slice(0, n)); postMessage({ out: done }, done.map(x => x.buffer));
    } catch (err) { postMessage({ error: String(err && err.message || err) }) }
  };
}
