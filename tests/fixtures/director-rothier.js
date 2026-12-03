export const ROTHIER_DIRECTION = {
  summary: 'Rothier stands, crosses the room, waits and returns to his chair.',
  note: { text: 'When Lackner begins his first line, Rothier stands, walks to the entrance and screen, waits three seconds, then returns to his chair and sits.' },
  blocking: [{
    actorId: 'rothier', anchor: { lineId: 'l01', edge: 'start' }, style: 'quickly',
    steps: [
      { type: 'standUp' },
      { type: 'moveTo', target: 'entrance' },
      { type: 'moveTo', target: 'in_front_of_screen' },
      { type: 'wait', durationMs: 3000 },
      { type: 'sitDown', target: 'chair_r2' },
    ],
  }],
};

// Reproduce both kinds of invalid output reported in the Director UI.
export function invalidWalkingSteps() {
  const direction = structuredClone(ROTHIER_DIRECTION);
  direction.blocking[0].steps[1].type = 'walk';
  direction.blocking[0].steps[2].type = 'walk';
  return direction;
}

export function duplicateRulesWithInvalidWait() {
  return {
    ...structuredClone(ROTHIER_DIRECTION),
    rules: [
      { id: 'rothier_stand_up', trigger: { lineId: 'l01', edge: 'start' }, targetActorId: 'rothier', reaction: { type: 'playAnimation', animation: 'Sitting_Exit' } },
      { id: 'rothier_wait', trigger: { actorId: 'rothier', actionId: 'rx:rothier_stand_up', event: 'complete' }, targetActorId: 'rothier', reaction: { type: 'wait', durationMs: 3000 } },
      { id: 'rothier_return_to_chair', trigger: { actorId: 'rothier', actionId: 'rx:rothier_wait', event: 'complete' }, targetActorId: 'rothier', reaction: { type: 'walk', to: 'chair_r2' } },
    ],
  };
}
