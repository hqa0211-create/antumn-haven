# src/audio

`AudioManager` makes the sound effects with Web Audio:

- It needs no audio files.
- It starts on the first touch, as iOS requires.
- It pauses when the app goes to the background.
- Each sound varies slightly in pitch every time it plays.

These are placeholder sounds. Recorded sound effects and ambient layers arrive in the audio pass (Phase 9) behind the same `play(name)` API.
