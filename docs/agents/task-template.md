---
status: verified
verified: 2026-11-18
---

# Task template

Restate every task in this form before you start. Put the filled-in version at the top of your PR description.

```markdown
## Task
<one sentence: what should be different for the user>

## Subsystem
<from docs/agents/task-routing.md>

## Read
- <docs pages>
- <source files>

## Change
- <files you expect to touch>
- Schema or public interface change? yes/no → docs to update: <page>

## Invariants at risk
- <IDs from docs/requirements/traceability.md>

## Tests
- Unit: <files>
- Browser: <specs>
- Manual: <what you check in the browser>
- Not testable here: <hardware, live providers>

## Done when
- <observable result>
```

## Example

```markdown
## Task
Rothier's radio reach should be interruptible by the table slam like the phone reaches.

## Subsystem
Smart props / reactions

## Read
- docs/developers/timeline.md (Scene 90 table slam), docs/smart-props.md
- js/core/scene90.js, js/core/schedule.js

## Change
- js/core/scene90.js (rule targets)
- Schema change: no

## Invariants at risk
- TIMELINE-REACT-001, PROP-OWN-001, PROP-OWN-002

## Tests
- Unit: tests/unit/scene90.test.js, tests/unit/props.test.js
- Browser: tests/e2e/scene90.spec.js
- Manual: scrub across the impact; radio stays on the table if frozen before "secured"
- Not testable here: —

## Done when
- At impact Rothier freezes mid-reach; ownership matches the secured marker.
```
