import { CHARMS, effectiveness, goldOf, leechOf, makeOf } from '@/data/materials';
import { skillOf, type UniqueKey } from '@/data/heroes';
import {
  atkMult,
  dodgeMult,
  falters,
  HOME_TRIP_MS,
  homeReason,
  MAX_FOOD,
  MEAL_MS,
  START_MORALE,
  survivalDawn,
  survivalDeath,
  survivalFoeDown,
  survivalLevelUp,
  survivalLowLife,
  survivalRetreat,
  survivalWave,
  survivalWaveCleared,
  swingMult,
  tickSurvival,
  TIRED,
  townErrands,
  UNEASY,
} from './survival';
import { ALL_FOES, BIOME_FOES, biomesOf, type Biome } from '@/data/biomes';
import { FOE_BASE, FOE_GROWTH, MAX_WAVE, floorLevel } from '@/data/foes';
import { WEAPONS } from '@/data/weapons';
import { chance, int, makeRng, next, pick, range, type Rng } from './rng';
import { activeDue, dropLoot, passivesOf, trade } from './gear';
import { freshMarket, marketDay, type Market } from './market';
import type { Item } from '@/data/items';
import { lowLifeDecision, bigWaveDecision, homeDecision, offer } from './decisions';
import { aspirantsDeath, aspirantsFoeDown, aspirantsRetreat, aspirantsWaveCleared, tickAspirants } from './aspirants';
import { maybeEncounter, startEncounter } from './encounters';
import { assessRisk, RETREAT_AT, retreatChance } from './risk';
import { mitigate, statsOf, xpToNext } from './stats';
import type { Adventurer, Aspirant, Battle, Foe, Mats, Mod, Mode, Place, Quest, RetreatPolicy, Setting, SimEvent } from './types';
import { autoForge, foeMats } from './forge';
import { autoTake, cashQuests, freshBoard, questsFoeDown, questsWave } from './quests';

// The fight, advanced in fixed steps (docs/DISENO.md §5). Deterministic: everything random comes from the battle's
// own seeded rng. `step` MUTATES the battle it is given and returns what happened; clone first to keep the old one.

/** Simulated ms per step. */
export const TICK = 100;
/** Breather between waves, and the life the party gets back during it (share of max life per second). */
const WAVE_GAP_MS = 2500;
/** The road from town to the fields: no fights, but it takes time (and meals) both ways (sim/survival HOME_TRIP_MS). */
const ROAD_MS = 15_000;
/** Experience from foes far below the party: a little less for each level past GAP_FREE (never under XP_FLOOR). */
const GAP_FREE = 5;
const XP_FLOOR = 0.1;
const BREATHER_REGEN = 0.015;
/** How long the party stays in town before setting out (TESTING PACE: short), and how often something may come
 *  up there (one roll per beat; sim/encounters picks only town encounters). */
export const TOWN_MS = 40_000;
/** A whole day, and when night falls in it (TESTING PACE: a 6-minute day, the last 2 minutes dark). At night the
 *  monsters hit harder, elites are twice as common and they carry more gold. */
export const DAY_MS = 360_000;
export const NIGHT_FROM = 240_000;
const NIGHT = { atk: 1.15, elite: 2, gold: 1.25 } as const;

export function isNight(b: Battle): boolean {
  return b.clock >= NIGHT_FROM;
}
export const TOWN_BEAT_MS = 4000;
/** After a failed retreat, how long before the party may try again. */
const RETREAT_RETRY_MS = 3000;
/** Weight of the front row as a target, against 1 for the back row. */
const FRONT_WEIGHT = 3;
/** Wear per blow given (weapon) and per blow taken (armour). */
const WEAR_GIVE = 0.4;
const WEAR_TAKE = 1;
const CRIT_MULT = 1.6;
/** Chance each foe of a wave is a rare one, and how much stronger it is. */
const ELITE_CHANCE = 0.08;
const ELITE = { hp: 2.2, atk: 1.4, xp: 3, gold: 4 } as const;

