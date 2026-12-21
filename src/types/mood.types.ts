/**
 * Moods a writer can attach to a day's entry.
 * The UI (MoodSelector, M3) will render these; the identifiers are what is persisted.
 */
export const MOODS = [
  'joyful',
  'content',
  'calm',
  'reflective',
  'nostalgic',
  'weary',
  'melancholy',
  'anxious',
  'frustrated',
  'inspired',
] as const;

export type Mood = (typeof MOODS)[number];

export interface MoodDefinition {
  id: Mood;
  label: string;
  /** Short flavour text shown as a tooltip/caption. */
  description: string;
}
