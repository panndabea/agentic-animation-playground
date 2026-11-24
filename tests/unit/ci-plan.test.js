import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planE2E } from '../../scripts/plan-e2e.mjs';

test('E2E planner skips docs, unit tests and workflow-only changes', () => {
  assert.deepEqual(planE2E(['docs/filmmakers/directing.md', 'tests/unit/ai.test.js', '.github/workflows/pages.yml']),
    { mode: 'none', specs: [], reason: 'no browser-facing changes' });
});

test('E2E planner selects Director coverage without the full suite', () => {
  const plan = planE2E(['js/ui/director.js', 'js/core/director-examples.js', 'tests/e2e/director.spec.js']);
  assert.equal(plan.mode, 'targeted');
  assert.deepEqual(plan.specs, ['tests/e2e/director.spec.js']);
});

test('E2E planner includes provider and Director coverage for the AI service', () => {
  const plan = planE2E(['js/core/ai.js']);
  assert.equal(plan.mode, 'targeted');
  assert.deepEqual(plan.specs, ['tests/e2e/ai-providers.spec.js', 'tests/e2e/director.spec.js']);
});

test('E2E planner is conservative for shared or unknown runtime changes', () => {
  assert.equal(planE2E(['js/core/schedule.js']).mode, 'full');
  assert.equal(planE2E(['js/ui/new-panel.js']).mode, 'full');
  assert.equal(planE2E(['package-lock.json']).mode, 'full');
});

test('E2E planner can be forced to the full suite by PR label or manual run', () => {
  assert.deepEqual(planE2E(['docs/index.md'], { forceFull: true }), { mode: 'full', specs: [], reason: 'full-e2e requested' });
});