export interface BattleSetup {
  seed: number;
  floor: number;
  party: Adventurer[];
  policy?: RetreatPolicy;
  /** Default 'farm': every choice is made for the party (see sim/decisions). */
  mode?: Mode;
  potions?: number;
  /** Equipment in the bag, and prices (sim/market); missing: empty, base prices. */
  bag?: Item[];
  market?: Market;
  /** Gold carried in. */
  gold?: number;
  places?: Place[];
  /** Default 'campo' (straight into the fight). */
  setting?: Setting;
  /** Time in town, when starting there. */
  townMs?: number;
  /** The fields' biome (default: one of the floor's, at random). */
  biome?: Biome;
  /** Time of day to start at (default dawn). */
  clock?: number;
  /** False: on arriving in town the party first chooses where to sleep (data/encounters 'lodging'). */
  rested?: boolean;
  /** Waiting at the rest spot (sim/aspirants), carried from the last battle. */
  aspirants?: Aspirant[];
  /** Uniques already dead in this run (from the Monument). */
  gone?: UniqueKey[];
  /** Survival carried from the last battle (rations, morale); a new run starts full and at START_MORALE. */
  food?: number;
  morale?: number;
  /** Raw materials and the board's jobs carried from the last battle (sim/forge, sim/quests). */
  mats?: Mats;
  quests?: Quest[];
}

export function createBattle(setup: BattleSetup): Battle {
  const rng = makeRng(setup.seed);
  const party = setup.party.map((a) => ({
    ...a,
    gear: { ...a.gear },
    traits: [...a.traits],
    swing: Math.round(range(rng, 0.2, 1) * statsOf(a).swingMs),
    charge: 0,
    guardMs: 0,
    activeCharge: 0,
    secondWind: false,
    ...(a.armor !== undefined ? { armor: { ...a.armor, affixes: { ...a.armor.affixes } } } : {}),
    ...(a.trinket !== undefined ? { trinket: { ...a.trinket, affixes: { ...a.trinket.affixes } } } : {}),
  }));
  return {
    rng,
    t: 0,
    floor: setup.floor,
    zoneLevel: floorLevel(setup.floor),
    party,
    foes: [],
    wave: 0,
    nextFoeId: 1,
    setting: setup.setting ?? 'campo',
    townLeft: setup.townMs ?? TOWN_MS,
    rested: setup.rested ?? true,
    biome: setup.biome ?? pick(rng, biomesOf(setup.floor)),
    clock: (setup.clock ?? 0) % DAY_MS,
    waveDelay: 0,
    retreatCooldown: 0,
    policy: setup.policy ?? 'normal',
    mode: setup.mode ?? 'farm',
    potions: setup.potions ?? 0,
    decision: null,
    nextDecisionId: 1,
    holding: [],
    mods: [],
    places: (setup.places ?? []).map((p) => ({ ...p, vars: { ...p.vars } })),
    queue: [],
    sinceEncounter: 0,
    gold: setup.gold ?? 0,
    outcome: 'fighting',
    fallen: [],
    aspirants: (setup.aspirants ?? []).map((x) => ({ ...x, traits: [...x.traits], request: { ...x.request } })),
    gone: [...(setup.gone ?? [])],
    food: setup.food ?? MAX_FOOD,
    mealIn: MEAL_MS,
    homeward: 0,
    homeAskIn: 0,
    lootRng: makeRng((setup.seed ^ 0x10075eed ^ Math.imul(Math.floor(setup.clock ?? 0), 0x27d4eb2d)) >>> 0),
    bag: (setup.bag ?? []).map((it) => ({ ...it, affixes: { ...it.affixes } })),
    market: { ...freshMarket(), ...(setup.market ?? {}) },
    morale: setup.morale ?? START_MORALE,
    aspirantIn: 0,
    // Mixed with the hour and who already waits, so a loaded game doesn't roll the same newcomers again.
    mats: { ...(setup.mats ?? {}) },
    quests: (setup.quests ?? []).map((q) => ({ ...q, reward: { ...q.reward } })),
    questRng: makeRng((setup.seed ^ 0x9e57b0a2 ^ Math.imul(Math.floor(setup.clock ?? 0), 0x165667b1)) >>> 0),
    aspRng: makeRng((setup.seed ^ 0x5a17a5 ^ Math.imul(Math.floor(setup.clock ?? 0), 0x9e3779b1) ^ Math.imul(setup.aspirants?.length ?? 0, 0x85ebca6b)) >>> 0),
  };
}

