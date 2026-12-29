// Listens to 30 seconds of a song with the Beat This! network and reports the tempo it hears.
// The first message brings the model; later ones reuse it.
let session = null;
self.onmessage = async e => {
  try {
    const { base, model, x } = e.data;
    if (!session) {
      importScripts(base + 'vendor/ort.webgpu.min.js', base + 'js/beat.js');
      ort.env.wasm.wasmPaths = base + 'vendor/'; ort.env.wasm.numThreads = 1;
      session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
    }
    const m = BeatNet.mel(x), r = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', m.data, m.dims) });
    postMessage({ bpm: BeatNet.tempo(r.beat.data) });
  } catch (err) { postMessage({ bpm: 0, msg: String(err && err.message || err) }) }
};
