import type { InkColor } from '@/types/diary.types';

export interface InkDefinition {
  id: InkColor;
  label: string;
}

export const INK_DEFINITIONS: readonly InkDefinition[] = [
  { id: 'classic-black', label: 'Classic Black' },
  { id: 'royal-blue', label: 'Royal Blue' },
  { id: 'dark-brown', label: 'Dark Brown' },
  { id: 'vintage-red', label: 'Vintage Red' },
];

/** CSS colour for an ink, from the design tokens in globals.css. */
export const inkCss = (ink: InkColor): string => `var(--color-ink-${ink})`;

export const inkLabel = (ink: InkColor): string => INK_DEFINITIONS.find((i) => i.id === ink)?.label ?? ink;