/** Advance the battle by one TICK. Does nothing while a decision is open (the fight waits for the player). */
export function step(b: Battle): SimEvent[] {
  const events: SimEvent[] = [];
  if (b.outcome !== 'fighting' || b.decision !== null) return events;
  b.t += TICK;
  const wasNight = isNight(b);
  b.clock = (b.clock + TICK) % DAY_MS;
  if (isNight(b) !== wasNight) {
    events.push({ type: 'time', night: isNight(b) });
    if (!isNight(b)) {
      survivalDawn(b, events);
      marketDay(b, events);
      freshBoard(b);
    }
  }
  // The rest spot: patience runs, someone new may come, a met request becomes a question (and waits for it).
  tickAspirants(b, events);
  if (b.decision !== null) return events;
  tickSurvival(b, events, TICK);

  if (b.setting === 'ciudad') {
    inTown(b, events);
    return events;
  }

  // On the road back: nothing attacks; at the gates the outing ends
  if (b.homeward > 0) {
    b.homeward -= TICK;
    if (b.homeward <= 0) {
      b.homeward = 0;
      b.outcome = 'retreated';
      events.push({ type: 'survival', what: 'home', text: 'El grupo llega a la ciudad.' });
    }
    return events;
  }

  if (b.foes.length === 0) {
    breathe(b);
    b.homeAskIn = Math.max(0, b.homeAskIn - TICK);
    const why = b.homeAskIn === 0 ? homeReason(b) : null;
    if (why !== null) {
      offer(b, homeDecision(why), events);
      if (b.decision !== null || b.homeward > 0) return events;
    }
    b.waveDelay -= TICK;
    if (b.waveDelay <= 0) spawnWave(b, events);
    return events;
  }

  for (const a of b.party) {
    if (!a.alive || b.foes.length === 0) continue;
    a.guardMs = Math.max(0, a.guardMs - TICK);
    a.shieldMs = Math.max(0, (a.shieldMs ?? 0) - TICK);
    a.swing -= TICK;
    if (a.swing <= 0) {
      if (falters(b, a)) events.push({ type: 'survival', what: 'falter', who: a.id, text: a.isPlayer ? 'Te bloqueas y no atacas.' : `${a.name} se bloquea y no ataca.` });
      else act(b, a, events);
      a.swing += statsOf(a).swingMs * swingMult(a);
    }
  }
  for (const f of b.foes) {
    f.swing -= TICK;
    if (f.swing <= 0) {
      foeAct(b, f, events);
      f.swing += f.swingMs;
    }
    if (b.outcome !== 'fighting') return events;
  }
  if (b.foes.length === 0) {
    b.waveDelay = WAVE_GAP_MS;
    aspirantsWaveCleared(b);
    survivalWaveCleared(b);
    questsWave(b);
    tickMods(b);
    maybeEncounter(b, events);
  } else checkLowLife(b, events);
  return events;
}

/** Advance the battle by `ms` (or until it ends, or until it waits on a decision). Returns every event. */
export function run(b: Battle, ms: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let left = ms; left > 0 && b.outcome === 'fighting' && b.decision === null; left -= TICK) all.push(...step(b));
  return all;
}

