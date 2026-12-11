import type { WeaponKind } from './weapons';
import { chance, pick, type Rng } from '@/sim/rng';

// What a weapon is made of (docs/DISENO.md §7b). A weapon has two parts, each of its own material: the blade (the
// mace's head) and the hilt (the mace's shaft). The blade sets how hard it hits, how long it lasts and what it is
// good against; the hilt sets how well it handles (speed, crit) and adds to how long it lasts. On top, maybe an
// enchantment (fire, ice, blood, poison) that glows on the blade. The drawing shows all of it: each part in its
// material's colours (game/looks.ts), the enchantment as a glow. Besides the plain ones there are fantasy materials
// (mithril, adamantite, orichalcum…): rare, and only found from a floor up.

/** What a foe is, for what works on it. */
export type Nature = 'bestia' | 'humano' | 'nomuerto' | 'espectro' | 'coraza' | 'constructo' | 'fuego' | 'frio' | 'arcano';

export const FOE_NATURE: Record<string, Nature[]> = {
  tusker: ['bestia'],
  shellback: ['bestia', 'coraza'],
  mire_toad: ['bestia'],
  dusk_bat: ['bestia'],
  webber: ['bestia'],
  scarecrow: ['constructo'],
  revenant: ['nomuerto'],
  sporecaller: ['arcano'],
  bellringer: ['humano', 'arcano'],
  drowned: ['nomuerto'],
  bogwitch: ['humano', 'arcano'],
  stiltwalker: ['bestia'],
  scorpion: ['bestia', 'coraza'],
  raider: ['humano'],
  vulture: ['bestia'],
  hornblower: ['humano'],
  frostwolf: ['bestia', 'frio'],
  monk: ['nomuerto'],
  rimewraith: ['espectro', 'frio'],
  wheelturner: ['constructo'],
  crab: ['bestia', 'coraza'],
  legionary: ['nomuerto', 'coraza'],
  siren: ['arcano'],
  tideaugur: ['humano', 'arcano'],
  shardling: ['constructo', 'coraza'],
  lightangler: ['bestia', 'arcano'],
  salamander: ['bestia', 'fuego'],
  forgebrute: ['humano', 'fuego'],
  slagimp: ['fuego', 'arcano'],
  stoker: ['humano', 'fuego'],
  voidmaw: ['arcano'],
  echo: ['espectro', 'arcano'],
  weaver: ['arcano'],
  hourbearer: ['espectro', 'arcano'],
};

export const NATURE_NAME: Record<Nature, string> = {
  bestia: 'bestias',
  humano: 'humanos',
  nomuerto: 'no muertos',
  espectro: 'espectros',
  coraza: 'acorazados',
  constructo: 'constructos',
  fuego: 'criaturas de fuego',
  frio: 'criaturas del frío',
  arcano: 'criaturas arcanas',
};

export type BladeKey = 'hierro' | 'acero' | 'plata' | 'oro' | 'obsidiana' | 'cristal' | 'mithril' | 'adamantita' | 'oricalco' | 'meteorito' | 'dragon';
export type HiltKey = 'madera' | 'cuero' | 'hueso' | 'hierro' | 'oro' | 'elfica' | 'mithril' | 'dragon';
export type CharmKey = 'fuego' | 'hielo' | 'sangre' | 'veneno' | 'rayo' | 'luz' | 'sombra';

export interface BladeDef {
  name: string;
  /** Multiplies attack. */
  dmg: number;
  /** Multiplies how long the gear lasts. */
  dur: number;
  /** Against what it does more (or less). */
  vs: Partial<Record<Nature, number>>;
  /** Multiplies the gold from what it kills (soft gold: a showy weapon gets better prices). */
  gold?: number;
  /** Colours, darkest to lightest (the game palette). */
  ramp: string[];
  /** How likely a found weapon has this blade. */
  weight: number;
  /** Fantasy materials: not found below this floor. */
  minFloor?: number;
}

