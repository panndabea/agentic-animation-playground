---
status: archived
title: "PRD Addendum v10.4 — The Agentic Previs Knowledge System"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v10.4 — The Agentic Previs Knowledge System

**Project:** Agentic Previs  
**Feature:** Comprehensive Documentation, Developer Onboarding & AI Agent Collaboration  
**Type:** Product Infrastructure / Documentation Platform  
**Priority:** P0 — Required before further major feature expansion  
**Status:** New documentation initiative for the existing application  
**Deployment:** GitHub Pages  
**Source of Truth:** Existing repository, verified implementation, tests and approved product requirements

---

## 1. Executive Summary

Build a comprehensive, professional documentation system for Agentic Previs.

The documentation must make the application understandable, maintainable and extensible by three distinct audiences:

1. Filmmakers and creative users.
2. Human software developers.
3. AI coding agents.

The goal is to eliminate dependency on a single developer or coding agent.

A new contributor must be able to understand the project, locate the relevant systems, implement a scoped change, validate it and contribute safely without requiring undocumented knowledge from the original developer.

**Documentation must become part of the product and its development workflow, not a collection of disconnected notes.**

The documentation system must also distinguish clearly between:

- Product vision.
- Approved requirements.
- Verified implementation.
- Known limitations.
- Planned functionality.
- Historical decisions.

Do not describe planned features as implemented features.

---

## 2. Product Vision

The documentation should feel like a professional combination of:

- A beautifully designed user manual.
- A developer platform.
- An architecture handbook.
- An executable technical specification.
- An AI agent onboarding system.
- A continuously maintained project knowledge base.

It must provide different starting points without fragmenting the underlying information.

### Guiding Principle

**One system. One documented architecture. Multiple ways to understand and extend it.**

---

## 3. Documentation Home

Create a dedicated documentation website.

Suggested location:

`/docs/`

This may be deployed alongside the application through GitHub Pages.

### 3.1 Landing Page

Display three prominent entry points:

**I'm a Filmmaker**

Learn how to use Agentic Previs.

**I'm a Developer**

Learn how the system works and how to extend it.

**I'm an AI Agent**

Find the authoritative instructions, architecture, contracts and test procedures for making changes.

### 3.2 Shared Navigation

Provide:

- Global search.
- Documentation sections.
- Breadcrumbs.
- Previous/next navigation.
- Version information.
- Last verified date.
- Links to related concepts.
- Links to the relevant source code where appropriate.

### 3.3 Design

Use a professional, restrained visual language consistent with the Agentic Previs application.

Requirements:

- Excellent typography.
- Clear hierarchy.
- Readable code blocks.
- Responsive layouts.
- Dark and light themes.
- Accessible contrast.
- Mobile-friendly navigation.
- Fast loading.
- Clean diagrams.
- Copyable examples.

Avoid a generic wall of Markdown files without navigation.

---

# PART A — FILMMAKER DOCUMENTATION

## 4. Filmmaker Getting Started

Create an onboarding guide requiring no programming knowledge.

### Required Guides

1. What Is Agentic Previs?
2. Create Your First Project.
3. Import a Screenplay.
4. Understand the AI Breakdown.
5. Review Ambiguities.
6. Assemble a 3D Scene.
7. Start With an Empty Stage.
8. Place Actors and Props.
9. Direct an Actor.
10. Rehearse the Scene.
11. Place Cameras.
12. Use the iPhone Viewfinder.
13. Create Takes.
14. Work With Dialogue and Voices.
15. Record Your Own Motion.
16. Build a Shot List.
17. Export Storyboards and Production Materials.

Each guide should use practical filmmaking language.

### 4.1 Step-by-Step Walkthroughs

Provide screenshots, short explanations and example interactions.

Every tutorial must correspond to the real application UI.

Do not invent controls that do not exist.

### 4.2 Scene 90 Tutorial

Provide a complete walkthrough using the KREUZZUG reference scene.

The tutorial should cover:

