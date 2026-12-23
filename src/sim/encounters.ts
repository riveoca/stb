import { ENCOUNTERS, type EncounterDef, type OptionDef } from '@/data/encounters';
import { FOE_BASE, FOE_GROWTH } from '@/data/foes';
import { randomRecruit } from '@/data/names';
import type { WeaponKind } from '@/data/weapons';
import { questsPlace } from './quests';
import { addMod, die, isNight, spawnWave } from './battle';
import { choose, offer } from './decisions';
import { chance, next, range } from './rng';
import { gearFactor, statsOf, xpToNext } from './stats';
import { potionRoom } from './survival';
import type { Adventurer, Battle, Decision, DecisionOption, Mod, Place, PlaceKind, SimEvent, Vars } from './types';

// Encounters (docs/DISENO.md §2, active mode): things that happen on the way between waves — a fork in the road,
// ruins, a merchant, bandits, a shrine… Each is DATA (src/data/encounters.ts): when it can come up, what it rolls
// (names, places, prices), its options, and what each does. Gambles are skill checks whose odds come from the party
// (level against the zone, the right weapon, traits, gear) and are always kept between CHECK_MIN and CHECK_MAX:
// nothing is ever certain, nothing is ever hopeless. Outcomes can chain into another encounter.

/** Chance an encounter comes up after a cleared wave, once at least MIN_GAP waves passed since the last one.
 *  TESTING PACE (≈ one every 30 s): frequent on purpose while the game is being tried out. For the final version
 *  lower it (docs/DISENO.md §12: about 0.06 and a gap of 8 → one every couple of minutes). */
export const ENCOUNTER_CHANCE = 0.15;
const MIN_GAP = 4;
/** In town: per beat (sim/battle TOWN_BEAT_MS), and beats between two. Also a testing pace. */
const TOWN_CHANCE = 0.35;
const TOWN_GAP = 2;
/** Every gamble's odds stay in this range. */
export const CHECK_MIN = 0.15;
export const CHECK_MAX = 0.85;
/** Every encounter waits this long for an answer unless it says otherwise; then it plays out on its own. */
export const DEFAULT_CLOCK_MS = 20_000;
/** Going back to a place: chance something happens on the way first. */
const ROAD_EVENT_CHANCE = 0.45;

export type Stat = 'fuerza' | 'agilidad' | 'saber' | 'carisma';

/** Which weapons are good at what (carisma: the player always speaks for the party). */
const SPECIALISTS: Record<Stat, WeaponKind[]> = {
  fuerza: ['shield', 'sword'],
  agilidad: ['rapier', 'daggers'],
  saber: ['mace'],
  carisma: [],
};

export interface Check {
  stat: Stat;
  /** + easier, − harder (added to the odds before the clamp). */
  mod?: number;
  /** Fixed odds instead of the party's (still clamped); tried by the front fighter. */
  fixed?: number;
}

/** Who would try `check`, and their odds. */
export function checkOdds(b: Battle, check: Check): { actor: Adventurer; odds: number } | null {
  const alive = b.party.filter((a) => a.alive);
  if (alive.length === 0) return null;
  if (check.fixed !== undefined) {
    const front = alive.find((a) => a.row === 'front') ?? alive[0];
    return front ? { actor: front, odds: Math.max(CHECK_MIN, Math.min(CHECK_MAX, check.fixed)) } : null;
  }
  const specs = SPECIALISTS[check.stat];
  const player = alive.find((a) => a.isPlayer);
  const candidates =
    check.stat === 'carisma' && player !== undefined ? [player] : alive.filter((a) => specs.includes(a.weapon));
  const pool = candidates.length > 0 ? candidates : alive;
  const actor = [...pool].sort((x, y) => y.level - x.level || y.hp - x.hp)[0];
  if (actor === undefined) return null;
  let odds = 0.4 + 0.04 * (actor.level - b.zoneLevel) + (candidates.length > 0 && specs.length > 0 ? 0.1 : 0);
  odds += (gearFactor(actor) - 1) * 0.2; // broken gear: up to −0.15
  if (check.stat === 'agilidad' && actor.traits.includes('quick')) odds += 0.06;
  if (check.stat === 'fuerza' && (actor.traits.includes('sturdy') || actor.traits.includes('reckless'))) odds += 0.05;
  if (check.stat === 'saber' && actor.traits.includes('reckless')) odds -= 0.05;
  if (check.stat === 'carisma' && actor.traits.includes('coward')) odds -= 0.05;
  odds += check.mod ?? 0;
  return { actor, odds: Math.max(CHECK_MIN, Math.min(CHECK_MAX, odds)) };
}