export const BLADES: Record<BladeKey, BladeDef> = {
  hierro: { name: 'hierro', dmg: 0.92, dur: 0.9, vs: {}, weight: 3, ramp: ['#2e2530', '#4a3c42', '#6b5a59', '#8e7c74', '#b09f91'] },
  acero: { name: 'acero', dmg: 1, dur: 1, vs: { coraza: 1.15 }, weight: 4, ramp: ['#303c55', '#5b6880', '#77839a', '#97a1b3', '#bcc3cf', '#e6e6e8'] },
  plata: { name: 'plata', dmg: 0.95, dur: 0.85, vs: { nomuerto: 1.4, espectro: 1.4 }, weight: 1.5, ramp: ['#5b6880', '#97a1b3', '#bcc3cf', '#e6e6e8', '#f8f2e4'] },
  oro: { name: 'oro', dmg: 0.85, dur: 0.7, vs: { espectro: 1.15 }, gold: 1.15, weight: 1, ramp: ['#7d4526', '#a96628', '#d08f34', '#ebb94f', '#f8dc84', '#fff4c6'] },
  obsidiana: { name: 'obsidiana', dmg: 1.18, dur: 0.6, vs: { bestia: 1.2, coraza: 0.75 }, weight: 1, ramp: ['#0b0d17', '#151a2b', '#1c1830', '#2a1f3d', '#45294f', '#673d94'] },
  cristal: { name: 'cristal', dmg: 1.05, dur: 0.75, vs: { arcano: 1.35, espectro: 1.15 }, weight: 1, ramp: ['#213268', '#2e4a88', '#3f68a6', '#5a8bc2', '#82b0da', '#b4d4ee'] },
  // fantasy: light and lasting, keen on what is not of this world
  mithril: { name: 'mithril', dmg: 1.12, dur: 1.4, vs: { nomuerto: 1.2, espectro: 1.2 }, weight: 0.6, minFloor: 15, ramp: ['#303c55', '#5a8bc2', '#82b0da', '#b4d4ee', '#e1f0fb', '#fffaf0'] },
  adamantita: { name: 'adamantita', dmg: 1.15, dur: 1.8, vs: { coraza: 1.4, constructo: 1.25 }, weight: 0.5, minFloor: 25, ramp: ['#0e1a1f', '#142a2a', '#1d3f33', '#2a573b', '#3f7343', '#5e8f4b'] },
  oricalco: { name: 'oricalco', dmg: 1.2, dur: 1.2, vs: { arcano: 1.3 }, gold: 1.1, weight: 0.4, minFloor: 35, ramp: ['#73403f', '#9c5c4f', '#c47e64', '#ee9f72', '#fbb68a', '#fde3b0'] },
  meteorito: { name: 'hierro estelar', dmg: 1.28, dur: 1.1, vs: { espectro: 1.25, arcano: 1.2 }, weight: 0.3, minFloor: 50, ramp: ['#0a1824', '#0f2b3a', '#154352', '#1d5d68', '#2b7a7c', '#6fb9a6'] },
  dragon: { name: 'colmillo de dragón', dmg: 1.35, dur: 1.3, vs: { bestia: 1.25, coraza: 1.2, fuego: 0.8 }, weight: 0.2, minFloor: 70, ramp: ['#3d1427', '#63192e', '#8f2433', '#bb3a3a', '#dc5f48', '#f08a62'] },
};

export interface HiltDef {
  name: string;
  dur: number;
  /** Multiplies the time between blows. */
  swing: number;
  /** Adds to the chance of a critical blow. */
  crit: number;
  gold?: number;
  ramp: string[];
  weight: number;
  minFloor?: number;
}

