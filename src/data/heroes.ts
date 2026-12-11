import type { WeaponKind, WeaponSkill } from './weapons';
import type { Mood } from './moods';
import type { TraitKey } from '@/sim/types';

// Who can join the party (docs/DISENO.md §4b-ter): two kinds of character.
// - Generic: any adventurer of a weapon. Many of them, each different: a look among the weapon's variants (its
//   colours), a skill among the weapon's two, a trait and a character of their own, rolled when they turn up.
// - Unique: one particular person, built on a character we like. Only one exists: fixed look, character, skills
//   and story; never a variant, never twice in a run (in the party, waiting, or fallen — the dead stay dead).

/** A weapon's materials and effects (tools/pixel/pack_heroes.py WEAPON_LOOKS), and how each is said. */
const WEAPON_LOOK_NAME = {
  oro: 'de oro',
  obsidiana: 'de obsidiana',
  cristal: 'de cristal',
  fuego: 'de fuego',
  hielo: 'de hielo',
  sangre: 'de sangre',
  veneno: 'con veneno',
} as const;
/** The paladin's variants are his colours (tools/pixel/variants.py): the armour's is the one worth saying. */
const ARMOUR_NAME: Record<string, string> = { roja: 'armadura roja', negra: 'armadura negra', blanca: 'armadura blanca', verde: 'armadura verde', morada: 'armadura morada', azul: 'armadura azul' };

function weaponLooks(base: string): string[] {
  return [base, ...Object.keys(WEAPON_LOOK_NAME).map((k) => `${base}_${k}`)];
}

/** How a look is said after the weapon ("de fuego", "armadura roja"), or '' for a base drawing or a unique's. */
export function lookName(look: string | undefined): string {
  if (look === undefined) return '';
  const last = look.split('_').at(-1) ?? '';
  if (last in WEAPON_LOOK_NAME) return WEAPON_LOOK_NAME[last as keyof typeof WEAPON_LOOK_NAME];
  return look.startsWith('hero_shield_') ? (ARMOUR_NAME[last] ?? '') : '';
}

/** The sheets a generic adventurer of each weapon can look like (the first is the base drawing): the paladin's
 *  colours (tools/pixel/variants.py), the others' weapon in another material or effect (tools/pixel/pack_heroes.py). */
export const LOOKS: Record<WeaponKind, string[]> = {
  shield: [
    'hero_shield',
    'hero_shield_castano_roja',
    'hero_shield_negro_negra',
    'hero_shield_plateado_blanca',
    'hero_shield_pelirrojo_verde',
    'hero_shield_rosa_morada',
    'hero_shield_negro_azul',
  ],
  sword: weaponLooks('hero_sword'),
  rapier: weaponLooks('hero_rapier'),
  daggers: weaponLooks('hero_daggers'),
  mace: weaponLooks('hero_mace'),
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
