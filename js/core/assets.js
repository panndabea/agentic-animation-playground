// Asset library: what the app can actually build. Semantic screenplay elements are
// matched to these entries in a separate, reviewable mapping step.

export const ASSET_CATEGORIES = ['Actors', 'Furniture', 'Props', 'Architecture', 'Environments', 'Cameras', 'Animations'];

export const ASSETS = [
  { id: 'actor_mannequin_m', category: 'Actors', label: 'Mannequin (male build)', character: 'm', keywords: ['man', 'male', 'person', 'official', 'chief', 'head', 'technician', 'minister', 'he'] },
  { id: 'actor_mannequin_f', category: 'Actors', label: 'Mannequin (female build)', character: 'f', keywords: ['woman', 'female', 'she'] },
  { id: 'set_table', category: 'Furniture', label: 'Conference table', piece: 'table', keywords: ['table', 'conference table', 'desk'] },
  { id: 'set_chair', category: 'Furniture', label: 'Chair', piece: 'chair', keywords: ['chair', 'seat'] },
  { id: 'set_side_table', category: 'Furniture', label: 'Side table', piece: 'side_table', keywords: ['side table', 'cabinet'] },
  { id: 'set_planter', category: 'Furniture', label: 'Planter', piece: 'planter', keywords: ['plant', 'planter'] },
  { id: 'prop_phone', category: 'Props', label: 'Phone', prop: 'phone', keywords: ['phone', 'telephone', 'mobile', 'phones'] },
  { id: 'prop_radio', category: 'Props', label: 'Radio', prop: 'radio', keywords: ['radio', 'walkie', 'radios'] },
  { id: 'prop_papers', category: 'Props', label: 'Stack of papers', prop: 'papers', keywords: ['paper', 'papers', 'document', 'name tag', 'file'] },
  { id: 'prop_laser', category: 'Props', label: 'Laser pointer', prop: 'laser', keywords: ['laser', 'laser pointer', 'pointer'] },
  { id: 'prop_laptop', category: 'Props', label: 'Laptop', prop: 'laptop', keywords: ['laptop', 'computer', 'browser'] },
  { id: 'prop_cable', category: 'Props', label: 'Cable reel', prop: 'cable', keywords: ['cable', 'phone line', 'lines', 'wire', 'wall jack'] },
  { id: 'prop_screen', category: 'Props', label: 'Presentation screen', prop: 'screen', keywords: ['screen', 'projector', 'projection', 'map', 'tv'] },
  { id: 'arch_room', category: 'Architecture', label: 'Basic room (four walls)', piece: 'room', keywords: ['room', 'walls'] },
  { id: 'arch_wall', category: 'Architecture', label: 'Wall segment', piece: 'wall', keywords: ['wall'] },
  { id: 'arch_banquet_hall', category: 'Architecture', label: 'Festsaal · schottische Festung (14 × 12 m)', piece: 'banquet_hall', keywords: ['banquet hall', 'great hall', 'festsaal', 'fortress'] },
  { id: 'prop_candle', category: 'Props', label: 'Kerze', prop: 'candle', keywords: ['candle', 'kerze'] },
  { id: 'prop_candelabrum', category: 'Props', label: 'Dreiarmiger Kerzenleuchter', prop: 'candelabrum', keywords: ['candelabrum', 'candelabra', 'kerzenleuchter'] },
  { id: 'env_studio', category: 'Environments', label: 'Neutral studio', environment: 'studio', keywords: ['studio', 'empty'] },
  { id: 'env_crisis_room', category: 'Environments', label: 'Eibsee crisis room (Scene 90 set)', environment: 'eibsee_crisis_room', keywords: ['crisis room', 'conference room', 'eibsee', 'command center', 'hotel'] },
  { id: 'camera_preset', category: 'Cameras', label: 'Virtual camera', keywords: ['camera'] },
];
export const assetById = (id) => ASSETS.find((a) => a.id === id) || null;
export const PLACEHOLDER = { id: 'placeholder', label: 'Placeholder (no matching asset)' };

/** Best asset for a semantic element of the given breakdown category, or null. */
export function matchAsset(kind, element) {
  const cats = { character: ['Actors'], prop: ['Props', 'Furniture'], set: ['Furniture', 'Architecture', 'Props'], location: ['Environments'] }[kind] || [];
  const hay = ` ${[element.name, element.label, element.description].filter(Boolean).join(' ').toLowerCase()} `;
  let best = null; let score = 0;
  for (const a of ASSETS) {
    if (!cats.includes(a.category)) continue;
    for (const k of a.keywords) {
      const re = new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?\\b`);
      if (re.test(hay) && k.length > score) { best = a; score = k.length; }
    }
  }
  if (kind === 'character' && !best) best = assetById('actor_mannequin_m');
  return best;
}
