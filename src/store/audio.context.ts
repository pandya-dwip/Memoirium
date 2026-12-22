import { createContext, useContext } from 'react';
import type { EffectName, PlayOptions } from '@/services/audio/audio.service';

/** Plays an interaction sound if sounds are on (and allowed by the browser yet). */
export type PlaySound = (name: EffectName, options?: PlayOptions) => void;

const silent: PlaySound = () => {};

export const AudioContext = createContext<PlaySound>(silent);

export const useSound = (): PlaySound => useContext(AudioContext);
