// Builds the authoring prompt for the AI Director. The model only ever sees
// scene structure (ids, clip names, markers) — never the API key — and must
// answer with the structured direction format checked by validate.js.
import { REACTION_TYPES, locationsOf } from './schedule.js';
import { STYLES, STEP_TYPES } from './blocking.js';
import { EMOTION_IDS } from './catalog.js';
import { capabilitiesOf } from './props.js';
import { spatialOf } from './spatial.js';

export const DIRECTION_SCHEMA = `{
  "summary": "one sentence describing what you changed",
  "actions": [ { "id": "snake_case_id", "actorId": "<actor id>", "clip": "<exact clip name>",
                 "start": 0.0, "speed": 1.0, "repeats": 1,
                 "markers": [ { "id": "impact", "label": "Impact", "normalizedTime": 0.5 } ] } ],
  "rules": [ { "id": "optional_id",
               "trigger": { "actorId": "<actor id>", "actionId": "<action id or rx:<ruleId>>", "event": "start | complete | <marker id>" },
               "trigger (alternatives)": { "lineId": "<dialogue line id>", "edge": "start | end" } | { "actorId": "<actor id>", "state": "leave | sitDown | standUp | frozen" },
               "targetActorId": "<actor id>", "targetGroup (instead of targetActorId)": "all | <group id>", "onlyIf": "reaching | walking | busy",
               "reaction": { "type": "playAnimation", "animation": "<exact clip name>", "speed": 1.0 }
                        | { "type": "gesture", "gesture": "reach | putDown | point | tableSlam", "propId": "<prop id>" }
                        | { "type": "walk", "to": "<location id | chair id>", "avoidActorId": "<actor id>" }
                        | { "type": "lookAt", "targetActorId": "<actor id>", "durationMs": 2500 }
                        | { "type": "freeze", "durationMs": 1500 },
               "delayMs": 0 } ],
  "emotions": [ { "actorId": "<actor id>", "emotion": "${EMOTION_IDS.join(' | ')}" } ],
  "removeRules": [ "<rule id>" ],
  "cameras": [ { "op": "add", "preset": "master_wide | medium | close_up | reaction", "actorId": "<actor id>", "name": "optional", "focalLengthMm": 50 }
             | { "op": "add", "fromView": true, "name": "optional" }
             | { "op": "update", "id": "<camera id>", "preset": "...", "actorId": "<actor id>", "focalLengthMm": 85, "name": "...", "enabled": true,
                 "position": [0, 1.6, 5], "rotationDeg": [0, 0, 0] }
             | { "op": "remove", "id": "<camera id>" } ],
  "note": { "text": "<the user's direction, verbatim>", "scope": { "actors": ["<actor id>"] } | { "group": "all | <group id>" } },
  "patches": [ { "actionId": "<existing action id>", "set": { "phases": [ { "id": "<phase id>", "duration": 1.5 } ], "anchor": { "lineId": "<line id>", "edge": "start", "offsetMs": -500 } } }
             | { "lineId": "<line id>", "set": { "anchor": { "actionId": "<action id>", "event": "complete", "offsetMs": 300 } } }
             | { "ruleId": "<existing rule id>", "actorId": "<optional: only this target of a group rule>", "set": { "delayMs": 750 } } ],
  "blocking": [ { "actorId": "<actor id>", "style": "${Object.keys(STYLES).join(' | ')}",
                  "anchor": { "lineId": "<line id>", "edge": "start | end", "offsetMs": 0 } | { "actionId": "<action id>", "event": "complete" },
                  "steps": [ { "type": "standUp" } | { "type": "sitDown", "target": "<chair id>" }
                           | { "type": "moveTo", "target": "<location id | chair id | [x, 0, z]>", "style": "<style>", "avoidActorId": "<actor id>" }
                           | { "type": "approachActor", "target": "<actor id>", "distanceM": 1.0, "faceTarget": true, "style": "<style>" }
                           | { "type": "faceTo", "target": "<actor id | location id>" }
                           | { "type": "lookAt", "target": "<actor id | location id>", "durationMs": 1500, "parallel": true }
                           | { "type": "wait", "durationMs": 1000 } | { "type": "wait", "until": { "lineId": "<line id>", "edge": "end" } }
                           | { "type": "pickUp", "target": "<prop id>", "reachMs": 900 } | { "type": "putDown", "target": "<prop id>", "surface": "floor" }
                           | { "type": "pointAt", "target": "<screen prop id | actor id>", "durationMs": 2500 }
                           | { "type": "business", "business": "checkPhone|shufflePapers|typeLaptop|cableWork", "target": "<prop id>", "until": { "lineId": "<line id>", "edge": "start" } }
                           | { "type": "speak", "lineId": "<this actor's line id>", "offsetMs": 300 } ] } ],
  "constraints": [ { "type": "keepClear", "actorId": "<actor id>", "ofActorId": "<actor id>", "margin": 0.9 } ],
  "baseRevision": 0,
  "scope": "take | base (optional; default take = only the active take changes)",
  "newTake": { "name": "<optional: create a new take from the active one and put these changes there>" },
  "notes": [ "limitations, e.g. a requested motion that does not exist in the library" ]
}`;

