import { durabilityOf, makeOf, type Make } from '@/data/materials';
import type { Doll } from '@/data/doll';
import type { UniqueKey } from '@/data/heroes';
import { WEAPONS, type WeaponKind } from '@/data/weapons';
import { statsOf } from './stats';
import type { Adventurer, Gear, Sex, TraitKey } from './types';

// Making adventurers. A run starts alone: the player's own character. Companions join from the rest spot
// (sim/aspirants). `veteranParty` is the old fixed party of five, for tests and the dev cheat.

export interface NewAdventurer {
  id: string;
  name: string;
  weapon: WeaponKind;
  level?: number;
  isPlayer?: boolean;
  traits?: TraitKey[];
  gearPower?: number;
  look?: string;
  skill?: string;
  unique?: UniqueKey;
  /** The weapon's make (data/materials); missing = as drawn. */
  make?: Make;
  sex?: Sex;
  doll?: Doll;
}

/** What the player chooses when making their character (game/session createHero). */
export interface HeroChoice {
  name: string;
  sex: Sex;
  weapon: WeaponKind;
  /** One of the weapon's looks (data/heroes LOOKS); missing = its base drawing. */
  look?: string;
  /** Drawn by layers with these pieces, instead of `look`. */
  doll?: Doll;
}

export const DEFAULT_HERO: HeroChoice = { name: 'Tú', sex: 'hombre', weapon: 'sword' };
export const NAME_MAX = 14;

export const NEW_GEAR_DURABILITY = 100;

/** New gear: its power, and as much wear as its materials take. */
export function newGear(weapon: WeaponKind, power: number, make?: Make): Gear {
  const m = makeOf(weapon, make ?? {});
  const max = Math.round(NEW_GEAR_DURABILITY * durabilityOf(m));
  return { power, durability: max, maxDurability: max, ...(make !== undefined ? { blade: m.blade, hilt: m.hilt, ...(m.charm !== undefined ? { charm: m.charm } : {}) } : {}) };
}

export function makeAdventurer(n: NewAdventurer): Adventurer {
  const a: Adventurer = {
    id: n.id,
    name: n.name,
    isPlayer: n.isPlayer ?? false,
    weapon: n.weapon,
    row: WEAPONS[n.weapon].row,
    level: n.level ?? 1,
    xp: 0,
    hp: 0,
    gear: newGear(n.weapon, n.gearPower ?? 10, n.make),
    traits: n.traits ?? [],
    alive: true,
    ...(n.look !== undefined ? { look: n.look } : {}),
    ...(n.skill !== undefined ? { skill: n.skill } : {}),
    ...(n.unique !== undefined ? { unique: n.unique } : {}),
    ...(n.sex !== undefined ? { sex: n.sex } : {}),
    ...(n.doll !== undefined ? { doll: n.doll } : {}),
    swing: 0,
    charge: 0,
    guardMs: 0,
  };
  a.hp = statsOf(a).maxHp;
  return a;
}

/** How a run starts: alone, as the player made their character. */
export function startingParty(hero: HeroChoice = DEFAULT_HERO): Adventurer[] {
  const name = hero.name.trim().slice(0, NAME_MAX) || DEFAULT_HERO.name;
  return [makeAdventurer({ id: 'you', name, weapon: hero.weapon, isPlayer: true, sex: hero.sex, ...(hero.look !== undefined ? { look: hero.look } : {}), ...(hero.doll !== undefined ? { doll: hero.doll } : {}) })];
}

/** The player and four companions, one per weapon family (tests; the dev cheat that brings them back). */
export function veteranParty(): Adventurer[] {
  return [
    makeAdventurer({ id: 'you', name: 'Tú', weapon: 'sword', isPlayer: true }),
    makeAdventurer({ id: 'c1', name: 'Brann', weapon: 'shield', traits: ['sturdy'] }),
    makeAdventurer({ id: 'c2', name: 'Lysa', weapon: 'rapier', traits: ['quick'] }),
    makeAdventurer({ id: 'c3', name: 'Kael', weapon: 'daggers', traits: ['reckless'] }),
    makeAdventurer({ id: 'c4', name: 'Mira', weapon: 'mace', traits: ['coward'] }),
  ];
}