- Opening Scene 90.
- Identifying Lackner, Falk and Rothier.
- Understanding the conference-room layout.
- Reviewing character actions.
- Giving a Blocking instruction.
- Inspecting the laser-pointer interaction.
- Rehearsing the table-slam event.
- Viewing synchronized actor reactions.
- Using multiple cameras.
- Creating a Take variation.
- Recording a motion.
- Exporting a Shot List.

The walkthrough must accurately distinguish implemented functionality from planned or incomplete steps.

### 4.3 Film Vocabulary

Provide a glossary explaining terms such as:

- Blocking.
- Cue.
- Take.
- Shot.
- Camera Setup.
- Reaction.
- Physical Business.
- Smart Prop.
- Semantic Marker.
- Motion Capture.
- Previsualization.
- Animatic.

Write for filmmakers rather than engineers.

---

# PART B — DEVELOPER DOCUMENTATION

## 5. Developer Quickstart

A new developer must be able to start working without assistance from the original author.

### Required Content

- Project overview.
- Repository organization.
- Prerequisites.
- Local installation.
- Development commands.
- Test commands.
- Build commands.
- Deployment process.
- Configuration and environment variables.
- API provider configuration.
- Common problems.
- Troubleshooting.

All commands must be verified against the actual repository.

Do not publish untested installation instructions.

### 5.1 First Contribution

Create a tutorial:

"Make Your First Safe Change."

It must guide a developer through:

1. Clone repository.
2. Install dependencies if required.
3. Run application.
4. Locate a small feature.
5. Make a change.
6. Run tests.
7. Validate the browser behavior.
8. Submit a pull request.

---

## 6. Architecture Documentation

Document the real implementation rather than an idealized future architecture.

### Required Architecture Areas

**Application Shell**

- Routing.
- Workspaces.
- Project state.
- UI components.
- Persistence.

**Screenplay System**

- Source revisions.
- Script parsing.
- AI breakdown.
- Findings and provenance.

**Canonical Scene Model**

- Scene entities.
- Actors.
- Props.
- Cameras.
- Actions.
- Timing.
- References.

**Actor System**

- Skeletons.
- Animation blending.
- Motion clips.
- Blocking.
- Look-at.
- Locomotion.

**Smart Props**

- Ownership.
- Attachments.
- Contact markers.
- Interaction states.

**Timeline**

- Semantic actions.
- Action phases.
- Markers.
- Event dependencies.
- Compiled schedules.
- Deterministic evaluation.

**Takes**

- Base scene.
- Overrides.
- Revision handling.
- Comparison.

**Camera System**

- Three.js cameras.
- Four-camera monitor.
- Virtual lenses.
- Saved setups.
- iPhone Viewfinder.

**AI Infrastructure**

- Provider adapters.
- Structured outputs.
- Validation.
- Director Notes.

**Voice System**

- Browser Voice.
- Generated Voice.
- Audio caching.
- Dialogue alignment.

**Motion Studio**

- Webcam tracking.
- Retargeting.
- Recording.
- Processing.
- Motion Library.

**Scene Health**

- Validators.
- Findings.
- Readiness states.

**Shot Planning**

- Shot entities.
- Camera references.
- Storyboards.
- Exports.

### 6.1 Architecture Diagrams

Provide diagrams for:

- High-level system structure.
- Data ownership.
- Actor action lifecycle.
- Timeline evaluation.
- Prop attachment transitions.
- LLM request-to-approved-change flow.
- Camera synchronization.
- Take evaluation.
- Motion capture pipeline.
- Dialogue playback synchronization.

Use diagrams generated from version-controlled source definitions where practical.

---

## 7. Canonical Scene Model Reference

This is one of the most important documentation sections.

Document each actual data structure and its role.

Required coverage:

- Scene.
- Actor.
- Prop.
- SemanticAction.
- ActionPhase.
- SemanticMarker.
- ReactionRule.
- ChangeTransaction.
- Take.
- Camera Setup.
- Shot.
- Dialogue Line.
- Motion Asset.

Use actual implementation names and schemas.