/** The gold a common foe of the zone drops: the unit encounter rewards and prices are measured in. */
export function zoneGold(b: Battle): number {
  return FOE_BASE.gold * Math.pow(FOE_GROWTH.gold, b.zoneLevel - 1);
}

const pct = (p: number): string => `${Math.round(p * 100)} %`;

// ── Picking and offering ───────────────────────────────────────────────────────────────────────────────────────

/** After a cleared wave (active mode): what was waiting its turn comes now; otherwise maybe something happens. */
export function maybeEncounter(b: Battle, events: SimEvent[]): void {
  b.sinceEncounter += 1;
  if (b.mode !== 'active' || b.outcome !== 'fighting' || b.decision !== null) return;
  const queued = b.queue.shift();
  if (queued !== undefined) return startEncounter(b, queued.key, events, queued.vars);
  const town = b.setting === 'ciudad';
  if (b.sinceEncounter < (town ? TOWN_GAP : MIN_GAP) || !chance(b.rng, town ? TOWN_CHANCE : ENCOUNTER_CHANCE)) return;
  const pool = ENCOUNTERS.filter((e) => e.weight > 0 && happensIn(e, b) && (e.when?.(b) ?? true));
  const total = pool.reduce((s, e) => s + e.weight, 0);
  if (total === 0) return;
  let roll = next(b.rng) * total;
  const def = pool.find((e) => (roll -= e.weight) < 0) ?? pool[pool.length - 1];
  if (def !== undefined) startEncounter(b, def.key, events);
}

/** Whether `e` can come up on its own where the party is (encounters say `where`; by default, the fields). */
export function happensIn(e: EncounterDef, b: Battle, setting: Battle['setting'] = b.setting): boolean {
  if (!(e.where ?? ['campo']).includes(setting)) return false;
  if (e.time !== undefined && (e.time === 'night') !== isNight(b)) return false;
  if (setting === 'campo' && (e.biomes?.includes(b.biome) === false || e.avoid?.includes(b.biome) === true)) return false;
  return true;
}

/** Put encounter `key` to the player now (also how chains continue). */
export function startEncounter(b: Battle, key: string, events: SimEvent[], carried: Vars = {}): void {
  const def = ENCOUNTERS.find((e) => e.key === key);
  if (def === undefined) throw new Error(`unknown encounter: ${key}`);
  b.sinceEncounter = 0;
  // `variant` lets an encounter tell the same thing in different words (data/encounters `vary`).
  const base: Vars = { variant: Math.floor(next(b.rng) * 9973), ...carried };
  const vars: Vars = { ...base, ...(def.vars?.(b, base) ?? {}) };
  offer(b, encounterDecision(b, def, vars), events);
}

function encounterDecision(b: Battle, def: EncounterDef, vars: Vars): Omit<Decision, 'id'> {
  const options: DecisionOption[] = [];
  for (const o of def.options) {
    if (o.when !== undefined && !o.when(b, vars)) continue;
    const label = typeof o.label === 'function' ? o.label(vars, b) : o.label;
    const hint = typeof o.hint === 'function' ? o.hint(vars, b) : o.hint;
    const opt: DecisionOption = { key: o.key, label, hint };
    const check = typeof o.check === 'function' ? o.check(vars, b) : o.check;
    if (check !== undefined) {
      const c = checkOdds(b, check);
      if (c !== null) {
        opt.odds = c.odds;
        opt.actor = c.actor.id;
        opt.hint = `${hint} ${c.actor.name} lo intenta: ${pct(c.odds)}.`;
      }
    }
    options.push(opt);
  }
  const auto = options.some((o) => o.key === def.auto) ? def.auto : (options[options.length - 1]?.key ?? def.auto);
  return {
    kind: 'encounter',
    title: def.title(vars, b),
    options,
    auto,
    timeLeft: def.clockMs ?? DEFAULT_CLOCK_MS,
    timeTotal: def.clockMs ?? DEFAULT_CLOCK_MS,
    encounter: def.key,
    vars,
  };
}

