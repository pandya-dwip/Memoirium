import {
  CloudRain,
  Feather,
  Flame,
  HandHeart,
  Heart,
  Hourglass,
  Moon,
  Shell,
  Sparkles,
  Sun,
  Sunrise,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { Mood } from '@/types/mood.types';

export interface MoodDefinition {
  id: Mood;
  label: string;
  /** A small emblem, drawn like a symbol pressed into sealing wax. */
  Icon: LucideIcon;
}

/** Display order: brighter feelings first, as they would be listed in an old almanac. */
export const MOOD_DEFINITIONS: readonly MoodDefinition[] = [
  { id: 'happy', label: 'Happy', Icon: Sun },
  { id: 'excited', label: 'Excited', Icon: Sparkles },
  { id: 'grateful', label: 'Grateful', Icon: HandHeart },
  { id: 'peaceful', label: 'Peaceful', Icon: Feather },
  { id: 'loved', label: 'Loved', Icon: Heart },
  { id: 'hopeful', label: 'Hopeful', Icon: Sunrise },
  { id: 'nostalgic', label: 'Nostalgic', Icon: Hourglass },
  { id: 'tired', label: 'Tired', Icon: Moon },
  { id: 'confused', label: 'Confused', Icon: Shell },
  { id: 'anxious', label: 'Anxious', Icon: Wind },
  { id: 'sad', label: 'Sad', Icon: CloudRain },
  { id: 'angry', label: 'Angry', Icon: Flame },
];

export const moodDefinition = (mood: Mood): MoodDefinition =>
  MOOD_DEFINITIONS.find((m) => m.id === mood) ?? MOOD_DEFINITIONS[0]!;
