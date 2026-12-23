import { BLADES, HILTS, type BladeKey, type HiltKey, type Nature } from './materials';
import type { Slot } from './items';

// Crafting (docs/DISENO.md §7b): monsters leave raw materials by what they are (beasts hide and bone, armoured
// ones iron, spectres silver…); at the smithy a weapon is forged choosing the blade's material and the hilt's, or a
// piece of armour, paying materials and gold; any piece can be broken down to get some of them back. The weapon's
// materials are the same ones data/materials describes (and game/looks draws), so what is forged shows.

/** A raw material: every blade and hilt material (the dragon's is one: «restos de dragón»). */
export type MatKey = BladeKey | HiltKey;

export interface MatDef {
  name: string;
  /** Colours, darkest to lightest (for its swatch in the panels). */
  ramp: string[];
  /** Not found below this floor (the fantasy ones). */
  minFloor: number;
}

const fromBlade = (k: BladeKey): MatDef => ({ name: BLADES[k].name, ramp: BLADES[k].ramp, minFloor: BLADES[k].minFloor ?? 0 });
const fromHilt = (k: HiltKey): MatDef => ({ name: HILTS[k].name, ramp: HILTS[k].ramp, minFloor: HILTS[k].minFloor ?? 0 });

export const MATS: Record<MatKey, MatDef> = {
  hierro: fromBlade('hierro'),
  acero: fromBlade('acero'),
  plata: fromBlade('plata'),
  oro: fromBlade('oro'),
  obsidiana: fromBlade('obsidiana'),
  cristal: fromBlade('cristal'),
  mithril: fromBlade('mithril'),
  adamantita: fromBlade('adamantita'),
  oricalco: fromBlade('oricalco'),
  meteorito: fromBlade('meteorito'),
  dragon: { ...fromBlade('dragon'), name: 'restos de dragón' },
  madera: fromHilt('madera'),
  cuero: fromHilt('cuero'),
  hueso: fromHilt('hueso'),
  elfica: fromHilt('elfica'),
};
export const MAT_ORDER = Object.keys(MATS) as MatKey[];

/** What each kind of foe can leave (the fantasy ones join from their floor, from any foe, rarely). */
export const NATURE_MATS: Record<Nature, MatKey[]> = {
  bestia: ['cuero', 'cuero', 'hueso'],
  humano: ['hierro', 'cuero', 'madera', 'oro'],
  nomuerto: ['hueso', 'hueso', 'plata'],
  espectro: ['plata', 'cristal'],
  coraza: ['hierro', 'acero'],
  constructo: ['hierro', 'madera', 'acero'],
  fuego: ['obsidiana', 'hierro'],
  frio: ['cristal', 'plata'],
  arcano: ['cristal', 'oro'],
};
export const FANTASY: MatKey[] = ['mithril', 'adamantita', 'oricalco', 'meteorito', 'dragon', 'elfica'];

/** How many of each material a forged piece takes. */
export const BLADE_COST = 3;
export const HILT_COST = 2;
export const ARMOUR_COST = 4;
/** The smith's work, in gold on floor 1 terms (the market's «herrería» and the floor scale it, sim/forge). */
export const FORGE_GOLD = { arma: 12, armadura: 10 } as const;

/** The armour the smith makes, each from one material. */
export interface ArmourRecipe {
  key: string;
  name: string;
  mat: MatKey;
  /** Multiplies the piece's power (a better material, a stronger piece). */
  power: number;
}
export const ARMOURS: ArmourRecipe[] = [
  { key: 'cuero', name: 'Peto de cuero', mat: 'cuero', power: 0.9 },
  { key: 'hueso', name: 'Armadura de hueso', mat: 'hueso', power: 0.95 },
  { key: 'malla', name: 'Cota de malla', mat: 'hierro', power: 1 },
  { key: 'coraza', name: 'Coraza', mat: 'acero', power: 1.12 },
  { key: 'plata', name: 'Loriga de plata', mat: 'plata', power: 1.05 },
  { key: 'mithril', name: 'Cota de mithril', mat: 'mithril', power: 1.35 },
  { key: 'adamantita', name: 'Coraza de adamantita', mat: 'adamantita', power: 1.5 },
  { key: 'dragon', name: 'Armadura de escamas de dragón', mat: 'dragon', power: 1.6 },
];

/** What breaking a piece down gives back for its slot when it says nothing of its own (armour and trinkets). */
export const SCRAP: Record<Slot, MatKey[]> = { arma: ['hierro'], armadura: ['hierro', 'cuero'], abalorio: ['oro', 'plata'] };