/** A step in town: the party rests, something may come up now and then, and when the time is up (or a journey
 *  to a place is waiting) it sets out for the fields. */
function inTown(b: Battle, events: SimEvent[]): void {
  // the board: a new run (or an old save) finds it full; playing on its own, the party takes its jobs
  if (b.quests.length === 0) freshBoard(b);
  cashQuests(b, events);
  autoTake(b);
  // Resting is a choice: the inn (gold) or out in the open (free, half). Nobody heals just by standing around.
  if (!b.rested) {
    b.rested = true;
    trade(b, events);
    autoForge(b, events);
    townErrands(b, events);
    const worn = (a: Adventurer): boolean => a.hp < statsOf(a).maxHp || (a.fatigue ?? 0) >= TIRED || (a.stress ?? 0) >= UNEASY;
    if (b.party.some((a) => a.alive && worn(a))) return startEncounter(b, 'lodging', events);
  }
  b.townLeft -= TICK;
  if (b.townLeft <= 0 || b.queue.length > 0) return leaveTown(b, events);
  if (b.t % TOWN_BEAT_MS === 0) maybeEncounter(b, events);
}

/** Out of town and into the fields: the first wave comes after a breather. */
export function leaveTown(b: Battle, events: SimEvent[]): void {
  if (b.setting !== 'ciudad') return;
  b.setting = 'campo';
  b.townLeft = 0;
  b.waveDelay = WAVE_GAP_MS + ROAD_MS;
  b.sinceEncounter = 0;
  events.push({ type: 'setting', setting: 'campo' });
}

function breathe(b: Battle): void {
  for (const a of b.party) {
    if (!a.alive) continue;
    const max = statsOf(a).maxHp;
    a.hp = Math.min(max, a.hp + (max * BREATHER_REGEN * TICK) / 1000);
  }
}

/** Product of one multiplier over the effects in force. */
export function modOf(b: Battle, k: 'atk' | 'def' | 'foes' | 'gold'): number {
  return b.mods.reduce((m, x) => m * x[k], 1);
}

export function addMod(b: Battle, mod: Omit<Mod, 'atk' | 'def' | 'foes' | 'gold'> & Partial<Mod>): void {
  b.mods = b.mods.filter((m) => m.key !== mod.key);
  b.mods.push({ atk: 1, def: 1, foes: 1, gold: 1, ...mod });
}

function tickMods(b: Battle): void {
  for (const m of b.mods) m.waves -= 1;
  b.mods = b.mods.filter((m) => m.waves > 0);
}

/** A wave comes. `extra` foes on top of the roll and a forced rare one for ambushes. */
export function spawnWave(b: Battle, events: SimEvent[], opts: { extra?: number; elite?: boolean } = {}): void {
  b.wave += 1;
  const n = Math.min(MAX_WAVE + 1, int(b.rng, 1, Math.min(MAX_WAVE, 1 + b.floor)) + (opts.extra ?? 0));
  const fm = modOf(b, 'foes');
  const night = isNight(b);
  const kinds = BIOME_FOES[b.biome];
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    const kind = pick(b.rng, kinds);
    const level = Math.max(1, b.zoneLevel + int(b.rng, -1, 1));
    const lv = level - 1;
    const elite = chance(b.rng, ELITE_CHANCE * (night ? NIGHT.elite : 1)) || (i === 0 && opts.elite === true);
    const maxHp = Math.round(FOE_BASE.hp * Math.pow(FOE_GROWTH.hp, lv) * kind.hp * (elite ? ELITE.hp : 1) * fm);
    const foe: Foe = {
      id: b.nextFoeId++,
      kind: kind.key,
      level,
      hp: maxHp,
      maxHp,
      atk: FOE_BASE.atk * Math.pow(FOE_GROWTH.atk, lv) * kind.atk * (elite ? ELITE.atk : 1) * fm * (night ? NIGHT.atk : 1),
      def: FOE_BASE.def * Math.pow(FOE_GROWTH.def, lv) * kind.def,
      swingMs: kind.swingMs,
      swing: Math.round(range(b.rng, 0.5, 1.2) * kind.swingMs),
      xp: Math.round(FOE_BASE.xp * Math.pow(FOE_GROWTH.xp, lv) * (elite ? ELITE.xp : 1)),
      gold: Math.round(FOE_BASE.gold * Math.pow(FOE_GROWTH.gold, lv) * (elite ? ELITE.gold : 1) * modOf(b, 'gold') * (night ? NIGHT.gold : 1)),
      elite,
    };
    b.foes.push(foe);
    ids.push(foe.id);
  }
  events.push({ type: 'wave', wave: b.wave, foes: ids });
  survivalWave(b, b.foes);
  b.waveDelay = 0;
  if (n >= MAX_WAVE || b.foes.some((f) => f.elite)) offer(b, bigWaveDecision(b), events);
}

