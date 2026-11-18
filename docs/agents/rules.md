---
status: verified
verified: 2026-11-18
---

# Agent coding rules

Non-negotiable. A PR that breaks one of these is not merged, however good the rest is.

1. **Do not create a second canonical scene model.** Extend the scene schema in `js/core/validate.js` instead.
2. **Do not put LLM calls into real-time animation evaluation.** Compile, evaluate, play, seek and export work without any network request.
3. **Do not use frame callbacks as the sole authority for semantic events.** Events come from the compiled schedule.
4. **Do not write computed times back into the scene.**
5. **Do not silently modify screenplay text.** Edits create a new revision; the original stays.
6. **Do not invent asset capabilities, clips or bones.** Use the capability registry (`js/core/props.js`) and the loaded clip list; reject what is not there.
7. **Do not break take isolation.** Changes go through the active take's overlay; Take A is the base.
8. **Do not change prop ownership from proximity or physics.** Only semantic events (`secured`, `released`).
9. **Do not fabricate numbers.** No invented confidence values, no guessed times for missing markers; report the gap.
10. **Do not expose secrets.** No keys in code, tests, fixtures, docs, logs, exports or the iPhone link. Use obviously fake example keys.
11. **Do not store webcam or microphone recordings** unless the feature explicitly requires it and the user opts in.
12. **Do not auto-apply AI output.** Validate, preview, and apply only on user confirmation.
13. **Do not claim hardware or live-provider tests you did not run.** Desktop simulation is not an iPhone test.
14. **Update the docs** for any changed public interface or schema, and bump the page's `verified` date only after checking it.
