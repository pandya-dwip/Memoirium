/**
 * Moods a writer can attach to a day's entry. The identifiers are what is persisted;
 * labels and symbols live with the UI (src/components/editor/moods.ts).
 */
export const MOODS = [
  'happy',
  'excited',
  'grateful',
  'peaceful',
  'sad',
  'angry',
  'confused',
  'nostalgic',
  'anxious',
  'hopeful',
  'loved',
  'tired',
] as const;

export type Mood = (typeof MOODS)[number];

/**
 * Mood ids used before schema v2 (M1/M2), mapped to their closest M3 mood.
 * Used only by the database migration.
 */
export const LEGACY_MOOD_MAP: Readonly<Record<string, Mood>> = {
  joyful: 'happy',
  content: 'peaceful',
  calm: 'peaceful',
  reflective: 'nostalgic',
  nostalgic: 'nostalgic',
  weary: 'tired',
  melancholy: 'sad',
  anxious: 'anxious',
  frustrated: 'angry',
  inspired: 'hopeful',
};
