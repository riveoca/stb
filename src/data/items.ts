import { rollMake, type Make } from './materials';
import type { WeaponKind } from './weapons';
import { chance, next, pick, range, type Rng } from '@/sim/rng';

// Equipment (docs/DISENO.md §7): three slots — weapon, armour, trinket — each piece with a rarity, a power, its wear,
// a few bonuses (affixes) and maybe a passive or an active ability. Rarity does not show on the drawing (the weapon's
// materials do, game/looks): it shows in the numbers, the odds and the damage.

export type Slot = 'arma' | 'armadura' | 'abalorio';
export type Rarity = 'comun' | 'pococomun' | 'raro' | 'epico' | 'legendario';
export type AffixStat = 'atk' | 'def' | 'hp' | 'crit' | 'dodge' | 'speed';
export type PassiveKey = 'vampirismo' | 'espinas' | 'aliento' | 'certero' | 'esquivo' | 'avaricia' | 'robusto';
export type ActiveKey = 'trueno' | 'cura' | 'barrera';

export interface RarityDef {
  name: string;
  /** For the panel (the game palette). */
  colour: string;
  /** Multiplies the piece's power and its durability. */
  power: number;
  dur: number;
  /** How many bonuses it rolls, and the chance of a passive / an active ability. */
  affixes: number;
  passive: number;
  active: number;
  /** Multiplies its value in gold. */
  value: number;
  /** How often it is found (before the floor and elites push it up). */
  weight: number;
}

export const RARITIES: Record<Rarity, RarityDef> = {
  comun: { name: 'común', colour: '#bcc3cf', power: 1, dur: 1, affixes: 0, passive: 0, active: 0, value: 1, weight: 60 },
  pococomun: { name: 'poco común', colour: '#86ab5a', power: 1.15, dur: 1.1, affixes: 1, passive: 0.1, active: 0, value: 2.2, weight: 26 },
  raro: { name: 'raro', colour: '#5a8bc2', power: 1.3, dur: 1.2, affixes: 2, passive: 0.35, active: 0.1, value: 5, weight: 10 },
  epico: { name: 'épico', colour: '#a879c6', power: 1.5, dur: 1.35, affixes: 3, passive: 0.7, active: 0.35, value: 12, weight: 3.5 },
  legendario: { name: 'legendario', colour: '#ebb94f', power: 1.8, dur: 1.5, affixes: 3, passive: 1, active: 0.8, value: 30, weight: 0.5 },
};
export const RARITY_ORDER: Rarity[] = ['comun', 'pococomun', 'raro', 'epico', 'legendario'];

/** Bonuses: the most each can roll (scaled by rarity), and how it is said. Percentages are shares (0.1 = 10 %). */
export const AFFIXES: Record<AffixStat, { max: number; name: (v: number) => string }> = {
  atk: { max: 0.12, name: (v) => `+${Math.round(v * 100)} % daño` },
  def: { max: 0.15, name: (v) => `+${Math.round(v * 100)} % defensa` },
  hp: { max: 0.15, name: (v) => `+${Math.round(v * 100)} % vida` },
  crit: { max: 0.06, name: (v) => `+${Math.round(v * 100)} % crítico` },
  dodge: { max: 0.05, name: (v) => `+${Math.round(v * 100)} % esquiva` },
  speed: { max: 0.08, name: (v) => `${Math.round(v * 100)} % más rápido` },
};

export const PASSIVES: Record<PassiveKey, { name: string; text: string }> = {
  vampirismo: { name: 'Vampirismo', text: 'Cura un 6 % del daño que hace.' },
  espinas: { name: 'Espinas', text: 'Devuelve un 15 % del daño que recibe.' },
  aliento: { name: 'Segundo aliento', text: 'Una vez por salida, aguanta un golpe mortal con 1 de vida.' },
  certero: { name: 'Certero', text: '+5 % de crítico.' },
  esquivo: { name: 'Esquivo', text: '+4 % de esquiva.' },
  avaricia: { name: 'Avaricia', text: '+10 % de oro de lo que mata.' },
  robusto: { name: 'Robusto', text: '+10 % de vida.' },
};

/** Active abilities: they fire on their own every `every` blows of whoever carries the piece. */
export const ACTIVES: Record<ActiveKey, { name: string; text: string; every: number }> = {
  trueno: { name: 'Trueno', text: 'Cada 8 golpes, un golpe extra al doble de fuerza.', every: 8 },
  cura: { name: 'Plegaria', text: 'Cada 10 golpes, recupera un 15 % de su vida.', every: 10 },
  barrera: { name: 'Barrera', text: 'Cada 12 golpes, se cubre 1,5 s (recibe la mitad).', every: 12 },
};

/** A piece of equipment, worn or in the bag. A weapon also has its kind and its materials (data/materials). */
export interface Item {
  id: string;
  slot: Slot;
  name: string;
  rarity: Rarity;
  /** Power on top of the base numbers: the weapon's attack and defence, the armour's defence and life. */
  power: number;
  durability: number;
  maxDurability: number;
  affixes: Partial<Record<AffixStat, number>>;
  passive?: PassiveKey;
  active?: ActiveKey;
  weapon?: WeaponKind;
  make?: Make;
}

