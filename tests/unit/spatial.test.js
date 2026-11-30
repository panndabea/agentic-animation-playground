import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { spatialOf, insideFootprint } from '../../js/core/spatial.js';
import { createNavigation, pointAlong, obstacleAt } from '../../js/core/nav.js';
import { compileSchedule, locationsOf } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { boardPointIssue, boardSignature, prepareBoardEdit } from '../../js/core/board.js';
import { blankScene } from '../../js/core/scene.js';
import { scene90 } from '../../js/core/scene90.js';
import { SetPiecesView } from '../../js/engine/setpieces.js';
import { applyOverlay, diffScenes } from '../../js/core/takes.js';

const scene = () => ({ ...blankScene(), actors: [{ id: 'actor', name: 'Actor', character: 'm', position: [-3, 0, 0], rotation: [0, 0, 0], currentAnimation: 'Idle_Loop' }],
  setPieces: [{ id: 'table_a', kind: 'table', name: 'My table', position: [0, 0, 0], rotationY: 0, scale: [1, 1, 1] }] });
const cd = () => 1;
const walk = { id: 'walk', actorId: 'actor', type: 'walk', to: [3, 0, 0], start: 0 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('empty stage has no Scene 90 obstacles, levels, chairs or named locations', () => {
  const s = blankScene(); const nav = createNavigation(s);
  assert.deepEqual(nav.geometry.obstacles, []);
  assert.deepEqual(nav.geometry.chairs, []);
  assert.equal(nav.geometry.gallery, null);
  assert.equal(nav.geometry.stairs, null);
  assert.deepEqual(locationsOf(s), {});
  assert.equal(obstacleAt(0, -3.2), null);
  assert.equal(boardPointIssue([0, 0, -3.2], s), null);
  const direct = nav.planPath([-4, 0, -3.2], [5, 0, -3.2]);
  assert.deepEqual(direct.points, [[-4, 0, -3.2], [5, 0, -3.2]]);
  close(direct.length, 9);
});

test('library footprints match rendered 3D geometry after translation, rotation and nonuniform scaling', () => {
  for (const kind of ['table', 'chair', 'side_table', 'wall']) {
    const s = scene(); s.setPieces[0] = { ...s.setPieces[0], kind, position: [2.3, 0, -1.7], rotationY: Math.PI / 3, scale: [1.8, 1.2, .7] };
    const root = new THREE.Scene(); const view = new SetPiecesView(root); view.sync(s.setPieces); root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(view.object('table_a'));
    const shape = spatialOf(s).display.find((o) => o.id === 'table_a');
    close(Math.min(...shape.points.map((p) => p[0])), box.min.x);
    close(Math.max(...shape.points.map((p) => p[0])), box.max.x);
    close(Math.min(...shape.points.map((p) => p[1])), box.min.z);
    close(Math.max(...shape.points.map((p) => p[1])), box.max.z);
  }
});

test('navigation, endpoint validation and compiled motion use the actual custom table', () => {
  const s = scene(); const nav = createNavigation(s); const path = nav.planPath([-3, 0, 0], [3, 0, 0]);
  assert.match(boardPointIssue([0, 0, 0], s), /My table/);
  assert.ok(path.length > 6);
  const obstacle = nav.geometry.obstacles[0];
  for (let d = 0; d < path.length; d += .03) {
    const p = pointAlong(path.points, d).position;
    assert.equal(insideFootprint(obstacle, p[0], p[2]), false, `path crosses the actual table at ${p}`);
  }
  s.actions = [walk]; const sch = compileSchedule(s, cd);
  assert.deepEqual(sch.segments.find((a) => a.id === 'walk').path, path.points);
  const a = evaluateSceneAt(sch, s, 2); evaluateSceneAt(sch, s, 100);
  assert.deepEqual(evaluateSceneAt(sch, s, 2), a);
});

test('moving, deleting or changing a set replaces the grid and invalidates affected board drafts', () => {
  const s = scene(); s.actions = [walk]; const signature = boardSignature(s, 'actor:actor');
  assert.ok(compileSchedule(s, cd).segments[0].pathLength > 6);
  s.setPieces[0].position = [0, 0, 4];
  assert.notEqual(boardSignature(s, 'actor:actor'), signature);
  assert.equal(boardPointIssue([0, 0, 0], s), null);
  close(compileSchedule(s, cd).segments[0].pathLength, 6);
  s.setPieces = []; close(compileSchedule(s, cd).segments[0].pathLength, 6);
  s.meta.set = 'eibsee_crisis_room';
  assert.match(boardPointIssue([0, 0, -3.2], s), /Conference table/);
  delete s.meta.set;
  assert.equal(boardPointIssue([0, 0, -3.2], s), null);
});

test('rotated rooms have the same three walls and open side as their rendered room', () => {
  const s = scene(); s.setPieces = [{ id: 'room', kind: 'room', position: [1, 0, 2], rotationY: Math.PI / 2, scale: [1, 1, 1] }];
  const space = spatialOf(s);
  assert.equal(space.obstacles.length, 3);
  assert.equal(space.floors.length, 2); // neutral stage plus the actual room floor
  assert.ok(createNavigation(s).obstacleAt(-2.5, 2));
  assert.equal(createNavigation(s).obstacleAt(4.5, 2), null);
});

test('Take overlays change their own geometry without changing the base navigation', () => {
  const base = scene(); base.actions = [walk]; const other = structuredClone(base); other.setPieces[0].position = [0, 0, 4];
  const take = applyOverlay(base, diffScenes(base, other)).scene;
  assert.ok(compileSchedule(base, cd).segments[0].pathLength > 6);
  close(compileSchedule(take, cd).segments[0].pathLength, 6);
  assert.deepEqual(base.setPieces[0].position, [0, 0, 0]);
});

test('board rejects a destination in a real custom object but accepts the old phantom table position', () => {
  const s = scene(); const route = { actorId: 'actor', planId: 'board_custom', points: [{ target: [0, 0, 0] }], start: 0, style: 'normal', standUp: false, facingDeg: null, waitMs: 0 };
  assert.equal(prepareBoardEdit({ kind: 'route', route }, { scene: s, clipDuration: cd }).ok, false);
  route.points[0].target = [0, 0, -3.2];
  assert.equal(prepareBoardEdit({ kind: 'route', route }, { scene: s, clipDuration: cd }).ok, true);
});

test('screen footprints and named approach marks follow the actual fixture and disappear when it is deleted', () => {
  const s = scene90(); const screen = s.props.find((p) => p.kind === 'screen');
  assert.deepEqual(locationsOf(s).in_front_of_screen.position, [5.15, 0, -3.2]);
  screen.position = [8, 0, 2]; screen.rotationY = 0;
  assert.deepEqual(locationsOf(s).in_front_of_screen.position, [8, 0, 3.15]);
  assert.ok(createNavigation(s).obstacleAt(8, 2));
  s.props = s.props.filter((p) => p !== screen);
  assert.equal(locationsOf(s).in_front_of_screen, undefined);
  assert.equal(locationsOf(s).screen_pace_north, undefined);
  assert.equal(spatialOf(s).display.some((o) => o.propId === screen.id), false);
});
