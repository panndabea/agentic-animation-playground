// Source → one canonical scene → an optional, explicitly authored staging.
// Dialogue and cues come from the complete historical text, never an LLM.
import { MACBETH_SOURCE, MACBETH_TITLE } from './macbeth-source.js';
import { parseScreenplay } from './screenplay.js';
import { makeCamera, lookAtRotation } from './camera.js';
import { banquetHallPreset, HALL_MARKS } from './banquet-hall.js';

const CAST = [
  ['macbeth', 'Macbeth', [0, 0, 2.5], null, Math.PI],
  ['lady_macbeth', 'Lady Macbeth', [-3.2, 0, 0], 'chair_lady', Math.PI / 2],
  ['ross', 'Ross', [-1.4, 0, 1.3], 'chair_ross', Math.PI],
  ['lennox', 'Lennox', [1.4, 0, 1.3], 'chair_lennox', Math.PI],
  ['lord_1', 'Lord 1 · Sprecher der Lords', [-1.4, 0, -1.3], 'chair_lord_1', 0],
  ['lord_2', 'Lord 2', [1.4, 0, -1.3], 'chair_lord_2', 0],
  ['attendant', 'Attendant · Stellvertretung', [-4.3, 0, -2.6], null, Math.PI / 2],
  ['murderer', 'First Murderer', HALL_MARKS.hall_portal.position, null, Math.PI / 2],
  ['banquo_ghost', 'Ghost of Banquo', [3.2, 0, 0], 'chair_macbeth', -Math.PI / 2],
];
const SPEAKERS = { MACBETH: 'macbeth', 'LADY MACBETH': 'lady_macbeth', ROSS: 'ross', LENNOX: 'lennox', LORDS: 'lord_1', MURDERER: 'murderer' };

export function macbethScene() {
  const hall = banquetHallPreset();
  const parsed = parseScreenplay(MACBETH_SOURCE).scenes[0];
  const dialogue = parsed.elements.filter((e) => e.type === 'dialogue').map((e, i) => {
    if (!SPEAKERS[e.speaker]) throw new Error(`Unknown Macbeth speaker: ${e.speaker}`);
    return { id: `mb_${String(i + 1).padStart(2, '0')}`, speaker: SPEAKERS[e.speaker], text: e.text,
      sourceStart: e.start, sourceEnd: e.end };
  });
  const scene = {
    meta: { title: MACBETH_TITLE, demo: 'macbeth', template: 'macbeth', set: 'banquet_hall',
      description: 'Ungekürzter Originaltext · Shakespeare, III.4. Nächtlicher Festsaal; Architektur, Kerzen, Positionen und Gruppengrößen sind eigene Einrichtung.' },
    actors: CAST.map(([id, name, position, chair, yaw]) => ({ id, name, position: [...position], rotation: [0, yaw, 0],
      character: id === 'lady_macbeth' ? 'f' : 'm', emotion: 'neutral', personality: '',
      currentAnimation: 'Idle_Loop', speed: 1, loop: true, posture: chair ? 'sitting' : 'standing',
      ...(chair ? { chair } : {}), ...(['murderer', 'banquo_ghost'].includes(id) ? { visible: false } : {}) })),
    dialogue, actions: [], rules: [], props: hall.props,
    setPieces: [
      ...hall.setPieces,
      ...[-1.2, 1.2].map((x, i) => ({ id: `banquet_table_${i}`, kind: 'table', name: 'Banketttisch', position: [x, 0, 0], rotationY: 0 })),
      ...CAST.filter((c) => c[3]).map(([, , position, id, rotationY]) => ({ id, kind: 'chair', name: id === 'chair_macbeth' ? 'Macbeths Platz' : 'Stuhl', position: [...position], rotationY })),
    ],
    groups: { guests: ['ross', 'lennox', 'lord_1', 'lord_2'], attendants: ['attendant'] },
    notes: [{ id: 'mb_setup', text: 'Eigene Einrichtung: nächtlicher Festsaal mit Portal, Kamin und Kerzen. Zwei Lords und ein Attendant vertreten die Gruppen des Originals (Anzahl offen). Lords-Text spricht Lord 1. Neutrale Mannequins, kein historisches Kostüm. Wein, Speisen und Blut sind noch nicht dargestellt.', enabled: true, source: 'manual' }],
    cameras: [camera('camera_01', 'Bühnenübersicht', [5.8, 4.8, 5.4], [0, 1, 0], 35)],
  };
  return scene;
}

