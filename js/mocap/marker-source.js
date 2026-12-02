// Observe the SAME video stream as pose tracking. No second camera or stored pixels.
import { focalPxFromFov, reprojectionError } from '../core/tracking.js';
import { torsoOffset, hipFromMarker } from './root-motion.js';

export class BodyMarkerSource {
  constructor(config, onMeasurement) {
    this.config = { ...config }; this.onMeasurement = onMeasurement; this.worker = null; this.busy = false;
  }
  async start() {
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    const worker = this.worker = new Worker(new URL('../tracking/marker-worker.js', import.meta.url));
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Marker-Erkennung konnte nicht starten.')), 5000);
      this.cancelStart = () => { clearTimeout(timer); reject(new Error('Marker-Aufnahme abgebrochen.')); };
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Marker-Erkennung fehlgeschlagen.')); this.onMeasurement({ timestamp: performance.now(), position: null, state: 'lost' }); };
      worker.onmessage = ({ data: r }) => {
        if (this.worker !== worker) return;
        if (r.type === 'ready') { clearTimeout(timer); this.cancelStart = null; resolve(); return; }
        if (r.type !== 'result') return;
        this.busy = false;
        const mk = r.marker;
        const error = mk ? reprojectionError(mk.rotation, mk.translation, this.config.markerMm, this.focalPx, mk.corners) : Infinity;
        const good = mk && mk.sizePx >= 32 && Number.isFinite(error) && error <= 3 && mk.translation.every(Number.isFinite) && mk.translation[2] > 0;
        const position = good ? hipFromMarker(mk.translation.map((v) => v / 1000), this.offset) : null;
        this.onMeasurement({ timestamp: r.at, position, state: !mk ? 'lost' : position ? 'tracking' : 'limited', reason: !mk ? 'lost' : mk.sizePx < 32 ? 'small' : !this.offset ? 'body' : 'pose', sizePx: mk?.sizePx ?? 0 });
      };
      worker.postMessage({ type: 'init', markerId: 0, dictionary: 'ARUCO_MIP_36h12', markerMm: this.config.markerMm, focalPx: 500 });
    });
  }
  update(video, at, world) {
    const sourceWidth = video.videoWidth || video.width; const sourceHeight = video.videoHeight || video.height;
    if (!this.worker || this.busy || !sourceWidth || at - (this.lastDispatchAt ?? -Infinity) < 1000 / 30) return;
    this.lastDispatchAt = at;
    const width = Math.min(1280, sourceWidth); const height = Math.round(width * sourceHeight / sourceWidth);
    this.canvas.width = width; this.canvas.height = height;
    this.ctx.drawImage(video, 0, 0, width, height);
    const pixels = this.ctx.getImageData(0, 0, width, height);
    this.focalPx = focalPxFromFov(width, this.config.hfovDeg);
    this.offset = torsoOffset(world, this.config.mount); this.busy = true;
    this.worker.postMessage({ type: 'frame', width, height, focalPx: this.focalPx, at, buffer: pixels.data.buffer }, [pixels.data.buffer]);
  }
  stop() { this.cancelStart?.(); this.cancelStart = null; this.worker?.terminate(); this.worker = null; this.busy = false; this.canvas = null; this.ctx = null; }
}
