// Pose sources for Motion Studio: the webcam through MediaPipe Pose Landmarker (runs locally in the
// browser; frames never leave the device) and a deterministic synthetic performance for demos/tests.
import { BodyMarkerSource } from './marker-source.js';
const MP_VERSION = '1.2.2';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
export const POSE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

let landmarkerP = null;
async function createLandmarker() {
  landmarkerP ||= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(globalThis.__mediapipeModuleUrl || `${MP_BASE}/vision_bundle.mjs`);
    const vision = await FilesetResolver.forVisionTasks(globalThis.__mediapipeWasmBase || `${MP_BASE}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: globalThis.__poseModelUrl || POSE_MODEL_URL, delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { return { landmarker: await make('GPU'), delegate: 'GPU' }; } catch { return { landmarker: await make('CPU'), delegate: 'CPU' }; }
  })();
  landmarkerP.catch(() => { landmarkerP = null; });
  return landmarkerP;
}

export async function listCameras() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
}

/** Webcam + MediaPipe. onFrame(frame | null) per processed video frame. */
export class WebcamSource {
  constructor(video, markerConfig = null) { this.video = video; this.markerConfig = markerConfig; this.kind = 'webcam'; this.onFrame = () => {}; this.onMarker = () => {}; this.running = false; this.stream = null; this.delegate = null; this.inferenceMs = 0; this.stride = 1; }
  async start(deviceId) {
    const run = this.run = {};
    if (!navigator.mediaDevices?.getUserMedia) throw new Error(window.isSecureContext ? 'This browser cannot access cameras.' : 'Camera access needs HTTPS.');
    const stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (this.run !== run) { for (const track of stream.getTracks()) track.stop(); return; }
    this.stream = stream;
    this.video.srcObject = this.stream; this.video.muted = true; this.video.playsInline = true; await this.video.play();
    if (this.run !== run) return;
    if (this.markerConfig) {
      this.marker = new BodyMarkerSource(this.markerConfig, (m) => { if (this.run === run) this.onMarker(m); });
      await this.marker.start();
      if (this.run !== run) return;
    }
    const { landmarker, delegate } = await createLandmarker();
    if (this.run !== run) return;
    this.delegate = delegate; this.running = true;
    let lastVideoTime = -1; let lastTs = 0; let n = 0;
    const v = this.video; const vfc = 'requestVideoFrameCallback' in v;
    const step = () => {
      if (!this.running) return;
      if (v.readyState >= 2 && v.currentTime !== lastVideoTime && n++ % this.stride === 0) {
        lastVideoTime = v.currentTime;
        const ts = Math.max(performance.now(), lastTs + 1); lastTs = ts;
        const t0 = performance.now();
        try {
          let input = v;
          if (this.marker) {
            this.snapshot ||= document.createElement('canvas');
            const width = Math.min(1280, v.videoWidth); const height = Math.round(width * v.videoHeight / v.videoWidth);
            if (this.snapshot.width !== width || this.snapshot.height !== height) { this.snapshot.width = width; this.snapshot.height = height; }
            this.snapshot.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, width, height);
            input = this.snapshot;
          }
          const r = landmarker.detectForVideo(input, ts);
          const dt = performance.now() - t0; this.inferenceMs = this.inferenceMs ? this.inferenceMs * 0.9 + dt * 0.1 : dt;
          if (this.inferenceMs > 24 && this.stride < 3) this.stride++; else if (this.inferenceMs < 12 && this.stride > 1) this.stride--;
          const world = r.worldLandmarks?.[0]; const image = r.landmarks?.[0];
          this.marker?.update(input, ts, world);
          this.onFrame(world && image ? { timestamp: ts, world, image } : null);
        } catch (e) { this.onFrame(null); this.error = e.message; }
      }
      this.handle = vfc ? v.requestVideoFrameCallback(step) : requestAnimationFrame(step);
    };
    step();
  }
  stop() {
    this.run = null; this.running = false;
    this.marker?.stop(); this.marker = null;
    if (this.snapshot) { this.snapshot.width = 0; this.snapshot.height = 0; this.snapshot = null; }
    for (const t of this.stream?.getTracks() || []) t.stop();
    if (this.video.srcObject === this.stream) this.video.srcObject = null;
    this.stream = null;
  }
}

/** Replays the bundled synthetic landmark sequence in real time (no camera). */
export class SyntheticSource {
  constructor() { this.kind = 'synthetic'; this.onFrame = () => {}; this.timer = null; this.holding = false; this.dropout = null; }
  async start() {
    const run = this.run = {};
    this.seq ||= await fetch(new URL('../../data/mocap/synthetic-sequence.json', import.meta.url)).then((r) => r.json());
    if (this.run !== run) return;
    const seq = this.seq; this.t0 = performance.now(); this.running = true; let lastIdx = -1;
    // driven by animation frames (like a webcam's video frames) so a busy renderer cannot starve it
    const step = () => {
      if (!this.running) return;
      const now = performance.now();
      const idx = this.holding ? 0 : Math.floor(((now - this.t0) / 1000) * seq.fps) % seq.frames.length;
      if (this.dropout && now >= this.dropout.from && now < this.dropout.to) this.onFrame(null);
      else if (idx !== lastIdx || this.holding) {
        lastIdx = idx;
        const world = seq.frames[idx].map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
        this.onFrame({ timestamp: now, world, image: world.map((p) => ({ x: 0.5 + p.x / 3.2, y: 0.5 + (p.y + 0.25) / 2.4, z: p.z, visibility: p.visibility })) });
      }
      this.timer = requestAnimationFrame(step);
    };
    step();
  }
  holdNeutral(on) { if (this.holding && !on) this.t0 = performance.now(); this.holding = on; }
  /** Simulates the performer leaving the frame for `ms`. */
  leaveFrame(ms) { const now = performance.now(); this.dropout = { from: now, to: now + ms }; }
  stop() { this.run = null; this.running = false; cancelAnimationFrame(this.timer); this.timer = null; }
}
