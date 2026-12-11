import { BLADES, CHARMS, HILTS, makeOf } from '@/data/materials';
import { WEAPONS } from '@/data/weapons';
import type { Adventurer, TraitKey } from './types';

// Derived numbers of an adventurer: weapon base + level growth + gear (scaled down when worn out) + traits.

/** Share of gear power still working at 0 durability. */
export const BROKEN_GEAR_SHARE = 0.25;

export interface Stats {
  maxHp: number;
  atk: number;
  def: number;
  swingMs: number;
  crit: number;
  dodge: number;
}

const TRAIT_MODS: Record<TraitKey, Partial<Record<keyof Stats, number>>> = {
  coward: { dodge: 1.2 },
  reckless: { atk: 1.1, def: 0.9 },
  sturdy: { maxHp: 1.15 },
  quick: { swingMs: 0.88 },
};

/** How much of the gear works right now: 1 when whole, BROKEN_GEAR_SHARE when broken, linear between. */
export function gearFactor(a: Pick<Adventurer, 'gear'>): number {
  const { durability, maxDurability } = a.gear;
  if (maxDurability <= 0) return 1;
  const whole = Math.max(0, Math.min(1, durability / maxDurability));
  return BROKEN_GEAR_SHARE + (1 - BROKEN_GEAR_SHARE) * whole;
}

export function statsOf(a: Adventurer): Stats {
  const w = WEAPONS[a.weapon];
  const lv = a.level - 1;
  const gear = 1 + (a.gear.power / 100) * gearFactor(a);
  const s: Stats = {
    maxHp: Math.round(w.hp + w.hpPerLevel * lv),
    atk: (w.atk + w.atkPerLevel * lv) * gear,
    def: (w.def + w.defPerLevel * lv) * gear,
    swingMs: w.swingMs,
    crit: w.crit,
    dodge: w.dodge,
  };
  // the weapon's materials: the blade hits harder or softer, the hilt handles faster or slower, and helps crits
  const m = makeOf(a.weapon, a.gear);
  s.atk *= BLADES[m.blade].dmg;
  s.swingMs *= HILTS[m.hilt].swing;
  s.crit += HILTS[m.hilt].crit;
  if (m.charm !== undefined) s.crit += CHARMS[m.charm].crit ?? 0;
  for (const t of a.traits) {
    for (const [k, m] of Object.entries(TRAIT_MODS[t]) as [keyof Stats, number][]) s[k] *= m;
  }
  s.maxHp = Math.round(s.maxHp);
  return s;
}

/** XP needed to go from `level` to the next one. */
export function xpToNext(level: number): number {
  return Math.round(24 * Math.pow(1.22, level - 1));
}

/** Damage a blow of `atk` does through `def` armour (before crit and variance). */
export function mitigate(atk: number, def: number): number {
  return atk * (100 / (100 + Math.max(0, def)));
}
