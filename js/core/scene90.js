// Legacy mechanical regression fixture. Original synthetic rehearsal dialogue.
// Stable IDs preserve existing timeline, prop and navigation regression coverage.
// The former screenplay sample has been removed; Macbeth is the public example.
import { CHAIRS, TABLE, LOCATIONS, SCREEN_DEFAULT } from './set90.js';
import { lookAtRotation } from './camera.js';

const seat = (id) => CHAIRS.find((c) => c.id === id);
const onTable = (chairId, dx = 0, depth = 0.26) => {
  const c = seat(chairId);
  const z = c.side === 'window' ? TABLE.minZ + depth : TABLE.maxZ - depth;
  return [Math.round((c.position[0] + dx) * 100) / 100, TABLE.topY, Math.round(z * 100) / 100];
};

const person = (id, name, o = {}) => ({
  id, name, personality: '', emotion: 'neutral', character: 'm', currentAnimation: 'Idle_Loop', speed: 1, loop: true,
  position: [0, 0, 0], rotation: [0, 0, 0], posture: 'standing', ...o,
});
const official = (id, name, chairId, o = {}) => {
  const c = seat(chairId);
  return person(id, name, { posture: 'sitting', chair: chairId, position: [...c.position], rotation: [0, c.rotationY, 0], ...o });
};

// Default voice casting: browser voices differ by pitch/rate; local Piper LibriTTS-R speakers were
// picked by measured median pitch (male ≈ 93–121 Hz, female ≈ 220–240 Hz).
const V = (pitch, rate, speaker) => ({ browser: { lang: 'en-US', rate, pitch, volume: 1 }, generated: { speaker, rate } });
const VOICES90 = {
  lackner: V(0.8, 1, 22), falk: V(1, 1.05, 5), rothier: V(1.1, 0.95, 27), bierpriegl: V(0.9, 1.1, 31),
  kleinkirchner: V(1.05, 1, 7), police: V(0.95, 1, 3), fire: V(0.85, 1.05, 36), technician: V(1.15, 1, 6),
  redcross: V(1.2, 1, 20), coordinator: V(1.3, 1.05, 12),
};

export const OFFICIALS = ['falk', 'bierpriegl', 'rothier', 'police', 'fire', 'redcross', 'coordinator'];

