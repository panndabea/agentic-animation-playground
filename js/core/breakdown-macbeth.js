// Hand-checked source evidence, never model output. Unspecified groups stay groups.
const E = (excerpt) => [{ excerpt }];
const explicit = (id, name, excerpt, extra = {}) => ({ id, name, classification: 'explicit', evidence: E(excerpt), ...extra });
export const MACBETH_BREAKDOWN_RAW = {
  scene: { title: 'Macbeth III.4 · The banquet', location: explicit('location', 'A Room of state in the Palace', 'A Room of state in the Palace.', { interior: true }) },
  characters: [
    ...['MACBETH', 'LADY MACBETH', 'ROSS', 'LENNOX', 'MURDERER'].map((name) => explicit(name.toLowerCase().replaceAll(' ', '_'), name, `${name}.`, { kind: 'individual', speaking: true })),
    explicit('banquo_ghost', 'Ghost of Banquo', 'The Ghost of Banquo rises, and sits in Macbeth’s place.', { kind: 'individual', speaking: false }),
    explicit('lords', 'Lords', 'LORDS.', { kind: 'group', count: null, speaking: true }),
    explicit('attendants', 'Attendants', 'and Attendants.', { kind: 'group', count: null, speaking: false }),
  ],
  setElements: [explicit('banquet_table', 'Banquet table', 'The table round.'), explicit('seats', 'Seats', 'Here is a place reserv’d, sir.')],
  props: [explicit('wine', 'Wine', 'Give me some wine, fill full.')],
  actions: [
    { ...explicit('murderer_enter', 'Murderer enters', 'Enter first Murderer to the door.'), actor: 'murderer', kind: 'entrance', description: 'The first Murderer arrives at the door.' },
    { ...explicit('ghost_appears', 'Ghost appears', 'The Ghost of Banquo rises, and sits in Macbeth’s place.'), actor: 'banquo_ghost', kind: 'entrance', description: 'Banquo occupies Macbeth’s place.' },
    { ...explicit('ghost_returns', 'Ghost returns', 'Ghost rises again.'), actor: 'banquo_ghost', kind: 'entrance', description: 'Second appearance, during the toast.' },
    { ...explicit('guests_exit', 'Guests exit', '[_Exeunt all Lords and Attendants._]'), kind: 'exit', description: 'The guests leave Macbeth and Lady Macbeth alone.' },
  ],
  dialogue: [],
  findings: [{ id: 'group_counts', type: 'missing_information', severity: 'info', title: 'Gruppengrößen offen',
    description: 'Das Original nennt Lords und Attendants ohne Anzahl. Im Probenset vertreten zwei Lords und ein Attendant diese Gruppen. Das ist unsere Einrichtung.',
    classification: 'unresolved', sourceReferences: E('Lords\n and Attendants.'), affected: ['lords', 'attendants'] },
  { id: 'unrepresented_props', type: 'missing_information', severity: 'info', title: 'Noch nicht dargestellte Details',
    description: 'Wein, Speisen und Blut werden im Text genannt. Dafür gibt es in diesem Probenset noch keine Darstellung; die Originalzeilen bleiben erhalten.',
    classification: 'explicit', sourceReferences: E('Give me some wine, fill full.'), affected: ['wine'] }],
};
