# src/audio

`AudioManager` makes the sound effects with Web Audio:

- It needs no audio files.
- It starts on the first touch, as iOS requires.
- It pauses when the app goes to the background.
- Each sound varies slightly in pitch every time it plays.

Three buses (effects, music, ambience) run through a compressor, each with its own volume.

- `Music.ts`: generative music. Slow chord progressions with a pad, bass and an echoing pentatonic melody; music-box pieces at night; rests between pieces.
- `Ambience.ts`: wind, the river and lake by distance, birds by day (more in the forest), crickets and an owl at night.
- `game/features/SoundFeature.ts` drives them and plays footsteps (grass, dirt, wood).

Recorded sound effects can replace any of these later behind the same `play(name)` API.
