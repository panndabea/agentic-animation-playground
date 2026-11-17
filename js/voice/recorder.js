// Short-utterance microphone capture. The microphone opens only on an explicit
// start, every track is stopped on stop/cancel, and audio stays in memory.
import { micError, VoiceError } from './errors.js';

export async function openMic(audio = { channelCount: 1, echoCancellation: true, noiseSuppression: true }) {
  if (!navigator.mediaDevices?.getUserMedia) throw micError(null);
  try {
    return await navigator.mediaDevices.getUserMedia({ audio });
  } catch (e) { throw micError(e); }
}

export const releaseMic = (stream) => { for (const t of stream?.getTracks() || []) t.stop(); };

export class MicRecorder {
  constructor({ maxSeconds = 30, onTick = () => {}, onLimit = () => {}, onInterrupted = () => {} } = {}) {
    Object.assign(this, { maxSeconds, onTick, onLimit, onInterrupted });
    this.stream = null; this.mr = null; this.chunks = []; this.timer = null;
  }

  get active() { return !!this.mr; }

  /** Starts recording; an existing stream (shared with another engine) is reused but then owned by the recorder. */
  async start(stream = null) {
    if (typeof MediaRecorder === 'undefined') throw new VoiceError('rec-unsupported', 'This browser cannot record audio (MediaRecorder is missing).');
    this.stream = stream || await openMic();
    this.chunks = [];
    this.mr = new MediaRecorder(this.stream);
    this.mr.ondataavailable = (e) => { if (e.data?.size) this.chunks.push(e.data); };
    for (const t of this.stream.getAudioTracks()) t.onended = () => { if (this.mr) this.onInterrupted(); };
    this.mr.start(250);
    this.t0 = performance.now();
    this.timer = setInterval(() => {
      const s = (performance.now() - this.t0) / 1000;
      this.onTick(s);
      if (s >= this.maxSeconds) this.onLimit();
    }, 200);
  }

  /** Stops and returns { blob, durationMs }. */
  stop() {
    const mr = this.mr;
    if (!mr) return Promise.resolve(null);
    const durationMs = performance.now() - this.t0;
    return new Promise((resolve) => {
      mr.onstop = () => { const blob = new Blob(this.chunks, { type: mr.mimeType || 'audio/webm' }); this.cleanup(); resolve({ blob, durationMs }); };
      mr.stop();
    });
  }

  cancel() {
    if (this.mr) { this.mr.onstop = null; try { this.mr.stop(); } catch { /* already stopped */ } }
    this.cleanup();
  }

  cleanup() {
    clearInterval(this.timer); this.timer = null;
    releaseMic(this.stream);
    this.stream = null; this.mr = null; this.chunks = [];
  }
}

/** Decodes a recording to 16 kHz mono Float32 PCM (what Whisper expects). */
export async function decodeTo16k(blob) {
  const data = await blob.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const buf = await ctx.decodeAudioData(data);
  if (buf.numberOfChannels === 1) return buf.getChannelData(0);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const ch = buf.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += ch[i] / buf.numberOfChannels; }
  return out;
}
