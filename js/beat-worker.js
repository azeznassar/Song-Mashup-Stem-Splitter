// Listens to a song with the Beat This! network. {x} alone asks for the tempo of an excerpt; {x, whole: true} asks for every beat.
// The first message brings the model; later ones reuse it.
let session = null;
self.onmessage = async e => {
  try {
    const { base, ort: file, model, x, whole } = e.data;
    if (!session) {
      importScripts(base + 'vendor/' + file, base + 'js/beat.js' + self.location.search);
      ort.env.wasm.wasmPaths = base + 'vendor/'; ort.env.wasm.numThreads = 1;
      session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
    }
    const run = async m => { const r = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', m.data, m.dims) }); return { beat: r.beat.data, down: r.downbeat.data } };
    postMessage(whole ? { beats: await BeatNet.listen(x, run) } : { bpm: BeatNet.tempo((await run(BeatNet.mel(x))).beat) });
  } catch (err) { postMessage({ bpm: 0, beats: null, msg: String(err && err.message || err) }) }
};
