# services/audio — M4

`audio.service.ts` — every sound is **synthesised with the Web Audio API** (filtered noise and
short tones). No audio files are shipped or downloaded and no library is used.

- `AudioEngine` creates no `AudioContext` until `unlock()` is called from a user gesture
  (browser autoplay rules), and only if a sound is enabled.
- Two buses: book effects (`effectsVolume`) and ambience (`ambientVolume`), each scaled down so
  that nothing plays at full volume. Ambience fades in over 2.5 s and out over 1.2 s.
- Effects: `claspUnlock`, `claspLock`, `coverOpen`, `coverClose`, `pageTurn`, `ribbon`, `pen`.
  One voice per effect: a repeat stops the previous one, and the pen is rate-limited.
- Ambience: `rain`, `wind`, `fireplace`, `night`, from seamless looping noise buffers (`makeSeamless`).
  Changing preferences never restarts a running loop unless the sound itself changed.
- `setHidden(true)` suspends the context; `dispose()` stops everything and closes it.

React wiring: `src/store/AudioProvider.tsx`. Tests: `tests/audio.test.ts` (fake context).
