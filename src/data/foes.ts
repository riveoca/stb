// Field monsters (docs/DISENO.md §3, §5). A foe's numbers are its kind's multipliers on a curve that grows with its
// level; a floor's zones set that level (floorLevel). Starting values for balance — phase 9 tunes them.

export interface FoeKind {
  key: string;
  name: string;
  /** Sprite to draw it with (temporary art: src/assets/figs, see CREDITOS.md). */
  sprite: string;
  hp: number;
  atk: number;
  def: number;
  swingMs: number;
}

/** Floor 1–10 fields: the first biome (meadows). Later biomes add their own lists. */
export const FIELD_FOES: readonly FoeKind[] = [
  { key: 'tusker', name: 'Jabalí cornudo', sprite: 'boar', hp: 1.2, atk: 1.0, def: 1.0, swingMs: 1600 },
  { key: 'shellback', name: 'Escarabajo coraza', sprite: 'beetle', hp: 1.0, atk: 0.8, def: 1.6, swingMs: 1800 },
  { key: 'mire_toad', name: 'Sapo de charca', sprite: 'toad', hp: 0.9, atk: 1.1, def: 0.8, swingMs: 1400 },
  { key: 'dusk_bat', name: 'Murciélago del ocaso', sprite: 'bat', hp: 0.6, atk: 0.9, def: 0.5, swingMs: 900 },
  { key: 'webber', name: 'Tejedora', sprite: 'spider', hp: 0.8, atk: 1.2, def: 0.7, swingMs: 1200 },
];

/** Base numbers of a level-1 foe before its kind's multipliers. */
export const FOE_BASE = { hp: 34, atk: 7, def: 10, xp: 9, gold: 3 } as const;
/** How much each level multiplies a foe's life / blows / armour / rewards. */
export const FOE_GROWTH = { hp: 1.13, atk: 1.11, def: 1.08, xp: 1.12, gold: 1.1 } as const;

/** The level of the monsters on a floor's fields. */
export function floorLevel(floor: number): number {
  return Math.max(1, Math.round(floor * 2.5 - 1));
}

/** How many foes a wave brings, at most. */
export const MAX_WAVE = 3;
