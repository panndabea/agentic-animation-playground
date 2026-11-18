---
status: verified
verified: 2026-11-18
---

# Shot Planning, Storyboards & Export (v10)

Open **Shots** in the top bar. A shot is editorial metadata. It references a saved camera setup, one take
and a time range, and it never edits the performance or the take.

## Shots

- **Create:** “+ New shot” (selected camera, active take, playhead + 4 s), “Create shot from camera” in
  Camera Studio (also for cameras dropped from the iPhone), or “From timeline”. With a selected timeline
  segment, the shot is anchored to that segment's start and complete events.
- **Fields:** stable id (`shot_…`), scene-based number (90A, 90B …), name, type (EWS … Custom, chosen by
  you and never inferred from the lens), camera, take, subjects, description, notes (intention, camera,
  actor, timing, production), status (Draft, Planned, Reviewed, Approved; only you change it).
- **Boundaries:** absolute time or a semantic event plus an offset, e.g. `lackner.table_slam.impact` − 2 s.
  Event boundaries follow the event when it moves in that take. Absolute ones stay where they are. A
  missing event is reported and the original reference is kept.
- **List:** sorting (number, editorial order, duration, camera, take) never changes the editorial order;
  ↑/↓ does. Filters: take, camera, type, status, subject. Name, type and status are edited inline.
- **Duplicate:** keeps the camera setup and does not copy frames.
- **Open in Stage:** activates the take, seeks to the start and selects the camera.
- **Timeline:** shot ranges of the active take appear on the ruler.

## Storyboard

Capture start, middle, end, the playhead or any event. Each frame is a real Stage render of that take's
evaluated state through the shot's camera, at preview (640×360), standard (1280×720) or high (1920×1080)
resolution, stored as JPEG in IndexedDB on this device. Frames store a signature of the camera and the
evaluated actor and prop state. When either changes, the panel shows “Storyboard image captured from an
earlier scene state”. Recapture asks for confirmation and keeps up to three previous images as
alternates. Annotations (text, arrow, circle) are stored separately from the image. Dragging panels sets a
custom presentation order.

## Export

| Export | Content |
|---|---|
| Shot list CSV | UTF-8 with BOM, RFC 4180 quoting; text starting with `= + - @` is prefixed with `'` |
| Shots JSON | shots with camera, take and event references and resolved ranges |
| Storyboard PDF | 2, 3 or 6 panels per page, metadata under each frame (own PDF writer, `js/core/pdf.js`) |
| Shot list PDF | table of all shots |
| Production package ZIP | all of the above + JPEG frames + `manifest.json` + `README.txt` (`js/core/zip.js`, stored) |

The export tab lists scene, takes, shots, image count and problems first. The package is created even
with warnings, but `manifest.complete` is false and README.txt lists missing or outdated items. No keys
or credentials are exported.

## Scene Health

`shots.references` reports missing cameras, takes or events, invalid ranges, missing subjects, outdated
frames and shots planned on an earlier revision. A subject outside the frame is only information, because
the composition is your choice.

## Limits

- Static cameras only; there is no camera path, dolly or crane.
- No natural-language shot commands in the Director yet.
- Storyboard images stay in this browser (IndexedDB); a JSON project export contains frame metadata but not
  the images; the ZIP package contains them.
- PDF text uses the built-in Helvetica (WinAnsi), so characters outside it are replaced with “?”.
