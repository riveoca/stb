import { BIOME_FOES, biomesOf } from '@/data/biomes';
import { MATS, NATURE_MATS, type MatKey } from '@/data/crafting';
import { FOE_BASE, FOE_GROWTH } from '@/data/foes';
import { RARITIES, rollItem, type Rarity, type Slot } from '@/data/items';
import { FOE_NATURE } from '@/data/materials';
import { gainXp } from './battle';
import { addMats, matsOf } from './forge';
import { autoEquip } from './gear';
import { chance, int, next, pick } from './rng';
import { BAG_SLOTS, bagUsed } from './survival';
import type { Battle, Foe, Mats, Quest, QuestKind, SimEvent } from './types';

// The town's board (docs/DISENO.md §6): a few jobs that change every dawn. Taken ones (up to MAX_TAKEN) count what
// the party does out in the fields — the monsters it kills, the waves it clears, the rare ones, the places it finds,
// the materials it brings — and are paid in town when done: gold, experience for the living, sometimes materials or
// a piece of equipment. In farm mode the party takes them on its own; in active mode the player picks them.

export const MAX_TAKEN = 3;
/** Jobs on the board after each dawn (besides the taken ones). */
const OFFERS = 4;

const KINDS: [QuestKind, number][] = [
  ['caza', 3],
  ['oleadas', 2],
  ['materiales', 2],
  ['elite', 1],
  ['lugar', 1],
];

/** What a foe of the zone is worth, to price the jobs from. */
const foeWorth = (b: Battle, k: 'xp' | 'gold'): number => FOE_BASE[k] * Math.pow(FOE_GROWTH[k], Math.max(0, b.zoneLevel - 1));

function rollKind(b: Battle): QuestKind {
  let x = next(b.questRng) * KINDS.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of KINDS) {
    x -= w;
    if (x <= 0) return k;
  }
  return 'caza';
}

/** A new job for the board, priced by the floor. */
export function rollQuest(b: Battle): Quest {
  const r = b.questRng;
  const foes = biomesOf(b.floor).flatMap((x) => BIOME_FOES[x]);
  const kind = rollKind(b);
  const id = `q-${Math.floor(next(r) * 2 ** 31).toString(36)}`;
  // what it takes, against a foe's worth: «effort» in foes killed
  let q: Pick<Quest, 'text' | 'need' | 'foe' | 'mat'>;
  let effort: number;
  switch (kind) {
    case 'caza': {
      const f = pick(r, foes);
      const need = int(r, 6, 14);
      q = { text: `Caza ${need}: ${f.name}`, need, foe: f.key };
      effort = need * 1.6;
      break;
    }
    case 'oleadas': {
      const need = int(r, 5, 12);
      q = { text: `Despeja ${need} oleadas en el campo`, need };
      effort = need * 2.5;
      break;
    }
    case 'elite': {
      const need = int(r, 1, 3);
      q = { text: `Abate ${need} ${need === 1 ? 'monstruo raro' : 'monstruos raros'}`, need };
      effort = need * 10;
      break;
    }
    case 'materiales': {
      const f = pick(r, foes);
      const m: MatKey = pick(r, NATURE_MATS[pick(r, FOE_NATURE[f.key] ?? (['humano'] as const))]);
      const need = int(r, 4, 9);
      q = { text: `Trae ${need} de ${MATS[m].name}`, need, mat: m };
      effort = need * 4;
      break;
    }
    case 'lugar': {
      const need = int(r, 1, 2);
      q = { text: need === 1 ? 'Descubre un lugar nuevo' : `Descubre ${need} lugares nuevos`, need };
      effort = need * 12;
      break;
    }
  }
  const reward: Quest['reward'] = {
    gold: Math.round(foeWorth(b, 'gold') * effort * 2),
    xp: Math.round(foeWorth(b, 'xp') * effort * 0.8),
  };
  if (kind !== 'materiales' && chance(r, 0.35)) {
    const m: MatKey = pick(r, ['hierro', 'acero', 'cuero', 'madera', 'hueso', 'plata', 'cristal']);
    reward.mats = { [m]: int(r, 2, 5) };
  }
  if (chance(r, 0.25)) reward.item = effort >= 20 && chance(r, 0.4) ? 'raro' : 'pococomun';
  return { id, kind, ...q, done: 0, reward, taken: false };
}

/** A new dawn: the board's untaken jobs are replaced. */
export function freshBoard(b: Battle): void {
  b.quests = b.quests.filter((q) => q.taken);
  for (let i = 0; i < OFFERS; i++) b.quests.push(rollQuest(b));
}