export function scene90() {
  const actors = [
    person('lackner', 'Lackner', { role: 'Minister-President of Bavaria, 60s', personality: 'polished, media-trained, needs to be in charge; reflex is the camera and re-election',
      emotion: 'angry', position: [...LOCATIONS.entrance.position], rotation: [0, Math.PI, 0] }),
    person('kleinkirchner', 'Dr. Kleinkirchner', { role: "Lackner's chief of staff", personality: 'loyal, efficient, types while others talk',
      position: [9.7, 0, 6.9], rotation: [0, Math.PI, 0] }),
    official('falk', 'Falk', 'chair_r5', { role: 'Board member, Bayerische Zugspitzbahn, 50s', personality: 'technically precise, not impressed by politicians' }),
    official('bierpriegl', 'Bierpriegl', 'chair_w2', { role: 'Operational chief (Einsatzleiter)', personality: 'practical, impatient with politics' }),
    official('rothier', 'Rothier', 'chair_r2', { role: 'Disaster coordinator', personality: 'cautious, conscientious, thinks one step ahead', emotion: 'nervous' }),
    official('police', 'Head of Police', 'chair_w1', { personality: 'procedural' }),
    official('fire', 'Head of Fire Service', 'chair_w3', { personality: 'blunt' }),
    official('redcross', 'Head of Red Cross', 'chair_r3', { character: 'f', personality: 'calm, worried about the trapped people' }),
    official('coordinator', 'Disaster Coordinator 2', 'chair_w4', { character: 'f', personality: 'organised, buries herself in paperwork' }),
    person('technician', 'Technician', { role: 'Telecommunications technician — not part of the meeting', personality: 'tries not to be noticed; works carefully, like defusing bombs',
      position: [...LOCATIONS.wall_jacks.position], rotation: [0, LOCATIONS.wall_jacks.facing, 0], business: { clip: 'Fixing_Kneeling', label: 'threads phone lines into wall jacks' } }),
  ];

  const props = [
    { id: 'phone_police', kind: 'phone', label: 'Phone (Police)', position: onTable('chair_w1', 0.25) },
    { id: 'phone_fire', kind: 'phone', label: 'Phone (Fire)', position: onTable('chair_w3', 0.25) },
    { id: 'phone_redcross', kind: 'phone', label: 'Phone (Red Cross)', position: onTable('chair_r3', -0.25) },
    { id: 'radio_rothier', kind: 'radio', label: 'Radio (Rothier)', position: onTable('chair_r2', -0.25) },
    { id: 'radio_bierpriegl', kind: 'radio', label: 'Radio (Bierpriegl)', position: onTable('chair_w2', 0.25) },
    { id: 'papers', kind: 'papers', label: 'Stack of papers', position: onTable('chair_w4', -0.15) },
    { id: 'laser_pointer', kind: 'laser', label: 'Laser pointer', position: onTable('chair_r5', 0.2) },
    { id: 'laptop', kind: 'laptop', label: "Kleinkirchner's laptop", position: onTable('chair_r1', 0, 0.38), rotationY: Math.PI },
    { id: 'cable_reel', kind: 'cable', label: 'Cable reel', position: [10.6, 0, -0.8] },
    { id: 'screen', kind: 'screen', label: 'Presentation screen (movable)', position: [...SCREEN_DEFAULT.position], rotationY: SCREEN_DEFAULT.rotationY },
  ];

  const L = (id, speaker, text, o = {}) => ({ id, speaker, text, ...o });
  const dialogue = [
    L('l01', 'lackner', "Welcome to the equipment rehearsal. Please check the labels beside your seats. We will run the same sequence twice and compare the results together.",
      { anchor: { actionId: 'lackner_enter', event: 'complete', offsetMs: 300 } }),
    L('l02', 'lackner', "Falk, begin with the display check. Describe the test route before we move any equipment.", { gap: 1.2 }),
    L('l03', 'falk', "The diagram is a rehearsal layout. The blue route connects the entrance to the display. The green route passes behind the chairs and continues to the side desk. Keep both routes clear throughout the exercise. This is a timing test rather than a real incident. Nobody needs to hurry. We will measure each movement against the same reference cue.", { gap: 1.0 }),
    L('l04', 'lackner', "I can see the diagram from here. Let us use that as the reference for this run.", { parenthetical: 'proud of himself' }),
    L('l05a', 'falk', "The first check measures how long it takes each operator to identify the marked station on the display.", { parenthetical: 'not impressed' }),
    L('l05b', 'falk', "For the second check we use a slower sequence. Each person waits for the previous cue before beginning. The technician follows the outer route with the cable. The seated operators remain at their stations. We need enough time to see the beginning, contact and completion of every individual movement. If a cue overlaps another task, write it down instead of trying to correct it during the rehearsal. After the run we will compare the recorded schedule with the diagram and make a separate revision. Please keep the original version available so that we can repeat the comparison later.",
      { parenthetical: 'a beat', gap: 0.8 }),
    L('l06', 'lackner', "Before the second run, tell us whether the display and the laptop show the same version of the rehearsal plan.", { gap: 2.0 }),
    L('l07a', 'falk', "They currently show different labels. The laptop has the revised names, but the display still has the earlier diagram. I will record both versions and identify the changed labels before we start the comparison.", { gap: 1.0 }),
    L('l07b', 'falk', "The measurement file contains two sample groups. Each group belongs to a separate equipment check from this morning.", { parenthetical: 'a beat', gap: 0.8 }),
    L('l08', 'falk', "This graph compares the two sample groups. The first is a baseline reading and the second includes the revised cable route. Please compare their shapes before deciding which one belongs in the report.", { gap: 1.2 }),
    L('l09', 'falk', "The values are synthetic. We deliberately added a difference so that the comparison tool has a visible change to report.", { gap: 1.6 }),
    L('l10', 'lackner', "Does that difference affect the sequence, or can we continue with the planned equipment check?", { gap: 1.0 }),
    L('l11', 'falk', "We can continue. The change belongs to the report and has no effect on the equipment sequence."),
    L('l12', 'lackner', "Then keep the comparison visible. I want to review the different versions after everyone has finished the first run.", { parenthetical: 'erupting' }),
    L('l13', 'falk', "I will leave both files open and label the baseline clearly. That should make the later review easier."),
    L('l14', 'lackner', "Please include the file names in the notes as well. We need to be able to repeat the comparison tomorrow."),
    L('l15', 'falk', "The file names and revision labels are already in the report. I will check them again when we finish."),
    L('l16', 'bierpriegl', "The equipment is ready. Let us run the hand movements now and check whether each operator can reach their assigned device comfortably.", { gap: 3.0 }),
    L('l17', 'rothier', "Ready for the reach test. On the next cue, move toward your assigned device and wait for the stop signal.", { gap: 1.0 }),
    L('l18', 'lackner', "STOP! Keep your current pose for the measurement. Leave every device exactly where it is until we finish checking the reference positions.",
      { anchor: { actionId: 'lackner_table_slam', event: 'impact', offsetMs: 80 } }),
    L('l19', 'lackner', "The pause is part of the exercise. We are checking whether a direct jump to this moment reproduces the same hands, poses and device positions.", { gap: 1.6 }),
    L('l20', 'lackner', "Kleinkirchner, take the checklist to the desk outside and record the results. The rest of us will prepare the comparison run while you finish the report.", { gap: 2.2 }),
  ];

  const A = (id, actorId, o) => ({ id, actorId, ...o });
  const actions = [
    A('lackner_enter', 'lackner', { type: 'walk', to: 'head_of_table', speedMps: 1.6, start: 0.5, clip: 'Walk_Formal_Loop', script: 'Synthetic equipment rehearsal cue' }),
    A('kk_follow', 'kleinkirchner', { type: 'walk', to: 'chair_r1', speedMps: 1.5, anchor: { actionId: 'lackner_enter', event: 'start', offsetMs: 700 }, script: 'Synthetic equipment rehearsal cue' }),
    A('kk_sit', 'kleinkirchner', { clip: 'Sitting_Enter', seat: 'chair_r1', posture: 'sitting', anchor: { actionId: 'kk_follow', event: 'complete' } }),
    A('falk_take_laser', 'falk', { type: 'gesture', gesture: 'reach', propId: 'laser_pointer', anchor: { lineId: 'l02', edge: 'start', offsetMs: 1200 } }),
    A('falk_point_map', 'falk', { type: 'gesture', gesture: 'point', target: [6.25, 1.75, -3.6], semantic: 'laser_point',
      phases: [{ id: 'hold', duration: 9 }], anchor: { lineId: 'l03', edge: 'start', offsetMs: 400 }, script: 'Synthetic equipment rehearsal cue' }),
    A('falk_laptop', 'falk', { type: 'gesture', gesture: 'point', target: onTable('chair_r1', 0, 0.38), semantic: 'show_graphs',
      phases: [{ id: 'hold', duration: 4 }], anchor: { lineId: 'l08', edge: 'start', offsetMs: 300 }, script: 'Synthetic equipment rehearsal cue' }),
    A('tech_run_cable', 'technician', { type: 'walk', to: [5.4, 0, -0.55], speedMps: 0.9, clip: 'Walk_Carry_Loop', anchor: { lineId: 'l06', edge: 'start' } }),
    A('tech_cabling', 'technician', { clip: 'Fixing_Kneeling', repeats: 40, anchor: { actionId: 'tech_run_cable', event: 'complete' }, script: 'Synthetic equipment rehearsal cue' }),
    // Lackner paces in front of the screen while the word "explosion" enters the room.
    A('lackner_pace_out', 'lackner', { type: 'walk', to: 'screen_pace_south', speedMps: 1.4, anchor: { lineId: 'l10', edge: 'start', offsetMs: 600 } }),
    A('lackner_pace_back', 'lackner', { type: 'walk', to: 'head_of_table', speedMps: 1.4, anchor: { lineId: 'l14', edge: 'end', offsetMs: 300 } }),
    A('police_reach_phone', 'police', { type: 'gesture', gesture: 'reach', propId: 'phone_police', phases: [{ id: 'reach', duration: 0.7 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 100 } }),
    A('redcross_reach_phone', 'redcross', { type: 'gesture', gesture: 'reach', propId: 'phone_redcross', phases: [{ id: 'reach', duration: 1.7 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 300 } }),
    A('rothier_reach_radio', 'rothier', { type: 'gesture', gesture: 'reach', propId: 'radio_rothier', phases: [{ id: 'reach', duration: 1.1 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 250 } }),
    A('fire_reach_phone', 'fire', { type: 'gesture', gesture: 'reach', propId: 'phone_fire', phases: [{ id: 'reach', duration: 0.6 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 0 } }),
    A('coordinator_papers', 'coordinator', { type: 'gesture', gesture: 'reach', propId: 'papers', phases: [{ id: 'reach', duration: 0.8 }, { id: 'lift', duration: 2.4 }], semantic: 'sort_papers',
      anchor: { lineId: 'l16', edge: 'end', offsetMs: 200 }, script: 'Synthetic equipment rehearsal cue' }),
    A('lackner_table_slam', 'lackner', { type: 'gesture', gesture: 'tableSlam', semantic: 'table_slam', hand: 'r', anchor: { lineId: 'l17', edge: 'end', offsetMs: 900 },
      script: 'Synthetic equipment rehearsal cue' }),
    A('kk_stand', 'kleinkirchner', { clip: 'Sitting_Exit', posture: 'standing', anchor: { lineId: 'l20', edge: 'end', offsetMs: 300 } }),
    A('kk_leave', 'kleinkirchner', { type: 'walk', to: 'outside', speedMps: 1.6, anchor: { actionId: 'kk_stand', event: 'complete' } }),
  ];

  const R = (id, trigger, reaction, o = {}) => ({ id, trigger, reaction, source: 'demo', ...o });
  const slam = { actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact' };
  const rules = [
    R('freeze_technician', slam, { type: 'freeze' }, { targetActorId: 'technician', label: 'The technician freezes mid-cabling' }),
    R('freeze_papers', slam, { type: 'freeze' }, { targetActorId: 'coordinator', label: 'Papers freeze mid-sort' }),
    R('room_looks_at_lackner', slam, { type: 'lookAt', targetActorId: 'lackner', durationMs: 9000 }, { targetGroup: 'officials', offsetMs: 250,
      label: 'Everyone looks at Lackner' }),
    R('police_phone_down', { lineId: 'l18', edge: 'end' }, { type: 'gesture', gesture: 'putDown', propId: 'phone_police', target: onTable('chair_w1', 0.25) },
      { targetActorId: 'police', offsetMs: 400 }),
    R('fire_phone_down', { lineId: 'l19', edge: 'start' }, { type: 'gesture', gesture: 'putDown', propId: 'phone_fire', target: onTable('chair_w3', 0.25) },
      { targetActorId: 'fire', offsetMs: 600 }),
    // actor-state cue: when Kleinkirchner has left the room, the technician gets back to work
    R('tech_back_to_work', { actorId: 'kleinkirchner', state: 'leave' }, { type: 'walk', to: 'wall_jacks', speedMps: 0.9 }, { targetActorId: 'technician', offsetMs: 500 }),
  ];

  const notes = [
    { id: 'note_falk_screen', text: 'Falk, before your tunnel explanation, stand up and walk toward the screen.', enabled: true, source: 'demo', scope: { actors: ['falk'] } },
    { id: 'note_tech_path', text: "Technician, stay out of Lackner's path.", enabled: true, source: 'demo', scope: { actors: ['technician'] } },
    { id: 'note_all_freeze', text: 'Everyone, stop reaching for your phones when Lackner hits the table.', enabled: true, source: 'demo', scope: { group: 'officials' } },
    { id: 'note_rothier_hesitate', text: 'Rothier, hesitate before reaching for the radio.', enabled: true, source: 'demo', scope: { actors: ['rothier'] },
      patches: [{ actionId: 'rothier_reach_radio', set: { phases: [{ id: 'reach', duration: 1.9 }] } }] },
  ];
  // Items that exist because of a note carry its id; disabling the note removes them.
  actions.push(
    A('falk_stand', 'falk', { clip: 'Sitting_Exit', posture: 'standing', noteId: 'note_falk_screen', anchor: { lineId: 'l02', edge: 'end', offsetMs: 200 } }),
    A('falk_to_screen', 'falk', { type: 'walk', to: 'in_front_of_screen', speedMps: 1.2, noteId: 'note_falk_screen', anchor: { actionId: 'falk_stand', event: 'complete' } }),
    A('falk_back_to_seat', 'falk', { type: 'walk', to: 'chair_r5', speedMps: 1.2, noteId: 'note_falk_screen', anchor: { lineId: 'l05b', edge: 'end', offsetMs: 300 }, script: 'Synthetic equipment rehearsal cue' }),
    A('falk_sit', 'falk', { clip: 'Sitting_Enter', seat: 'chair_r5', posture: 'sitting', noteId: 'note_falk_screen', anchor: { actionId: 'falk_back_to_seat', event: 'complete' } }),
  );
  notes[0].patches = [{ lineId: 'l03', set: { anchor: { actionId: 'falk_to_screen', event: 'complete', offsetMs: 300 } } }];
  rules.push(R('room_stops_reaching', slam, { type: 'freeze' }, { targetGroup: 'officials', onlyIf: 'reaching', noteId: 'note_all_freeze', source: 'note' }));
  const constraints = [{ id: 'tech_keep_clear', type: 'keepClear', actorId: 'technician', ofActorId: 'lackner', margin: 0.9, noteId: 'note_tech_path' }];

  const cam = (id, setupId, name, position, rotation, focalLengthMm, inPoint, outPoint, note) => ({
    id, setupId, name, position, rotation, focalLengthMm, sensorWidthMm: 36, sensorHeightMm: 24, near: 0.1, far: 1000, enabled: true,
    inPoint, outPoint, note });
  const aim = (pos, target) => lookAtRotation(pos, target).map((v) => Math.round(v * 10000) / 10000);
  const shot = (id, setupId, name, pos, target, f, inP, outP, note) => cam(id, setupId, name, pos, aim(pos, target), f, inP, outP, note);
  const cameras = [
    shot('camera_01', '90A', '90A — Master Wide', [9.6, 2.6, 5.6], [0.2, 1.0, -3.0], 24, { lineId: 'l01' }, { lineId: 'l20', edge: 'end' }, 'Whole room: table, screen, glass, stairs. Covers the entrance.'),
    shot('camera_02', '90B', '90B — Lackner Close-up', [0.4, 1.4, -3.1], [-3.45, 1.08, -3.2], 85, { lineId: 'l16' }, { lineId: 'l19', edge: 'end' }, 'Lackner down the table axis: palm on the tabletop for the slam, then STOP.'),
    shot('camera_03', '90C', '90C — Falk Medium', [2.2, 1.5, -0.2], [5.1, 1.25, -3.2], 50, { lineId: 'l03' }, { lineId: 'l15', edge: 'end' }, 'Falk at the screen with the laser pointer and laptop.'),
    shot('camera_04', '90D', '90D — Phone-Reaction Coverage', [0.6, 3.3, 0.4], [-0.4, 0.8, -3.2], 35, { lineId: 'l17' }, { lineId: 'l18', edge: 'end' }, 'Hands on phones and radios across the table; covers the freeze.'),
  ];

  return {
    meta: { title: 'Scene 90 · Synthetic equipment rehearsal', demo: 'scene90', set: 'eibsee_crisis_room',
      description: 'Synthetic equipment rehearsal for regression tests. Not a screenplay excerpt.' },
    groups: { officials: OFFICIALS },
    actors, props, dialogue, actions, rules, constraints, notes, cameras, voices: VOICES90,
  };
}