export function buildMessages(scene, clips, clipMarkers, instruction, { events = [], take = null, repair = null } = {}) {
  const actors = scene.actors.map((a) => ({ id: a.id, name: a.name, personality: a.personality, emotion: a.emotion, idleClip: a.currentAnimation }));
  const actions = scene.actions.map((a) => ({ id: a.id, actorId: a.actorId, ...(a.type ? { type: a.type, gesture: a.gesture, to: a.to, phases: a.phases?.map((p) => p.id) } : { clip: a.clip, start: a.start }), markers: (a.markers || []).map((m) => m.id) }));
  const rules = scene.rules.map((r) => ({ id: r.id, trigger: r.trigger, targetActorId: r.targetActorId, targetGroup: r.targetGroup, onlyIf: r.onlyIf, reaction: r.reaction, delayMs: r.offsetMs ?? r.delayMs ?? 0 }));
  const byCat = {};
  for (const c of clips) (byCat[c.category] ||= []).push(c.mocap ? `${c.name} "${c.label}" (${c.duration.toFixed(2)}s, recorded; markers: ${(clipMarkers[c.name] || []).map((m) => m.id).join(', ') || 'none'})` : `${c.name} (${c.duration.toFixed(2)}s)`);
  const system = [
    'You are the AI Director of a 3D animation playground. Convert the user\'s natural-language direction into structured scene changes.',
    'Rules:',
    '- Respond with ONE JSON object only, matching the schema below. No prose, no code, no markdown.',
    '- Only reference actor ids, action ids, marker ids and clip names that exist in the scene context. Clip names are case-sensitive.',
    `- Supported reaction types: ${REACTION_TYPES.join(', ')}. Supported events: start, complete, or a marker id of the trigger action.`,
    '- Choose ONE representation per requested performance: an ordered movement/posture/wait sequence belongs in "blocking"; an isolated event reaction belongs in "rules"; a new initiating clip belongs in "actions".',
    '- A blocking plan may start at a dialogue or action event: put that cue in the plan "anchor". The compiler chains its steps automatically. Do NOT duplicate a blocking sequence in "rules" or "actions", even when the user says "when", "then" or "afterwards".',
    '- Isolated event reactions must be rules (never hard-coded start times), so they follow the source action when it moves. Do NOT add timed actions for actors who only react.',
    '- For chains represented ONLY as rules: trigger the next rule on the previous reaction, i.e. trigger.actionId = "rx:<previous rule id>" with event "complete" (give the previous rule an explicit id). Every referenced rule must actually exist. "wait", "standUp", "sitDown" and "moveTo" are blocking step types, NOT reaction types.',
    '- lookAt is a head/chest overlay that runs together with the body clip; to make an actor look at someone AND gesture, add two rules on the same trigger.',
    '- If a reaction should be triggered by a moment inside an action that has no suitable marker, add/update that action with a marker; normalizedTime is 0..1 of the action.',
    '- Category "mocap" holds motions the user recorded in Motion Studio ("my recorded hesitant phone reach"). When the direction names one, add an action with that exact clip name and copy its markers; never substitute a different recording.',
    '- Do not invent animations. If no clip fits (e.g. no "startle" clip exists), pick the closest existing clip and explain the substitution in "notes", or omit it and explain.',
    '- Emotion tags are labels mapped to procedural body-language presets; they do not create new motions.',
    '- Cameras are optional: only add a "cameras" list when the direction asks about cameras or shots. At most 4 cameras. Prefer presets (approximate actor-relative framing: master_wide, medium, close_up, reaction) and focal lengths 18, 24, 35, 50 or 85 mm on a 36x24 mm sensor. "fromView": true copies the user\'s current Stage view. Exact shot composition is not guaranteed; say so in "notes" when asked for precise framing.',
    '- Persistent director notes: when the direction is a standing instruction about how actors behave ("Everyone, stop reaching for your phones when Lackner hits the table"), include "note" with the original text and put every rule/action/patch it needs in the same object. Disabling the note later removes them all.',
    '- Optional fields must be omitted when they are not requested. In particular, never include "newTake" unless the user explicitly asks for a new take; when requested it must be an object such as {"name":"Late reaction"}, never false, null or a string.',
    '- Address actors (targetActorId), a group (targetGroup) or everyone (targetGroup "all"). Use semantic events (e.g. trigger {actorId:"lackner", actionId:"lackner_table_slam", event:"impact"}) or dialogue lines ({lineId, edge}) — never absolute times.',
    '- Making one actor react later or earlier to an existing rule ("Rothier should react half a second later") is a patch {ruleId, actorId, set:{delayMs}} in a note; delayMs is the new total delay after the trigger (current delay + change), so the reaction still follows its trigger when that moves.',
    '- Retiming an existing performance (e.g. "hesitate before reaching") is a patch on its phases; lengthening a phase before the contact moves the contact, phases after it do not.',
    '- Props: pickUp/putDown/pointAt/business steps only for props whose capabilities allow it (see props[].capabilities). Ownership changes at the "secured" marker of a pick-up and the "released" marker of a put-down. A looping business needs an "until" cue. "Reach more slowly" means a longer reachMs (pre-contact phase). If an actor would need to walk, pickUp adds the approach itself; never invent prop ids.',
    '- Blocking (where actors go, turn, look, wait, sit or stand) is a "blocking" plan per actor: ordered steps, each starting when the previous one completes. The plan "anchor" says when the first step starts. "wait" with "until" holds until a dialogue line or event; "speak" makes one of the actor\'s lines begin when the previous step completes. "lookAt" with "parallel": true runs on the head while the previous body step continues (e.g. look at someone while walking).',
    `- Supported blocking step types: ${STEP_TYPES.join(', ')}. Walking to a location/chair is {"type":"moveTo","target":"<existing destination id>"}; never use "walk" or "playAnimation" as a blocking step type. Waiting is {"type":"wait","durationMs":3000}. sitDown already includes returning to its target chair; do not add another moveTo to that chair immediately before it.`,
    '- When one actor should go to, approach, join or move beside another actor, use approachActor with that actor id. distanceM is 0.6–3.0 m (default 1.0); faceTarget defaults to true. Never turn an actor destination into guessed coordinates.',
    '- Only use location ids, chair ids, actor ids and prop ids from the scene context. If the direction names no resolvable destination ("move over there"), do NOT guess: return no blocking and ask in "notes" which location is meant, listing a few candidates.',
    `- Movement styles are speeds only: ${Object.keys(STYLES).join(', ')}. Any other style is unavailable — say so in "notes" and offer the closest available one.`,
    '- "Stay out of X\'s path" is a keepClear constraint, not a blocking plan.',
    '- Keep ids short snake_case. start is in seconds (0-600), speed 0.25-2, delayMs 0-10000.',
    '',
    'Example: "When A punches, B flinches and then looks at A" with action a_punch (marker impact) becomes rules',
    '[{"id":"b_flinch","trigger":{"actorId":"a","actionId":"a_punch","event":"impact"},"targetActorId":"b","reaction":{"type":"playAnimation","animation":"Hit_Chest"}},',
    ' {"id":"b_stare","trigger":{"actorId":"b","actionId":"rx:b_flinch","event":"complete"},"targetActorId":"b","reaction":{"type":"lookAt","targetActorId":"a","durationMs":2500}}]',
    '',
    'Example: "When line L starts, A stands, walks to location M, waits three seconds and returns to chair C" becomes ONLY a blocking plan (substitute real scene ids):',
    '{"blocking":[{"actorId":"a","anchor":{"lineId":"L","edge":"start"},"steps":[{"type":"standUp"},{"type":"moveTo","target":"M"},{"type":"wait","durationMs":3000},{"type":"sitDown","target":"C"}]}]}',
    'No rules or rx: ids are needed for that blocking sequence.',
    '',
    'Schema:',
    DIRECTION_SCHEMA,
  ].join('\n');
  const context = {
    revision: Number(scene.meta?.revision) || 0,
    actors, actions, rules,
    ...(scene.dialogue?.length ? { dialogue: scene.dialogue.map((l) => ({ id: l.id, speaker: l.speaker, text: String(l.text).slice(0, 90) })) } : {}),
    ...(scene.groups ? { groups: scene.groups } : {}),
    ...(scene.props?.length ? { props: scene.props.map((p) => ({ id: p.id, kind: p.kind, owner: p.owner || null, capabilities: capabilitiesOf(p) })) } : {}),
    ...(scene.notes?.length ? { notes: scene.notes.map((n) => ({ id: n.id, text: n.text, enabled: n.enabled !== false })) } : {}),
    ...(scene.meta?.set || scene.locations?.length || scene.setPieces?.length ? { locations: Object.keys(locationsOf(scene)),
      namedLocations: Object.entries(locationsOf(scene)).map(([id, l]) => ({ id, label: l.label })),
      chairs: spatialOf(scene).chairs.map((c) => c.id) } : {}),
    semanticEvents: events.filter((e) => e.kind === 'marker' && e.segmentId && !e.segmentId.startsWith('rx:')).map((e) => ({ actorId: e.actorId, actionId: e.segmentId, event: e.event })).slice(0, 80),
    cameras: (scene.cameras || []).map((c) => ({ id: c.id, name: c.name, focalLengthMm: c.focalLengthMm, enabled: c.enabled, position: c.position })),
    defaultClipMarkers: Object.fromEntries(Object.entries(clipMarkers).map(([k, v]) => [k, v.map((m) => ({ id: m.id, normalizedTime: m.normalizedTime }))])),
    clipsByCategory: byCat,
  };
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: `Scene context:\n${JSON.stringify(context)}\n\nDirection:\n${instruction}\n\nReminder: ordered movement, posture and waits use one anchored blocking plan; do not also emit rules/actions for its steps. Isolated event reactions use rules. Emotion tags must be one of: ${EMOTION_IDS.join(', ')}.${take ? `\n\nActive take: Take ${take.label} — ${take.name} (${take.id}). Changes apply to this take only. Use "scope": "base" only when the direction explicitly asks to change the base scene / all takes; use "newTake" when it asks for a new variation or another version.` : ''}` },
  ];
  if (repair) messages.push(
    { role: 'assistant', content: repair.raw },
    { role: 'user', content: `The previous proposal was rejected; nothing from it was applied. Correct it against the current scene context above. Preserve the user's requested performance and fix ALL validation errors:\n- ${repair.errors.join('\n- ')}\nFor a movement/posture/wait sequence, return only the anchored blocking plan, without duplicate rules/actions or rx: references for its steps. Use moveTo for a walk and wait for a pause inside blocking.steps. Keep separate rules only for distinct requested reactions. Return ONE corrected JSON object only.` },
  );
  return messages;
}