export const HILTS: Record<HiltKey, HiltDef> = {
  madera: { name: 'madera', dur: 1, swing: 1, crit: 0, weight: 3, ramp: ['#4d3030', '#6b4535', '#8c5e3e', '#ae7b4c', '#cb9a63', '#e3bd88'] },
  cuero: { name: 'cuero', dur: 1, swing: 0.95, crit: 0, weight: 3, ramp: ['#1e1520', '#33212a', '#4d3030', '#6b4535', '#8c5e3e'] },
  hueso: { name: 'hueso', dur: 0.9, swing: 1, crit: 0.04, weight: 1, ramp: ['#6b5a59', '#8e7c74', '#b09f91', '#cfc1af', '#e8ddca', '#f8f2e4'] },
  hierro: { name: 'hierro', dur: 1.2, swing: 1.04, crit: 0, weight: 2, ramp: ['#2e2530', '#4a3c42', '#6b5a59', '#8e7c74', '#b09f91'] },
  oro: { name: 'oro', dur: 0.85, swing: 1, crit: 0.02, gold: 1.05, weight: 1, ramp: ['#7d4526', '#a96628', '#d08f34', '#ebb94f', '#f8dc84', '#fff4c6'] },
  elfica: { name: 'madera élfica', dur: 1.1, swing: 0.9, crit: 0.01, weight: 0.6, minFloor: 15, ramp: ['#1d3f33', '#2a573b', '#3f7343', '#5e8f4b', '#86ab5a', '#b3c873'] },
  mithril: { name: 'mithril', dur: 1.3, swing: 0.95, crit: 0.02, weight: 0.4, minFloor: 25, ramp: ['#303c55', '#5a8bc2', '#82b0da', '#b4d4ee', '#e1f0fb', '#fffaf0'] },
  dragon: { name: 'hueso de dragón', dur: 1.25, swing: 1, crit: 0.08, weight: 0.2, minFloor: 60, ramp: ['#73403f', '#9c5c4f', '#c47e64', '#e0a37f', '#f2c7a2', '#fbe3c8'] },
};

export interface CharmDef {
  name: string;
  /** Against what it does more (or less); anything else gets `base`. */
  base: number;
  vs: Partial<Record<Nature, number>>;
  /** Ice: ms a struck foe's next blow is delayed. */
  slow?: number;
  /** Blood: share of the damage that heals the wielder (nothing from what does not bleed). */
  leech?: number;
  /** Shadow: adds to the chance of a critical blow. */
  crit?: number;
  minFloor?: number;
  /** The glow on the blade. */
  glow: string;
}

export const CHARMS: Record<CharmKey, CharmDef> = {
  fuego: { name: 'fuego', base: 1.1, vs: { bestia: 1.25, nomuerto: 1.3, frio: 1.45, fuego: 0.5 }, glow: '#f08a62' },
  hielo: { name: 'hielo', base: 1.05, vs: { fuego: 1.45, frio: 0.5 }, slow: 250, glow: '#b4d4ee' },
  sangre: { name: 'sangre', base: 1, vs: {}, leech: 0.12, glow: '#bb3a3a' },
  veneno: { name: 'veneno', base: 1, vs: { bestia: 1.2, humano: 1.2 }, glow: '#86ab5a' },
  // fantasy
  rayo: { name: 'rayo', base: 1.1, vs: { coraza: 1.35, constructo: 1.35 }, slow: 150, glow: '#f8dc84', minFloor: 20 },
  luz: { name: 'luz', base: 1, vs: { nomuerto: 1.6, espectro: 1.6, arcano: 1.15 }, glow: '#fff4c6', minFloor: 20 },
  sombra: { name: 'sombra', base: 1.1, vs: { humano: 1.2, espectro: 0.7 }, crit: 0.06, glow: '#8556ad', minFloor: 30 },
};
/** What has no blood to drink nor body to poison. */
const BLOODLESS: Nature[] = ['nomuerto', 'espectro', 'constructo'];

/** A weapon's make-up. */
export interface Make {
  blade: BladeKey;
  hilt: HiltKey;
  charm?: CharmKey;
}

/** What each weapon is made of as drawn (no recolouring needed for these). */
export const DRAWN: Record<WeaponKind, Make> = {
  sword: { blade: 'acero', hilt: 'hierro' },
  shield: { blade: 'acero', hilt: 'cuero' },
  rapier: { blade: 'acero', hilt: 'oro' },
  daggers: { blade: 'acero', hilt: 'hierro' },
  mace: { blade: 'cristal', hilt: 'oro' },
};

/** Weapons whose drawing can show other materials (game/looks.ts: they have a parts mask). The paladin's is a
 *  PixelLab drawing without one: his weapon keeps its look and its make. */
