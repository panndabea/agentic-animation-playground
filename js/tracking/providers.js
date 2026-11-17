// Tracking providers behind one interface:
//   id, label, isSupported(), requestPermissions(), start(), getPose(), recenter(), stop()
// getPose() → { position|null, rotation: [x,y,z,w]|null, timestamp, trackingState, diagnostics }
import * as THREE from 'three';
import { devicePoseFromPosit, reprojectionError, focalPxFromFov } from '../core/tracking.js';

const DEG = Math.PI / 180;

/** Device orientation (3DoF). Position is never measured: the viewfinder adds virtual translation. */
export class GyroTrackingProvider {
  constructor() { this.id = 'gyro'; this.label = '3DoF Orientation + Virtual Position'; this.q = null; this.at = 0; this.screen = 0; this.on = false; }
  async isSupported() { return typeof DeviceOrientationEvent !== 'undefined'; }
  async requestPermissions() {
    if (typeof DeviceOrientationEvent?.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission(); // iOS: must run inside a tap
      if (res !== 'granted') throw new Error('Motion permission denied.');
    }
  }
  async start() {
    const zee = new THREE.Vector3(0, 0, 1); const e = new THREE.Euler(); const qs = new THREE.Quaternion();
    const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // camera looks out of the back of the device
    this.onScreen = () => { this.screen = screen.orientation?.angle ?? window.orientation ?? 0; };
    // alpha/beta/gamma are intrinsic Z-X'-Y'' angles; three.js DeviceOrientationControls convention
    this.onOrient = (ev) => {
      if (ev.alpha === null || ev.beta === null) return;
      e.set(ev.beta * DEG, ev.alpha * DEG, -ev.gamma * DEG, 'YXZ');
      this.q = new THREE.Quaternion().setFromEuler(e).multiply(q1).multiply(qs.setFromAxisAngle(zee, -this.screen * DEG));
      this.at = performance.now();
    };
    this.onScreen(); this.on = true;
    window.addEventListener('deviceorientation', this.onOrient);
    window.addEventListener('orientationchange', this.onScreen);
    screen.orientation?.addEventListener?.('change', this.onScreen);
  }
  getPose() {
    if (!this.q) return null;
    const age = performance.now() - this.at;
    return { position: null, rotation: this.q.toArray(), timestamp: this.at, trackingState: age < 500 ? 'tracking' : 'lost', diagnostics: { ageMs: Math.round(age) } };
  }
  recenter() { /* heading offset is kept by the viewfinder */ }
  async stop() {
    this.on = false; this.q = null;
    window.removeEventListener('deviceorientation', this.onOrient);
    window.removeEventListener('orientationchange', this.onScreen);
    screen.orientation?.removeEventListener?.('change', this.onScreen);
  }
}

/**
 * Printed ArUco marker seen by the rear camera (6DoF relative to the marker).
 * Intrinsics are estimated from an assumed field of view, so poses are approximate.
 * The marker must be mounted upright; its centre is the tracking origin.
 */
