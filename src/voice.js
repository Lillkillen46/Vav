// Rösttyping helt lokalt med Whisper (transformers.js). Modellen hämtas en gång (~75 MB) och cachas.
// Ljudet lämnar aldrig datorn.
let asrPromise = null;
function getAsr(onStatus) {
  if (!asrPromise) {
    asrPromise = (async () => {
      onStatus?.('Laddar talmodell…');
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      return pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'wasm' });
    })().catch((e) => { asrPromise = null; throw e; });
  }
  return asrPromise;
}

export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.start();
  getAsr(); // börja ladda medan man pratar
  return {
    async stop(onStatus) {
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      stream.getTracks().forEach((t) => t.stop());
      const buf = await new Blob(chunks).arrayBuffer();
      const ctx = new AudioContext({ sampleRate: 16000 });
      const audio = await ctx.decodeAudioData(buf);
      const data = audio.getChannelData(0);
      ctx.close();
      const asr = await getAsr(onStatus);
      onStatus?.('Skriver ut…');
      const out = await asr(data, { language: 'swedish', task: 'transcribe', chunk_length_s: 30 });
      return (out.text || '').trim();
    },
    cancel() { try { rec.stop(); } catch { /* redan stoppad */ } stream.getTracks().forEach((t) => t.stop()); },
  };
}
