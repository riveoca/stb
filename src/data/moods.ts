import { next, type Rng } from '@/sim/rng';
import type { TraitKey, Vars } from '@/sim/types';

// Personalities of the people met on the way. A mood decides how someone reacts — above all when the player takes
// too long to answer — and makes talking to them easier or harder. Rolled per encounter, so the same kind of
// meeting plays out differently. Descriptions are written so they fit any name.

export type Mood = 'violento' | 'orgulloso' | 'cobarde' | 'codicioso' | 'amable' | 'astuto';

export const MOODS: Record<Mood, { look: string; /** added to talking checks */ talk: number; trait: TraitKey | null }> = {
  violento: { look: 'con cara de pocos amigos', talk: -0.15, trait: 'reckless' },
  orgulloso: { look: 'con aires de grandeza', talk: -0.05, trait: 'sturdy' },
  cobarde: { look: 'de mirada huidiza', talk: 0.1, trait: 'coward' },
  codicioso: { look: 'de ojos codiciosos', talk: -0.1, trait: null },
  amable: { look: 'de sonrisa franca', talk: 0.15, trait: null },
  astuto: { look: 'de sonrisa torcida', talk: 0, trait: 'quick' },
};

/** A mood from `weights` (missing moods never come up). */
export function rollMood(rng: Rng, weights: Partial<Record<Mood, number>>): Mood {
  const entries = Object.entries(weights) as [Mood, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = next(rng) * total;
  for (const [m, w] of entries) if ((roll -= w) < 0) return m;
  return entries[entries.length - 1]?.[0] ?? 'amable';
}

export const moodOf = (v: Vars): Mood => (String(v.mood ?? 'amable') as Mood) in MOODS ? (String(v.mood) as Mood) : 'amable';
export const looks = (v: Vars): string => MOODS[moodOf(v)].look;
export const talkMod = (v: Vars): number => MOODS[moodOf(v)].talk;
