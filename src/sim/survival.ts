import { chance, pick } from './rng';
import { isNight } from './battle';
import { BASE_PRICE, bought, floorScale, priceOf } from './market';
import type { Adventurer, Battle, Foe, SimEvent } from './types';

// Survival in the background (docs/DISENO.md §4d): food, sanity, fatigue and morale. None of them kills by itself:
// they make the party weaker or steadier, and change who wants to join. The party looks after them on its own
// (buys food in town, rests there), so they shape the run without asking for clicks. Everything in town is paid for:
// meals at the tavern, the smith's repairs, potions, rations; what the party carries goes in a bag of BAG_SLOTS.

/** The bag: no weight, but BAG_SLOTS slots. Rations and potions stack (FOOD_STACK, POTION_STACK a slot); each
 *  piece of equipment takes a slot of its own. What the party stocks up to: MAX_FOOD rations, POTION_STOCK potions. */
export const BAG_SLOTS = 20;
export const FOOD_STACK = 10;
export const POTION_STACK = 5;
/** Raw materials (sim/forge) stack MAT_STACK of a kind a slot. */
export const MAT_STACK = 10;
export const MAX_FOOD = 20;
export const POTION_STOCK = 5;
/** Prices in town, from the market (sim/market): a ration, a potion, a point of the smith's mending. */
export const foodPrice = (b: Battle): number => priceOf(b, 'comida', BASE_PRICE.comida);
export const potionPrice = (b: Battle): number => priceOf(b, 'pociones', BASE_PRICE.pociones);
export const repairPrice = (b: Battle): number => Math.max(0.1, BASE_PRICE.herreria * floorScale(b.floor) * b.market.herreria);
/** Slots the bag has taken. */
export const bagUsed = (b: Battle): number =>
  Math.ceil(b.food / FOOD_STACK) + Math.ceil(b.potions / POTION_STACK) + b.bag.length + Object.values(b.mats ?? {}).reduce((s, n) => s + Math.ceil((n ?? 0) / MAT_STACK), 0);
const bagRoom = (b: Battle): number => Math.max(0, BAG_SLOTS - bagUsed(b));
/** How many more rations / potions fit: what is left of the current stack plus the free slots. */
export const foodRoom = (b: Battle): number => Math.max(0, (Math.ceil(b.food / FOOD_STACK) * FOOD_STACK - b.food) + bagRoom(b) * FOOD_STACK);
export const potionRoom = (b: Battle): number => Math.max(0, (Math.ceil(b.potions / POTION_STACK) * POTION_STACK - b.potions) + bagRoom(b) * POTION_STACK);
/** When the party heads back to town on its own: spent, breaking, or with broken gear or no food. */
export const HOME_TRIP_MS = 30_000;
export const HOME_ASK_MS = 180_000;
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
const FATIGUE_PER_WAVE = 0.35;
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

/** In town: buy rations up to MAX_FOOD (and what fits in the bag) with what gold there is. */
export function buyFood(b: Battle): number {
  const price = foodPrice(b);
  const want = Math.max(0, Math.min(Math.ceil(MAX_FOOD - b.food), Math.floor(foodRoom(b))));
  const n = Math.min(want, Math.floor(b.gold / price));
  b.food += n;
  b.gold -= n * price;
  if (n > 0) bought(b, 'comida', n / 5);
  return n;
}

/** Whether the party should head back to town (and why, as they would say it); null to keep going. */
export function homeReason(b: Battle): string | null {
  const party = alive(b);
  // (broken gear or an empty bag are only worth the trip if there is gold to mend or buy with)
  if (party.some((a) => a.gear.durability <= 0) && b.gold >= repairPrice(b) * 20) return 'Hay armas rotas';
  if (party.some((a) => (a.fatigue ?? 0) >= 80)) return 'El grupo está agotado';
  if (party.some((a) => (a.stress ?? 0) >= BREAKING)) return 'Los nervios están al límite';
  if (b.food <= 0 && b.gold >= foodPrice(b) * 3) return 'No queda comida';
  return null;
}

