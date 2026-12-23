import { ARMOURS, ARMOUR_COST, BLADE_COST, FANTASY, FORGE_GOLD, HILT_COST, MATS, MAT_ORDER, NATURE_MATS, SCRAP, type MatKey } from '@/data/crafting';
import { BLADES, FOE_NATURE, HILTS, RECOLORABLE, makeOf, type BladeKey, type HiltKey } from '@/data/materials';
import { RARITY_ORDER, basePower, itemScore, rollItem, type Item, type Slot } from '@/data/items';
import { GOOD_OF, put, sellPrice, worn } from './gear';
import { bought, priceOf } from './market';
import { chance, int, pick } from './rng';
import { BAG_SLOTS, MAT_STACK, bagUsed } from './survival';
import type { Adventurer, Battle, Foe, Mats, SimEvent } from './types';

// The smithy and what feeds it (docs/DISENO.md §7b, data/crafting). Foes leave raw materials by what they are; they
// stack in the bag (MAT_STACK a slot). In town the smith forges a weapon (blade + hilt, each of a material) or a
// piece of armour, for materials and gold; any piece in the bag can be broken down for some materials back. In farm
// mode the party forges on its own when it has the means and someone is badly equipped.

/** Chance a foe leaves materials (an elite always, more of them), and a fantasy one once its floor is reached. */
const MAT_CHANCE = 0.15;
const FANTASY_CHANCE = 0.02;
const ELITE_FANTASY_CHANCE = 0.12;
/** A forged piece is a little better than one found on the same floor, and better materials lift its rarity. */
const FORGE_POWER = 1.05;
/** Farm mode forges only when the purse holds this many times the smith's price. */
const AUTO_MARGIN = 3;

export const matsOf = (b: Battle, k: MatKey): number => b.mats[k] ?? 0;

/** How many more of `k` fit: what is left of its stack plus the free slots. */
export function matRoom(b: Battle, k: MatKey): number {
  const n = matsOf(b, k);
  return Math.max(0, Math.ceil(n / MAT_STACK) * MAT_STACK - n) + Math.max(0, BAG_SLOTS - bagUsed(b)) * MAT_STACK;
}

/** Put up to `n` of `k` in the bag; returns how many fit. */
export function addMats(b: Battle, k: MatKey, n: number): number {
  const got = Math.min(n, matRoom(b, k));
  if (got <= 0) return 0;
  b.mats[k] = matsOf(b, k) + got;
  return got;
}

function takeMats(b: Battle, cost: Mats): void {
  for (const [k, n] of Object.entries(cost) as [MatKey, number][]) {
    const left = matsOf(b, k) - n;
    if (left > 0) b.mats[k] = left;
    else delete b.mats[k];
  }
}

const hasMats = (b: Battle, cost: Mats): boolean => (Object.entries(cost) as [MatKey, number][]).every(([k, n]) => matsOf(b, k) >= n);

/** A foe fell: maybe it leaves materials of what it is made of. */
export function foeMats(b: Battle, foe: Foe, events: SimEvent[]): void {
  if (!foe.elite && !chance(b.lootRng, MAT_CHANCE)) return;
  const natures = FOE_NATURE[foe.kind] ?? ['humano'];
  const k = pick(b.lootRng, NATURE_MATS[pick(b.lootRng, natures)]);
  const got = addMats(b, k, foe.elite ? int(b.lootRng, 2, 4) : 1);
  if (got > 0 && foe.elite) events.push({ type: 'survival', what: 'errand', text: `Materiales: ${got} de ${MATS[k].name}.` });
  const fantasy = FANTASY.filter((m) => MATS[m].minFloor <= b.floor);
  if (fantasy.length > 0 && chance(b.lootRng, foe.elite ? ELITE_FANTASY_CHANCE : FANTASY_CHANCE)) {
    const f = pick(b.lootRng, fantasy);
    if (addMats(b, f, 1) > 0) events.push({ type: 'survival', what: 'errand', text: `¡Material raro: ${MATS[f].name}!` });
  }
}

// ── The smithy ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the smith asks for the work on a piece now. */
export const forgeGold = (b: Battle, slot: 'arma' | 'armadura'): number => priceOf(b, GOOD_OF[slot], FORGE_GOLD[slot]);

