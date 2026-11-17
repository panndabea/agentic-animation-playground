// Prepared reference breakdown for the built-in Scene 90 example. It is NOT model
// output: the UI labels it "Prepared example" and it goes through the same
// validation and evidence check as an AI breakdown. Excerpts are verbatim.
const E = (...x) => x.map((excerpt) => ({ excerpt }));
export const BREAKDOWN90_RAW = {
  scene: { title: 'Crisis Room', location: { name: 'Eibsee Hotel crisis room', interior: true, classification: 'explicit',
    description: 'Plush conference room converted into a command center; maps of the Zugspitze massif on a screen.',
    evidence: E('INT. EIBSEE HOTEL CRISIS ROOM - DAY', 'A plush, yet functional, conference room, hastily converted into', 'a command center') } },
  characters: [
    { id: 'lackner', name: 'Lackner', kind: 'individual', speaking: true, classification: 'explicit', description: 'Takes command of the crisis team; addressed as Herr Ministerpräsident.', actions: ['enters', 'slams the table', 'imposes a media blackout'], evidence: E('LACKNER strides in like he owns the mountain', 'Herr Ministerpräsident') },
    { id: 'kleinkirchner', name: 'Dr. Kleinkirchner', kind: 'individual', speaking: false, classification: 'explicit', description: 'Arrives with Lackner; has a laptop; is sent to call Berlin.', actions: ['follows Lackner in', 'leaves to call Berlin'], evidence: E('Dr.KLEINKIRCHNER', 'Kleinkirchner — get me Berlin') },
    { id: 'falk', name: 'Falk', kind: 'individual', speaking: true, classification: 'explicit', description: 'Briefs the room with map and laser pointer; suspects explosions.', actions: ['presents the map', 'uses the laptop', 'sits'], evidence: E('FALK clicks a remote', 'fumbling the laser pointer') },
    { id: 'bierpriegl', name: 'Bierpriegl', kind: 'individual', speaking: true, classification: 'explicit', description: 'Pushes for the rescue of the trapped people.', actions: [], evidence: E('BIERPRIEGL') },
    { id: 'rothier', name: 'Rothier', kind: 'individual', speaking: true, classification: 'explicit', description: 'Raises the possibility of an attack.', actions: ['reaches for a radio'], evidence: E('ROTHIER') },
    { id: 'technician', name: 'Technician', kind: 'individual', speaking: false, classification: 'explicit', description: 'Threads phone lines into wall jacks.', actions: ['runs cables'], evidence: E('TECHNICIAN threads phone lines into wall jacks') },
    { id: 'officials', name: 'Seven officials', kind: 'group', count: 7, speaking: false, classification: 'explicit', description: 'Operational chiefs: heads of police, fire, Red Cross and the mountain railway, plus two local disaster coordinators.', actions: ['sit stiffly', 'reach for phones and radios', 'freeze'], evidence: E('SEVEN officials sit stiffly', 'HEADS of POLICE, FIRE, RED CROSS, and the mountain', 'plus two local DISASTER COORDINATORS') },
  ],
  setElements: [
    { id: 'conference_table', name: 'Conference table', classification: 'inferred', description: 'Officials sit; Lackner slams the table and asks for phones on the table.', evidence: E("Lackner's palm hits the table", 'Phones on the table') },
    { id: 'chairs', name: 'Chairs', classification: 'inferred', description: 'People sit; the number of chairs is not stated.', evidence: E('SEVEN officials sit stiffly', 'He sits. Mission accomplished.') },
    { id: 'wall_jacks', name: 'Wall jacks', classification: 'explicit', description: 'Phone lines are threaded into them.', evidence: E('wall jacks') },
    { id: 'name_tags', name: 'Name tags', classification: 'explicit', description: 'Prepared on the table.', evidence: E('Name tags are prepped') },
  ],
  props: [
    { id: 'screen', name: 'Projector screen', usedBy: ['falk'], actions: ['shows the topographic map'], classification: 'explicit', evidence: E('projected onto a screen', 'appears on the projector screen') },
    { id: 'remote', name: 'Remote', usedBy: ['falk'], actions: ['click'], classification: 'explicit', evidence: E('FALK clicks a remote') },
    { id: 'laser_pointer', name: 'Laser pointer', usedBy: ['falk'], actions: ['point at the map', 'fumble'], classification: 'explicit', evidence: E('He laser-points at the mountain', 'fumbling the laser pointer') },
    { id: 'laptop', name: 'Laptop', usedBy: ['kleinkirchner', 'falk'], actions: ['open browser', 'show graphs'], classification: 'explicit', evidence: E("Falk moves to Kleinkirchner's laptop") },
    { id: 'phone_lines', name: 'Phone lines / cables', usedBy: ['technician'], actions: ['thread into wall jacks'], classification: 'explicit', evidence: E('threads phone lines into wall jacks') },
    { id: 'phones', name: 'Phones', usedBy: ['officials'], actions: ['reach for', 'put on the table'], classification: 'explicit', evidence: E('Hands reach for phones, radios', 'Phones on the table') },
    { id: 'radios', name: 'Radios', usedBy: ['officials'], actions: ['reach for', 'hands off'], classification: 'explicit', evidence: E('Hands reach for phones, radios', 'Hands off') },
  ],
  dialogue: [
    { id: 'l_lackner_1', speaker: 'lackner', text: 'Gentlemen. Sit. Name tags are prepped.', classification: 'explicit', evidence: E('Gentlemen. Sit. Name tags are prepped.') },
    { id: 'l_falk_1', speaker: 'falk', text: 'The cogwheel train tunnel. Splits here.', classification: 'explicit', evidence: E('The cogwheel train tunnel. Splits') },
    { id: 'l_bierpriegl_1', speaker: 'bierpriegl', text: 'Explosion or collapse, doesn’t matter.', classification: 'explicit', evidence: E('Explosion or collapse, doesn’t matter.') },
    { id: 'l_rothier_1', speaker: 'rothier', text: 'Hold on. If it was an explosion...', classification: 'explicit', evidence: E('Hold on. If it was an explosion...') },
    { id: 'l_lackner_stop', speaker: 'lackner', text: 'STOP! Phones on the table.', classification: 'explicit', evidence: E('STOP! Phones on the table.') },
  ],
  actions: [
    { id: 'lackner_enters', actor: 'lackner', kind: 'entrance', description: 'Lackner strides in, Kleinkirchner in tow.', classification: 'explicit', evidence: E('LACKNER strides in like he owns the mountain') },
    { id: 'technician_cables', actor: 'technician', kind: 'business', description: 'Technician threads phone lines.', classification: 'explicit', evidence: E('TECHNICIAN threads phone lines into wall jacks') },
    { id: 'falk_map', actor: 'falk', kind: 'business', description: 'Falk shows the map and laser-points.', classification: 'explicit', evidence: E('He laser-points at the mountain') },
    { id: 'reach_phones', actor: 'officials', kind: 'interaction', description: 'Hands reach for phones and radios.', classification: 'explicit', evidence: E('Hands reach for phones, radios') },
    { id: 'table_slam', actor: 'lackner', kind: 'beat', description: 'Lackner’s palm hits the table; the reach stops.', classification: 'explicit', evidence: E("Lackner's palm hits the table like a judge's gavel") },
    { id: 'kleinkirchner_exit', actor: 'kleinkirchner', kind: 'exit', description: 'Kleinkirchner is sent to call Berlin; leaving is implied, not written.', classification: 'inferred', evidence: E('Kleinkirchner — get me Berlin', 'Go — and use a secure line!') },
  ],
  findings: [
    { id: 'cast_count', type: 'count_ambiguity', severity: 'review', classification: 'unresolved', title: 'Seven officials, six roles listed',
      description: 'The text says SEVEN officials but lists six roles (police, fire, Red Cross, mountain railway, two coordinators). Named speakers Falk, Bierpriegl and Rothier are not assigned to any of these roles.',
      sourceReferences: E('SEVEN officials sit stiffly', 'HEADS of POLICE, FIRE, RED CROSS, and the mountain', 'plus two local DISASTER COORDINATORS'), affected: ['officials', 'falk', 'bierpriegl', 'rothier'],
      suggestedAction: 'Decide which named speakers belong to the seven officials. Do not add a character automatically.' },
    { id: 'falk_role', type: 'ambiguous_reference', severity: 'review', classification: 'inferred', title: 'Falk may be the railway chief',
      description: '“We locked down ours” suggests Falk speaks for a cable-car or railway operator; the text never says so.',
      sourceReferences: E('We locked down', 'FALK clicks a remote'), affected: ['falk', 'officials'], suggestedAction: 'Confirm Falk’s role before casting.' },
    { id: 'falk_seat', type: 'missing_information', severity: 'info', classification: 'unresolved', title: 'Falk sits twice',
      description: '“He sits” appears after the briefing and again after the tunnel line, but the text never has him stand in between.',
      sourceReferences: E('He sits. Mission accomplished.', 'Falk sits. Silence thick enough to choke on.'), affected: ['falk'], suggestedAction: 'Stage when Falk gets up again (e.g. to reach the laptop).' },
    { id: 'kk_exit', type: 'missing_information', severity: 'info', classification: 'unresolved', title: 'Kleinkirchner’s exit is not written',
      description: 'Lackner says “No one leaves” and then sends Kleinkirchner off. Whether Kleinkirchner leaves on screen is not stated.',
      sourceReferences: E('No one leaves.', 'Go — and use a secure line!'), affected: ['kleinkirchner'], suggestedAction: 'Decide whether Kleinkirchner exits in this scene.' },
  ],
};
