import { WEAPONS } from '@/data/weapons';
import { ACTIVES, RARITIES, itemScore, itemValue, rollItem, type ActiveKey, type Item, type PassiveKey, type Slot } from '@/data/items';
import { makeOf } from '@/data/materials';
import { bought, priceOf, sellPriceOf, sold, type Good } from './market';
import { chance, pick } from './rng';
import { BAG_SLOTS, bagUsed } from './survival';
import type { Adventurer, Battle, Foe, Gear, SimEvent } from './types';

// Equipment on the move (docs/DISENO.md §7): what falls from monsters goes in the bag (if there is room); the party
// puts on what is better on its own, the piece taken off goes in the bag; in town the shop buys what is left over
// (at a share of its price) and sells what someone lacks, if the purse is well off. Rarity, bonuses and abilities
// change the numbers (sim/stats), the odds and the blows (sim/battle), never the drawing — the weapon's materials do.

/** Chance a monster leaves a piece of equipment (an elite, much more and better). */
const DROP_CHANCE = 0.01;
const ELITE_DROP_CHANCE = 0.2;
/** The shop sells someone a piece they lack only when the purse holds this many times its price. */
const SHOP_MARGIN = 5;

export const GOOD_OF: Record<Slot, Good> = { arma: 'armas', armadura: 'armaduras', abalorio: 'abalorios' };
const alive = (b: Battle): Adventurer[] => b.party.filter((a) => a.alive);

/** The weapon as an item (to compare it, or to put it in the bag). */
export function weaponItem(a: Adventurer): Item {
  const g = a.gear;
  const m = makeOf(a.weapon, g);
  return {
    id: `w-${a.id}`,
    slot: 'arma',
    name: g.name ?? WEAPONS[a.weapon].name,
    rarity: g.rarity ?? 'comun',
    power: g.power,
    durability: g.durability,
    maxDurability: g.maxDurability,
    affixes: g.affixes ?? {},
    ...(g.passive !== undefined ? { passive: g.passive } : {}),
    ...(g.active !== undefined ? { active: g.active } : {}),
    weapon: a.weapon,
    make: m,
  };
}

function gearOf(it: Item): Gear {
  return {
    power: it.power,
    durability: it.durability,
    maxDurability: it.maxDurability,
    name: it.name,
    rarity: it.rarity,
    affixes: { ...it.affixes },
    ...(it.passive !== undefined ? { passive: it.passive } : {}),
    ...(it.active !== undefined ? { active: it.active } : {}),
    ...(it.make !== undefined ? { blade: it.make.blade, hilt: it.make.hilt, ...(it.make.charm !== undefined ? { charm: it.make.charm } : {}) } : {}),
  };
}

/** What `a` wears in a slot (null when nothing). */
export function worn(a: Adventurer, slot: Slot): Item | null {
  if (slot === 'arma') return weaponItem(a);
  return (slot === 'armadura' ? a.armor : a.trinket) ?? null;
}

/** Everything `a` wears. */
export function wornItems(a: Adventurer): Item[] {
  return [weaponItem(a), ...(a.armor !== undefined ? [a.armor] : []), ...(a.trinket !== undefined ? [a.trinket] : [])];
}

export const passivesOf = (a: Adventurer): Set<PassiveKey> =>
  new Set([a.gear.passive, a.armor?.passive, a.trinket?.passive].filter((p): p is PassiveKey => p !== undefined));
export const activesOf = (a: Adventurer): ActiveKey[] => [a.gear.active, a.armor?.active, a.trinket?.active].filter((p): p is ActiveKey => p !== undefined);

/** Whether `a` can use `it` (a weapon only of their own kind: the weapon makes who they are). */
export const fits = (a: Adventurer, it: Item): boolean => it.slot !== 'arma' || it.weapon === a.weapon;

/** Put `it` on `a`; returns what came off (if it is worth keeping). */
export function put(a: Adventurer, it: Item): Item | null {
  const before = worn(a, it.slot);
  // the weapon a character comes with (no name of its own) has no worth: it is not kept
  const plain = it.slot === 'arma' && a.gear.name === undefined;
  if (it.slot === 'arma') a.gear = gearOf(it);
  else if (it.slot === 'armadura') a.armor = it;
  else a.trinket = it;
  return before !== null && !plain ? before : null;
}

