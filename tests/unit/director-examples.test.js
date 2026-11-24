import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoScene } from '../../js/core/scene.js';
import { scene90 } from '../../js/core/scene90.js';
import { directorExamples, directionForExample } from '../../js/core/director-examples.js';
import { validateDirection } from '../../js/core/validate.js';

const clipDuration = () => 2;

function permutations(items) {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) => permutations(items.filter((_, j) => j !== i)).map((rest) => [item, ...rest]));
}

function applyExamples(initial, order) {
  let scene = structuredClone(initial);
  for (const id of order) {
    const direction = directionForExample(scene, id);
    assert.ok(direction, `missing example ${id}`);
    const res = validateDirection(direction, { scene, clipDuration, clipMarkers: {}, source: 'example' });
    assert.equal(res.ok, true, `${id}: ${res.errors.join('; ')}`);
    scene = res.nextScene;
  }
  return scene;
}

function semanticSnapshot(scene) {
  const copy = structuredClone(scene);
  for (const key of ['actions', 'rules', 'notes', 'cameras', 'constraints']) copy[key]?.sort((a, b) => a.id.localeCompare(b.id));
  return copy;
}

for (const [name, make] of [['trio', () => demoScene('director')], ['scene90', scene90]]) {
  test(`${name} Director examples are valid and order-independent across all 24 permutations`, () => {
    const initial = make();
    const ids = directorExamples(initial).map((x) => x.id);
    assert.equal(ids.length, 4);
    const orders = permutations(ids);
    assert.equal(orders.length, 24);
    const expected = semanticSnapshot(applyExamples(initial, orders[0]));
    for (const order of orders) {
      const scene = applyExamples(initial, order);
      assert.deepEqual(semanticSnapshot(scene), expected, order.join(' -> '));
      assert.ok(directorExamples(scene).every((x) => x.applied), `not all examples marked applied: ${order.join(' -> ')}`);
    }
  });
}
