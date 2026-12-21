# services/audio — M4

- `audio.service.ts` — preloads `ASSETS.sounds` (`src/services/assets/asset.manifest.ts`),
  plays one-shot SFX, loops ambient audio, honours `soundEffectsEnabled` / `ambientAudioEnabled` / `volume`.
  Audio starts only after a user gesture (browser autoplay rules).
