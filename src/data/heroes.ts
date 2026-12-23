import type { Make } from './materials';
import type { WeaponKind, WeaponSkill } from './weapons';
import type { Mood } from './moods';
import type { TraitKey } from '@/sim/types';
import looksData from './looks.json';

// Who can join the party (docs/DISENO.md §4b-ter): two kinds of character.
// - Generic: any adventurer of a weapon. Many of them, each different: a look among the weapon's variants (its
//   colours), a skill among the weapon's two, a trait and a character of their own, rolled when they turn up.
// - Unique: one particular person, built on a character we like. Only one exists: fixed look, character, skills
//   and story; never a variant, never twice in a run (in the party, waiting, or fallen — the dead stay dead).

/** Each generic hero's looks and how each is said ("armadura roja", "bufanda azul"): made by tools/pixel/variants.py,
 *  which recolours parts of each base drawing (the paladin's hair and armour, the priestess's hair, the rapier's
 *  scarf, the daggers' hood). Unique heroes never get variants. */
const LOOKS_DATA = looksData as { looks: Record<string, string[]>; said: Record<string, string> };

/** How a look is said ("armadura roja"), or '' for a sword's or a unique's. */
export function lookName(look: string | undefined): string {
  if (look === undefined) return '';
  return LOOKS_DATA.said[look] ?? '';
}

/** The sheets a generic adventurer of each weapon can look like (the first is the base drawing). Weapons also vary by
 *  their materials (data/materials, game/looks). */
export const LOOKS: Record<WeaponKind, string[]> = {
  shield: LOOKS_DATA.looks['shield'] ?? ['hero_shield'],
  sword: LOOKS_DATA.looks['sword'] ?? ['hero_sword'],
  rapier: LOOKS_DATA.looks['rapier'] ?? ['hero_rapier'],
  daggers: LOOKS_DATA.looks['daggers'] ?? ['hero_daggers'],
  mace: LOOKS_DATA.looks['mace'] ?? ['hero_mace'],
};

/** Each weapon's second skill: a generic adventurer knows one of the two (src/data/weapons has the first). */
export const ALT_SKILLS: Record<WeaponKind, WeaponSkill> = {
  shield: { key: 'charge', name: 'Embestida', charge: 4, effect: { kind: 'strike', mult: 1.9 } },
  sword: { key: 'whirlwind', name: 'Torbellino', charge: 5, effect: { kind: 'flurry', hits: 3, mult: 1.0 } },
  rapier: { key: 'true_thrust', name: 'Estocada certera', charge: 5, effect: { kind: 'strike', mult: 2.4 } },
  daggers: { key: 'quick_cuts', name: 'Cortes rápidos', charge: 4, effect: { kind: 'flurry', hits: 3, mult: 1.1 } },
  mace: { key: 'holy_hammer', name: 'Martillo sagrado', charge: 4, effect: { kind: 'strike', mult: 2.2 } },
};

export type UniqueKey = 'cazador';

export interface UniqueDef {
  key: UniqueKey;
  name: string;
  /** How they are known ("el Cazador de Sombras"). */
  epithet: string;
  weapon: WeaponKind;
  sprite: string;
  traits: TraitKey[];
  mood: Mood;
  /** Their own skill, instead of the weapon's. */
  skill: WeaponSkill;
  /** Their own weapon (their drawing shows it as it is). */
  make: Make;
  story: string;
  /** What they ask before joining: always the same. */
  request: { kind: 'elite' | 'kills' | 'waves'; need: number; text: string };
  /** Patience, in minutes. */
  minutes: number;
  /** Lowest party level they turn up for. */
  minLevel: number;
}

export const UNIQUES: Record<UniqueKey, UniqueDef> = {
  cazador: {
    key: 'cazador',
    name: 'Jin-Woo',
    epithet: 'el Cazador de Sombras',
    weapon: 'daggers',
    sprite: 'hero_cazador',
    traits: ['quick'],
    mood: 'astuto',
    make: { blade: 'obsidiana', hilt: 'cuero' },
    skill: { key: 'shadow_extraction', name: 'Extracción de sombras', charge: 6, effect: { kind: 'flurry', hits: 5, mult: 1.2 } },
    story: 'Fue el cazador más débil de su gremio, hasta que una mazmorra doble lo cambió. Ahora sube la torre solo… por ahora.',
    request: { kind: 'elite', need: 2, text: 'No cargo con lastres. Tumbad a dos monstruos raros y hablamos.' },
    minutes: 12,
    minLevel: 10,
  },
};

/** Chance an arrival is a unique (when one is free to come). */
export const UNIQUE_CHANCE = 0.12;

/** The skill an adventurer uses: their own if unique, else the one of their weapon's two they know. */
export function skillOf(a: { weapon: WeaponKind; unique?: UniqueKey; skill?: string }, base: WeaponSkill): WeaponSkill {
  if (a.unique !== undefined) return UNIQUES[a.unique].skill;
  return a.skill === ALT_SKILLS[a.weapon].key ? ALT_SKILLS[a.weapon] : base;
}