function act(b: Battle, a: Adventurer, events: SimEvent[]): void {
  const s = statsOf(a);
  const skill = skillOf(a, WEAPONS[a.weapon].skill);
  if (a.charge >= skill.charge) {
    const fx = skill.effect;
    if (fx.kind === 'mend') {
      const hurt = mostHurt(b.party);
      if (hurt !== null) {
        a.charge = 0;
        const max = statsOf(hurt).maxHp;
        const amount = Math.round(Math.min(max - hurt.hp, max * fx.share));
        hurt.hp += amount;
        events.push({ type: 'skill', who: a.id, skill: skill.key }, { type: 'heal', who: a.id, to: hurt.id, amount });
        return;
      }
    } else {
      a.charge = 0;
      events.push({ type: 'skill', who: a.id, skill: skill.key });
      if (fx.kind === 'strike') return strike(b, a, s.atk * fx.mult, events);
      if (fx.kind === 'flurry') {
        for (let i = 0; i < fx.hits && b.foes.length > 0; i++) strike(b, a, s.atk * fx.mult, events);
        return;
      }
      a.guardMs = fx.ms; // guard, then swing as usual
    }
  }
  strike(b, a, s.atk, events);
  a.charge += 1;
  // the worn pieces' active abilities
  for (const k of activeDue(a)) {
    if (k === 'trueno' && b.foes.length > 0) strike(b, a, s.atk * 2, events);
    else if (k === 'cura') a.hp = Math.min(s.maxHp, a.hp + s.maxHp * 0.15);
    else if (k === 'barrera') a.shieldMs = 1500;
  }
}

/** One blow from `a` at the foe in front. */
function strike(b: Battle, a: Adventurer, atk: number, events: SimEvent[]): void {
  const foe = b.foes[0];
  if (foe === undefined) return;
  const s = statsOf(a);
  const crit = chance(b.rng, s.crit);
  // what the weapon is made of, against what this foe is (data/materials)
  const make = makeOf(a.weapon, a.gear);
  const dmg = Math.max(1, Math.round(mitigate(atk * modOf(b, 'atk') * atkMult(b, a) * effectiveness(make, foe.kind), foe.def) * range(b.rng, 0.9, 1.1) * (crit ? CRIT_MULT : 1)));
  foe.hp -= dmg;
  a.gear.durability = Math.max(0, a.gear.durability - WEAR_GIVE);
  events.push({ type: 'hit', from: a.id, to: foe.id, dmg, crit });
  // ice slows the foe's next blow; blood heals the wielder
  if (make.charm !== undefined) foe.swing += CHARMS[make.charm].slow ?? 0;
  // blood on the blade, or «Vampirismo» on any piece
  const leech = Math.round(dmg * (leechOf(make, foe.kind) + (passivesOf(a).has('vampirismo') ? 0.06 : 0)));
  if (leech > 0) a.hp = Math.min(statsOf(a).maxHp, a.hp + leech);
  if (foe.hp <= 0) foeDown(b, foe, events, goldOf(make));
}