export const RECOLORABLE: WeaponKind[] = ['sword', 'rapier', 'daggers', 'mace'];

/** The make of a weapon from the gear (the drawing's when the gear says nothing). */
export function makeOf(weapon: WeaponKind, gear: Partial<Make>): Make {
  const d = DRAWN[weapon];
  return { blade: gear.blade ?? d.blade, hilt: gear.hilt ?? d.hilt, ...(gear.charm !== undefined ? { charm: gear.charm } : {}) };
}

/** A weapon found or brought by a newcomer: weighted materials, maybe an enchantment (more often up the tower). */
export function rollMake(rng: Rng, weapon: WeaponKind, floor: number): Make {
  if (!RECOLORABLE.includes(weapon)) return { ...DRAWN[weapon] };
  const weighted = <K extends string>(table: Record<K, { weight: number; minFloor?: number }>, skip: K[] = []): K => {
    const keys = (Object.keys(table) as K[]).filter((k) => !skip.includes(k) && (table[k].minFloor ?? 0) <= floor);
    const bag = keys.flatMap((k) => Array.from({ length: Math.round(table[k].weight * 2) }, () => k));
    return pick(rng, bag);
  };
  const blade = weighted(BLADES);
  const hilt = weighted(HILTS, weapon === 'mace' ? ['cuero'] : []);
  const charmChance = Math.min(0.35, 0.12 + floor * 0.01);
  const charms = (Object.keys(CHARMS) as CharmKey[]).filter((k) => (CHARMS[k].minFloor ?? 0) <= floor);
  const charm = chance(rng, charmChance) ? pick(rng, charms) : undefined;
  return { blade, hilt, ...(charm !== undefined ? { charm } : {}) };
}

/** How much more (or less) a blow does against `foeKind`: the blade's material and the enchantment. */
export function effectiveness(make: Make, foeKind: string): number {
  const natures = FOE_NATURE[foeKind] ?? [];
  let m = 1;
  for (const n of natures) m *= BLADES[make.blade].vs[n] ?? 1;
  if (make.charm !== undefined) {
    const c = CHARMS[make.charm];
    const own = natures.map((n) => c.vs[n]).filter((v): v is number => v !== undefined);
    const poisonless = make.charm === 'veneno' && natures.some((n) => BLOODLESS.includes(n));
    // every nature counts (fire on a fiery beast: good on the beast, bad on the fire)
    m *= poisonless ? 1 : own.length > 0 ? own.reduce((x, y) => x * y, 1) : c.base;
  }
  return m;
}

/** Share of a blow that heals the wielder (blood, against what bleeds). */
export function leechOf(make: Make, foeKind: string): number {
  if (make.charm === undefined) return 0;
  const natures = FOE_NATURE[foeKind] ?? [];
  return natures.some((n) => BLOODLESS.includes(n)) ? 0 : (CHARMS[make.charm].leech ?? 0);
}

/** Whether any part is of a fantasy material or the enchantment is (for showing it off). */
export const isFantasy = (make: Make): boolean =>
  BLADES[make.blade].minFloor !== undefined || HILTS[make.hilt].minFloor !== undefined || (make.charm !== undefined && CHARMS[make.charm].minFloor !== undefined);

export const durabilityOf = (make: Make): number => BLADES[make.blade].dur * HILTS[make.hilt].dur;
export const goldOf = (make: Make): number => (BLADES[make.blade].gold ?? 1) * (HILTS[make.hilt].gold ?? 1);

/** How the weapon is said after its name: "de plata, empuñadura de cuero, de fuego" (the mace: "de cristal, mango
 *  de oro"). */
export function makeName(weapon: WeaponKind, make: Make): string {
  const head = `de ${BLADES[make.blade].name}`;
  const hilt = `${weapon === 'mace' ? 'mango' : 'empuñadura'} de ${HILTS[make.hilt].name}`;
  return `${head}, ${hilt}${make.charm !== undefined ? `, de ${CHARMS[make.charm].name}` : ''}`;
}
