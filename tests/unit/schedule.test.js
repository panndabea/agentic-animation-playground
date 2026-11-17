import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileSchedule, actorStateAt, dependentsOf, eventsBetween } from '../../js/core/schedule.js';

const DUR = { Punch_Cross: 1.0, Hit_Chest: 0.33, Idle_Loop: 2.5, Interact: 2.0 };
const clipDuration = (c) => DUR[c];

function scene(start = 1, speed = 1) {
  return {
    actors: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    actions: [{ id: 'slam', actorId: 'a', clip: 'Punch_Cross', start, speed, markers: [{ id: 'impact', normalizedTime: 0.5 }] }],
    rules: [
      { id: 'r1', trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'b', reaction: { type: 'playAnimation', animation: 'Hit_Chest' } },
      { id: 'r2', trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'c', reaction: { type: 'lookAt', targetActorId: 'a', durationMs: 2000 }, delayMs: 100 },
    ],
  };
}

test('one marker triggers two different reactions', () => {
  const s = compileSchedule(scene(), clipDuration);
  const deps = dependentsOf(s, 'slam@impact');
  assert.deepEqual(deps.map((d) => [d.actorId, d.type]).sort(), [['b', 'playAnimation'], ['c', 'lookAt']]);
  assert.equal(s.segById.get('rx:r1').start, 1.5);
  assert.equal(s.segById.get('rx:r2').start, 1.6);
});

test('moving or retiming the source action moves dependent reactions', () => {
  const moved = compileSchedule(scene(3), clipDuration);
  assert.equal(moved.segById.get('rx:r1').start, 3.5);
  const slower = compileSchedule(scene(1, 0.5), clipDuration);
  assert.equal(slower.segById.get('rx:r1').start, 2.0);
  assert.ok(Math.abs(slower.segById.get('rx:r2').start - 2.1) < 1e-9);
});

test('seeking reconstructs the same state as forward playback', () => {
  const s = compileSchedule(scene(), clipDuration);
  const seekState = actorStateAt(s, 'b', 1.7);
  let fwd;
  for (let t = 0; t <= 1.7 + 1e-9; t += 1 / 60) fwd = actorStateAt(s, 'b', Math.min(t, 1.7));
  fwd = actorStateAt(s, 'b', 1.7);
  assert.deepEqual(seekState, fwd);
  assert.equal(seekState.clip, 'Hit_Chest');
  assert.ok(Math.abs(seekState.localTime - 0.2) < 1e-9);
  assert.equal(actorStateAt(s, 'b', 1.4).clip, null);
  assert.equal(actorStateAt(s, 'c', 2).lookAt.targetActorId, 'a');
  assert.equal(actorStateAt(s, 'c', 4).lookAt, null);
});

test('chained reactions and cycle detection', () => {
  const sc = scene();
  sc.rules.push({ id: 'r3', trigger: { actorId: 'b', actionId: 'rx:r1', event: 'complete' }, targetActorId: 'c', reaction: { type: 'freeze', durationMs: 500 } });
  const s = compileSchedule(sc, clipDuration);
  assert.ok(Math.abs(s.segById.get('rx:r3').start - 1.83) < 1e-9);
  sc.rules.push(
    { id: 'x1', trigger: { actorId: 'b', actionId: 'rx:x2', event: 'start' }, targetActorId: 'c', reaction: { type: 'freeze' } },
    { id: 'x2', trigger: { actorId: 'c', actionId: 'rx:x1', event: 'start' }, targetActorId: 'b', reaction: { type: 'freeze' } },
  );
  const s2 = compileSchedule(sc, clipDuration);
  assert.ok(s2.warnings.some((w) => w.includes('x1') && w.includes('cyclic')));
});

test('freeze holds the pose the actor had when the freeze started', () => {
  const sc = scene();
  sc.actions.push({ id: 'work', actorId: 'c', clip: 'Interact', start: 0 });
  sc.rules = [{ id: 'f', trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'c', reaction: { type: 'freeze', durationMs: 1000 } }];
  const s = compileSchedule(sc, clipDuration);
  const a = actorStateAt(s, 'c', 1.6);
  const b = actorStateAt(s, 'c', 2.4);
  assert.equal(a.frozenBy, 'rx:f');
  assert.equal(a.localTime, 1.5);
  assert.equal(b.localTime, 1.5);
  assert.equal(actorStateAt(s, 'c', 1.4).localTime, 1.4);
});