function foeDown(b: Battle, foe: Foe, events: SimEvent[], goldMult = 1): void {
  b.foes = b.foes.filter((f) => f.id !== foe.id);
  // «Avaricia» on anyone: more gold
  const greedy = b.party.some((a) => a.alive && passivesOf(a).has('avaricia'));
  const gold = Math.round(foe.gold * goldMult * (greedy ? 1.1 : 1));
  b.gold += gold;
  events.push({ type: 'foeDown', foe: foe.id, xp: foe.xp, gold });
  aspirantsFoeDown(b, foe);
  survivalFoeDown(b, foe, events);
  dropLoot(b, foe, events);
  foeMats(b, foe, events);
  questsFoeDown(b, foe);
  const alive = b.party.filter((a) => a.alive);
  const share = foe.xp / Math.max(1, alive.length);
  // little to learn from foes far beneath you
  const gap = (a: Adventurer): number => Math.max(XP_FLOOR, Math.pow(0.8, Math.max(0, a.level - foe.level - GAP_FREE)));
  for (const a of alive) if (gainXp(a, share * gap(a), events)) survivalLevelUp(b);
}

/** True when `a` went up a level. */
export function gainXp(a: Adventurer, xp: number, events: SimEvent[]): boolean {
  let leveled = false;
  a.xp += xp;
  while (a.xp >= xpToNext(a.level)) {
    const before = statsOf(a).maxHp;
    a.xp -= xpToNext(a.level);
    a.level += 1;
    a.hp += statsOf(a).maxHp - before;
    events.push({ type: 'levelUp', who: a.id, level: a.level });
    leveled = true;
  }
  return leveled;
}

function foeAct(b: Battle, f: Foe, events: SimEvent[]): void {
  const target = pickTarget(b.rng, b.party);
  if (target === null) return;
  const s = statsOf(target);
  if (chance(b.rng, s.dodge * dodgeMult(target))) {
    events.push({ type: 'dodge', from: f.id, to: target.id });
    return;
  }
  const guard = target.guardMs > 0 ? guardMult(target) : 1;
  const barrier = (target.shieldMs ?? 0) > 0 ? 0.5 : 1;
  const dmg = Math.max(1, Math.round(mitigate(f.atk, s.def * guard * modOf(b, 'def')) * range(b.rng, 0.9, 1.1) * barrier));
  const was = target.hp;
  target.hp -= dmg;
  if (was >= statsOf(target).maxHp / 4 && target.hp < statsOf(target).maxHp / 4 && target.hp > 0) survivalLowLife(b, target);
  // the blow wears the weapon and the armour
  target.gear.durability = Math.max(0, target.gear.durability - WEAR_TAKE);
  if (target.armor !== undefined) target.armor.durability = Math.max(0, target.armor.durability - WEAR_TAKE);
  events.push({ type: 'hit', from: f.id, to: target.id, dmg, crit: false });
  const held = passivesOf(target);
  // «Espinas»: part of the blow goes back (never the last of the foe's life: the party's blows finish it)
  if (held.has('espinas')) f.hp = Math.max(1, f.hp - Math.round(dmg * 0.15));
  // «Segundo aliento»: once an outing, a deadly blow leaves them standing
  if (target.hp <= 0 && held.has('aliento') && target.secondWind !== true) {
    target.secondWind = true;
    target.hp = 1;
    events.push({ type: 'survival', what: 'cheer', text: `${target.name} aguanta en pie con su último aliento.` });
  }
  if (target.hp <= 0) die(b, target, foeName(f), events);
}

function guardMult(a: Adventurer): number {
  const fx = skillOf(a, WEAPONS[a.weapon].skill).effect;
  return fx.kind === 'guard' ? fx.defMult : 1;
}

