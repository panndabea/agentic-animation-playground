import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, sanitizeCamera } from '../../js/core/camera.js';
import { navigateCamera, lookCamera, smoothLookInput } from '../../js/core/camera-navigation.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);
const camera = (rotation = [0, 0, 0]) => makeCamera({ id: 'camera_01', position: [0, 1.6, 5], rotation });

test('travel follows the viewing heading; diagonal and vertical chords keep the same speed', () => {
  const c = camera([0, Math.PI / 2, 0]);
  const before = structuredClone(c);
  const moved = navigateCamera(c, { forward: 1 }, 0.1);
  near(moved.position[0], -0.1); near(moved.position[1], 1.6); near(moved.position[2], 5);
  const diagonal = navigateCamera(c, { forward: 1, right: 1, up: 1 }, 0.1);
  near(Math.hypot(...diagonal.position.map((v, i) => v - c.position[i])), 0.1);
  assert.deepEqual(c, before, 'authoring math must not mutate canonical data');
});

test('ground travel holds height while flight follows pitch and roll', () => {
  const c = camera([Math.PI / 4, 0, Math.PI / 2]);
  near(navigateCamera(c, { forward: 1 }, 0.1).position[1], 1.6);
  const flight = navigateCamera(c, { forward: 1 }, 0.1, { flight: true });
  near(flight.position[1], 1.6 + Math.SQRT1_2 * 0.1);
  const right = navigateCamera(c, { right: 1 }, 0.1, { flight: true });
  near(right.position[0], 0); near(right.position[1], 1.6 + Math.SQRT1_2 * 0.1);
});

test('motion is time based, precision takes priority over fast mode, and lens is independent of travel', () => {
  const c = camera();
  const input = { forward: 1, yaw: 0, zoom: 1 };
  const once = navigateCamera(c, input, 0.1);
  const first = { ...c, ...navigateCamera(c, input, 0.04) };
  const twice = navigateCamera(first, input, 0.06);
  once.position.forEach((v, i) => near(v, twice.position[i]));
  near(once.focalLengthMm, twice.focalLengthMm);
  near(navigateCamera(c, { forward: 1 }, 0.1, { fast: true }).position[2], 4.6);
  near(navigateCamera(c, { forward: 1 }, 0.1, { fine: true, fast: true }).position[2], 4.985);
  assert.deepEqual(navigateCamera(c, { zoom: 1 }, 0.1).position, c.position);
  assert.equal(once.focalLengthMm, 37.5);
});

test('all rotation axes work and continuous input stays in supported camera ranges', () => {
  let c = camera();
  const turn = navigateCamera(c, { pitch: 1, yaw: -1, roll: 1 }, 0.1);
  assert.ok(turn.rotation[0] > 0 && turn.rotation[1] < 0 && turn.rotation[2] > 0);
  for (let n = 0; n < 2000; n++) c = { ...c, ...navigateCamera(c, { forward: 1, pitch: 1, yaw: 1, roll: 1, zoom: 1, up: 1 }, 0.1, { fast: true }) };
  assert.ok(c.rotation[0] < Math.PI / 2);
  assert.equal(c.focalLengthMm, 300);
  assert.deepEqual(sanitizeCamera(c), c);
  assert.deepEqual(navigateCamera(c, {}, Number.NaN), { position: c.position, rotation: c.rotation, focalLengthMm: c.focalLengthMm });
});

test('mouse look turns in drag direction, preserves roll and supports precision', () => {
  const c = camera([0, 0, 0.2]);
  const normal = lookCamera(c, 100, -50);
  near(normal.rotation[0], 0.075); near(normal.rotation[1], -0.15); near(normal.rotation[2], 0.2);
  near(lookCamera(c, 100, -50, true).rotation[1], -0.0225);
  assert.ok(lookCamera(c, 0, -10000).rotation[0] < Math.PI / 2);
});

test('pan/tilt are slower and lens-aware without changing travel, roll or zoom', () => {
  const wide = camera();
  const tele = { ...wide, focalLengthMm: 85 };
  const input = { pitch: 1, yaw: 1, roll: 1, forward: 1, zoom: 1 };
  const a = navigateCamera(wide, input, 0.1);
  const b = navigateCamera(tele, input, 0.1);
  near(a.rotation[0], Math.PI / 100);
  near(b.rotation[0] / a.rotation[0], 35 / 85);
  near(b.rotation[1] / a.rotation[1], 35 / 85);
  near(b.rotation[2], a.rotation[2]);
  near(b.focalLengthMm - tele.focalLengthMm, a.focalLengthMm - wide.focalLengthMm);
  assert.deepEqual(navigateCamera(wide, { forward: 1 }, 0.1).position, navigateCamera(tele, { forward: 1 }, 0.1).position);
  near(lookCamera(tele, 100, 0).rotation[1] / lookCamera(wide, 100, 0).rotation[1], 35 / 85);
});

test('pan/tilt ease in and brake to an exact stop; average input preserves motion across frame rates', () => {
  const initial = { pitch: 0, yaw: 0 };
  const first = smoothLookInput(initial, { yaw: 1 }, 1 / 60);
  assert.ok(first.velocity.yaw > 0 && first.velocity.yaw < 0.2);
  assert.ok(first.input.yaw > 0 && first.input.yaw < first.velocity.yaw);
  assert.deepEqual(initial, { pitch: 0, yaw: 0 });
  const coast = smoothLookInput({ yaw: 1, pitch: -1 }, {}, 0.045);
  near(coast.velocity.yaw, 0.5); near(coast.input.yaw, 0.75);
  const stop = smoothLookInput(coast.velocity, {}, 0.045);
  assert.deepEqual(stop.velocity, { pitch: 0, yaw: 0 });
  assert.deepEqual(smoothLookInput(stop.velocity, {}, 0.1).input, { pitch: 0, yaw: 0 });
  const run = (hz) => {
    let velocity = {}; let total = 0;
    for (let n = 0; n < hz; n++) {
      const step = smoothLookInput(velocity, n < hz / 2 ? { yaw: 1 } : {}, 1 / hz);
      velocity = step.velocity; total += step.input.yaw / hz;
    }
    assert.equal(velocity.yaw, 0);
    return total;
  };
  near(run(20), run(60)); near(run(60), run(120));
});