export const weaponCost = (blade: BladeKey, hilt: HiltKey): Mats =>
  blade === hilt ? { [blade]: BLADE_COST + HILT_COST } : { [blade]: BLADE_COST, [hilt]: HILT_COST };

/** Who can have a weapon forged: the living, but not a unique (they keep their own). */
export const canArm = (a: Adventurer): boolean => a.alive && a.unique === undefined;

/** Why a piece can't be forged now, or null when it can. */
export function forgeBlock(b: Battle, slot: 'arma' | 'armadura', cost: Mats): string | null {
  if (b.setting !== 'ciudad') return 'Solo en la ciudad.';
  if (!hasMats(b, cost)) return 'Faltan materiales.';
  if (b.gold < forgeGold(b, slot)) return 'Falta oro.';
  return null;
}

/** Better materials, a better piece: fantasy ones lift the rarity, as do rarely found ones. */
function boostOf(mats: MatKey[]): number {
  return mats.reduce((s, m) => s + (FANTASY.includes(m) ? 0.5 : ['plata', 'oro', 'obsidiana', 'cristal', 'acero'].includes(m) ? 0.12 : 0), 0);
}

function wear(b: Battle, a: Adventurer, it: Item, events: SimEvent[]): void {
  const off = put(a, it);
  if (off === null) return;
  if (bagUsed(b) < BAG_SLOTS) b.bag.push(off);
  else {
    // no room for what came off: the smith takes it for its worth
    const p = sellPrice(b, off);
    b.gold += p;
    events.push({ type: 'survival', what: 'errand', text: `El herrero se queda ${off.name} (+${p} de oro).` });
  }
}

/** Forge `who` a weapon of their kind, its blade and hilt of the materials chosen. Null when it can't be done. */
export function forgeWeapon(b: Battle, who: string, blade: BladeKey, hilt: HiltKey, events: SimEvent[]): Item | null {
  const a = b.party.find((x) => x.id === who);
  const cost = weaponCost(blade, hilt);
  if (a === undefined || !canArm(a) || forgeBlock(b, 'arma', cost) !== null) return null;
  const gold = forgeGold(b, 'arma');
  takeMats(b, cost);
  b.gold -= gold;
  bought(b, 'armas');
  const it = rollItem(b.lootRng, b.floor, 'arma', { weapon: a.weapon, boost: boostOf([blade, hilt]) });
  it.power = Math.round(it.power * FORGE_POWER);
  // the materials chosen (a weapon that can't be recoloured is drawn as it is, but its numbers still change)
  it.make = RECOLORABLE.includes(a.weapon) ? { blade, hilt } : { ...makeOf(a.weapon, {}), blade, hilt };
  it.maxDurability = Math.round(it.maxDurability * BLADES[blade].dur * HILTS[hilt].dur);
  it.durability = it.maxDurability;
  wear(b, a, it, events);
  events.push({ type: 'survival', what: 'errand', text: `El herrero forja ${it.name} de ${BLADES[blade].name} para ${a.isPlayer ? 'ti' : a.name} (−${gold} de oro).` });
  return it;
}

/** Forge `who` a piece of armour (data/crafting ARMOURS). Null when it can't be done. */
export function forgeArmour(b: Battle, who: string, recipe: string, events: SimEvent[]): Item | null {
  const a = b.party.find((x) => x.id === who);
  const r = ARMOURS.find((x) => x.key === recipe);
  if (a === undefined || !a.alive || r === undefined) return null;
  const cost: Mats = { [r.mat]: ARMOUR_COST };
  if (forgeBlock(b, 'armadura', cost) !== null) return null;
  const gold = forgeGold(b, 'armadura');
  takeMats(b, cost);
  b.gold -= gold;
  bought(b, 'armaduras');
  const it = rollItem(b.lootRng, b.floor, 'armadura', { boost: boostOf([r.mat]) });
  it.power = Math.round(it.power * FORGE_POWER * r.power);
  it.name = RARITY_ORDER.indexOf(it.rarity) >= 2 ? `${r.name} ${it.name.split(' ').slice(-2).join(' ')}` : r.name;
  wear(b, a, it, events);
  events.push({ type: 'survival', what: 'errand', text: `El herrero forja ${it.name} para ${a.isPlayer ? 'ti' : a.name} (−${gold} de oro).` });
  return it;
}

