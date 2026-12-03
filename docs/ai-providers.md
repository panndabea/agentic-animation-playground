---
status: verified
verified: 2026-12-03
---

# AI Provider Manager (v10.1)

All AI features use one service, `aiService.generate({ task, messages, schema })` in
[`js/core/ai.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/ai.js). It picks the active provider profile, adapts the request to that
provider and returns text, token usage and provenance. Prompts, validation and the
preview → Apply workflow are unchanged; there is one pipeline, not one per provider.

| Workflow | Task id | Goes through |
|---|---|---|
| Screenplay breakdown (characters, props, findings/ambiguities) | `screenplay_breakdown` | Breakdown drawer |
| Direction, Director Notes, Blocking, Smart Prop steps, Takes (“new take” / base scene), camera ops, voice directions | `director_direction` | Director (Blocking/Props/Voice/Health fixes open the same Director preview) |
| Actor Q&A | `actor_qa` | Director |

Scene Health explanations and Shot Planning instructions have no AI path yet (v9/v10 ship without
one), so there is nothing to route for them.

## Providers

| Provider | Base URL | Protocols | Model list | Browser access |
|---|---|---|---|---|
| Nebius Token Factory | `https://api.tokenfactory.nebius.com/v1` | Chat Completions | `/models` | **live-verified**: real keyed requests from Chromium (local server; the API answers CORS with `*`, so the origin does not matter) |
| OpenAI | `https://api.openai.com/v1` | Chat Completions, Responses | `/models` | CORS preflight from `https://panndabea.github.io` allowed; **not tested with a real key** |
| OpenRouter | `https://openrouter.ai/api/v1` | Chat Completions | `/models` incl. `supported_parameters` | CORS preflight allowed; **not tested with a real key** |
| Custom | any HTTPS URL (HTTP only for `localhost`) | Chat Completions or Responses | if the server has `/models` | unknown until you test it |

OpenAI and OpenRouter were tested only against simulated responses (unit tests and
`tests/e2e/ai-providers.spec.js`). The app labels them “CORS allowed · not live-verified with a key”.

## Profiles and keys

- **AI Providers** (top bar): add, edit, remove, select profiles; known providers fill the base URL,
  Custom takes an editable HTTPS URL, optional extra headers (secret ones kept in memory only).
- **Keys are memory-only by default** and gone after a reload. *Remember key on this device* stores
  the key unencrypted in `localStorage` and shows a warning. *Forget key* removes it everywhere.
- A key is sent only as `Authorization: Bearer …` to its own profile’s base URL (requests that would
  leave that URL are refused; changing the URL forgets the key), with `credentials: 'omit'` and
  `referrerPolicy: 'no-referrer'`.
- Keys never appear in profiles (`aap.ai.profiles`), project exports, provenance, the viewfinder
  connection, logs or error messages (errors are redacted).
- A browser app cannot hide a key from scripts on the page or from people with access to the browser
  profile. There is deliberately no proxy/backend.
- Existing Nebius setups migrate automatically: the old `aap.nebius.key` (session/local storage) and
  model setting keep working as the “Nebius Token Factory” profile.

## Models

*Load models* fetches the provider’s list; the list is searchable, and the manual *Model ID* field
always works. The last model is remembered per profile. Nothing about availability is hard-coded
beyond the previous Nebius defaults. OpenRouter’s `supported_parameters` are shown per model
(JSON Schema / JSON mode / “no JSON mode”); for other providers structured-output support is shown as
unverified until a connection test.

## Structured output

Per profile: *Auto*, *JSON Schema*, *JSON mode* or *Text → validated JSON*. Auto uses JSON Schema
only when the provider reports support, otherwise JSON mode. When the provider rejects a parameter
(HTTP 400) the service steps down JSON Schema → JSON mode → plain text, and also retries without
`temperature` or with the other max-token parameter. The reply is always parsed and validated by the
existing schema checks. Invalid output shows an error with retry (*Ask model to fix*); nothing is
applied and the scene is never touched.

### Director blocking and repairs

Ordered movement, posture and waits use one event-anchored `blocking` plan. Its
steps are expanded by the compiler; the model must not also duplicate them as
reaction rules. Within a plan, walking uses `moveTo` and a pause uses `wait`.
`sitDown` includes the walk back to its target chair. The JSON Schema output mode
constrains blocking step and reaction type names to the compiler's supported lists;
JSON mode and text fallbacks still rely on local validation.

**Ask model to fix** sends the full system prompt, the current scene and Take,
the last rejected response and all its validation errors. It starts a single new
request; it does not automatically retry or apply anything. The button changes to
**Fixing proposal…**, becomes disabled while the request runs, and shows progress
or errors beside the proposal. Edit, Discard and Apply are disabled until that
request finishes. A rejected correction remains rejected; a valid correction
still needs **Apply & replay**.

![Repair request running beside a rejected Director proposal](/screenshots/director-repair-pending.png)

Browser test with a simulated provider response; no live model is used in this screenshot.

Director requests use temperature 0 (omitted if the provider rejects that
parameter). This reduces variation but does not guarantee identical model output
or a valid proposal. Deterministic playback starts with the approved scene and its
compiled schedule. Replay an approved Take to repeat a demo without another model
request.

## Test connection

Real, minimal requests: `GET /models` (skipped if the endpoint has none) and one tiny completion
asking for `{"ok": true}` (max. 64 tokens). The result, the structured-output mode that worked and
token usage are shown; a reply without the JSON flags the model as unreliable for structured output.

## Errors

Clear messages for invalid/expired keys (401/403), rate limits (429), insufficient credits
(402/quota), unavailable models, unsupported endpoints (404/405), CORS/network failures, timeouts,
context-length limits and invalid output. The app never switches provider or resends a screenplay to
another provider by itself.

## Provenance and usage

Proposals record provider, model, task, time and status (`ok`, `applied`, `invalid_output`, or the
error kind) in the change history; breakdown revisions store the same under `ai`; AI notes store
model and provider. Token counts are shown only when the provider reports them; costs only when the
provider reports a cost (OpenRouter), never estimated.

## Tests

- `tests/unit/ai.test.js`: Nebius migration, adapters, Responses protocol, structured-output ladder,
  model discovery, error classes and redaction, timeout, base-URL guard, profile switching.
- `tests/e2e/ai-providers.spec.js`: add an OpenAI profile against a simulated API, load/search models,
  test connection, switch, generate and apply via Director, invalid JSON and invalid key leave the
  scene unchanged, no Nebius fallback, export/storage/console contain no key, key gone after reload,
  remember opt-in warning, HTTPS check for custom endpoints.
- `tests/unit/director.test.js`: the reported invalid blocking/rule variants are
  rejected without scene changes; repair context stays current; the corrected
  Rothier plan evaluates identically on forward/backward seeking.
- `tests/e2e/director.spec.js`: simulated multi-step repair, full system prompt on
  every request, visible pending/rejection/provider-error feedback, explicit
  apply; live round trip only with `NEBIUS_API_KEY` (Nebius regression).
