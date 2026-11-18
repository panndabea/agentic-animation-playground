// Scene 90 — INT. EIBSEE HOTEL CRISIS ROOM — DAY (KREUZZUG, current draft).
// Dialogue is verbatim from the screenplay page in the Agentic Previs Detailed Brief,
// in original order. Business follows the action lines; director notes add to it.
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
const V = (pitch, rate, speaker) => ({ browser: { lang: 'en-US', rate, pitch, volume: 1 }, generated: { provider: 'piper', model: 'en_US-libritts_r-medium', speaker, rate } });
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
    L('l01', 'lackner', 'Gentlemen. Sit. Name tags are prepped. You know who I am. This is now our communications hub. I’m taking command of the crisis team.',
      { anchor: { actionId: 'lackner_enter', event: 'complete', offsetMs: 300 } }),
    L('l02', 'lackner', 'We need a situation overview. Falk— the map. Get everyone up to speed.', { gap: 1.2 }),
    L('l03', 'falk', 'The cogwheel train tunnel. Splits here. At 2,525 meters, the new Rosi Tunnel breaks off. That’s the last nine hundred meters of the track. Skiers go straight to the Platt. The old line keeps going up to the Schneefernerhaus at 2,650. Used to be a hotel, it\'s a climate lab now.', { gap: 1.0 }),
    L('l04', 'lackner', 'I know it. We held our climate summit there.', { parenthetical: 'proud of himself' }),
    L('l05a', 'falk', 'Right. Our train’s buried in siding four. Just before the Rosi split.', { parenthetical: 'not impressed' }),
    L('l05b', 'falk', 'Worst possible spot. Tunnel’s blocked. If it’d happened in the other tunnel, we could still run the railway, get people down. But now? Only two cable cars are operational. We locked down ours for the rescue op. Everyone\'s evacuating via the Austrian cable car. But to get there, the skiers first need to use the Glacier cable car up to the summit station. That\'s the first bottleneck. Can only transport 90 persons at once and 1,000 per hour. That’s the situation.',
      { parenthetical: 'a beat', gap: 0.8 }),
    L('l06', 'lackner', 'Before we talk about calling in the military, which is always a nightmare, tell me this, Falk: How in the hell did this happen?', { gap: 2.0 }),
    L('l07a', 'falk', 'It can\'t. The entire mountain is constantly scanned for georisks. Last time was November. No signs of water ingress, no seismic activity today. Environment Ministry confirmed.', { gap: 1.0 }),
    L('l07b', 'falk', 'However -- The measuring station at Schneefernerhaus recorded two highly unusual spikes.', { parenthetical: 'a beat', gap: 0.8 }),
    L('l08', 'falk', 'The Schneefernerhaus curve shows two little blips around 12:20. Other twenty-six Bavarian stations? Flat as Kansas.', { gap: 1.2 }),
    L('l09', 'falk', 'Herr Ministerpräsident, we have to assume one or more explosions caused the rockfall.', { gap: 1.6 }),
    L('l10', 'lackner', 'Explosions? You’re saying someone blew up the tunnel?', { gap: 1.0 }),
    L('l11', 'falk', 'Exactly. And since it wasn’t us...it was somebody else.'),
    L('l12', 'lackner', 'That\'s insane! You can\'t come in here with that!', { parenthetical: 'erupting' }),
    L('l13', 'falk', 'It\'s the only explanation -- that tunnel doesn\'t just collapse.'),
    L('l14', 'lackner', 'I\'d say that too if I built it and was responsible for its stability.'),
    L('l15', 'falk', 'But in this case, it\'s also true. I didn\'t build it, the Tunnel’s eighty years old.'),
    L('l16', 'bierpriegl', 'Explosion or collapse, doesn’t matter. There are two hundred-plus people trapped up there. We need to get them out.', { gap: 3.0 }),
    L('l17', 'rothier', 'Hold on. If it was an explosion... it’s an attack. There could be more.', { gap: 1.0 }),
    L('l18', 'lackner', 'STOP! Phones on the table. Hands off radios. I’m imposing a full media blackout. No one leaves. No one sends a message.',
      { anchor: { actionId: 'lackner_table_slam', event: 'impact', offsetMs: 80 } }),
    L('l19', 'lackner', 'This is speculation — and I emphasize: speculation. You understand the consequences if this leaks?', { gap: 1.6 }),
    L('l20', 'lackner', 'Kleinkirchner — get me Berlin. Defense Ministry. Their Minister’s skiing, but he needs to know. Then the Chancellor. Go — and use a secure line!', { gap: 2.2 }),
  ];

  const A = (id, actorId, o) => ({ id, actorId, ...o });
  const actions = [
    // "LACKNER strides in like he owns the mountain, Dr. KLEINKIRCHNER in tow."
    A('lackner_enter', 'lackner', { type: 'walk', to: 'head_of_table', speedMps: 1.6, start: 0.5, clip: 'Walk_Formal_Loop', script: 'LACKNER strides in like he owns the mountain' }),
    A('kk_follow', 'kleinkirchner', { type: 'walk', to: 'chair_r1', speedMps: 1.5, anchor: { actionId: 'lackner_enter', event: 'start', offsetMs: 700 }, script: 'Dr. KLEINKIRCHNER in tow' }),
    A('kk_sit', 'kleinkirchner', { clip: 'Sitting_Enter', seat: 'chair_r1', posture: 'sitting', anchor: { actionId: 'kk_follow', event: 'complete' } }),
    // "FALK clicks a remote ... He laser-points at the mountain's guts."
    A('falk_take_laser', 'falk', { type: 'gesture', gesture: 'reach', propId: 'laser_pointer', anchor: { lineId: 'l02', edge: 'start', offsetMs: 1200 } }),
    A('falk_point_map', 'falk', { type: 'gesture', gesture: 'point', target: [6.25, 1.75, -3.6], semantic: 'laser_point',
      phases: [{ id: 'hold', duration: 9 }], anchor: { lineId: 'l03', edge: 'start', offsetMs: 400 }, script: "He laser-points at the mountain's guts." }),
    // "Falk moves to Kleinkirchner's laptop ... a bunch of graphs."
    A('falk_laptop', 'falk', { type: 'gesture', gesture: 'point', target: onTable('chair_r1', 0, 0.38), semantic: 'show_graphs',
      phases: [{ id: 'hold', duration: 4 }], anchor: { lineId: 'l08', edge: 'start', offsetMs: 300 }, script: "Falk moves to Kleinkirchner's laptop." }),
    // "A TECHNICIAN threads phone lines into wall jacks" — then runs a cable toward the screen.
    A('tech_run_cable', 'technician', { type: 'walk', to: [5.4, 0, -0.55], speedMps: 0.9, clip: 'Walk_Carry_Loop', anchor: { lineId: 'l06', edge: 'start' } }),
    A('tech_cabling', 'technician', { clip: 'Fixing_Kneeling', repeats: 40, anchor: { actionId: 'tech_run_cable', event: 'complete' }, script: 'runs cables' }),
    // Lackner paces in front of the screen while the word "explosion" enters the room.
    A('lackner_pace_out', 'lackner', { type: 'walk', to: 'screen_pace_south', speedMps: 1.4, anchor: { lineId: 'l10', edge: 'start', offsetMs: 600 } }),
    A('lackner_pace_back', 'lackner', { type: 'walk', to: 'head_of_table', speedMps: 1.4, anchor: { lineId: 'l14', edge: 'end', offsetMs: 300 } }),
    // "Faces drain of color. Hands reach for phones, radios—"
    A('police_reach_phone', 'police', { type: 'gesture', gesture: 'reach', propId: 'phone_police', phases: [{ id: 'reach', duration: 0.7 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 100 } }),
    A('redcross_reach_phone', 'redcross', { type: 'gesture', gesture: 'reach', propId: 'phone_redcross', phases: [{ id: 'reach', duration: 1.7 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 300 } }),
    A('rothier_reach_radio', 'rothier', { type: 'gesture', gesture: 'reach', propId: 'radio_rothier', phases: [{ id: 'reach', duration: 1.1 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 250 } }),
    A('fire_reach_phone', 'fire', { type: 'gesture', gesture: 'reach', propId: 'phone_fire', phases: [{ id: 'reach', duration: 0.6 }], anchor: { lineId: 'l17', edge: 'end', offsetMs: 0 } }),
    A('coordinator_papers', 'coordinator', { type: 'gesture', gesture: 'reach', propId: 'papers', phases: [{ id: 'reach', duration: 0.8 }, { id: 'lift', duration: 2.4 }], semantic: 'sort_papers',
      anchor: { lineId: 'l16', edge: 'end', offsetMs: 200 }, script: 'Someone shuffles papers' }),
    // "Lackner's palm hits the table like a judge's gavel."
    A('lackner_table_slam', 'lackner', { type: 'gesture', gesture: 'tableSlam', semantic: 'table_slam', hand: 'r', anchor: { lineId: 'l17', edge: 'end', offsetMs: 900 },
      script: "Lackner's palm hits the table like a judge's gavel." }),
    // "Kleinkirchner — get me Berlin ... use a secure line!"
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
    // "Phones on the table." — only the explicitly directed police chief puts his phone back.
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
    A('falk_back_to_seat', 'falk', { type: 'walk', to: 'chair_r5', speedMps: 1.2, noteId: 'note_falk_screen', anchor: { lineId: 'l05b', edge: 'end', offsetMs: 300 }, script: 'He sits. Mission accomplished.' }),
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
    meta: { title: 'Scene 90 · Eibsee Hotel crisis room', demo: 'scene90', set: 'eibsee_crisis_room',
      description: 'KREUZZUG, Scene 90. Rothier\'s warning sends hands to phones and radios; Lackner\'s palm hits the table (lackner.table_slam.impact) and the room freezes.' },
    groups: { officials: OFFICIALS },
    actors, props, dialogue, actions, rules, constraints, notes, cameras, voices: VOICES90,
  };
}
