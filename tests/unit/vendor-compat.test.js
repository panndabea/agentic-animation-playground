import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as upstream from 'three';
import * as vendored from '../../vendor/three/build/three.module.js';
import { Vector2, Vector3, Vector4, Matrix2, Matrix3, Matrix4 } from '../../vendor/three/build/three.core.js';

test('vendored Three.js has no class static blocks that prevent Safari 15 startup', () => {
  const source = readFileSync(new URL('../../vendor/three/build/three.core.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bstatic\s*\{/, 'Run npm run vendor to lower syntax for Safari 15.');
});

test('lowered Three.js initializers retain the type flags used by the renderer', () => {
  for (const Type of [Vector2, Vector3, Vector4, Matrix2, Matrix3, Matrix4]) {
    assert.equal(new Type()[`is${Type.name}`], true, Type.name);
    assert.equal(Type.prototype[`is${Type.name}`], true, Type.name);
  }
  assert.deepEqual(new Vector3(1, 2, 3).applyMatrix4(new Matrix4().makeTranslation(3, 4, 5)).toArray(), [4, 6, 8]);
});

test('vendored Three.js preserves upstream exports and function names', () => {
  assert.deepEqual(Object.keys(vendored), Object.keys(upstream));
  for (const key of Object.keys(upstream)) {
    assert.equal(typeof vendored[key], typeof upstream[key], key);
    if (typeof upstream[key] === 'function') assert.equal(vendored[key].name, upstream[key].name, key);
  }
});
