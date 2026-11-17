// Classic worker: ArUco detection + POSIT pose off the main thread (js-aruco2).
/* global AR, POS */
importScripts('../../vendor/js-aruco2/cv.js', '../../vendor/js-aruco2/aruco.js', '../../vendor/js-aruco2/svd.js', '../../vendor/js-aruco2/posit1.js');
let detector = null; let posit = null; let cfg = {};
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    cfg = m; detector = new AR.Detector({ dictionaryName: m.dictionary });
    posit = new POS.Posit(m.markerMm, m.focalPx);
    self.postMessage({ type: 'ready' });
    return;
  }
  if (m.type !== 'frame' || !detector) return;
  if (m.focalPx !== posit.focalLength) posit = new POS.Posit(cfg.markerMm, m.focalPx);
  const t0 = performance.now();
  const markers = detector.detect({ width: m.width, height: m.height, data: new Uint8ClampedArray(m.buffer) });
  const mk = markers.find((x) => x.id === cfg.markerId);
  const out = { type: 'result', count: markers.length, ids: markers.map((x) => x.id), ms: performance.now() - t0, width: m.width, height: m.height, at: m.at };
  if (mk) {
    const corners = mk.corners.map((c) => ({ x: c.x - m.width / 2, y: m.height / 2 - c.y }));
    const pose = posit.pose(corners);
    const edge = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    out.marker = { corners, rotation: pose.bestRotation, translation: pose.bestTranslation, sizePx: (edge(corners[0], corners[1]) + edge(corners[1], corners[2]) + edge(corners[2], corners[3]) + edge(corners[3], corners[0])) / 4 };
  }
  self.postMessage(out, []);
};
