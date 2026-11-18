# Contributing

1. Read [AGENTS.md](AGENTS.md) (it is short and applies to humans too) and the [developer quickstart](docs/developers/quickstart.md).
2. Create a branch; never push to `main`.
3. Keep the change focused. Follow the [coding rules](docs/agents/rules.md).
4. Run `npm test`, the Playwright specs for your area, and `npm run docs:check`.
5. Update the docs for any changed behavior, public interface or schema, and set the page's `verified` date after checking it.
6. Open a pull request with: summary, changed modules, documentation updated, tests run, known limitations, regression risks, screenshots for UI changes.

Changes to shared contracts (scene schema, schedule, evaluation, motion format, link protocol) need review by the repository owner. See [collaboration](docs/agents/collaboration.md).