const ARMOUR_NAMES = ['Jubón acolchado', 'Cota de malla', 'Coraza', 'Brigantina', 'Armadura de escamas', 'Peto de cuero', 'Loriga'];
const TRINKET_NAMES = ['Anillo', 'Amuleto', 'Colgante', 'Talismán', 'Broche', 'Brazalete'];
const WEAPON_NAMES: Record<WeaponKind, string[]> = {
  sword: ['Espada larga', 'Mandoble', 'Espada bastarda'],
  shield: ['Espada y escudo', 'Escudo de torre', 'Rodela'],
  rapier: ['Estoque', 'Florete', 'Espadín'],
  daggers: ['Dagas', 'Puñales', 'Cuchillas gemelas'],
  mace: ['Maza', 'Lucero del alba', 'Cetro'],
};
const EPITHETS = ['del alba', 'del lobo', 'de la tormenta', 'del vigía', 'del errante', 'de la reina', 'del abismo', 'del halcón'];

/** Base power of a new piece on a floor (the starting weapon is 10). */
export const basePower = (floor: number): number => 10 + floor * 1.5;

/** A rarity, more likely better on high floors and from elites (`boost` 0…1). */
export function rollRarity(rng: Rng, floor: number, boost = 0): Rarity {
  const lift = 1 + floor / 30 + boost * 3;
  const weights = RARITY_ORDER.map((r, i) => RARITIES[r].weight * Math.pow(lift, i));
  let x = next(rng) * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i] ?? 0;
    if (x <= 0) return RARITY_ORDER[i] ?? 'comun';
  }
  return 'comun';
}

/** A new piece for `slot` (a weapon of `weapon`'s kind) found or sold on `floor`. */
export function rollItem(rng: Rng, floor: number, slot: Slot, opts: { weapon?: WeaponKind; boost?: number; rarity?: Rarity; id?: string } = {}): Item {
  const rarity = opts.rarity ?? rollRarity(rng, floor, opts.boost ?? 0);
  const r = RARITIES[rarity];
  const power = Math.round(basePower(floor) * r.power * range(rng, 0.85, 1.15));
  const maxDurability = Math.round(100 * r.dur * range(rng, 0.9, 1.1));
  const stats = Object.keys(AFFIXES) as AffixStat[];
  const affixes: Partial<Record<AffixStat, number>> = {};
  for (let i = 0; i < r.affixes; i++) {
    const k = pick(rng, stats);
    affixes[k] = Math.round(((affixes[k] ?? 0) + AFFIXES[k].max * range(rng, 0.4, 1) * (0.7 + 0.15 * RARITY_ORDER.indexOf(rarity))) * 100) / 100;
  }
  const passive = chance(rng, r.passive) ? pick(rng, Object.keys(PASSIVES) as PassiveKey[]) : undefined;
  const active = chance(rng, r.active) ? pick(rng, Object.keys(ACTIVES) as ActiveKey[]) : undefined;
  const weapon = slot === 'arma' ? (opts.weapon ?? 'sword') : undefined;
  const base = slot === 'arma' ? pick(rng, WEAPON_NAMES[weapon ?? 'sword']) : slot === 'armadura' ? pick(rng, ARMOUR_NAMES) : pick(rng, TRINKET_NAMES);
  const name = RARITY_ORDER.indexOf(rarity) >= 2 ? `${base} ${pick(rng, EPITHETS)}` : base;
  return {
    id: opts.id ?? `it-${Math.floor(next(rng) * 2 ** 31).toString(36)}`,
    slot,
    name,
    rarity,
    power,
    durability: maxDurability,
    maxDurability,
    affixes,
    ...(passive !== undefined ? { passive } : {}),
    ...(active !== undefined ? { active } : {}),
    ...(weapon !== undefined ? { weapon, make: rollMake(rng, weapon, floor) } : {}),
  };
}

/** How good a piece is, all told (to compare two for the same slot): power, rarity, wear, bonuses, abilities. */
export function itemScore(it: Pick<Item, 'power' | 'rarity' | 'durability' | 'maxDurability' | 'affixes' | 'passive' | 'active'>): number {
  const whole = it.maxDurability > 0 ? 0.25 + 0.75 * Math.min(1, it.durability / it.maxDurability) : 1;
  const bonus = Object.values(it.affixes).reduce((s, v) => s + (v ?? 0) * 100, 0);
  return it.power * whole + bonus + (it.passive !== undefined ? 8 : 0) + (it.active !== undefined ? 10 : 0) + RARITY_ORDER.indexOf(it.rarity) * 2;
}

/** Its worth in gold on floor 1 terms, before the market (sim/market): what a shop asks for it new. */
export function itemValue(it: Pick<Item, 'power' | 'rarity'>): number {
  return Math.round(2 * it.power * RARITIES[it.rarity].value);
}

/** Its bonuses and abilities, as said in the panel. */
export function itemTraits(it: Pick<Item, 'affixes' | 'passive' | 'active'>): string[] {
  const out = (Object.entries(it.affixes) as [AffixStat, number][]).map(([k, v]) => AFFIXES[k].name(v));
  if (it.passive !== undefined) out.push(`${PASSIVES[it.passive].name}: ${PASSIVES[it.passive].text}`);
  if (it.active !== undefined) out.push(`${ACTIVES[it.active].name}: ${ACTIVES[it.active].text}`);
  return out;
}