Where the implementation differs from earlier PRD concepts, explicitly document the difference.

### 7.1 Each Entity Reference Must Include

- Purpose.
- Authoritative owner.
- Fields and types.
- Required fields.
- Optional fields.
- Invariants.
- Lifecycle.
- Relationships.
- Example data.
- Validation rules.
- Relevant source files.
- Relevant tests.

### 7.2 State Ownership

Explain which system is authoritative for each kind of data.

Example:

The scene model owns semantic prop attachment state.

Three.js renders the prop transform but must not independently decide ownership.

This distinction must be documented precisely.

### 7.3 Versioning and Migration

Document project data versions and any supported migration behavior.

---

## 8. Deterministic Timeline Reference

Create a dedicated deep technical reference.

Explain:

- How authored actions become executable schedules.
- How semantic marker times are resolved.
- How reactions depend on source events.
- How scene state is evaluated at arbitrary times.
- How actors and props are reconstructed when seeking.
- Why playback callbacks cannot be the sole semantic authority.
- How frozen poses are preserved.
- How retiming affects dependent actions.
- How Takes modify evaluation.

### 8.1 Critical Example

Document the complete Scene 90 table-slam sequence.

Show:

1. Lackner's authored action.
2. Its contact/impact marker.
3. Dependent phone-reaching reactions.
4. Interruption rules.
5. Frozen actor poses.
6. Prop ownership states.
7. Retiming behavior.
8. Direct seeking behavior.
9. Tests verifying the result.

This should be the canonical reference example for contributors.

### 8.2 Invariants

Define explicit invariants.

Examples:

- Derived reactions follow their source markers.
- A prop has valid ownership at every evaluated time.
- Seeking must not require prior playback history.
- Different cameras observe the same semantic state.
- Changing one Take does not alter another.

---

## 9. API and Module Contracts

Document important interfaces.

For each significant module, include:

- Responsibility.
- Public interface.
- Input schema.
- Output schema.
- Error behavior.
- Side effects.
- State ownership.
- Dependencies.
- Test coverage.

### 9.1 AI Provider Contract

Explain how providers integrate with the existing AI service.

### 9.2 Tracking Provider Contract

Explain how iPhone tracking providers supply camera poses.

### 9.3 Voice Engine Contract

Explain how speech providers integrate with dialogue timing.

### 9.4 Motion Asset Contract

Explain canonical skeleton motion representation, retargeting and semantic marker compatibility.

### 9.5 Validation Contract

Explain how Scene Health validators report evidence-based findings.

Avoid documenting hypothetical interfaces as implemented code.

---

# PART C — AI AGENT DOCUMENTATION

## 10. Agent Entry Point

Add an authoritative root-level `AGENTS.md`.

This must be the starting point for coding agents.

It should be short enough to read immediately.

### Required Content

- Project purpose.
- Architecture overview.
- Repository navigation.
- Authoritative documents.
- Development commands.
- Test commands.
- Critical invariants.
- Security rules.
- Contribution workflow.
- Definition of Done.

### 10.1 Agent Quickstart

Create:

`docs/agents/quickstart.md`

A new agent should be able to determine:

1. What this repository contains.
2. Which subsystem the requested change affects.
3. Which documentation to read first.
4. Which implementation files are relevant.
5. Which tests must be run.
6. Which invariants must not be broken.
7. How to report the result.

### 10.2 Task-Oriented Navigation

Create a task-routing guide.

Examples:

**Working on Actor Blocking?**

Read the canonical scene model, Blocking architecture and Timeline invariants.

**Working on Smart Props?**

Read prop ownership, hand attachments and semantic contact rules.

**Working on Camera Studio?**

Read the shared scene evaluation and camera reference contracts.

**Working on AI Providers?**

Read the provider interface, output validation and credential security rules.

**Working on Motion Studio?**

Read skeleton mapping, motion asset format and animation evaluation.

### 10.3 Agent Context Packs

Provide compact, task-specific reference documents.

Suggested packs:

- Scene Model.
- Timeline & Events.
- Actors & Blocking.
- Smart Props.
- Cameras & Viewfinder.
- AI Providers.
- Voice & Dialogue.
- Motion Studio.
- Takes & Shot Planning.
- Testing & Deployment.

These packs should point to authoritative sources rather than duplicating entire documents.

### 10.4 Agent-Specific Documentation

Use concise Markdown, stable headings, explicit examples and machine-readable schemas.

An optional `llms.txt` index may be added for discovery, but it must not replace `AGENTS.md` or the authoritative source documentation.

---

## 11. Agent Coding Rules

Document non-negotiable engineering rules.

Examples:

1. Do not create a second canonical scene model.
2. Do not put LLM calls into real-time animation evaluation.
3. Do not use frame callbacks as the sole authority for semantic events.
4. Do not silently modify screenplay text.
5. Do not invent asset capabilities.
6. Do not break Take isolation.
7. Do not store API keys in the repository.
8. Do not add a backend without approval.
9. Do not bypass structured operation validation.
10. Do not mark UI-only stubs as completed functionality.
11. Do not modify unrelated systems without a documented reason.
12. Do not claim tests passed without executing them.

The rules must accurately reflect the approved architecture and current implementation.

---

## 12. Agent Task Contracts

Provide a standard implementation-task template.

Every significant agent task should specify:

**Goal**

What capability should change?

**Scope**

Which subsystem may be changed?

**Relevant Sources**

Which files and documentation apply?

**Required Behavior**

What must work?

**Invariants**

What must not break?

**Acceptance Tests**

How will success be verified?

**Deliverables**

What must be included in the pull request?

**Non-Goals**

What must not be implemented?

### 12.1 Example

Task:

"Improve recorded phone-reaching motion."

Required reading:

- Motion Studio architecture.
- Smart Prop contact semantics.
- Timeline determinism.
- Scene 90 acceptance tests.

Definition of Done:

- Motion plays correctly.
- Phone ownership remains valid.
- Table-impact freeze still works.
- Direct seeking reproduces the correct pose.
- Existing tests pass.

---

## 13. Agent Collaboration Model

The repository should support multiple contributors working on different subsystems.

### 13.1 Ownership Map

Document subsystem ownership and dependency boundaries.

Examples:

- Script and Breakdown.
- Scene Model and Timeline.
- Actors and Animation.
- Smart Props.
- Cameras.
- Audio.
- Motion Studio.
- Documentation and Tests.

### 13.2 Contribution Boundaries

Agents should work in isolated branches or equivalent controlled development environments.

Avoid simultaneous uncoordinated edits to shared critical files.

### 13.3 Pull Requests

Each agent should submit a focused change.

Required PR information:

- Summary.
- Changed modules.
- Documentation updated.
- Tests run.
- Known limitations.
- Regression risks.
- Screenshots or demonstrations when appropriate.

### 13.4 Integration Ownership

One maintainer or designated integration agent must review changes affecting shared contracts.

Multiple agents must not independently redefine the canonical scene or timing model.

### 13.5 No Automatic Trust

AI-generated code must pass the same validation and review requirements as human-written code.

Documentation is context, not permission to bypass security or approval workflows.

---

# PART D — DOCUMENTATION AS CODE

## 14. Version-Controlled Documentation

Store documentation alongside the application source code.

Suggested structure:

```text
/
├── README.md
├── AGENTS.md
├── CONTRIBUTING.md
├── ARCHITECTURE.md
├── docs/
│   ├── index.md
│   ├── filmmakers/
│   │   ├── getting-started.md
│   │   ├── screenplay-to-stage.md
│   │   ├── directing-actors.md
│   │   ├── camera-studio.md
│   │   └── motion-studio.md
│   ├── developers/
│   │   ├── quickstart.md
│   │   ├── architecture/
│   │   ├── scene-model/
│   │   ├── timeline/
│   │   ├── api/
│   │   └── testing/
│   ├── agents/
│   │   ├── quickstart.md
│   │   ├── task-routing.md
│   │   ├── context-packs/
│   │   └── task-template.md
│   ├── reference/
│   │   ├── glossary.md
│   │   ├── schemas/
│   │   └── scene-90/
│   ├── decisions/
│   ├── requirements/
│   └── changelog/
```

