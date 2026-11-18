---
status: archived
title: "PRD Addendum v10.1 — Universal AI Provider Manager"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v10.1 — Universal AI Provider Manager

**Project:** Agentic Previs  
**Type:** Incremental Feature Extension  
**Priority:** P0 — Infrastructure & User Choice  
**Scope:** All LLM-powered features  
**Deployment:** Existing GitHub Pages application

## 1. Objective

Replace the current Nebius-specific LLM integration with a provider-independent AI interface.

Users must be able to configure their own API keys, select a provider and choose a model.

The existing Nebius integration must continue working.

The new implementation must support:

- OpenAI
- OpenRouter
- Nebius Token Factory
- Custom OpenAI-compatible API endpoints

Additional providers such as Groq, Together AI, Fireworks, DeepInfra, Mistral or compatible local model servers may be supported through configurable endpoints, provided their actual API capabilities and browser accessibility have been tested.

## 2. AI Provider Settings

Add an **AI Providers** section to application settings.

Display:

- Provider name
- API endpoint
- Model
- API key status
- Connection status
- Supported features

Allow multiple provider profiles.

The user should be able to add, edit, remove and select profiles.

### Required Fields

**Provider**

Dropdown with known providers and Custom.

**API Key**

Masked password field with show/hide control.

**Model**

Searchable selection where model discovery is supported, otherwise manual model ID input.

**API Base URL**

Automatically populated for known providers; editable for Custom.

**Test Connection**

A button that performs an actual minimal API request and reports the result.

**Save Profile**

Save non-secret configuration and apply the selected provider.

## 3. Provider Presets

### OpenAI

Base URL:

`https://api.openai.com/v1`

Support an appropriate OpenAI API adapter, including Chat Completions for compatible models and the Responses API where necessary.

### OpenRouter

Base URL:

`https://openrouter.ai/api/v1`

Support provider-qualified model IDs.

### Nebius Token Factory

Base URL:

`https://api.tokenfactory.nebius.com/v1`

Preserve compatibility with the existing integration.

### Custom

Allow configuring:

- Provider label
- HTTPS base URL
- API key
- Model ID
- Supported API protocol
- Optional provider-specific headers, with sensitive values handled securely

Do not assume every OpenAI-compatible endpoint supports every OpenAI feature.

## 4. Provider-Independent Architecture

Introduce a shared AI service layer.

Conceptual API:

```typescript
interface AIProvider {
  id: string;
  name: string;

  listModels?(): Promise<ModelInfo[]>;

  generate(
    request: AIRequest
  ): Promise<AIResponse>;

  testConnection(): Promise<TestResult>;
}
```

The application should call one central service, for example:

```javascript
const result = await aiService.generate({
  task: "screenplay_breakdown",
  messages,
  outputSchema
});
```

The service selects the active provider, formats the request and normalizes the response.

Do not duplicate screenplay analysis or Director Notes logic for each provider.

## 5. Supported AI Workflows

All existing LLM-powered features must use the selected provider.

Required:

- Screenplay breakdown
- Character and prop identification
- Ambiguity analysis
- Director Notes interpretation
- Natural-language Blocking
- Smart Prop instructions
- Take variations
- Scene Health explanations
- Shot Planning instructions
- Actor Q&A

Changing the provider must not modify existing scene data.

Local speech recognition must remain independent of this setting.

## 6. Structured Output

Structured JSON output is essential to Agentic Previs.

Different models may have different capabilities.

Implement:

- JSON Schema output where supported.
- JSON mode where supported.
- Validated text-to-JSON fallback where necessary.

Every generated operation must be validated against the existing application schema.

If a model returns invalid data:

- Show a clear error.
- Allow retry.
- Do not apply incomplete operations.
- Do not silently change scene state.

## 7. Model Selection

Where supported, fetch the available model list from the provider.

Provide manual model ID entry as a fallback.

Remember the last selected model for each provider profile.

Display supported capabilities where verified.

Do not invent or permanently hardcode model availability.

A model that cannot reliably produce required structured outputs should be flagged as potentially incompatible.

## 8. Credentials and Browser Security

This project runs on GitHub Pages, so API credentials require special care.

Requirements:

- Never place API keys in source code.
- Never commit keys to GitHub.
- Never include keys in project exports.
- Never send keys to another provider.
- Never send keys through the iPhone Viewfinder connection.
- Never expose keys in logs or error messages.
- Default to keeping keys in memory for the current session.
- Provide a clear Remove Key action.
- Do not silently store keys in localStorage.

An optional persistent credential feature requires an explicit user decision and clear security warnings.

**Important:** A browser-only application cannot guarantee that API keys remain secret from scripts running in the browser or from someone with access to that browser profile. Browser-side encryption does not eliminate this limitation.