/** Put on whatever in the bag is better than what someone wears; what comes off goes back in the bag. */
export function autoEquip(b: Battle, events: SimEvent[]): void {
  for (const it of [...b.bag]) {
    let best: Adventurer | null = null;
    let gain = 1.05;
    for (const a of alive(b)) {
      if (a.unique !== undefined && it.slot === 'arma') continue; // a unique keeps their own weapon
      if (!fits(a, it)) continue;
      const now = worn(a, it.slot);
      const g = now === null ? Number.POSITIVE_INFINITY : itemScore(it) / Math.max(1, itemScore(now));
      if (g > gain) {
        gain = g;
        best = a;
      }
    }
    if (best === null) continue;
    b.bag = b.bag.filter((x) => x.id !== it.id);
    const off = put(best, it);
    if (off !== null) b.bag.push(off);
    events.push({ type: 'survival', what: 'errand', text: `${best.isPlayer ? 'Te equipas' : `${best.name} se equipa`}: ${it.name} (${RARITIES[it.rarity].name}).` });
  }
}

/** A monster fell: maybe it leaves something (better from elites). Into the bag if it fits. */
export function dropLoot(b: Battle, foe: Foe, events: SimEvent[]): void {
  if (!chance(b.lootRng, foe.elite ? ELITE_DROP_CHANCE : DROP_CHANCE)) return;
  const slot: Slot = pick(b.lootRng, ['arma', 'arma', 'armadura', 'abalorio'] as Slot[]);
  // weapons of the kinds the party carries
  const kinds = alive(b).map((a) => a.weapon);
  const it = rollItem(b.lootRng, b.floor, slot, { weapon: pick(b.lootRng, kinds.length > 0 ? kinds : ['sword']), boost: foe.elite ? 0.3 : 0 });
  if (bagUsed(b) >= BAG_SLOTS) {
    events.push({ type: 'survival', what: 'errand', text: `Queda ${it.name} en el suelo: la bolsa está llena.` });
    return;
  }
  b.bag.push(it);
  events.push({ type: 'survival', what: 'errand', text: `Botín: ${it.name}.` });
  autoEquip(b, events);
}

/** What the shop pays for a piece now. */
export const sellPrice = (b: Battle, it: Item): number => Math.round(sellPriceOf(b, GOOD_OF[it.slot], itemValue(it)) * (0.4 + 0.6 * (it.durability / Math.max(1, it.maxDurability))));
/** What the shop asks for a new piece now. */
export const buyPrice = (b: Battle, it: Item): number => priceOf(b, GOOD_OF[it.slot], itemValue(it));

/** In town: sell what nobody wears (each sale of a kind lowers its price), and buy armour or a trinket for whoever
 *  lacks one if the purse can spare it (each purchase raises it). */
export function trade(b: Battle, events: SimEvent[]): void {
  autoEquip(b, events);
  let earned = 0;
  for (const it of b.bag) {
    const p = sellPrice(b, it);
    earned += p;
    b.gold += p;
    sold(b, GOOD_OF[it.slot]);
  }
  if (b.bag.length > 0) events.push({ type: 'survival', what: 'errand', text: `Vendéis ${b.bag.length} ${b.bag.length === 1 ? 'pieza' : 'piezas'} (+${earned} de oro).` });
  b.bag = [];
  for (const a of alive(b)) {
    for (const slot of ['armadura', 'abalorio'] as const) {
      if (worn(a, slot) !== null) continue;
      const it = rollItem(b.lootRng, b.floor, slot, { rarity: chance(b.lootRng, 0.25) ? 'pococomun' : 'comun' });
      const price = buyPrice(b, it);
      if (b.gold < price * SHOP_MARGIN) continue;
      b.gold -= price;
      bought(b, GOOD_OF[slot]);
      put(a, it);
      events.push({ type: 'survival', what: 'errand', text: `${a.isPlayer ? 'Compras' : `${a.name} compra`} ${it.name} (−${price} de oro).` });
    }
  }
}

/** The worn active abilities, every so many blows. */
export function activeDue(a: Adventurer): ActiveKey[] {
  const act = activesOf(a);
  if (act.length === 0) return [];
  a.activeCharge = (a.activeCharge ?? 0) + 1;
  return act.filter((k) => (a.activeCharge ?? 0) % ACTIVES[k].every === 0);
}
