import { chance, pick, range } from './rng';
import type { Battle, SimEvent } from './types';

// Money (docs/DISENO.md §7c). Everything is priced in gold from one table of base prices (floor 1), raised up the
// tower by `floorScale`. On top, the market: each kind of good has an index (1 = its base price) that moves —
// buying a lot of something pushes its price up (inflation), selling a lot of it pushes it down (deflation), it
// drifts back day by day, and now and then something happens (a shortage, a good harvest). A shop buys from the party
// at a share of the price (SELL_SHARE), so selling is always worth less than buying.

export type Good = 'armas' | 'armaduras' | 'abalorios' | 'comida' | 'pociones' | 'herreria' | 'posada';
export type Market = Record<Good, number>;

export const GOOD_NAME: Record<Good, string> = {
  armas: 'Armas',
  armaduras: 'Armaduras',
  abalorios: 'Abalorios',
  comida: 'Comida',
  pociones: 'Pociones',
  herreria: 'Herrería',
  posada: 'Posada',
};

/** Base prices in gold on floor 1: a ration, a potion, a point of mending, a night at the inn (each). Equipment is
 *  priced by itself (data/items itemValue). */
export const BASE_PRICE = { comida: 2, pociones: 10, herreria: 0.5, posada: 6 } as const;
/** Prices up the tower: +15 % per floor. */
export const floorScale = (floor: number): number => 1 + (floor - 1) * 0.15;
/** What a shop pays for what it buys from the party: this share of its price. */
export const SELL_SHARE = 0.4;
/** How far an index can go, and how much one purchase / sale moves it. */
const LOW = 0.6;
const HIGH = 1.8;
const BUY_PUSH = 0.015;
const SELL_PUSH = 0.03;

export const freshMarket = (): Market => ({ armas: 1, armaduras: 1, abalorios: 1, comida: 1, pociones: 1, herreria: 1, posada: 1 });

const clampIndex = (v: number): number => Math.max(LOW, Math.min(HIGH, v));

/** What `good` costs now, from its floor-1 base. Never under 1. */
export function priceOf(b: Battle, good: Good, base: number): number {
  return Math.max(1, Math.round(base * floorScale(b.floor) * b.market[good]));
}

/** What a shop pays now for something worth `base` (equipment: its value). */
export function sellPriceOf(b: Battle, good: Good, base: number): number {
  return Math.max(1, Math.round(base * floorScale(b.floor) * b.market[good] * SELL_SHARE));
}

/** The party bought `n` of `good`: demand pushes it up. */
export function bought(b: Battle, good: Good, n = 1): void {
  b.market[good] = clampIndex(b.market[good] * Math.pow(1 + BUY_PUSH, n));
}

/** The party sold `n` of `good`: a glut pushes it down. */
export function sold(b: Battle, good: Good, n = 1): void {
  b.market[good] = clampIndex(b.market[good] * Math.pow(1 - SELL_PUSH, n));
}

const NEWS: { good: Good; mult: number; text: string }[] = [
  { good: 'armas', mult: 1.3, text: 'Escasea el hierro: las armas suben de precio.' },
  { good: 'armas', mult: 0.8, text: 'Llega una caravana de armeros: las armas bajan.' },
  { good: 'armaduras', mult: 1.25, text: 'Los herreros no dan abasto: las armaduras suben.' },
  { good: 'comida', mult: 0.75, text: 'Buena cosecha: la comida está barata.' },
  { good: 'comida', mult: 1.4, text: 'Mala cosecha: la comida está cara.' },
  { good: 'pociones', mult: 1.3, text: 'Falta la hierba de las pociones: suben de precio.' },
  { good: 'abalorios', mult: 0.8, text: 'Un buhonero vende abalorios a buen precio.' },
  { good: 'posada', mult: 1.3, text: 'Hay feria en la ciudad: las posadas van llenas y caras.' },
];

/** A new day: every price drifts a little and back towards its base; sometimes there is news. */
export function marketDay(b: Battle, events: SimEvent[]): void {
  for (const g of Object.keys(b.market) as Good[]) {
    const v = b.market[g];
    b.market[g] = clampIndex(v + (1 - v) * 0.25 + range(b.lootRng, -0.06, 0.06));
  }
  if (chance(b.lootRng, 0.3)) {
    const n = pick(b.lootRng, NEWS);
    b.market[n.good] = clampIndex(b.market[n.good] * n.mult);
    events.push({ type: 'survival', what: 'errand', text: n.text });
  }
}