The app must clearly communicate that direct browser API access uses a bring-your-own-key model with security trade-offs.

For providers that prohibit exposing secret API keys in client applications, offer a separately configured secure proxy as an optional future deployment mode rather than claiming direct browser access is secure.

Do not introduce a cloud proxy without explicit approval.

## 9. Browser Compatibility and CORS

Test each provider in the actual deployed GitHub Pages application.

A working server-side API request does not prove browser compatibility.

If a provider blocks browser requests through CORS or other policies:

- Show a specific explanation.
- Do not suggest disabling browser security.
- Do not silently redirect credentials through third-party proxies.
- Keep existing compatible providers operational.

A provider preset must not be marked as browser-supported until verified.

## 10. Provider Switching

Support switching providers without reloading the project.

Example:

1. Analyze the screenplay with Nebius.
2. Switch to OpenAI.
3. Issue an Actor Direction.
4. Switch to OpenRouter.
5. Generate an alternative Take instruction.

All resulting approved scene operations use the same canonical scene model.

Store non-secret provenance metadata with each AI-generated proposal:

- Provider
- Model
- Timestamp
- Task
- Result status

Do not store the API key.

## 11. Error Handling

Handle:

- Invalid API key.
- Expired or revoked credentials.
- Rate limits.
- Insufficient credits.
- Model unavailable.
- Unsupported endpoint.
- CORS failure.
- Network timeout.
- Invalid structured output.
- Context-length limitations.

Display useful error messages without leaking credentials.

Do not automatically switch providers and send screenplay content to another company without user consent.

## 12. Optional Usage Information

When returned by the provider, display:

- Input tokens.
- Output tokens.
- Total tokens.
- Provider-reported cost, if available.

Do not present estimated costs as confirmed charges.

Support a user-defined request budget or limit later.

## 13. Acceptance Criteria

- [ ] Nebius continues working.
- [ ] OpenAI is configurable.
- [ ] OpenRouter is configurable.
- [ ] Custom compatible endpoints are configurable.
- [ ] Multiple provider profiles can be managed.
- [ ] Provider/model selection is available.
- [ ] Test Connection performs an actual request.
- [ ] Model discovery works where supported.
- [ ] Manual model entry works.
- [ ] Screenplay Breakdown uses the selected provider.
- [ ] Director Notes use the selected provider.
- [ ] Blocking and Smart Prop directions use the selected provider.
- [ ] Take and Shot Planning instructions use the selected provider.
- [ ] Structured output is validated.
- [ ] Switching providers preserves project state.
- [ ] Failed requests never corrupt scenes.
- [ ] API keys are excluded from exports and logs.
- [ ] Browser/CORS limitations are clearly reported.
- [ ] Local speech recognition remains functional.
- [ ] Scene 90 regression tests pass.
- [ ] GitHub Pages deployment remains functional.

## 14. Required Tests

**Test A — Nebius Regression**

Use the existing Nebius account configuration and verify screenplay analysis.

**Test B — OpenAI**

Configure a valid OpenAI API key and compatible model. Generate and validate a Scene 90 Director Note.

**Test C — OpenRouter**

Configure OpenRouter and a selected available model. Generate a structured Blocking proposal.

**Test D — Provider Switching**

Switch between configured providers without losing the current scene.

**Test E — Invalid Key**

Enter an invalid key. The application must show a clear failure and preserve scene state.

**Test F — Invalid JSON**

Simulate invalid model output. No scene operation may be applied.

**Test G — Security**

Inspect project export, stored profile data and console logs. No credential may appear.

**Test H — Deployed Browser**

Run provider compatibility tests in the actual GitHub Pages application.

Report unsupported browser-direct providers accurately.

## 15. Implementation Order

1. Extract existing Nebius calls into a common AI service.
2. Introduce provider adapters.
3. Implement OpenAI and OpenRouter.
4. Add Custom endpoint configuration.
5. Build provider settings UI.
6. Add model discovery and connection tests.
7. Integrate all AI workflows.
8. Validate credentials handling and browser compatibility.
9. Run Scene 90 regression tests.
10. Commit, push and verify deployment.

## 16. Final Instruction to Devin

This is a targeted extension of the existing application.

Do not rebuild the LLM workflows.

Do not introduce separate directing pipelines for each provider.

Do not modify the canonical scene architecture.

Preserve Nebius compatibility and add provider-independent model access.

The director must be able to select OpenAI, OpenRouter, Nebius or a compatible custom endpoint while continuing to use the same screenplay, actors, Director Notes, Takes and camera tools.

**One Agentic Previs application. Multiple AI providers. One consistent directing workflow.**