/** What breaking `it` down gives: its materials (a weapon's blade and hilt), more for a rarer piece. */
export function scrapOf(it: Item): Mats {
  const extra = Math.max(0, RARITY_ORDER.indexOf(it.rarity) - 1);
  const out: Mats = {};
  const add = (k: MatKey, n: number): void => {
    out[k] = (out[k] ?? 0) + n;
  };
  if (it.slot === 'arma' && it.make !== undefined) {
    add(it.make.blade, 2 + extra);
    add(it.make.hilt, 1);
  } else if (it.slot === 'armadura') {
    const r = ARMOURS.find((x) => it.name.startsWith(x.name));
    add(r?.mat ?? SCRAP.armadura[it.name.length % 2] ?? 'hierro', 2 + extra);
  } else add(SCRAP[it.slot][it.name.length % SCRAP[it.slot].length] ?? 'hierro', 1 + extra);
  return out;
}

/** Break a piece in the bag down for materials. False when it isn't there. */
export function dismantle(b: Battle, itemId: string, events: SimEvent[]): boolean {
  const it = b.bag.find((x) => x.id === itemId);
  if (it === undefined) return false;
  b.bag = b.bag.filter((x) => x.id !== itemId);
  const got = (Object.entries(scrapOf(it)) as [MatKey, number][]).map(([k, n]) => [k, addMats(b, k, n)] as const).filter(([, n]) => n > 0);
  events.push({ type: 'survival', what: 'errand', text: `Desmontas ${it.name}: ${got.length > 0 ? got.map(([k, n]) => `${n} de ${MATS[k].name}`).join(', ') : 'nada aprovechable'}.` });
  return true;
}

// ── Farm mode ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** In town, playing on its own: forge for whoever carries the weakest weapon or armour, when the materials and the
 *  purse allow and the new piece would clearly be better. */
export function autoForge(b: Battle, events: SimEvent[]): void {
  if (b.mode !== 'farm' || b.setting !== 'ciudad') return;
  const fresh = basePower(b.floor) * FORGE_POWER;
  const weakest = (slot: Slot): Adventurer | null => {
    const who = b.party.filter((a) => (slot === 'arma' ? canArm(a) : a.alive));
    who.sort((x, y) => score(x, slot) - score(y, slot));
    const a = who[0];
    return a !== undefined && score(a, slot) < fresh * 0.9 ? a : null;
  };
  const score = (a: Adventurer, slot: Slot): number => {
    const it = worn(a, slot);
    return it === null ? 0 : itemScore(it);
  };
  // the weapon: the hardest-hitting blade and the sturdiest hilt there is enough of
  const a = weakest('arma');
  if (a !== null && b.gold >= forgeGold(b, 'arma') * AUTO_MARGIN) {
    const blades = (Object.keys(BLADES) as BladeKey[]).filter((k) => matsOf(b, k) >= BLADE_COST).sort((x, y) => BLADES[y].dmg - BLADES[x].dmg);
    for (const blade of blades) {
      const hilts = (Object.keys(HILTS) as HiltKey[]).filter((k) => hasMats(b, weaponCost(blade, k))).sort((x, y) => HILTS[y].dur - HILTS[x].dur);
      const hilt = hilts[0];
      if (hilt !== undefined) {
        forgeWeapon(b, a.id, blade, hilt, events);
        break;
      }
    }
  }
  const d = weakest('armadura');
  if (d !== null && b.gold >= forgeGold(b, 'armadura') * AUTO_MARGIN) {
    const r = [...ARMOURS].sort((x, y) => y.power - x.power).find((x) => matsOf(b, x.mat) >= ARMOUR_COST);
    if (r !== undefined) forgeArmour(b, d.id, r.key, events);
  }
}

/** Every material there is, in the panel's order, with how many are carried. */
export const matList = (b: Battle): { key: MatKey; n: number }[] => MAT_ORDER.filter((k) => matsOf(b, k) > 0).map((k) => ({ key: k, n: matsOf(b, k) }));
