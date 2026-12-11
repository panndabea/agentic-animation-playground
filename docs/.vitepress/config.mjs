import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

const REPO = 'https://github.com/panndabea/agentic-animation-playground';

export default withMermaid(defineConfig({
  title: 'Agentic Previs Docs',
  description: 'Documentation for filmmakers, developers and AI agents working with Agentic Previs.',
  base: '/agentic-animation-playground/docs/',
  cleanUrls: false,
  lastUpdated: false,
  srcExclude: ['design/**', 'requirements/archive/README.md'],
  themeConfig: {
    search: { provider: 'local' },
    outline: [2, 3],
    socialLinks: [{ icon: 'github', link: REPO }],
    editLink: { pattern: `${REPO}/edit/main/docs/:path`, text: 'Edit this page on GitHub' },
    footer: { message: 'Docs are version-controlled with the app. Each page shows its status and when it was last checked against the code.' },
    nav: [
      { text: 'Filmmakers', link: '/filmmakers/getting-started' },
      { text: 'Developers', link: '/developers/quickstart' },
      { text: 'AI Agents', link: '/agents/quickstart' },
      { text: 'Reference', items: [
        { text: 'Glossary', link: '/reference/glossary' },
        { text: 'Product challenge', link: '/reference/product-challenge' },
        { text: 'Requirements index', link: '/requirements/' },
        { text: 'Decisions (ADRs)', link: '/decisions/' },
        { text: 'Known limitations', link: '/known-limitations' },
        { text: 'Changelog', link: '/changelog' },
      ] },
      { text: 'Open the app', link: 'https://panndabea.github.io/agentic-animation-playground/' },
    ],
    sidebar: {
      '/filmmakers/': [{ text: 'For filmmakers', items: [
        { text: 'Getting started', link: '/filmmakers/getting-started' },
        { text: 'Directing actors and props', link: '/filmmakers/directing' },
        { text: 'Cameras and the iPhone viewfinder', link: '/filmmakers/cameras' },
        { text: 'Takes, voices and your own motion', link: '/filmmakers/takes-voices-motion' },
        { text: 'Shot lists and exports', link: '/filmmakers/shots-and-exports' },
        { text: 'Macbeth: original to staging', link: '/filmmakers/macbeth' },
        { text: 'Glossary', link: '/reference/glossary' },
      ] }],
      '/developers/': [{ text: 'For developers', items: [
        { text: 'Quickstart', link: '/developers/quickstart' },
        { text: 'Make your first safe change', link: '/developers/first-change' },
        { text: 'Architecture', link: '/developers/architecture' },
        { text: 'Canonical scene model', link: '/developers/scene-model' },
        { text: 'Deterministic timeline', link: '/developers/timeline' },
        { text: 'Module contracts', link: '/developers/contracts' },
        { text: 'Testing', link: '/developers/testing' },
        { text: 'Troubleshooting', link: '/developers/troubleshooting' },
      ] }, { text: 'Feature references', items: [
        { text: 'Script to Stage', link: '/script-to-stage' },
        { text: 'Blocking', link: '/blocking' },
        { text: 'Smart Props', link: '/smart-props' },
        { text: 'Takes', link: '/takes' },
        { text: 'Scene Health', link: '/scene-health' },
        { text: 'Shot Planning', link: '/shot-planning' },
        { text: 'AI Providers', link: '/ai-providers' },
        { text: 'Actor Voices', link: '/actor-voices' },
        { text: 'Voice Director', link: '/voice-director' },
        { text: 'iPhone Viewfinder', link: '/viewfinder' },
        { text: 'Motion Studio', link: '/motion-studio' },
        { text: 'Scene 90 traceability', link: '/scene90-requirements' },
      ] }],
      '/agents/': [{ text: 'For AI agents', items: [
        { text: 'Quickstart', link: '/agents/quickstart' },
        { text: 'Task routing', link: '/agents/task-routing' },
        { text: 'Coding rules', link: '/agents/rules' },
        { text: 'Task template', link: '/agents/task-template' },
        { text: 'Collaboration', link: '/agents/collaboration' },
      ] }, { text: 'Context packs', items: [
        ['scene-model', 'Scene model'], ['timeline', 'Timeline & events'], ['actors-blocking', 'Actors & blocking'],
        ['smart-props', 'Smart props'], ['cameras-viewfinder', 'Cameras & viewfinder'], ['ai-providers', 'AI providers'],
        ['voice-dialogue', 'Voice & dialogue'], ['motion-studio', 'Motion Studio'], ['takes-shots', 'Takes & shot planning'],
        ['testing-deployment', 'Testing & deployment'],
      ].map(([p, text]) => ({ text, link: `/agents/context-packs/${p}` })) }],
      '/decisions/': [{ text: 'Architecture decisions', link: '/decisions/' }],
      '/requirements/': [{ text: 'Requirements', items: [
        { text: 'Index', link: '/requirements/' },
        { text: 'Traceability', link: '/requirements/traceability' },
      ] }],
    },
  },
  // Raw HTML is off: docs mention placeholders like <id> in prose, which Vue would parse as tags.
  markdown: { html: false },
  mermaid: { theme: 'neutral' },
}));
