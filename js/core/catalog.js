// Naming heuristics for the clip browser. Categories are derived from the
// actual clip names discovered in the loaded GLBs — nothing here invents clips.

export const CATEGORIES = [
  'Idle', 'Walking & Running', 'Gestures', 'Emotes', 'Sitting & Standing',
  'Interactions', 'Actions', 'Other',
];

const RULES = [
  ['Other', /^A_TPose$/],
  ['Sitting & Standing', /Sitting|LayToIdle/],
  ['Gestures', /^Yes$|Idle_No|Talking|Rail_Call|FoldArms/],
  ['Emotes', /Dance/],
  ['Interactions', /Interact|PickUp|Chest_Open|Consume|Farm_|Fixing|Driving|Push|TreeChopping|Carry|Rail_Loop|Torch|Lantern/],
  ['Actions', /Punch|Sword|Shield|Pistol|Spell|Melee|Throw|Hit_|Death|Roll|Jump|Slide|Climb/],
  ['Walking & Running', /Walk|Jog|Sprint|_Fwd/],
  ['Idle', /Idle/],
];

export function categorize(name) {
  for (const [cat, re] of RULES) if (re.test(name)) return cat;
  return 'Other';
}

export function isLoopClip(name) {
  return /_Loop$/.test(name);
}

/** "Sword_Regular_A_Rec" → "Sword Regular A Rec" */
export function prettyName(name) {
  return name.replace(/_/g, ' ').replace(/\bRM\b/, '(root motion)');
}

export function searchClips(clips, { query = '', category = 'All', favorites = null } = {}) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return clips.filter((c) => {
    if (category === 'Favorites') { if (!favorites?.has(c.name)) return false; }
    else if (category !== 'All' && c.category !== category) return false;
    const hay = `${c.name} ${c.category} ${c.pack}`.toLowerCase().replace(/_/g, ' ');
    return terms.every((t) => hay.includes(t));
  });
}

// Emotion tags are semantic labels. None of the free UAL clips is named after
// an emotion, so tags map to transparent procedural body-language presets
// (playback-speed factor + head/chest offsets), never to claimed "emotional" clips.
export const EMOTIONS = {
  neutral: { label: 'Neutral', speed: 1, headPitch: 0, headRoll: 0, chestPitch: 0, sway: 0 },
  happy: { label: 'Happy', speed: 1.1, headPitch: -0.12, headRoll: 0, chestPitch: -0.08, sway: 0 },
  angry: { label: 'Angry', speed: 1.15, headPitch: 0.15, headRoll: 0, chestPitch: 0.06, sway: 0 },
  nervous: { label: 'Nervous', speed: 1.3, headPitch: 0.08, headRoll: 0, chestPitch: 0.04, sway: 0.12 },
  sad: { label: 'Sad', speed: 0.8, headPitch: 0.4, headRoll: 0, chestPitch: 0.18, sway: 0 },
  curious: { label: 'Curious', speed: 1, headPitch: -0.05, headRoll: 0.22, chestPitch: -0.03, sway: 0 },
  confident: { label: 'Confident', speed: 0.95, headPitch: -0.15, headRoll: 0, chestPitch: -0.12, sway: 0 },
};
export const EMOTION_IDS = Object.keys(EMOTIONS);
