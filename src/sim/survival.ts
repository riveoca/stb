import { chance } from './rng';
import { isNight } from './battle';
import type { Adventurer, Battle, Foe, SimEvent } from './types';

// Survival in the background (docs/DISENO.md §4d): food, sanity, fatigue and morale. None of them kills by itself:
// they make the party weaker or steadier, and change who wants to join. The party looks after them on its own
// (buys food in town, rests there), so they shape the run without asking for clicks.

/** Rations the party carries at most, and what one costs in town (more up the tower). */
export const MAX_FOOD = 12;
export const foodPrice = (floor: number): number => 2 + Math.floor(floor / 2);
/** Ms in the field per meal: the whole party eats one ration per MEAL_MS per five people. */
export const MEAL_MS = 60_000;
/** Chance a downed foe leaves something to eat. */
const FORAGE_CHANCE = 0.08;

/** Sanity: stress (0…100) per adventurer. */
const STRESS = { death: 20, cowardDeath: 35, elite: 6, nightWave: 2, lowLife: 5, hungryPerMeal: 3 } as const;
/** Over this, worried (a little weaker); over BREAKING, they may freeze for a blow. */
export const UNEASY = 60;
export const BREAKING = 85;
/** Fatigue (0…100) per adventurer, gained per wave fought. */
const FATIGUE_PER_WAVE = 2;
export const TIRED = 40;
/** Morale (0…100) of the whole party. */
export const START_MORALE = 60;
const MORALE = { wave: 2, elite: 4, levelUp: 1, death: -15, retreat: -8, hungryPerMeal: -2 } as const;
export const HIGH_MORALE = 75;
export const LOW_MORALE = 30;
/** In town, every second: stress and fatigue go down, morale drifts back to its start. */
const TOWN_REST = { stress: 0.6, fatigue: 2, morale: 0.2 } as const;

const clamp = (v: number): number => Math.max(0, Math.min(100, v));
const alive = (b: Battle): Adventurer[] => b.party.filter((a) => a.alive);

export type Level = 'bien' | 'regular' | 'mal';

/** How each factor stands, for the bar: good, so-so, bad. */
export function levels(b: Battle): { food: Level; mind: Level; rest: Level; morale: Level } {
  const party = alive(b);
  const worst = (k: 'stress' | 'fatigue'): number => party.reduce((m, a) => Math.max(m, a[k] ?? 0), 0);
  const stress = worst('stress');
  const fatigue = worst('fatigue');
  return {
    food: b.food <= 0 ? 'mal' : b.food < 3 ? 'regular' : 'bien',
    mind: stress >= BREAKING ? 'mal' : stress >= UNEASY ? 'regular' : 'bien',
    rest: fatigue >= 80 ? 'mal' : fatigue >= TIRED ? 'regular' : 'bien',
    morale: b.morale <= LOW_MORALE ? 'mal' : b.morale < HIGH_MORALE - 20 ? 'regular' : 'bien',
  };
}

function stress(b: Battle, a: Adventurer, amount: number): void {
  const k = amount > 0 && b.morale <= LOW_MORALE ? 1.5 : 1;
  a.stress = clamp((a.stress ?? 0) + amount * k);
}

function morale(b: Battle, amount: number): void {
  b.morale = clamp(b.morale + amount);
}

/** In town: buy rations up to MAX_FOOD with what gold there is. */
export function buyFood(b: Battle): number {
  const price = foodPrice(b.floor);
  const want = Math.max(0, Math.ceil(MAX_FOOD - b.food));
  const n = Math.min(want, Math.floor(b.gold / price));
  b.food += n;
  b.gold -= n * price;
  return n;
}