test('two freezes starting together on one actor hold the earlier pose', () => {
  const sc = scene();
  sc.actions.push({ id: 'work', actorId: 'c', clip: 'Interact', start: 0 });
  sc.rules = ['f1', 'f2'].map((id) => ({ id, trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'c', reaction: { type: 'freeze', durationMs: 1000 } }));
  const st = actorStateAt(compileSchedule(sc, clipDuration), 'c', 1.8);
  assert.equal(st.frozenBy, 'rx:f2');
  assert.equal(st.localTime, 1.5);
});

test('forward notifications come from the compiled event list', () => {
  const s = compileSchedule(scene(), clipDuration);
  assert.deepEqual(eventsBetween(s, 1.4, 1.55).map((e) => e.id), ['slam@impact', 'rx:r1@start']);
});

test('a released held freeze resolves cues on its completion at the release time', () => {
  const sc = scene();
  const impact = { actorId: 'a', actionId: 'slam', event: 'impact' };
  sc.rules = [
    { id: 'f', trigger: impact, targetActorId: 'c', reaction: { type: 'freeze' } },
    { id: 'rel', trigger: { actorId: 'a', actionId: 'slam', event: 'complete' }, targetActorId: 'c', offsetMs: 1000, reaction: { type: 'release' } },
    { id: 'ant', trigger: { actorId: 'c', actionId: 'rx:f', event: 'complete' }, targetActorId: 'b', offsetMs: -5000, anticipate: true, reaction: { type: 'playAnimation', animation: 'Hit_Chest' } },
    { id: 'aft', trigger: { actorId: 'c', actionId: 'rx:f', event: 'complete' }, targetActorId: 'a', offsetMs: 500, reaction: { type: 'lookAt', targetActorId: 'c', durationMs: 500 } },
  ];
  sc.actions.push({ id: 'cue', actorId: 'b', clip: 'Interact', anchor: { actorId: 'c', actionId: 'rx:f', event: 'complete', offsetMs: 200 } });
  const s = compileSchedule(sc, clipDuration);
  assert.equal(s.segById.get('rx:f').end, 3);
  assert.equal(s.segById.get('rx:f').releasedBy, 'rx:rel');
  assert.equal(s.segById.get('rx:ant').start, 0);
  assert.ok(Math.abs(s.segById.get('rx:aft').start - 3.5) < 1e-9);
  assert.ok(Math.abs(s.segById.get('cue').start - 3.2) < 1e-9);
  assert.ok(s.duration < 10);
});

test('timed freezes released early and long release chains settle', () => {
  const sc = scene();
  const impact = { actorId: 'a', actionId: 'slam', event: 'impact' };
  sc.actors = Array.from({ length: 9 }, (_, i) => ({ id: i ? `p${i}` : 'a' }));
  sc.rules = [{ id: 't', trigger: impact, targetActorId: 'p1', reaction: { type: 'freeze', durationMs: 5000 } },
    { id: 'tr', trigger: impact, targetActorId: 'p1', offsetMs: 1000, reaction: { type: 'release' } },
    { id: 'tc', trigger: { actorId: 'p1', actionId: 'rx:t', event: 'complete' }, targetActorId: 'a', reaction: { type: 'lookAt', targetActorId: 'p1', durationMs: 300 } }];
  for (let i = 2; i <= 8; i++) {
    sc.rules.push({ id: `f${i}`, trigger: impact, targetActorId: `p${i}`, reaction: { type: 'freeze' } });
    const prev = i === 2 ? { actorId: 'p1', actionId: 'rx:t', event: 'complete' } : { actorId: `p${i - 1}`, actionId: `rx:f${i - 1}`, event: 'complete' };
    sc.rules.push({ id: `r${i}`, trigger: prev, targetActorId: `p${i}`, offsetMs: 500, reaction: { type: 'release' } });
  }
  const s = compileSchedule(sc, clipDuration);
  assert.ok(Math.abs(s.segById.get('rx:tc').start - 2.5) < 1e-9);
  assert.ok(Math.abs(s.segById.get('rx:f8').end - (2.5 + 7 * 0.5)) < 1e-9);
  assert.ok(s.duration < 20);
});