This structure is a proposal, not a claim about the current repository layout.

Adapt to the existing project.

---

## 15. Documentation Technology

Use a modern static documentation framework compatible with GitHub Pages.

Acceptable options include:

- VitePress.
- Docusaurus.
- MkDocs Material.

Select one based on the actual repository, build environment, maintenance cost and required features.

Do not introduce multiple competing documentation frameworks.

### Required Features

- Full-text search.
- Responsive navigation.
- Syntax highlighting.
- Version-controlled pages.
- Internal linking.
- Diagrams.
- Searchable reference content.
- Accessible navigation.
- Static deployment.

An additional backend must not be required for ordinary documentation browsing.

---

## 16. Verified Documentation

Every technical claim must have an identifiable basis.

### 16.1 Documentation Status

Use metadata such as:

- Verified Implementation.
- Approved Requirement.
- Planned.
- Experimental.
- Deprecated.
- Known Limitation.

### 16.2 Actual Code Links

Technical reference pages should link to real source files and tests.

### 16.3 Examples

Code examples must either:

- Be tested against the current codebase.
- Be generated from actual schemas.
- Be clearly labeled as pseudocode.

### 16.4 Screenshots

Screenshots must match the current application UI.

Mark outdated screenshots.

### 16.5 No Invented Features

If a feature is specified but incomplete, document it as incomplete.

Do not present PRD acceptance criteria as proof of implementation.

---

## 17. Architecture Decision Records

Create a collection of Architecture Decision Records (ADRs).

Each ADR should include:

- Decision.
- Context.
- Alternatives.
- Rationale.
- Consequences.
- Status.
- Related modules.

Required topics include:

- Canonical Scene Model.
- Deterministic Timeline Evaluation.
- Semantic Markers.
- Take Overlays.
- Smart Prop Ownership.
- Browser-Only Deployment.
- WebRTC Without WebSocket Relay.
- AI Provider Abstraction.
- Browser Voice vs Generated Voice.
- Canonical Motion Asset Format.

Distinguish approved decisions from proposals awaiting review.

---

## 18. Automated Documentation Quality

Integrate documentation checks into the development workflow.

### Required Checks

- Broken internal links.
- Missing referenced files.
- Invalid code snippets where testable.
- Missing required page metadata.
- Invalid schema examples.
- Documentation build failures.
- Missing documentation for changed public interfaces.

### 18.1 CI Integration

Run documentation validation through the repository's existing CI system or a compatible GitHub Actions workflow.

### 18.2 Documentation Change Requirements

Changes to public interfaces or canonical data contracts must include documentation updates.

### 18.3 Generated References

Generate schema references from actual type definitions or validated schemas where feasible.

Avoid maintaining manually duplicated schemas that become inconsistent.

### 18.4 No False Freshness

A successful documentation build does not prove all explanatory content is current.

Track review and verification separately.

---

## 19. Testing Documentation

Provide a complete testing reference.

Include:

- Unit tests.
- Integration tests.
- Browser tests.
- Scene 90 regression tests.
- iPhone hardware tests.
- Webcam Motion Studio tests.
- Speech mode tests.
- Provider compatibility tests.
- Export verification.
- Performance checks.

### 19.1 Test-to-Requirement Mapping

Each critical requirement should reference relevant automated or manual tests.

### 19.2 Critical Acceptance Scenario

Document the Scene 90 table-slam scenario in detail.

It should be possible for a new developer or agent to understand:

- How to load the scene.
- How to reproduce the event.
- What the actors should do.
- What prop states should remain valid.
- Which markers control the reactions.
- How to retime the impact.
- What scrubbing must reproduce.
- Which camera views should agree.

### 19.3 Known Test Gaps

Report tests that are not automated or require unavailable hardware.