/** One step of time. */
export function tickSurvival(b: Battle, events: SimEvent[], tick: number): void {
  if (b.setting === 'ciudad') {
    const s = tick / 1000;
    for (const a of b.party) {
      a.stress = clamp((a.stress ?? 0) - TOWN_REST.stress * s);
      a.fatigue = clamp((a.fatigue ?? 0) - TOWN_REST.fatigue * s);
    }
    b.morale += Math.sign(START_MORALE - b.morale) * Math.min(Math.abs(START_MORALE - b.morale), TOWN_REST.morale * s);
    if (b.food < MAX_FOOD && b.gold >= foodPrice(b.floor)) {
      const n = buyFood(b);
      if (n > 0) events.push({ type: 'survival', what: 'fed', text: `Compráis ${n} raciones.` });
    }
    return;
  }
  b.mealIn -= tick;
  if (b.mealIn > 0) return;
  b.mealIn = MEAL_MS;
  const eaters = alive(b).length;
  if (eaters === 0) return;
  const before = b.food;
  b.food = Math.max(0, b.food - eaters / 5);
  if (b.food > 0) return;
  // hungry: no food left
  if (before > 0) events.push({ type: 'survival', what: 'hungry', text: 'Se acaba la comida: el grupo pasa hambre.' });
  morale(b, MORALE.hungryPerMeal);
  for (const a of alive(b)) stress(b, a, STRESS.hungryPerMeal);
}

/** A wave begins: night and elites wear on the nerves; every wave tires. */
export function survivalWave(b: Battle, foes: Foe[]): void {
  for (const a of alive(b)) {
    a.fatigue = clamp((a.fatigue ?? 0) + FATIGUE_PER_WAVE);
    if (isNight(b)) stress(b, a, STRESS.nightWave);
    if (foes.some((f) => f.elite)) stress(b, a, STRESS.elite);
  }
}

export function survivalWaveCleared(b: Battle): void {
  morale(b, MORALE.wave);
}

export function survivalFoeDown(b: Battle, foe: Foe, events: SimEvent[]): void {
  if (foe.elite) morale(b, MORALE.elite);
  if (b.food < MAX_FOOD && chance(b.aspRng, FORAGE_CHANCE)) {
    b.food = Math.min(MAX_FOOD, b.food + 1);
    if (b.food <= 1) events.push({ type: 'survival', what: 'fed', text: 'Algo para comer entre los restos.' });
  }
}

export function survivalLevelUp(b: Battle): void {
  morale(b, MORALE.levelUp);
}

/** Someone fell: everyone takes it hard, cowards most. */
export function survivalDeath(b: Battle, events: SimEvent[]): void {
  morale(b, MORALE.death);
  for (const a of alive(b)) {
    const was = a.stress ?? 0;
    stress(b, a, a.traits.includes('coward') ? STRESS.cowardDeath : STRESS.death);
    if (was < BREAKING && (a.stress ?? 0) >= BREAKING) events.push({ type: 'survival', what: 'breaking', who: a.id, text: `${a.name} está al borde de la locura.` });
  }
}

export function survivalRetreat(b: Battle): void {
  morale(b, MORALE.retreat);
}

/** Hit hard: life falls under a quarter. */
export function survivalLowLife(b: Battle, a: Adventurer): void {
  stress(b, a, STRESS.lowLife);
}

/** Multipliers on a blow: hunger, nerves and morale. */
export function atkMult(b: Battle, a: Adventurer): number {
  let m = 1;
  if (b.food <= 0) m *= 0.85;
  if ((a.stress ?? 0) >= UNEASY) m *= 0.92;
  if (b.morale >= HIGH_MORALE) m *= 1.05;
  else if (b.morale <= LOW_MORALE) m *= 0.95;
  return m;
}

/** Tired arms swing slower (up to ×1.3 when spent). */
export function swingMult(a: Adventurer): number {
  return 1 + Math.max(0, (a.fatigue ?? 0) - TIRED) / 200;
}

/** Tired legs dodge less (half when spent). */
export function dodgeMult(a: Adventurer): number {
  return 1 - (a.fatigue ?? 0) / 200;
}

/** Near breaking, someone may freeze instead of striking (up to one blow in five). */
export function falters(b: Battle, a: Adventurer): boolean {
  const s = a.stress ?? 0;
  return s >= BREAKING && chance(b.rng, (s - 60) / 200);
}

/** Morale changes who wants to join: how often someone turns up, and how long they wait. */
export function moraleDraw(b: Battle): number {
  return b.morale >= HIGH_MORALE ? 1.25 : b.morale <= LOW_MORALE ? 0.5 : 1;
}