export class MarkerTrackingProvider {
  constructor({ markerMm = 150, markerId = 0, dictionary = 'ARUCO_MIP_36h12', hfovDeg = 63, procWidth = 640 } = {}) {
    Object.assign(this, { id: 'marker', label: 'Marker 6DoF (approximate)', markerMm, markerId, dictionary, hfovDeg, procWidth });
    this.pose = null; this.lastValid = null; this.times = []; this.diag = {}; this.on = false; this.busy = false;
  }
  async isSupported() { return !!navigator.mediaDevices?.getUserMedia && typeof Worker !== 'undefined'; }
  async requestPermissions() {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  }
  async start() {
    if (!this.stream) await this.requestPermissions();
    this.video = Object.assign(document.createElement('video'), { playsInline: true, muted: true, autoplay: true });
    this.video.setAttribute('playsinline', ''); this.video.srcObject = this.stream;
    // an off-document video may stop delivering new frames (Chrome, iOS Safari), so keep it in the page, invisible
    Object.assign(this.video.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none' });
    document.body.append(this.video);
    await this.video.play().catch(() => {});
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.worker = new Worker(new URL('./marker-worker.js', import.meta.url));
    this.worker.onmessage = (e) => this.onResult(e.data);
    this.worker.postMessage({ type: 'init', markerMm: this.markerMm, markerId: this.markerId, dictionary: this.dictionary, focalPx: 500 });
    this.on = true; this.loop();
  }
  loop() {
    if (!this.on) return;
    const v = this.video;
    // backpressure: one frame in flight; slower devices simply get fewer updates
    if (!this.busy && v.videoWidth) {
      const w = Math.min(this.procWidth, v.videoWidth); const h = Math.round((w * v.videoHeight) / v.videoWidth);
      this.canvas.width = w; this.canvas.height = h; this.ctx.drawImage(v, 0, 0, w, h);
      const img = this.ctx.getImageData(0, 0, w, h);
      this.focalPx = focalPxFromFov(w, this.hfovDeg);
      this.busy = true;
      this.worker.postMessage({ type: 'frame', width: w, height: h, buffer: img.data.buffer, focalPx: this.focalPx, at: performance.now() }, [img.data.buffer]);
    }
    this.raf = requestAnimationFrame(() => this.loop());
  }
  onResult(r) {
    if (r.type !== 'result') return;
    this.busy = false;
    const now = performance.now();
    this.times.push(now); while (this.times.length && now - this.times[0] > 2000) this.times.shift();
    this.diag = { visibleMarkers: r.count, ids: r.ids, detectMs: Math.round(r.ms), updateHz: +(this.times.length / 2).toFixed(1), frame: `${r.width}×${r.height}`, approximateIntrinsics: true, hfovDeg: this.hfovDeg };
    if (!r.marker) return;
    const err = reprojectionError(r.marker.rotation, r.marker.translation, this.markerMm, this.focalPx, r.marker.corners);
    const p = devicePoseFromPosit(r.marker.rotation, r.marker.translation);
    this.lastValid = { position: p.position, rotation: p.quaternion, timestamp: now, sizePx: r.marker.sizePx, reprojErrorPx: err };
  }
  getPose() {
    const v = this.lastValid; const now = performance.now();
    if (!v) return { position: null, rotation: null, timestamp: now, trackingState: 'lost', diagnostics: { ...this.diag, lastPoseAgeMs: null } };
    const age = now - v.timestamp;
    const interval = this.times.length > 1 ? (this.times[this.times.length - 1] - this.times[0]) / (this.times.length - 1) : 500;
    const state = age > Math.max(600, 3 * interval) ? 'lost' : (v.sizePx < 45 || v.reprojErrorPx > 3 ? 'limited' : 'tracking');
    return { position: v.position, rotation: v.rotation, timestamp: v.timestamp, trackingState: state,
      diagnostics: { ...this.diag, markerPx: Math.round(v.sizePx), reprojErrorPx: +v.reprojErrorPx.toFixed(2), lastPoseAgeMs: Math.round(age) } };
  }
  recenter() {}
  async stop() {
    this.on = false; cancelAnimationFrame(this.raf); this.worker?.terminate(); this.worker = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.lastValid = null;
    this.video?.remove(); this.video = null;
  }
}

/** Printable marker sheet: exact size, 100 mm ruler and print instructions. */
export async function printableMarkerHtml({ AR, id = 0, markerMm = 150, dictionary = 'ARUCO_MIP_36h12' }) {
  const dict = new AR.Dictionary(dictionary);
  const svg = dict.generateSVG(id);
  const cells = dict.markSize + 2; const black = dict.markSize; // generateSVG adds a 1-cell white margin
  const total = (markerMm * cells) / black;
  const ticks = Array.from({ length: 11 }, (_, i) => `<line x1="${i * 10}" y1="0" x2="${i * 10}" y2="${i % 5 ? 3 : 6}" stroke="#000" stroke-width="0.3"/>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>Viewfinder marker ${dictionary} #${id} · ${markerMm} mm</title>
<style>@page{size:A4;margin:12mm}body{font:12px system-ui;margin:0}.m{width:${total}mm;height:${total}mm}.m svg{width:100%;height:100%;display:block}.ruler{width:100mm;height:8mm}</style>
<h1 style="font-size:16px">Viewfinder tracking marker</h1>
<p>Dictionary <b>${dictionary}</b>, ID <b>${id}</b>. Black square edge: <b>${markerMm} mm</b>. Print at <b>100 % / actual size</b> (no “fit to page”).</p>
<div class="m">${svg}</div>
<p>Check the print: this ruler must measure exactly 100 mm.</p>
<svg class="ruler" viewBox="0 0 100 8"><line x1="0" y1="0" x2="100" y2="0" stroke="#000" stroke-width="0.4"/>${ticks}</svg>
<p>Mount the sheet upright and flat (wall, screen, board) with good, even light. If the black square does not measure ${markerMm} mm, enter the measured size in the viewfinder.</p>`;
}