Never claim a hardware test passed based solely on desktop simulation.

---

## 20. Troubleshooting and Known Limitations

Create a searchable troubleshooting section.

Cover:

- Broken 3D asset loading.
- Missing actor rigs.
- Failed animation retargeting.
- Invalid prop attachments.
- Stale semantic event dependencies.
- Camera synchronization failures.
- WebRTC pairing issues.
- iPhone sensor permission problems.
- Marker tracking limitations.
- API provider and CORS failures.
- TTS availability.
- Audio synchronization problems.
- Webcam permission failures.
- Motion capture tracking loss.
- Browser storage and cache problems.
- Export failures.

For each issue, provide:

- Symptoms.
- Likely causes.
- Diagnostic steps.
- Known workarounds.
- Relevant modules.
- Related tests.

---

## 21. Project Requirements Archive

Preserve the complete historical PRD collection.

Include all existing feature specifications and addenda.

### 21.1 Requirements Index

Create a master index showing:

- PRD number.
- Feature.
- Approval status.
- Implementation status.
- Relevant documentation.
- Related tests.
- Related code modules.

### 21.2 Requirement Traceability

Assign stable requirement IDs to important product requirements.

Example:

`TIMELINE-DET-001`

"Direct seeking must reproduce the same semantic state as forward playback."

### 21.3 Conflicting Requirements

If historical PRDs conflict, document the discrepancy.

Do not silently choose one interpretation.

Example:

The proposed WebSocket fallback was subsequently rejected.

The active connectivity decision is WebRTC without WebSocket relay.

Mark the WebSocket addendum as superseded or withdrawn.

### 21.4 Superseded Specifications

Preserve historical documents for reference but clearly identify the active specification.

---

## 22. Documentation Search

Search is a first-class requirement.

### 22.1 Search Across Audiences

Users should be able to find relevant topics regardless of their starting audience.

### 22.2 Contextual Results

For a query such as "table slam", results may include:

- Filmmaker tutorial.
- Scene 90 reference.
- Semantic marker architecture.
- ReactionRule API.
- Regression tests.

### 22.3 Deep Links

Provide stable URLs to individual concepts, contracts and troubleshooting pages.

These links should be suitable for referencing from GitHub issues and agent tasks.

---

## 23. Documentation Maintenance

Documentation is not complete when the initial pages are published.

### 23.1 Ownership

Assign maintainers or responsible subsystem owners.

### 23.2 Review Triggers

Review documentation when:

- A public API changes.
- A core data schema changes.
- A major feature is added.
- A requirement is superseded.
- An important test changes.
- The application UI changes substantially.

### 23.3 Release Notes

Maintain a human-readable changelog.

### 23.4 Verification Dates

Record when technical documentation was last checked against the actual implementation.

### 23.5 Maintenance Budget

Prefer concise canonical references over duplicated lengthy explanations.

Use links and generated references to reduce documentation drift.

---

## 24. Documentation Security

Documentation must not expose:

- API keys.
- Private credentials.
- Authentication secrets.
- Sensitive local paths.
- Personal camera recordings.
- Private project data.

Use example keys and synthetic sample data.

Agent instructions must never contain privileged credentials.

Do not automatically publish local user data or privately recorded motion assets.

---

## 25. Required Deliverables

The documentation initiative must provide:

1. Live documentation site.
2. Updated repository README.
3. Root-level AGENTS.md.
4. Filmmaker onboarding guides.
5. Developer quickstart.
6. Architecture handbook.
7. Canonical scene model reference.
8. Deterministic timeline reference.
9. AI provider documentation.
10. Camera and Viewfinder documentation.
11. Motion Studio documentation.
12. Voice and dialogue documentation.
13. Smart Prop documentation.
14. Take and Shot Planning documentation.
15. Scene Health documentation.
16. Scene 90 end-to-end reference.
17. API and module contracts.
18. Agent task routing guide.
19. Agent task templates.
20. Architecture Decision Records.
21. PRD and requirements index.
22. Testing and troubleshooting references.
23. Documentation validation in CI.
24. List of undocumented, unverified or incomplete areas.