/** On arriving in town: the smith mends what the purse allows, and potions are bought up to POTION_STOCK. */
export function townErrands(b: Battle, events: SimEvent[]): void {
  const per = repairPrice(b);
  let spent = 0;
  for (const a of alive(b)) {
    for (const g of [a.gear, a.armor, a.trinket]) {
      if (g === undefined) continue;
      const missing = g.maxDurability - g.durability;
      const pts = Math.min(missing, Math.floor(b.gold / per));
      if (pts <= 0) continue;
      const cost = Math.ceil(pts * per);
      g.durability += pts;
      b.gold -= cost;
      spent += cost;
    }
  }
  if (spent > 0) {
    bought(b, 'herreria', spent / 50);
    events.push({ type: 'survival', what: 'errand', text: `La herrería repara el equipo (−${spent} de oro).` });
  }
  const pp = potionPrice(b);
  const n = Math.max(0, Math.min(POTION_STOCK - b.potions, potionRoom(b), Math.floor(b.gold / pp)));
  if (n > 0) {
    b.potions += n;
    b.gold -= n * pp;
    bought(b, 'pociones', n);
    events.push({ type: 'survival', what: 'errand', text: `Compráis ${n} ${n === 1 ? 'poción' : 'pociones'} (−${n * pp} de oro).` });
  }
}

/** A good moment that lifts spirits: in town a feast (paid), in the field the sky or a find. */
function cheer(b: Battle, events: SimEvent[]): void {
  const party = alive(b);
  const lift = (m: number, stressDown: number, fatigueDown: number, text: string): void => {
    morale(b, m);
    for (const a of party) {
      a.stress = clamp((a.stress ?? 0) - stressDown);
      a.fatigue = clamp((a.fatigue ?? 0) - fatigueDown);
    }
    events.push({ type: 'survival', what: 'cheer', text });
  };
  if (b.setting === 'ciudad') {
    const cost = foodPrice(b) * 3 * party.length;
    if (b.morale < 85 && b.gold >= cost && chance(b.aspRng, 0.3)) {
      b.gold -= cost;
      lift(12, 10, 0, `Un buen banquete en la taberna levanta el ánimo (−${cost} de oro).`);
    }
    return;
  }
  if (isNight(b)) {
    if (chance(b.aspRng, 0.08)) lift(10, 8, 0, 'Una aurora ilumina el cielo: el grupo se queda mirándola en silencio.');
    else if (chance(b.aspRng, 0.06)) lift(6, 4, 0, 'Canciones junto a la hoguera: por un rato se olvida la guerra.');
    return;
  }
  if (chance(b.aspRng, 0.05)) {
    const [text, m, st, fa] = pick(b.aspRng, [
      ['Un manantial de agua clara: el grupo bebe y se refresca.', 5, 2, 12],
      ['Un arcoíris sobre el campo: alguien lo toma por buena señal.', 6, 4, 0],
      ['Un árbol cargado de fruta madura: comida y risas.', 5, 3, 4],
    ] as const);
    lift(m, st, fa, text);
    if (text.includes('fruta') && foodRoom(b) >= 1) b.food = Math.min(MAX_FOOD, b.food + 1);
  }
}

/** Dawn after a night out: a little lift. */
export function survivalDawn(b: Battle, events: SimEvent[]): void {
  if (b.setting !== 'campo') return;
  morale(b, 4);
  events.push({ type: 'survival', what: 'cheer', text: 'Amanece: el grupo recupera el ánimo.' });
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
    if (b.food < MAX_FOOD && b.gold >= foodPrice(b)) {
      const n = buyFood(b);
      if (n > 0) events.push({ type: 'survival', what: 'fed', text: `Compráis ${n} ${n === 1 ? 'ración' : 'raciones'}.` });
    }
    // meals in town are at the tavern, paid in gold (from the bag if the purse is empty)
    b.mealIn -= tick;
    if (b.mealIn > 0) return;
    b.mealIn = MEAL_MS;
    const eaters = alive(b).length;
    const bill = Math.ceil((foodPrice(b) * eaters) / 5);
    if (b.gold >= bill) b.gold -= bill;
    else b.food = Math.max(0, b.food - eaters / 5);
    cheer(b, events);
    return;
  }
  b.mealIn -= tick;
  if (b.mealIn > 0) return;
  b.mealIn = MEAL_MS;
  const eaters = alive(b).length;
  if (eaters === 0) return;
  cheer(b, events);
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
  if (b.food < MAX_FOOD && foodRoom(b) >= 1 && chance(b.aspRng, FORAGE_CHANCE)) {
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