// ── Resolving ──────────────────────────────────────────────────────────────────────────────────────────────────

export function applyEncounter(b: Battle, d: Decision, key: string, events: SimEvent[]): void {
  const def = ENCOUNTERS.find((e) => e.key === d.encounter);
  const opt = def?.options.find((o) => o.key === key);
  const shown = d.options.find((o) => o.key === key);
  if (def === undefined || opt === undefined || shown === undefined) return;
  const actor = b.party.find((a) => a.id === shown.actor && a.alive) ?? b.party.find((a) => a.alive && a.isPlayer);
  const kit = new Kit(b, d.vars ?? {}, events, actor ?? null);
  let ok: boolean | null = null;
  if (shown.odds !== undefined) ok = chance(b.rng, shown.odds);
  run(opt, kit, ok);
  finish(b, kit, ok, events);
}

/** Nobody answered in time: the encounter plays out its own way (its `onTimeout`), or takes its prudent option. */
export function timeoutEncounter(b: Battle, events: SimEvent[]): void {
  const d = b.decision;
  const def = ENCOUNTERS.find((e) => e.key === d?.encounter);
  if (d === null || def === undefined) return;
  if (def.onTimeout === undefined) {
    events.push(...choose(b, d.auto, true));
    return;
  }
  b.decision = null;
  events.push({ type: 'chosen', kind: 'encounter', choice: 'timeout', auto: true });
  const kit = new Kit(b, d.vars ?? {}, events, b.party.find((a) => a.alive && a.isPlayer) ?? null);
  kit.say('Sin respuesta…');
  def.onTimeout(kit);
  finish(b, kit, null, events);
}

function finish(b: Battle, kit: Kit, ok: boolean | null, events: SimEvent[]): void {
  events.push({ type: 'outcome', text: kit.text(), ok });
  if (kit.chain !== null && b.decision === null && b.outcome === 'fighting') {
    startEncounter(b, kit.chain.key, events, kit.chain.vars);
  }
}

// ── Places ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Places on the battle's floor that can be gone back to. */
export function placesHere(b: Battle): Place[] {
  return b.places.filter((p) => p.floor === b.floor);
}

/** Set off back to a place: after the next waves, maybe something on the way, then the place itself. */
export function travelTo(b: Battle, placeId: string): boolean {
  const place = placesHere(b).find((p) => p.id === placeId);
  if (place === undefined || b.mode !== 'active') return false;
  if (b.queue.some((q) => q.key === 'revisit')) return false;
  if (chance(b.rng, ROAD_EVENT_CHANCE)) {
    // Road events happen out on the road, so they are the fields' ones (the party leaves town for it).
    const road = ENCOUNTERS.filter((e) => e.road === true && happensIn(e, b, 'campo') && (e.when?.(b) ?? true));
    const pickRoad = road[Math.floor(next(b.rng) * road.length)];
    if (pickRoad !== undefined) b.queue.push({ key: pickRoad.key, vars: {} });
  }
  b.queue.push({ key: 'revisit', vars: { place: place.id } });
  return true;
}

/** Where the party is headed, if anywhere. */
export function travellingTo(b: Battle): Place | undefined {
  const q = b.queue.find((x) => x.key === 'revisit');
  return q === undefined ? undefined : b.places.find((p) => p.id === q.vars.place);
}

function run(opt: OptionDef, kit: Kit, ok: boolean | null): void {
  if (ok === false) (opt.fail ?? opt.ok)(kit);
  else opt.ok(kit);
}

/** What an encounter's outcome can do. Every change says a line; the lines become the notice. */
export class Kit {
  private lines: string[] = [];
  chain: { key: string; vars: Vars } | null = null;

  constructor(
    readonly b: Battle,
    readonly v: Vars,
    private readonly events: SimEvent[],
    /** Who tried (for a gamble), or the player. */
    readonly actor: Adventurer | null,
  ) {}

  text(): string {
    return this.lines.join(' ');
  }

  say(line: string): this {
    this.lines.push(line);
    return this;
  }

  get alive(): Adventurer[] {
    return this.b.party.filter((a) => a.alive);
  }

  get gold(): number {
    return this.b.gold;
  }