---

## 26. Implementation Milestones

### Milestone 1 — Repository Audit

Inspect the actual application and repository.

Identify:

- Implemented subsystems.
- Existing documentation.
- Actual module boundaries.
- Relevant tests.
- Missing knowledge.
- Differences between PRDs and code.

Deliver a verified inventory before authoring detailed technical references.

### Milestone 2 — Documentation Architecture

Choose the documentation framework and information architecture.

Build the documentation site shell and navigation.

### Milestone 3 — Three Entry Points

Create Filmmaker, Developer and AI Agent onboarding paths.

### Milestone 4 — Core Technical Reference

Document the canonical scene model, deterministic timeline, action system and state ownership.

### Milestone 5 — Feature References

Document all major implemented subsystems.

### Milestone 6 — Agent Collaboration

Add AGENTS.md, task routing, context packs and contribution rules.

### Milestone 7 — Scene 90

Create the complete reference tutorial and regression test map.

### Milestone 8 — Requirements Traceability

Connect active PRDs to implementation files and tests.

### Milestone 9 — Documentation Automation

Add link checks, build checks, schema checks and CI integration.

### Milestone 10 — Verification

Have someone unfamiliar with the project follow the documentation.

Test both human and agent onboarding.

### Milestone 11 — Deployment

Deploy the documentation site and verify links, search and responsiveness.

---

## 27. Acceptance Criteria

- [ ] Documentation is accessible from GitHub Pages.
- [ ] Filmmaker, Developer and AI Agent entry points exist.
- [ ] A nontechnical user can complete the Getting Started tutorial.
- [ ] A new developer can run the application using only documented instructions.
- [ ] A new agent can locate the correct subsystem for a scoped task.
- [ ] AGENTS.md contains verified development and test instructions.
- [ ] The current architecture is documented accurately.
- [ ] Canonical scene state ownership is explained.
- [ ] Timeline determinism is documented.
- [ ] Smart Prop state transitions are documented.
- [ ] Take inheritance and isolation are documented.
- [ ] Camera and Viewfinder data flow is documented.
- [ ] Voice and Motion Studio systems are documented.
- [ ] Scene 90 has a complete end-to-end reference.
- [ ] Critical requirements are mapped to code and tests.
- [ ] Historical and superseded requirements are labeled.
- [ ] Known limitations are visible.
- [ ] Search works.
- [ ] Deep links work.
- [ ] Technical examples are verified or labeled as illustrative.
- [ ] CI detects broken documentation links.
- [ ] No secrets are published.
- [ ] Documentation changes are integrated into the contribution workflow.

---

## 28. Definition of Done

A filmmaker who has never used Agentic Previs can open the documentation, import or open a scene and complete a basic rehearsal.

A human developer unfamiliar with the repository can read the architecture, run the application, understand the scene model and safely implement a scoped feature.

A coding agent can read AGENTS.md, identify the relevant subsystem, retrieve the applicable contracts, modify the code, run the required tests and produce a reviewable pull request.

The documentation accurately distinguishes implemented functionality, planned functionality and unresolved limitations.

No contributor needs undocumented explanations from the original developer to understand the fundamental architecture.

### Final Instruction to Devin

This is a documentation and contributor-enablement initiative, not a feature rewrite.

Audit the actual repository before documenting implementation details.

Do not invent module names, file paths, public APIs or test commands.

Do not copy historical PRDs wholesale and call that developer documentation.

Transform verified system knowledge into structured, navigable and maintainable documentation.

Create distinct onboarding experiences for filmmakers, developers and AI agents, all grounded in the same authoritative technical references.

Prioritize the canonical scene model, deterministic timeline, semantic markers, prop ownership and Scene 90 regression behavior as the most important architectural knowledge.

**The objective is to make Agentic Previs understandable and safely extensible by people and agents who did not originally build it.**

**Documentation should become the infrastructure that enables the next generation of development.**
