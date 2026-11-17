import { test } from 'node:test';
import assert from 'node:assert/strict';
import { devicePoseFromPosit, reprojectionError, calibrate, applyCalibration, headingOf, quatFromMatrix } from '../../js/core/tracking.js';

const close = (a, b, eps = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `${a} vs ${b}`));
const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
test('marker straight ahead puts the device on the marker normal, looking at it', () => {
  const p = devicePoseFromPosit(I, [0, 0, 1500]);
  close(p.position, [0, 0, 1.5]); close(p.quaternion, [0, 0, 0, 1]);
  const q = devicePoseFromPosit(I, [200, -100, 1000]); // marker right of and below the image centre
  close(q.position, [-0.2, 0.1, 1]);
});
test('a turned marker gives the opposite device heading', () => {
  const a = 0.4; // marker rotated about its vertical axis (POSIT frame)
  const R = [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
  const p = devicePoseFromPosit(R, [0, 0, 1000]);
  assert.ok(Math.abs(Math.abs(headingOf(p.quaternion)) - a) < 1e-6);
  assert.ok(Math.abs(Math.hypot(...p.position) - 1) < 1e-6);
});
test('reprojection error is zero for an exact projection', () => {
  const f = 800; const t = [50, 20, 1000]; const hs = 75;
  const corners = [[-hs, hs], [hs, hs], [hs, -hs], [-hs, -hs]].map(([x, y]) => ({ x: (f * (x + t[0])) / t[2], y: (f * (y + t[1])) / t[2] }));
  assert.ok(reprojectionError(I, t, 150, f, corners) < 1e-9);
  corners[0].x += 4;
  assert.ok(Math.abs(reprojectionError(I, t, 150, f, corners) - 1) < 1e-9);
});
test('calibration maps the tracked pose onto the virtual pose and scales translation only', () => {
  const tracked = { position: [0.3, 1.2, 1.0], quaternion: quatFromMatrix([[Math.cos(0.3), 0, Math.sin(0.3)], [0, 1, 0], [-Math.sin(0.3), 0, Math.cos(0.3)]]) };
  const virtual = { position: [4, 1.6, -2], quaternion: [0, Math.sin(1), 0, Math.cos(1)] };
  for (const scale of [0.5, 1, 2]) {
    const cal = calibrate(tracked, virtual, scale);
    const out = applyCalibration(cal, tracked);
    close(out.position, virtual.position); close(out.quaternion, virtual.quaternion);
    const moved = applyCalibration(cal, { ...tracked, position: [tracked.position[0], tracked.position[1] + 0.1, tracked.position[2]] });
    assert.ok(Math.abs(moved.position[1] - 1.6 - 0.1 * scale) < 1e-9);
    close(moved.quaternion, virtual.quaternion);
  }
});
