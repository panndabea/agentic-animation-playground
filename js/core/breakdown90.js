// Prepared breakdown of the independently written equipment-rehearsal fixture.
// This preserves regression cases without distributing the former screenplay.
const E = (...x) => x.map((excerpt) => ({ excerpt }));
const item = (id, name, excerpt, extra = {}) => ({ id, name, classification: 'explicit', evidence: E(excerpt), ...extra });
export const BREAKDOWN90_RAW = {
  scene: { title: 'Equipment rehearsal', location: item('location', 'Technical rehearsal room', 'INT. TECHNICAL REHEARSAL ROOM - DAY', { interior: true }) },
  characters: [
    ...['lackner', 'kleinkirchner', 'falk', 'bierpriegl', 'rothier', 'technician'].map((id) => item(id,
      ({ kleinkirchner: 'Dr. Kleinkirchner', technician: 'Technician' })[id] || id[0].toUpperCase() + id.slice(1),
      ({ kleinkirchner: 'Dr.KLEINKIRCHNER', technician: 'TECHNICIAN' })[id] || id.toUpperCase(),
      { kind: 'individual', speaking: !['kleinkirchner', 'technician'].includes(id), description: 'Equipment rehearsal participant.', actions: [] })),
    item('officials', 'Seven officials', 'SEVEN officials attend', { kind: 'group', count: 7, speaking: false, description: 'Unnamed training participants.' }),
  ],
  setElements: [item('conference_table', 'Conference table', 'conference table'), item('chairs', 'Chairs', 'chairs'),
    item('wall_jacks', 'Wall jacks', 'wall jacks'), item('name_tags', 'Name tags', 'Name tags')],
  props: [item('screen', 'Projector screen', 'projector screen'), item('remote', 'Remote', 'remote'),
    item('laser_pointer', 'Laser pointer', 'laser pointer'), item('laptop', 'Laptop', 'laptop'),
    item('phone_lines', 'Phone lines / cables', 'phone lines'), item('phones', 'Phones', 'Phones'), item('radios', 'Radios', 'radios')],
  dialogue: [],
  actions: [item('table_slam', 'Measured stop', 'Lackner signals the measured stop with his palm on the table.', { actor: 'lackner', kind: 'beat', description: 'Signal stops the device reach exercise.' })],
  findings: [{ id: 'cast_count', type: 'count_ambiguity', severity: 'review', classification: 'unresolved', title: 'Seven officials, six roles listed',
    description: 'The synthetic fixture intentionally leaves one group member unidentified to exercise unresolved findings.', sourceReferences: E('SEVEN officials attend'), affected: ['officials'], suggestedAction: 'Keep the group unresolved until casting is decided.' }],
};