  /** A random roll in [0,1) from the battle's own randomness. */
  roll(): number {
    return next(this.b.rng);
  }

  /** Give gold: `mult` times what a common foe of the zone drops (±20 %). */
  giveGold(mult: number): number {
    const gold = Math.max(1, Math.round(zoneGold(this.b) * mult * range(this.b.rng, 0.8, 1.2)));
    this.b.gold += gold;
    this.say(`+${gold} de oro.`);
    return gold;
  }

  /** Take gold away (at most what there is). */
  takeGold(amount: number): number {
    const taken = Math.min(this.b.gold, Math.max(0, Math.round(amount)));
    this.b.gold -= taken;
    if (taken > 0) this.say(`−${taken} de oro.`);
    return taken;
  }

  /** Potions in (only what fits in the bag) or out. */
  potions(n: number): void {
    if (n > 0) {
      const fits = Math.min(n, potionRoom(this.b));
      if (fits === 0) {
        this.say('No cabe nada más en la bolsa.');
        return;
      }
      n = fits;
    }
    this.b.potions = Math.max(0, this.b.potions + n);
    this.say(n > 0 ? `+${n} poción${n > 1 ? 'es' : ''}.` : `−${-n} poción.`);
  }

  /** Heal `share` of max life to one or everyone. */
  heal(share: number, who: Adventurer | 'all' = 'all'): void {
    for (const a of who === 'all' ? this.alive : [who]) {
      const max = statsOf(a).maxHp;
      a.hp = Math.min(max, a.hp + max * share);
    }
    this.say(who === 'all' ? 'El grupo recupera vida.' : `${who.name} recupera vida.`);
  }

  /** A night's sleep: `share` of the fatigue goes, and `calm` points of stress. */
  rest(share: number, calm: number): void {
    for (const a of this.alive) {
      a.fatigue = Math.max(0, (a.fatigue ?? 0) * (1 - share));
      a.stress = Math.max(0, (a.stress ?? 0) - calm);
    }
  }

  /** Hurt `share` of max life. Not lethal unless `lethal`: then a death is permanent like any other. */
  hurt(share: number, who: Adventurer | 'all' | 'front' | 'random', cause: string, lethal = false): void {
    const alive = this.alive;
    const targets =
      who === 'all'
        ? alive
        : who === 'front'
          ? alive.filter((a) => a.row === 'front').slice(0, 1)
          : who === 'random'
            ? [alive[Math.floor(this.roll() * alive.length)]].filter((a): a is Adventurer => a !== undefined)
            : [who];
    for (const a of targets) {
      const dmg = Math.round(statsOf(a).maxHp * share);
      a.hp -= dmg;
      if (a.hp <= 0 && !lethal) a.hp = 1;
      this.say(`${a.name} −${dmg} de vida.`);
      if (a.hp <= 0) die(this.b, a, cause, this.events);
    }
  }

  /** XP for everyone alive: `mult` times what a common foe of the zone gives. */
  xp(mult: number): void {
    const each = (FOE_BASE.xp * Math.pow(FOE_GROWTH.xp, this.b.zoneLevel - 1) * mult) / Math.max(1, this.alive.length);
    for (const a of this.alive) {
      a.xp += each;
      while (a.xp >= xpToNext(a.level)) {
        const before = statsOf(a).maxHp;
        a.xp -= xpToNext(a.level);
        a.level += 1;
        a.hp += statsOf(a).maxHp - before;
        this.events.push({ type: 'levelUp', who: a.id, level: a.level });
      }
    }
    this.say('El grupo gana experiencia.');
  }

  /** Mend (+) or wear (−) everyone's gear, in durability points. */
  gear(points: number, who: Adventurer | 'all' = 'all'): void {
    for (const a of who === 'all' ? this.alive : [who]) {
      a.gear.durability = Math.max(0, Math.min(a.gear.maxDurability, a.gear.durability + points));
    }
    this.say(points > 0 ? 'El equipo queda reparado.' : 'El equipo se resiente.');
  }

  /** Better gear for good (power), for one adventurer. */
  sharpen(who: Adventurer, power: number): void {
    who.gear.power += power;
    this.say(`El equipo de ${who.name} mejora (+${power}).`);
  }