function camera(id, name, position, target, focalLengthMm) {
  return makeCamera({ id, name, position, rotation: lookAtRotation(position, target), focalLengthMm });
}

/** Adds the author's interpretation to a copy; callers choose when to apply it. */
export function stageMacbeth(base) {
  const scene = structuredClone(base);
  const hall = scene.setPieces?.some((p) => p.kind === 'banquet_hall');
  const parsed = parseScreenplay(MACBETH_SOURCE).scenes[0].elements;
  const line = (excerpt) => {
    const l = scene.dialogue.find((x) => x.text.includes(excerpt));
    if (!l) throw new Error(`Macbeth staging: source cue not found: ${excerpt}`);
    return l;
  };
  const cue = (excerpt, edge = 'start', offsetMs = 0) => ({ lineId: line(excerpt).id, edge, offsetMs });
  const sourceCue = (excerpt) => {
    const e = parsed.find((x) => x.type === 'action' && x.text.includes(excerpt));
    if (!e) throw new Error(`Macbeth staging: direction not found: ${excerpt}`);
    const previous = scene.dialogue.filter((l) => l.sourceEnd <= e.start).at(-1);
    return previous ? { lineId: previous.id, edge: 'end', offsetMs: 200 } : null;
  };
  scene.notes.push({ id: 'mb_direction', text: 'Eigene Inszenierung: Macbeth verliert seine öffentliche Kontrolle. Gäste reagieren auf ihn, niemals auf Banquo. Lady Macbeth stellt die Ordnung wieder her. Shakespeare schreibt Auftritte, Abgänge und Geistererscheinungen vor; Blickführung, Wege, Tempo und Kameras sind unsere Regie.', enabled: true, source: 'manual' });
  const action = (id, actorId, spec) => scene.actions.push({ id: `mb_${id}`, actorId, source: 'manual', noteId: 'mb_direction', ...spec });
  const show = (id, actorId, visible, anchor, label) => action(id, actorId, { type: 'visibility', visible, anchor, label });
  const walk = (id, actorId, to, anchor, label) => action(id, actorId, { type: 'walk', to, anchor, speedMps: 1, label });
  const look = (id, actorId, target, anchor, durationMs = 5000) => action(id, actorId, { type: 'lookAt', lookAtActorId: target, anchor, durationMs });
  show('murderer_enter', 'murderer', true, sourceCue('Enter first Murderer'), 'Mörder an der Tür');
  walk('private_report', 'macbeth', hall ? 'hall_niche' : [-3.5, 0, 2.5], cue('Be large in mirth'), 'Macbeth nimmt den Mörder beiseite');
  look('report', 'macbeth', 'murderer', cue('There’s blood upon thy face.'), 15000);
  show('murderer_exit', 'murderer', false, sourceCue('Exit Murderer'), 'Mörder geht');
  walk('return', 'macbeth', [3.2, 0, 1.5], cue('My royal lord,'), 'Macbeth kehrt an seinen Platz zurück');
  show('ghost_appears', 'banquo_ghost', true, sourceCue('The Ghost of Banquo rises'), 'Banquo erscheint');
  if (scene.props?.some((p) => p.id === 'banquo_candle')) {
    scene.notes.push({ id: 'mb_candle_direction', text: 'Eigene optionale Regieidee: Bei Banquos erster Erscheinung erlischt die Kerze neben seinem Platz. Diese Lichtregie steht nicht im Originaltext. Zum Abschalten diese Note deaktivieren.', enabled: true, source: 'manual' });
    action('candle_extinguishes', 'macbeth', { type: 'propState', propId: 'banquo_candle', lit: false, noteId: 'mb_candle_direction',
      anchor: { actionId: 'mb_ghost_appears', event: 'start' }, label: 'Kerze an Banquos Platz erlischt' });
  }
  look('recognition', 'macbeth', 'banquo_ghost', cue('The table’s full.'), 18000);
  walk('recoil', 'macbeth', [4.1, 0, 2.8], cue('Which of you have done this?'), 'Macbeth weicht zurück');
  for (const id of scene.groups.guests) {
    look(`guest_${id}`, id, 'macbeth', cue('Which of you have done this?'), 14000);
    action(`rise_${id}`, id, { clip: 'Sitting_Exit', posture: 'standing', anchor: cue('Gentlemen, rise;', 'end'), semantic: 'stand_up' });
    action(`sit_${id}`, id, { clip: 'Sitting_Enter', posture: 'sitting', seat: scene.actors.find((a) => a.id === id).chair,
      anchor: cue('Sit, worthy friends.'), semantic: 'sit_down' });
  }
  look('lady_control', 'lady_macbeth', 'macbeth', cue('Sit, worthy friends.'), 20000);
  const disappearances = parsed.filter((e) => e.type === 'action' && e.text.includes('Ghost disappears'));
  const after = (e) => ({ lineId: scene.dialogue.filter((l) => l.sourceEnd <= e.start).at(-1).id, edge: 'end', offsetMs: 200 });
  show('ghost_disappears', 'banquo_ghost', false, after(disappearances[0]), 'Banquo verschwindet');
  show('ghost_returns', 'banquo_ghost', true, sourceCue('Ghost rises again'), 'Banquo kehrt zurück');
  look('second_terror', 'macbeth', 'banquo_ghost', cue('Avaunt!'), 20000);
  show('ghost_leaves', 'banquo_ghost', false, after(disappearances[1]), 'Geist verschwindet erneut');
  for (const [i, id] of [...scene.groups.guests, 'attendant'].entries()) {
    const actor = scene.actors.find((a) => a.id === id);
    if (actor.chair) action(`leave_seat_${id}`, id, { clip: 'Sitting_Exit', posture: 'standing', anchor: cue('A kind good night to all!', 'end', i * 150), semantic: 'stand_up' });
    walk(`exit_${id}`, id, hall ? 'hall_exit' : [i * .8 - 1.6, 0, 5], actor.chair ? { actionId: `mb_leave_seat_${id}`, event: 'complete' } : cue('A kind good night to all!', 'end'), 'Gäste verlassen das Bankett');
    show(`offstage_${id}`, id, false, { actionId: `mb_exit_${id}`, event: 'complete' }, 'Abgang');
  }
  look('aftermath', 'macbeth', 'lady_macbeth', cue('It will have blood,'), 20000);
  for (const id of ['macbeth', 'lady_macbeth']) show(`final_${id}`, id, false, sourceCue('[_Exeunt._]'), 'Schlussabgang');
  scene.cameras = [
    camera('camera_01', 'MB-A · Bankett / Totale', [5.8, 4.8, 5.4], [0, 1, 0], 35),
    camera('camera_02', 'MB-B · Macbeth / Kontrollverlust', [6.1, 2.1, 4.4], [3.8, 1.45, 2.4], 50),
    camera('camera_03', 'MB-C · Lady Macbeth / Fassade', [1, 2.1, 4], [-3.2, 1.3, 0], 50),
    camera('camera_04', 'MB-D · Banquos Platz', [5.8, 2.1, 3.4], [3.2, 1.2, 0], 50),
  ];
  return scene;
}
