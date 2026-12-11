import type { UniqueKey } from '@/data/heroes';
import { WEAPONS, type WeaponKind } from '@/data/weapons';
import { statsOf } from './stats';
import type { Adventurer, TraitKey } from './types';

// Making adventurers. Recruitment (phase 4) will roll these at random; until then the game starts with a fixed
// party: the player's own character and four companions, one per weapon family.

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
}

export const NEW_GEAR_DURABILITY = 100;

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
    gear: { power: n.gearPower ?? 10, durability: NEW_GEAR_DURABILITY, maxDurability: NEW_GEAR_DURABILITY },
    traits: n.traits ?? [],
    alive: true,
    ...(n.look !== undefined ? { look: n.look } : {}),
    ...(n.skill !== undefined ? { skill: n.skill } : {}),
    ...(n.unique !== undefined ? { unique: n.unique } : {}),
    swing: 0,
    charge: 0,
    guardMs: 0,
  };
  a.hp = statsOf(a).maxHp;
  return a;
}

export function startingParty(): Adventurer[] {
  return [
    makeAdventurer({ id: 'you', name: 'Tú', weapon: 'sword', isPlayer: true }),
    makeAdventurer({ id: 'c1', name: 'Brann', weapon: 'shield', traits: ['sturdy'] }),
    makeAdventurer({ id: 'c2', name: 'Lysa', weapon: 'rapier', traits: ['quick'] }),
    makeAdventurer({ id: 'c3', name: 'Kael', weapon: 'daggers', traits: ['reckless'] }),
    makeAdventurer({ id: 'c4', name: 'Mira', weapon: 'mace', traits: ['coward'] }),
  ];
}