export const taken = (b: Battle): Quest[] => b.quests.filter((q) => q.taken);

/** How far a job is: gathering counts what is in the bag (it is handed over when paid). */
export const progress = (b: Battle, q: Quest): number => Math.min(q.need, q.kind === 'materiales' && q.mat !== undefined ? matsOf(b, q.mat) : q.done);
export const ready = (b: Battle, q: Quest): boolean => q.taken && progress(b, q) >= q.need;

/** Take a job from the board (in town, up to MAX_TAKEN). */
export function takeQuest(b: Battle, id: string): boolean {
  const q = b.quests.find((x) => x.id === id);
  if (q === undefined || q.taken || b.setting !== 'ciudad' || taken(b).length >= MAX_TAKEN) return false;
  q.taken = true;
  return true;
}

/** Give a taken job up: it is gone (not back on the board). */
export function dropQuest(b: Battle, id: string): boolean {
  const before = b.quests.length;
  b.quests = b.quests.filter((x) => !(x.id === id && x.taken));
  return b.quests.length < before;
}

function count(b: Battle, kind: QuestKind, match: (q: Quest) => boolean = () => true): void {
  for (const q of b.quests) if (q.taken && q.kind === kind && q.done < q.need && match(q)) q.done++;
}

/** Out in the fields: a foe fell, a wave was cleared, a place was found. */
export function questsFoeDown(b: Battle, foe: Foe): void {
  count(b, 'caza', (q) => q.foe === foe.kind);
  if (foe.elite) count(b, 'elite');
}
export const questsWave = (b: Battle): void => count(b, 'oleadas');
export const questsPlace = (b: Battle): void => count(b, 'lugar');

/** In town: pay what is done. */
export function cashQuests(b: Battle, events: SimEvent[]): void {
  for (const q of b.quests.filter((x) => ready(b, x))) {
    if (q.kind === 'materiales' && q.mat !== undefined) {
      const left = matsOf(b, q.mat) - q.need;
      if (left > 0) b.mats[q.mat] = left;
      else delete b.mats[q.mat];
    }
    b.quests = b.quests.filter((x) => x.id !== q.id);
    b.gold += q.reward.gold;
    const alive = b.party.filter((a) => a.alive);
    for (const a of alive) gainXp(a, q.reward.xp / Math.max(1, alive.length), events);
    const extra: string[] = [];
    for (const [k, n] of Object.entries(q.reward.mats ?? {}) as [MatKey, number][]) {
      const got = addMats(b, k, n);
      if (got > 0) extra.push(`${got} de ${MATS[k].name}`);
    }
    if (q.reward.item !== undefined) extra.push(giveItem(b, q.reward.item, events));
    events.push({ type: 'survival', what: 'errand', text: `Misión cumplida: ${q.text} (+${q.reward.gold} de oro${extra.length > 0 ? `, ${extra.join(', ')}` : ''}).` });
  }
}

function giveItem(b: Battle, rarity: Rarity, events: SimEvent[]): string {
  const kinds = b.party.filter((a) => a.alive).map((a) => a.weapon);
  const slot: Slot = pick(b.questRng, ['arma', 'armadura', 'abalorio'] as Slot[]);
  const it = rollItem(b.questRng, b.floor, slot, { rarity, weapon: pick(b.questRng, kinds.length > 0 ? kinds : ['sword']) });
  if (bagUsed(b) >= BAG_SLOTS) {
    b.gold += Math.round(10 * RARITIES[rarity].value);
    return `oro en vez de ${it.name} (bolsa llena)`;
  }
  b.bag.push(it);
  autoEquip(b, events);
  return it.name;
}

/** Farm mode, in town: take the best-paid jobs while there is room. */
export function autoTake(b: Battle): void {
  if (b.mode !== 'farm' || b.setting !== 'ciudad') return;
  const offers = b.quests.filter((q) => !q.taken).sort((x, y) => y.reward.gold - x.reward.gold);
  for (const q of offers) if (!takeQuest(b, q.id)) break;
}

/** What a reward says, for the panel. */
export function rewardText(r: Quest['reward']): string {
  const parts = [`${r.gold} oro`, `${r.xp} XP`];
  for (const [k, n] of Object.entries(r.mats ?? {}) as [MatKey, number][]) parts.push(`${n} ${MATS[k].name}`);
  if (r.item !== undefined) parts.push(`objeto ${RARITIES[r.item].name}`);
  return parts.join(' · ');
}

export type { Mats };
