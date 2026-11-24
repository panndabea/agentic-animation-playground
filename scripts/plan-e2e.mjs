// Plans the smallest safe Playwright set for a pull request. Unknown runtime
// changes deliberately fall back to the full suite; documentation, unit tests
// and CI metadata do not need a browser run.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const spec = (name) => `tests/e2e/${name}.spec.js`;

const ROUTES = [
  { re: /^(js\/ui\/director|js\/core\/director|js\/core\/director-examples)\.js$/, specs: ['director'] },
  { re: /^(js\/core\/ai|js\/ui\/aiproviders)\.js$/, specs: ['ai-providers', 'director'] },
  { re: /^(js\/core\/(camera|shots|pdf|zip)|js\/engine\/cameras|js\/ui\/(studio|shots))\.js$/, specs: ['cameras', 'shots'] },
  { re: /^(js\/core\/(blocking|nav)|js\/ui\/blocking)\.js$/, specs: ['blocking', 'scene90', 'reactions'] },
  { re: /^(js\/core\/props|js\/engine\/setpieces|js\/ui\/(library|inspector))\.js$/, specs: ['props', 'scene90'] },
  { re: /^(js\/core\/takes|js\/ui\/takes)\.js$/, specs: ['takes'] },
  { re: /^(js\/core\/(checks|health)|js\/ui\/health)\.js$/, specs: ['health'] },
  { re: /^(js\/core\/(screenplay|breakdown|breakdown90|assemble|project)|js\/ui\/(script|breakdown|workspace))\.js$/, specs: ['script-to-stage', 'persistence'] },
  { re: /^(js\/core\/voice|js\/voice\/|js\/ui\/(dialogue|generated-voice|voice))/, specs: ['voice', 'voices', 'voices-generated'] },
  { re: /^(js\/mocap\/|js\/ui\/motionstudio)/, specs: ['motion'] },
  { re: /^(js\/core\/link|js\/net\/|js\/tracking\/|js\/ui\/(viewfinder|vflink|vfphone))/, specs: ['viewfinder-link', 'viewfinder-marker'] },
  { re: /^js\/engine\/actors\.js$/, specs: ['actors', 'reactions', 'scene90'] },
  { re: /^js\/engine\//, specs: ['gallery', 'scene90', 'cameras'] },
  { re: /^css\/|^index\.html$/, specs: ['gallery', 'director', 'scene90'] },
];

const FULL = [
  /^playwright\.config\.js$/,
  /^package(-lock)?\.json$/,
  /^scripts\/serve\.mjs$/,
  /^tests\/e2e\/(helpers\.js|.*\.setup\.js)$/,
  /^js\/main\.js$/,
  /^js\/core\/(scene|scene90|schedule|evaluate|validate)\.js$/,
  /^(assets|data|vendor)\//,
];

const NO_BROWSER = [
  /^docs\//,
  /^tests\/unit\//,
  /^\.github\//,
  /^scripts\/(plan-e2e|check-docs)\.mjs$/,
  /^(AGENTS|README|CONTRIBUTING|ROADMAP|RELEASE|SPEC|ASSET_CREDITS)\.md$/,
  /^(LICENSE|\.gitignore)$/,
];

export function planE2E(paths, { forceFull = false } = {}) {
  const files = [...new Set(paths.map((p) => String(p).trim()).filter(Boolean))];
  if (forceFull) return { mode: 'full', specs: [], reason: 'full-e2e requested' };
  const specs = new Set();
  const unmatched = [];
  for (const file of files) {
    if (FULL.some((re) => re.test(file))) return { mode: 'full', specs: [], reason: `shared runtime: ${file}` };
    const changedSpec = /^tests\/e2e\/(.+\.spec\.js)$/.exec(file);
    if (changedSpec) { specs.add(`tests/e2e/${changedSpec[1]}`); continue; }
    const routes = ROUTES.filter((r) => r.re.test(file));
    if (routes.length) { for (const route of routes) for (const name of route.specs) specs.add(spec(name)); continue; }
    if (NO_BROWSER.some((re) => re.test(file))) continue;
    if (/\.(js|mjs|css|html|glb|gltf|bin|png|jpg|jpeg|svg|wav|mp3)$/i.test(file)) unmatched.push(file);
  }
  if (unmatched.length) return { mode: 'full', specs: [], reason: `unmapped runtime: ${unmatched[0]}` };
  const selected = [...specs].sort();
  return selected.length
    ? { mode: 'targeted', specs: selected, reason: `${selected.length} affected spec(s)` }
    : { mode: 'none', specs: [], reason: 'no browser-facing changes' };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const changedFile = process.argv[2];
  const paths = changedFile && fs.existsSync(changedFile) ? fs.readFileSync(changedFile, 'utf8').split(/\r?\n/) : [];
  const plan = planE2E(paths, { forceFull: process.env.FORCE_FULL_E2E === 'true' });
  console.log(`mode=${plan.mode}`);
  console.log(`specs=${plan.specs.join(' ')}`);
  console.log(`reason=${plan.reason}`);
}
