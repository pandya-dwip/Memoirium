import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { AudioEngine, type AudioPreferences, type EffectName, type PlayOptions } from '@/services/audio/audio.service';
import { AudioContext } from './audio.context';
import { useSettings } from './settings.context';

/**
 * Owns the single AudioEngine. It is created once (never per render) and fed the sound
 * settings; the browser's AudioContext is created on the first click or key press anywhere,
 * as autoplay rules require. Ambience pauses while the tab is hidden. Closed on unmount.
 */
export function AudioProvider({ children }: { children: ReactNode }) {
  const { ready, settings } = useSettings();
  const prefs: AudioPreferences = {
    effectsEnabled: settings.soundEffectsEnabled,
    effectsVolume: settings.effectsVolume,
    penEnabled: settings.penSoundEnabled,
    ambientEnabled: ready && settings.ambientAudioEnabled,
    ambientSound: settings.ambientSound,
    ambientVolume: settings.ambientVolume,
  };
  const engine = useRef<AudioEngine | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // One engine per mount (StrictMode's mount → unmount → mount gets a fresh one), with the
  // gesture and visibility listeners that drive it.
  useEffect(() => {
    const current = new AudioEngine(prefsRef.current);
    engine.current = current;
    const unlock = () => current.unlock();
    const onVisibility = () => current.setHidden(document.visibilityState === 'hidden');
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', onVisibility);
      current.dispose();
      if (engine.current === current) engine.current = null;
    };
  }, []);

  const { effectsEnabled, effectsVolume, penEnabled, ambientEnabled, ambientSound, ambientVolume } = prefs;
  useEffect(() => {
    engine.current?.configure({ effectsEnabled, effectsVolume, penEnabled, ambientEnabled, ambientSound, ambientVolume });
  }, [effectsEnabled, effectsVolume, penEnabled, ambientEnabled, ambientSound, ambientVolume]);

  const play = useCallback((name: EffectName, options?: PlayOptions) => engine.current?.play(name, options), []);
  return <AudioContext.Provider value={play}>{children}</AudioContext.Provider>;
}
