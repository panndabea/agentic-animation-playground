import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fovFromFocal, focalFromVerticalFov, lookAtRotation, presetCamera, validateCameras, MAX_CAMERAS } from '../../js/core/camera.js';
import { validateDirection, validateScene } from '../../js/core/validate.js';
import { demoScene, serialize } from '../../js/core/scene.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const DUR = { Punch_Cross: 1.0, Hit_Knockback: 0.83, Idle_Loop: 2.5, Idle_No_Loop: 2, Idle_Talking_Loop: 3, Idle_FoldArms_Loop: 3 };
const clipDuration = (c) => DUR[c];

test('field of view follows focal length on a 36x24 mm sensor', () => {
  near(fovFromFocal(50).vertical, 26.991);
  near(fovFromFocal(50).horizontal, 39.598);
  near(fovFromFocal(24).vertical, 53.130);
  near(fovFromFocal(18).horizontal, 90);
  near(fovFromFocal(85).vertical, 16.071);
  near(focalFromVerticalFov(fovFromFocal(35).vertical), 35);
});

test('lookAtRotation points the camera -Z axis at the target', () => {
  const [pitch, yaw] = lookAtRotation([0, 1, 5], [0, 1, 0]);
  near(pitch, 0); near(yaw, 0);
  const r = lookAtRotation([5, 1, 0], [0, 1, 0]);
  near(r[1], Math.PI / 2);
  assert.ok(lookAtRotation([0, 3, 3], [0, 0, 0])[0] < 0, 'looking down gives negative pitch');
});

test('presets are actor-relative and use their lens', () => {
  const s = demoScene('group');
  const cu = presetCamera('close_up', s, 'mara');
  assert.equal(cu.focalLengthMm, 85);
  const mara = s.actors.find((a) => a.id === 'mara');
  const d = Math.hypot(cu.position[0] - mara.position[0], cu.position[2] - mara.position[2]);
  assert.ok(d > 0.8 && d < 3, `close-up distance ${d}`);
  const wide = presetCamera('master_wide', s);
  assert.equal(wide.focalLengthMm, 24);
  assert.ok(wide.position[2] > 3, 'wide shot stands back');
});

test('demo B ships four cameras that survive serialize → validateScene', () => {
  const s = demoScene('group');
  assert.equal(s.cameras.length, 4);
  const res = validateScene(JSON.parse(JSON.stringify(serialize(s))), clipDuration);
  assert.equal(res.ok, true);
  assert.deepEqual(res.scene.cameras, s.cameras);
});

test('imported cameras are clamped, deduplicated and capped at MAX_CAMERAS', () => {
  const w = [];
  const cams = validateCameras([
    { id: 'c1', focalLengthMm: 5000, position: [0, 1, 999], near: 5, far: 1 },
    { id: 'c1' }, { id: 'bad id!' }, ...Array.from({ length: MAX_CAMERAS + 2 }, (_, i) => ({ id: `x${i}`, sensorWidthMm: 27.99, sensorHeightMm: 19.22 })),
  ], w);
  assert.equal(cams[1].sensorWidthMm, 27.99);
  assert.equal(cams.length, MAX_CAMERAS);
  assert.equal(cams[0].focalLengthMm, 300);
  assert.equal(cams[0].position[2], 50);
  assert.ok(cams[0].far > cams[0].near);
  assert.ok(w.length >= 3);
});

test('direction camera operations are validated', () => {
  const scene = demoScene('director');
  scene.cameras = scene.cameras.slice(0, 2);
  const ok = validateDirection({ cameras: [
    { op: 'update', id: 'camera_01', focalLengthMm: 35 },
    { op: 'add', preset: 'close_up', actorId: 'tom', name: 'Tom CU' },
    { op: 'add', fromView: true },
  ] }, { scene, clipDuration, viewCamera: { position: [0, 2, 6], rotation: [-0.1, 0, 0], focalLengthMm: 33 } });
  assert.equal(ok.ok, true, ok.errors.join('\n'));
  assert.equal(ok.nextScene.cameras.length, 4);
  assert.equal(ok.nextScene.cameras[0].focalLengthMm, 35);
  assert.equal(ok.nextScene.cameras[2].name, 'Tom CU');
  assert.equal(ok.changes.length, 3);

  const bad = validateDirection({ cameras: [
    { op: 'update', id: 'camera_09', focalLengthMm: 35 },
    { op: 'zoom', id: 'camera_01' },
    { op: 'update', id: 'camera_01', focalLengthMm: 2 },
    { op: 'add', preset: 'close_up', actorId: 'ghost' },
  ] }, { scene, clipDuration });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 4);
  const full = validateDirection({ cameras: Array.from({ length: MAX_CAMERAS }, () => ({ op: 'add', preset: 'master_wide' })) }, { scene, clipDuration });
  assert.equal(full.ok, false);
  assert.match(full.errors.join(' '), new RegExp(`at most ${MAX_CAMERAS}`));
});