test('a timed freeze that moves earlier keeps its configured length', () => {
  const sc = scene();
  const impact = { actorId: 'a', actionId: 'slam', event: 'impact' };
  sc.rules = [
    { id: 'f1', trigger: impact, targetActorId: 'b', reaction: { type: 'freeze' } },
    { id: 'r1', trigger: { actorId: 'a', actionId: 'slam', event: 'complete' }, targetActorId: 'b', offsetMs: 1000, reaction: { type: 'release' } },
    { id: 'f2', trigger: { actorId: 'b', actionId: 'rx:f1', event: 'complete' }, targetActorId: 'c', offsetMs: -999996000, anticipate: true, reaction: { type: 'freeze', durationMs: 1000 } },
    { id: 'r2', trigger: impact, targetActorId: 'c', offsetMs: 4500, reaction: { type: 'release' } },
  ];
  const s = compileSchedule(sc, clipDuration);
  assert.equal(s.segById.get('rx:f1').end, 3);
  assert.equal(s.segById.get('rx:f2').start, 0);
  assert.equal(s.segById.get('rx:f2').end, 1);
});

test('a keep-clear step-aside cuts a freeze that starts with the walk', () => {
  const sc = scene();
  sc.actors = [{ id: 'a', position: [0, 0, 3] }, { id: 'b', position: [-3, 0, 0] }, { id: 'c', position: [0, 0, 0] }];
  sc.actions.push({ id: 'w', actorId: 'b', type: 'walk', to: [3, 0, 0], start: 1.5 });
  sc.rules = [{ id: 'f', trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'c', reaction: { type: 'freeze' } },
    { id: 'after', trigger: { actorId: 'c', actionId: 'rx:f', event: 'complete' }, targetActorId: 'a', reaction: { type: 'lookAt', targetActorId: 'c', durationMs: 500 } }];
  sc.constraints = [{ id: 'k', type: 'keepClear', actorId: 'c', ofActorId: 'b' }];
  const s = compileSchedule(sc, clipDuration);
  assert.ok(s.segById.get('cx:k@w'), s.warnings.join('; '));
  assert.ok(Math.abs(s.segById.get('rx:f').end - 1.5) < 1e-2);
  assert.ok(Math.abs(s.segById.get('rx:after').start - s.segById.get('rx:f').end) < 1e-9);
  assert.ok(s.duration < 20);
});

test('walks resolved out of time order still chain from where the actor really is', () => {
  const sc = { actors: [{ id: 'b', position: [-3, 0, 0] }], rules: [], actions: [
    { id: 'late', actorId: 'b', type: 'walk', to: [3, 0, 0], start: 10 },
    { id: 'early', actorId: 'b', type: 'walk', to: [0, 0, -3], start: 1 },
  ] };
  const s = compileSchedule(sc, clipDuration);
  const early = s.segById.get('early'); const late = s.segById.get('late');
  const near = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.05;
  assert.ok(near(early.path[0], [-3, 0, 0]), JSON.stringify(early.path[0]));
  assert.ok(near(late.path[0], early.path.at(-1)), JSON.stringify(late.path[0]));
  assert.ok(early.end < late.start);
  assert.ok(!s.warnings.some((w) => /did not settle/.test(w)), s.warnings.join('; '));
});

test('a walk after an interrupted walk starts where the actor stopped, not at the unreached goal', () => {
  const sc = scene();
  sc.actors = [{ id: 'a', position: [0, 0, 3] }, { id: 'c', position: [-4, 0, -2] }];
  sc.actions.push({ id: 'go', actorId: 'c', type: 'walk', to: [4, 0, -2], start: 0 },
    { id: 'next', actorId: 'c', type: 'walk', to: [0, 0, -4], start: 10 });
  sc.rules = [{ id: 'f', trigger: { actorId: 'a', actionId: 'slam', event: 'impact' }, targetActorId: 'c', reaction: { type: 'freeze', durationMs: 1000 } }];
  const s = compileSchedule(sc, clipDuration);
  const go = s.segById.get('go'); const next = s.segById.get('next');
  assert.equal(go.interruptedAt, 1.5);
  const stop = go.path.at(-1);
  assert.ok(Math.hypot(next.path[0][0] - stop[0], next.path[0][2] - stop[2]) > 1, 'next must not start at the unreached goal');
  assert.ok(next.path[0][0] < 0, JSON.stringify(next.path[0]));
});