function pickTarget(rng: Rng, party: Adventurer[]): Adventurer | null {
  const alive = party.filter((a) => a.alive);
  const weights = alive.map((a) => (a.row === 'front' ? FRONT_WEIGHT : 1));
  const total = weights.reduce((s, w) => s + w, 0);
  if (total === 0) return null;
  let roll = next(rng) * total;
  for (let i = 0; i < alive.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return alive[i] ?? null;
  }
  return alive[alive.length - 1] ?? null;
}

function mostHurt(party: Adventurer[]): Adventurer | null {
  let best: Adventurer | null = null;
  let bestShare = 0.6; // only someone under 60 % life is worth a heal
  for (const a of party) {
    if (!a.alive) continue;
    const share = a.hp / statsOf(a).maxHp;
    if (share < bestShare) {
      best = a;
      bestShare = share;
    }
  }
  return best;
}

export function foeName(f: Foe): string {
  const name = ALL_FOES.find((k) => k.key === f.kind)?.name ?? f.kind;
  return f.elite ? `${name} élite` : name;
}

/** Permanent: the adventurer is gone (docs/DISENO.md §4c). The player's own death ends the run. */
export function die(b: Battle, a: Adventurer, killedBy: string, events: SimEvent[]): void {
  a.alive = false;
  a.hp = 0;
  b.fallen.push({ name: a.name, level: a.level, floor: b.floor, killedBy, ...(a.unique !== undefined ? { unique: a.unique } : {}) });
  events.push({ type: 'death', who: a.id, killedBy });
  if (a.unique !== undefined) b.gone.push(a.unique);
  aspirantsDeath(b, a.name, events);
  survivalDeath(b, events);
  if (a.isPlayer || !b.party.some((p) => p.alive)) {
    b.outcome = 'gameOver';
    events.push({ type: 'gameOver' });
  }
}

export function lifeShare(a: Adventurer): number {
  return a.hp / statsOf(a).maxHp;
}

/** Someone is low (docs/DISENO.md §4d). In farm mode a non-reckless adventurer calls it and the party drinks a
 *  potion or tries to get away on its own; in active mode the player is asked about anyone low. */
function checkLowLife(b: Battle, events: SimEvent[]): void {
  b.retreatCooldown = Math.max(0, b.retreatCooldown - TICK);
  if (b.retreatCooldown > 0) return;
  const limit = RETREAT_AT[b.policy];
  b.holding = b.holding.filter((id) => b.party.some((a) => a.id === id && a.alive && lifeShare(a) < limit));
  const low = b.party
    .filter((a) => a.alive && lifeShare(a) < limit)
    .filter((a) => (b.mode === 'farm' ? !a.traits.includes('reckless') : !b.holding.includes(a.id)))
    .sort((x, y) => lifeShare(x) - lifeShare(y))[0];
  if (low !== undefined) offer(b, lowLifeDecision(b, low), events);
}

/** The party sets out for town of its own accord (`why`): the road takes HOME_TRIP_MS, with meals on the way. */
export function startHome(b: Battle, why: string, events: SimEvent[]): void {
  b.homeward = HOME_TRIP_MS;
  events.push({ type: 'survival', what: 'home', text: `${why}; toca volver a la ciudad.` });
}

/** The party tries to get away to the town; `bonus` adds to the odds (e.g. before the foes have closed in). */
export function attemptRetreat(b: Battle, events: SimEvent[], bonus = 0): boolean {
  const ok = chance(b.rng, Math.min(0.95, retreatOdds(b) + bonus));
  events.push({ type: 'retreat', ok });
  if (ok) {
    b.outcome = 'retreated';
    aspirantsRetreat(b, events);
    survivalRetreat(b);
  } else b.retreatCooldown = RETREAT_RETRY_MS;
  return ok;
}

export function retreatOdds(b: Battle): number {
  return retreatChance(assessRisk(b.party, b.zoneLevel).danger, b.party);
}
