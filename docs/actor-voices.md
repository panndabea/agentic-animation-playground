# Actor Voices, Dialogue Playback & Word Sync (v10.2)

Work in progress. Core: `js/core/voice.js` (tokenization with stable word indices, timing
quality `word` / `phrase` / `estimated` / `unavailable`, progress at an offset, word-anchored cues
`{ lineId, word, edge }` resolved in the schedule).

## Not implemented / not tested

- **Local in-browser speech synthesis (e.g. Piper) is not included and was not tested**, because
  each voice needs a one-time download of about 60 MB. Generated Voice uses OpenAI speech
  generation only.
- The OpenAI speech adapter is tested only against simulated API responses (no OpenAI key was
  available).