  /** A lasting effect for some waves (a route, a blessing, a curse). */
  effect(mod: Omit<Mod, 'atk' | 'def' | 'foes' | 'gold'> & Partial<Mod>): void {
    addMod(this.b, mod);
    this.say(`${mod.label} (${mod.waves} oleadas).`);
  }

  /** Foes come at once: `extra` more than usual, maybe led by a rare one. */
  ambush(extra = 1, elite = false): void {
    // Nothing attacks inside the town: the watch steps in. (Town encounters should not ambush; this is the net.)
    if (this.b.setting === 'ciudad') {
      this.say('La guardia de la ciudad lo impide.');
      return;
    }
    this.say('¡Emboscada!');
    spawnWave(this.b, this.events, { extra, elite });
  }

  /** Someone joins the party if there is room (max 5). Returns them, or null. */
  recruit(name?: string, traits?: Adventurer['traits']): Adventurer | null {
    if (this.alive.length >= 5) {
      this.say('No hay sitio en el grupo.');
      return null;
    }
    const level = Math.max(1, Math.round(this.alive.reduce((s, a) => s + a.level, 0) / Math.max(1, this.alive.length)) - 1);
    const a = randomRecruit(this.b.rng, `r${this.b.nextDecisionId}-${this.b.t}-${this.b.party.length}`, level, name, traits);
    this.b.party.push(a);
    this.events.push({ type: 'joined', who: a.id });
    this.say(`${a.name} se une al grupo.`);
    return a;
  }

  /** One level up for `who`. */
  levelUp(who: Adventurer): void {
    const before = statsOf(who).maxHp;
    who.level += 1;
    who.hp += statsOf(who).maxHp - before;
    this.events.push({ type: 'levelUp', who: who.id, level: who.level });
    this.say(`${who.name} sube a nivel ${who.level}.`);
  }

  member(id: string): Adventurer | undefined {
    return this.alive.find((a) => a.id === id);
  }

  /** Someone leaves the party for good (alive: not a death, not on the Monument). Never the player. */
  leave(who: Adventurer): void {
    if (who.isPlayer) return;
    this.b.party = this.b.party.filter((a) => a.id !== who.id);
    this.events.push({ type: 'left', who: who.id });
    this.say(`${who.name} se marcha del grupo.`);
  }

  /** Roll a skill check now (for outcomes that gamble on their own). Says who tried and how it went. */
  test(check: Check): boolean {
    const c = checkOdds(this.b, check);
    if (c === null) return false;
    const ok = chance(this.b.rng, c.odds);
    this.say(`${c.actor.name} (${pct(c.odds)}): ${ok ? 'bien' : 'mal'}.`);
    return ok;
  }

  /** The place this encounter is about (vars.place), if it is still on the map. */
  get place(): Place | undefined {
    return this.b.places.find((p) => p.id === this.v.place);
  }

  /** Put a place on the map to come back to. Returns it (or the one already marked for this encounter). */
  mark(kind: PlaceKind, name: string, extra: Vars = {}): Place {
    const known = this.place;
    if (known !== undefined) {
      Object.assign(known.vars, extra);
      this.say(`Sigue en el mapa: ${known.name}.`);
      return known;
    }
    const { place: _id, variant: _variant, ...keep } = this.v;
    const place: Place = {
      id: `${kind}-${this.b.floor}-${Math.floor(next(this.b.rng) * 1e9).toString(36)}`,
      kind,
      name,
      floor: this.b.floor,
      depth: 0,
      visits: 0,
      vars: { ...keep, ...extra },
    };
    this.b.places.push(place);
    questsPlace(this.b);
    this.v.place = place.id;
    this.say(`Queda en el mapa: ${name}.`);
    return place;
  }

  /** Take a place off the map (emptied, cleared, lost). */
  forget(why?: string): void {
    const place = this.place;
    if (place === undefined) return;
    this.b.places = this.b.places.filter((p) => p.id !== place.id);
    if (why !== undefined) this.say(why);
  }

  /** Have encounter `key` come at the next breather (e.g. after the fight this outcome starts). */
  enqueue(key: string, vars: Vars = {}): void {
    this.b.queue.unshift({ key, vars });
  }

  /** Continue with another encounter right after this one. */
  then(key: string, vars: Vars = {}): void {
    this.chain = { key, vars };
  }
}
