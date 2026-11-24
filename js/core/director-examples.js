// Curated AI Director examples. Each example owns disjoint scene entities so the
// examples can be applied once in any order. The natural-language text remains
// visible, while the reviewed structured direction makes the demo deterministic
// and independent of provider/model output quality.

const clone = (value) => JSON.parse(JSON.stringify(value));

const TRIO = [
  {
    id: 'trio_tom_reaction',
    text: 'When Lena hits the impact moment, Tom should flinch immediately and then stare at her.',
    direction: {
      summary: 'Tom flinches on Lena’s impact, then looks at her.',
      note: { id: 'example_trio_tom', text: 'When Lena hits the impact moment, Tom should flinch immediately and then stare at her.', scope: { actors: ['tom'] } },
      rules: [
        { id: 'example_tom_flinch', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'tom', reaction: { type: 'playAnimation', animation: 'Hit_Knockback', speed: 1 } },
        { id: 'example_tom_stare', trigger: { actorId: 'tom', actionId: 'rx:example_tom_flinch', event: 'complete' }, targetActorId: 'tom', reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 2500 } },
      ],
      emotions: [{ actorId: 'tom', emotion: 'nervous' }],
    },
  },
  {
    id: 'trio_mara_reaction',
    text: 'When Lena hits the impact moment, Mara should calmly look at Lena after half a second and shake her head.',
    direction: {
      summary: 'Mara looks at Lena and shakes her head half a second after impact.',
      note: { id: 'example_trio_mara', text: 'When Lena hits the impact moment, Mara should calmly look at Lena after half a second and shake her head.', scope: { actors: ['mara'] } },
      rules: [
        { id: 'example_mara_look', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'mara', reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 3200 }, delayMs: 500 },
        { id: 'example_mara_shake', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'mara', reaction: { type: 'playAnimation', animation: 'Idle_No_Loop', speed: 1 }, delayMs: 500 },
      ],
      emotions: [{ actorId: 'mara', emotion: 'confident' }],
    },
  },
  {
    id: 'trio_lena_hold',
    text: 'At the impact, Lena should hold her pose for one second and then look at Tom.',
    direction: {
      summary: 'Lena holds the impact pose for one second, then looks at Tom.',
      note: { id: 'example_trio_lena', text: 'At the impact, Lena should hold her pose for one second and then look at Tom.', scope: { actors: ['lena'] } },
      rules: [
        { id: 'example_lena_hold', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'lena', reaction: { type: 'freeze', durationMs: 1000 } },
        { id: 'example_lena_look', trigger: { actorId: 'lena', actionId: 'rx:example_lena_hold', event: 'complete' }, targetActorId: 'lena', reaction: { type: 'lookAt', targetActorId: 'tom', durationMs: 2000 } },
      ],
    },
  },
  {
    id: 'trio_cameras',
    text: 'Put camera 1 on a 35 mm lens and replace camera 4 with a reaction shot of Tom.',
    direction: {
      summary: 'Camera 1 uses 35 mm and camera 4 becomes Tom’s reaction shot.',
      note: { id: 'example_trio_cameras', text: 'Put camera 1 on a 35 mm lens and replace camera 4 with a reaction shot of Tom.' },
      cameras: [
        { op: 'update', id: 'camera_01', focalLengthMm: 35 },
        { op: 'update', id: 'camera_04', preset: 'reaction', actorId: 'tom', name: 'Tom reaction', focalLengthMm: 50 },
      ],
    },
  },
];

const SCENE90 = [
  {
    id: 'scene90_rothier_timing',
    text: 'Make Rothier’s reach for the radio take 2.5 seconds, and have him look at Lackner 750 milliseconds after the table impact.',
    direction: {
      summary: 'Rothier reaches more slowly and looks at Lackner later.',
      note: { id: 'example_90_rothier', text: 'Make Rothier’s reach for the radio take 2.5 seconds, and have him look at Lackner 750 milliseconds after the table impact.', scope: { actors: ['rothier'] } },
      patches: [
        { actionId: 'rothier_reach_radio', set: { phases: [{ id: 'reach', duration: 2.5 }] } },
        { ruleId: 'room_looks_at_lackner', actorId: 'rothier', set: { delayMs: 750 } },
      ],
    },
  },
  {
    id: 'scene90_falk_look',
    text: 'When Rothier begins “Hold on”, Falk should look at him for three seconds.',
    direction: {
      summary: 'Falk looks at Rothier as Rothier begins his warning.',
      note: { id: 'example_90_falk', text: 'When Rothier begins “Hold on”, Falk should look at him for three seconds.', scope: { actors: ['falk'] } },
      rules: [
        { id: 'example_falk_looks_rothier', trigger: { lineId: 'l17', edge: 'start' }, targetActorId: 'falk', reaction: { type: 'lookAt', targetActorId: 'rothier', durationMs: 3000 } },
      ],
    },
  },
  {
    id: 'scene90_technician_delay',
    text: 'After Kleinkirchner leaves the room, the technician should wait one second before returning to the wall jacks.',
    direction: {
      summary: 'The technician waits one second after Kleinkirchner leaves.',
      note: { id: 'example_90_technician', text: 'After Kleinkirchner leaves the room, the technician should wait one second before returning to the wall jacks.', scope: { actors: ['technician'] } },
      patches: [
        { ruleId: 'tech_back_to_work', set: { delayMs: 1000 } },
      ],
    },
  },
  {
    id: 'scene90_cameras',
    text: 'Set camera 90A to 24 mm, camera 90B to 85 mm, camera 90C to 50 mm and camera 90D to 35 mm.',
    direction: {
      summary: 'The four Scene 90 cameras use the requested lenses.',
      note: { id: 'example_90_cameras', text: 'Set camera 90A to 24 mm, camera 90B to 85 mm, camera 90C to 50 mm and camera 90D to 35 mm.' },
      cameras: [
        { op: 'update', id: 'camera_01', focalLengthMm: 24 },
        { op: 'update', id: 'camera_02', focalLengthMm: 85 },
        { op: 'update', id: 'camera_03', focalLengthMm: 50 },
        { op: 'update', id: 'camera_04', focalLengthMm: 35 },
      ],
    },
  },
];

const definitionsFor = (scene) => scene?.meta?.demo === 'scene90' ? SCENE90 : TRIO;

export function directorExamples(scene) {
  const notes = new Set((scene?.notes || []).map((n) => n.id));
  return definitionsFor(scene).map((x) => ({ id: x.id, text: x.text, applied: notes.has(x.direction.note.id) }));
}

export function directionForExample(scene, id) {
  const example = definitionsFor(scene).find((x) => x.id === id);
  return example ? clone(example.direction) : null;
}
