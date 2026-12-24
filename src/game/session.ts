import { create } from 'zustand';
import { createBattle, isNight, leaveTown, step, TICK } from '@/sim/battle';
import { decideAspirant, hireFee, MAX_PARTY, requestMet, requestProgress, weakest } from '@/sim/aspirants';
import { BAG_SLOTS, bagUsed, levels, MAX_FOOD, START_MORALE } from '@/sim/survival';
import { lookName, skillOf, UNIQUES, type UniqueKey } from '@/data/heroes';
import { WEAPONS } from '@/data/weapons';
import { isFantasy, makeName, makeOf, type Make } from '@/data/materials';
import { SCENE_NAME, type Scene } from '@/data/biomes';
import { choose, setMode, wait } from '@/sim/decisions';
import { placesHere, travellingTo, travelTo } from '@/sim/encounters';
import { DEFAULT_HERO, makeAdventurer, NAME_MAX, startingParty, veteranParty, type HeroChoice } from '@/sim/party';
import { LOOKS } from '@/data/heroes';
import { cleanDoll } from '@/data/doll';
import { dollLookOf, type DollLook } from './doll';
import type { WeaponKind } from '@/data/weapons';
import { assessRisk, type RiskLabel } from '@/sim/risk';
import { statsOf } from '@/sim/stats';
import { sellPrice, wornItems } from '@/sim/gear';
import { GOOD_NAME, type Good } from '@/sim/market';
import { itemTraits, RARITIES, type Item, type Slot } from '@/data/items';
import type { Adventurer, Battle, Decision, Fallen, Mode, Setting, SimEvent } from '@/sim/types';
import { isTauri } from '@/platform/tauri';
import { clearSave, readSave, writeSave } from './save';
import { ARMOURS, ARMOUR_COST, BLADE_COST, HILT_COST, MATS, type MatKey } from '@/data/crafting';
import { BLADES, HILTS, type BladeKey, type HiltKey } from '@/data/materials';
import { canArm, dismantle, forgeArmour, forgeGold, forgeWeapon, matList, matsOf, scrapOf } from '@/sim/forge';
import { MAX_TAKEN, dropQuest, progress, ready, rewardText, takeQuest } from '@/sim/quests';

// The running game for phase 2: one battle on a floor's fields, advanced in real time. When it ends — the party got
// away, or the player died — it pauses with a message and starts again in town: after a retreat the survivors
// choose where to rest (the inn for gold, or out in the open); after the player's death the run starts over from zero (docs/DISENO.md §4c).
// The run is saved (game/save.ts) every half minute, after every outing, and when the window closes; on start the
// saved run comes back in town.

/** How long the end-of-battle message stays before the next battle. */
const END_PAUSE_MS = 4000;
const START_FLOOR = 1;
/** Potions a run starts with; for now the inn tops the party back up to this (the shop comes in phase 6). */
const START_POTIONS = 3;
/** How long a short notice (what a choice did) stays up. */
const NOTICE_MS = 4000;
/** How often the run is saved while playing. */
const AUTOSAVE_MS = 30_000;

export interface PartyLine {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

/** A piece of equipment, for the inventory panel. */
export interface ItemLine {
  id: string;
  slot: Slot;
  name: string;
  rarity: string;
  colour: string;
  power: number;
  durability: number;
  maxDurability: number;
  /** Its bonuses and abilities, as said; and for a weapon, what it is made of. */
  traits: string[];
  makeName: string | null;
  /** What a shop would pay for it now. */
  sell: number;
  /** Its picture (assets/items). */
  icon: string;
  /** What breaking it down gives (sim/forge), as said. */
  scrap: string;
}

/** The six numbers of the stats hexagon. */
export interface StatSix {
  atk: number;
  def: number;
  hp: number;
  crit: number;
  dodge: number;
  /** Blows a second. */
  speed: number;
}

/** Someone in the party with what they wear. */
export interface KitLine {
  id: string;
  name: string;
  level: number;
  unique: boolean;
  atk: number;
  def: number;
  maxHp: number;
  crit: number;
  dodge: number;
  six: StatSix;
  /** Their sheet and weapon, for the portrait. */
  weapon: string;
  look?: string;
  /** Drawn by layers (game/doll) instead of with a sheet. */
  layered: DollLook | null;
  make: Make;
  items: ItemLine[];
}

/** Someone waiting at the rest spot, for the interface (sim/aspirants). */
export interface AspirantLine {
  id: string;
  name: string;
  weapon: string;
  /** Their sheet (a generic's variant, a unique's drawing). */
  look?: string;
  /** How their look is said ("armadura roja"; '' otherwise). */
  lookName: string;
  /** Their weapon's make, and how it is said ("de plata, empuñadura de cuero, de fuego"). */
  make: Make;
  makeName: string;
  /** Whether the weapon has a fantasy material or enchantment (mithril, adamantite…). */
  fantasy: boolean;
  /** A unique's epithet ("el Cazador de Sombras"); null for a generic. */
  epithet: string | null;
  /** The skill they bring. */
  skill: string;
  level: number;
  mood: string;
  story: string;
  request: string;
  /** How far along the request is: [done, need]. */
  progress: [number, number];
  met: boolean;
  /** Seconds of patience left, and the share left (0…1). */
  patience: number;
  patienceShare: number;
  /** Their numbers as they would join (the stats hexagon), and what taking them on takes. */
  six: StatSix;
  fee: number;
  /** With a full party: who would make room (the weakest, never you). */
  swap: { id: string; name: string; level: number } | null;
}

/** Survival, for the bar (sim/survival): each factor's state, and the numbers behind it for the tooltips. */
export interface SurvivalLine {
  food: number;
  foodMax: number;
  /** The bag: slots taken (rations and potions) and how many there are. */
  bag: number;
  bagMax: number;
  morale: number;
  /** The worst in the party (0…100), and who. */
  stress: number;
  stressWho: string;
  fatigue: number;
  fatigueWho: string;
  levels: ReturnType<typeof levels>;
}

export interface QuestLine {
  id: string;
  text: string;
  need: number;
  progress: number;
  reward: string;
  taken: boolean;
  ready: boolean;
}

export interface MatLine {
  key: MatKey;
  name: string;
  n: number;
  /** Its swatch: a mid and a light colour of its ramp. */
  colour: string;
  light: string;
}

/** What the smith can do: the work's price, the materials there are for each part, who can be armed. */
export interface ForgeLine {
  gold: { arma: number; armadura: number };
  blades: { key: BladeKey; name: string; have: number; need: number; swatch: [string, string] }[];
  hilts: { key: HiltKey; name: string; have: number; need: number; swatch: [string, string] }[];
  armours: { key: string; name: string; mat: string; have: number; need: number; swatch: [string, string] }[];
  who: { id: string; name: string; weapon: string; canArm: boolean }[];
}

/** The character maker: what each weapon can look like, and what was chosen last time. */
export interface MakerLine {
  weapons: { kind: WeaponKind; name: string; looks: { look: string; name: string }[] }[];
  last: HeroChoice;
  nameMax: number;
}

export interface Snapshot {
  /** A new run waits for the player to make their character (the run doesn't move until then). */
  creating: boolean;
  maker: MakerLine;
  floor: number;
  /** Where the party is (town: safe, no waves), and in town the seconds left before setting out. */
  setting: Setting;
  townLeft: number;
  /** What the strip shows (the town, or the fields' biome) and whether it is night. */
  scene: Scene;
  night: boolean;
  wave: number;
  gold: number;
  risk: RiskLabel;
  mode: Mode;
  potions: number;
  /** Places on this floor the party can go back to. */
  places: { id: string; name: string; kind: string; depth: number; visits: number }[];
  /** Where the party is headed, if anywhere. */
  travel: string | null;
  /** Effects in force: label and waves left. */
  mods: { label: string; waves: number }[];
  /** The open choice (active mode), or null. */
  decision: Decision | null;
  /** What the last choice did, shown for a moment. */
  notice: string | null;
  message: string | null;
  party: PartyLine[];
  monument: Fallen[];
  aspirants: AspirantLine[];
  survival: SurvivalLine;
  /** The party's equipment, the bag and the prices right now (sim/gear, sim/market). */
  kit: KitLine[];
  bag: ItemLine[];
  market: { good: string; index: number }[];
  /** The board (sim/quests): offered and taken jobs, and how many can be taken. */
  quests: QuestLine[];
  questMax: number;
  /** Raw materials carried, and the smithy (sim/forge). */
  mats: MatLine[];
  forge: ForgeLine;
}

export const useGame = create<Snapshot>(() => ({
  creating: false,
  maker: makerLine(),
  floor: START_FLOOR,
  setting: 'ciudad',
  townLeft: 0,
  scene: 'ciudad',
  night: false,
  wave: 0,
  gold: 0,
  risk: 'seguro',
  mode: 'active',
  potions: START_POTIONS,
  places: [],
  travel: null,
  mods: [],
  decision: null,
  notice: null,
  message: null,
  party: [],
  monument: [],
  aspirants: [],
  kit: [],
  bag: [],
  market: [],
  quests: [],
  questMax: MAX_TAKEN,
  mats: [],
  forge: { gold: { arma: 0, armadura: 0 }, blades: [], hilts: [], armours: [], who: [] },
  survival: { food: MAX_FOOD, foodMax: MAX_FOOD, bag: MAX_FOOD, bagMax: BAG_SLOTS, morale: START_MORALE, stress: 0, stressWho: '', fatigue: 0, fatigueWho: '', levels: { food: 'bien', mind: 'bien', rest: 'bien', morale: 'bien' } },
}));

/** Sessions alive right now (normally one; React's StrictMode briefly makes two and throws one away, in any
 *  order). The buttons talk to the newest one still alive. */
const live: Session[] = [];
const current = (): Session | undefined => live.at(-1);

/** Answer the open decision (from a button). */
export function answer(key: string): void {
  current()?.answer(key);
}

/** Take on or turn away an aspirant from their card ('join', 'swap:<member id>', 'refuse'). */
export function decideOnAspirant(id: string, key: string): void {
  current()?.aspirant(id, key);
}

/** Set off back to a place on the map. */
export function goBack(placeId: string): void {
  current()?.goBack(placeId);
}

/** Leave town now instead of waiting. */
export function setOut(): void {
  current()?.setOut();
}

/** Save the run now (the power key, closing the window). */
export function saveNow(): void {
  current()?.save();
}

let closeHooked = false;
/** Save when the window goes: the tray's Quit, the HUD's power key, or the page being closed in a browser. */
function saveOnClose(): void {
  if (closeHooked) return;
  closeHooked = true;
  window.addEventListener('pagehide', saveNow);
  if (isTauri()) {
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => getCurrentWindow().onCloseRequested(() => saveNow()))
      .catch(() => {});
  }
}

/** Test cheat, only in development builds: the starting companions who fell come back (see Session.reviveFallen). */
export function reviveFallen(): void {
  if (import.meta.env.DEV) current()?.reviveFallen();
}

/** The board and the smithy (in town). */
export function takeJob(id: string): void {
  current()?.act((b) => takeQuest(b, id));
}
export function dropJob(id: string): void {
  current()?.act((b) => dropQuest(b, id));
}
export function forgeArm(who: string, blade: BladeKey, hilt: HiltKey): void {
  current()?.act((b, ev) => forgeWeapon(b, who, blade, hilt, ev) !== null);
}
export function forgeArmor(who: string, recipe: string): void {
  current()?.act((b, ev) => forgeArmour(b, who, recipe, ev) !== null);
}
export function breakDown(itemId: string): void {
  current()?.act((b, ev) => dismantle(b, itemId, ev));
}
/** What breaking a piece down would give, as said. */
function scrapText(it: Item): string {
  return (Object.entries(scrapOf(it)) as [MatKey, number][]).map(([k, n]) => `${n} ${MATS[k].name}`).join(', ');
}

/** The player made their character: the run starts with them. */
export function createHero(choice: HeroChoice): void {
  current()?.createHero(choice);
}

const HERO_KEY = 'stb.hero';

/** The character made last time (to start the maker from), or the default. */
function lastHero(): HeroChoice {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(HERO_KEY);
    const h = raw === null ? null : (JSON.parse(raw) as Partial<HeroChoice>);
    if (h !== null && typeof h.name === 'string' && (h.sex === 'hombre' || h.sex === 'mujer') && typeof h.weapon === 'string' && h.weapon in WEAPONS) {
      const weapon = h.weapon as WeaponKind;
      const doll = cleanDoll(h.doll);
      return { name: h.name, sex: h.sex, weapon, ...(typeof h.look === 'string' && LOOKS[weapon].includes(h.look) ? { look: h.look } : {}), ...(doll !== undefined ? { doll } : {}) };
    }
  } catch {
    /* none kept */
  }
  return DEFAULT_HERO;
}

function makerLine(): MakerLine {
  return {
    weapons: (Object.keys(LOOKS) as WeaponKind[]).map((kind) => ({
      kind,
      name: WEAPONS[kind].name,
      looks: LOOKS[kind].map((look, i) => ({ look, name: i === 0 ? 'original' : lookName(look) || `aspecto ${i + 1}` })),
    })),
    last: lastHero(),
    nameMax: NAME_MAX,
  };
}

/** Switch between farm and active mode. */
export function switchMode(mode: Mode): void {
  current()?.switchMode(mode);
}

export class Session {
  battle: Battle;
  private acc = 0;
  private pause = 0;
  /** A new run waiting for its character (see createHero); the battle doesn't move meanwhile. */
  private creating = false;
  /** A new battle began outside update (the character made): the renderer must start over. */
  private freshPending = false;
  private seed: number;
  private publishAcc = 0;
  private noticeLeft = 0;
  /** Events from answers given between frames, handed to the renderer on the next update. */
  private pending: SimEvent[] = [];
  private saveAcc = 0;

  constructor(seed: number) {
    const saved = readSave();
    if (saved !== null) {
      // Back where the run was left, in town, as after any outing.
      this.seed = saved.seed >>> 0;
      useGame.setState({ mode: saved.mode, monument: saved.monument });
      this.battle = createBattle({
        seed: this.seed,
        floor: saved.floor,
        party: saved.party,
        mode: saved.mode,
        potions: saved.potions ?? START_POTIONS,
        ...(saved.bag !== undefined ? { bag: saved.bag } : {}),
        ...(saved.market !== undefined ? { market: saved.market } : {}),
        ...(saved.mats !== undefined ? { mats: saved.mats } : {}),
        ...(saved.quests !== undefined ? { quests: saved.quests } : {}),
        gold: saved.gold,
        places: saved.places,
        setting: 'ciudad',
        rested: false,
        clock: saved.clock,
        aspirants: saved.aspirants ?? [],
        ...(saved.food !== undefined ? { food: saved.food } : {}),
        ...(saved.morale !== undefined ? { morale: saved.morale } : {}),
        gone: goneUniques(saved.monument),
      });
      this.noticeLeft = NOTICE_MS;
      useGame.setState({ notice: `Partida cargada: piso ${saved.floor}.` });
    } else {
      this.seed = seed >>> 0;
      this.battle = createBattle({
        seed: this.seed,
        floor: START_FLOOR,
        party: startingParty(lastHero()),
        mode: useGame.getState().mode,
        potions: START_POTIONS,
        gold: 0,
        setting: 'ciudad',
      });
      this.creating = true;
    }
    live.push(this);
    if (typeof window !== 'undefined') saveOnClose();
    this.publish(null);
  }

  /** Write the run down. A run whose player has fallen is over: there is nothing to come back to. */
  save(): void {
    if (this.creating) return; // nothing to keep until there is a character
    const b = this.battle;
    const player = b.party.find((a) => a.isPlayer);
    if (b.outcome === 'gameOver' || player === undefined || !player.alive) {
      clearSave();
      return;
    }
    writeSave({
      seed: this.seed,
      floor: b.floor,
      party: b.party.filter((a) => a.alive),
      gold: b.gold,
      places: b.places,
      clock: b.clock,
      mode: b.mode,
      monument: [...useGame.getState().monument, ...b.fallen],
      aspirants: b.aspirants,
      food: b.food,
      morale: b.morale,
      potions: b.potions,
      bag: b.bag,
      market: b.market,
      mats: b.mats,
      quests: b.quests,
    });
  }

  /** The player made their character: a new run, in town, with them alone. */
  createHero(choice: HeroChoice): void {
    if (!this.creating) return;
    try {
      localStorage.setItem(HERO_KEY, JSON.stringify(choice));
    } catch {
      /* not kept: next time starts from the default */
    }
    this.creating = false;
    this.battle = createBattle({ seed: this.seed, floor: START_FLOOR, party: startingParty(choice), mode: useGame.getState().mode, potions: START_POTIONS, gold: 0, setting: 'ciudad', clock: this.battle.clock });
    this.freshPending = true;
    useGame.setState({ maker: makerLine() });
    this.publish(null);
    this.save();
  }

  answer(key: string): void {
    this.took(choose(this.battle, key));
  }

  /** Something done from a panel (the board, the smithy): show it and save. */
  act(f: (b: Battle, events: SimEvent[]) => boolean): void {
    const events: SimEvent[] = [];
    if (!f(this.battle, events)) return;
    this.took(events);
    this.publish(useGame.getState().message);
    this.save();
  }

  aspirant(id: string, key: string): void {
    const events: SimEvent[] = [];
    if (decideAspirant(this.battle, id, key, events)) this.took(events);
    this.publish(useGame.getState().message);
    this.save();
  }

  goBack(placeId: string): void {
    if (travelTo(this.battle, placeId)) {
      const to = travellingTo(this.battle);
      this.noticeLeft = NOTICE_MS;
      useGame.setState({ notice: `De camino a ${to?.name ?? 'allí'}…` });
    }
    this.publish(useGame.getState().message);
  }

  setOut(): void {
    const events: SimEvent[] = [];
    leaveTown(this.battle, events);
    this.took(events);
  }

  switchMode(mode: Mode): void {
    useGame.setState({ mode });
    this.took(setMode(this.battle, mode));
    this.publish(useGame.getState().message);
    this.save();
  }

  /** Test cheat (development builds only; permadeath stays in the real game): every starting companion missing from
   *  the party comes back at the level it fell at, its name taken off the monument, and the run starts again in town
   *  with them (the wave under way, if any, is dropped). */
  reviveFallen(): void {
    const b = this.battle;
    const alive = b.party.filter((a) => a.alive);
    const monument = useGame.getState().monument;
    const back = veteranParty()
      .filter((s) => !s.isPlayer && !alive.some((a) => a.id === s.id))
      .map((s) => {
        const fell = [...monument].reverse().find((f) => f.name === s.name);
        return makeAdventurer({ id: s.id, name: s.name, weapon: s.weapon, traits: s.traits, level: fell?.level ?? s.level });
      });
    if (back.length === 0) {
      this.noticeLeft = NOTICE_MS;
      useGame.setState({ notice: 'Trampa: no falta nadie.' });
      return;
    }
    const names = new Set(back.map((a) => a.name));
    useGame.setState({ monument: monument.filter((f) => !names.has(f.name)) });
    b.fallen = [];
    this.battle = createBattle({ seed: this.seed, floor: b.floor, party: [...alive, ...back], mode: useGame.getState().mode, potions: START_POTIONS, gold: b.gold, places: b.places, setting: 'ciudad', rested: false, clock: b.clock, aspirants: b.aspirants, gone: b.gone, food: b.food, morale: b.morale, bag: b.bag, market: b.market, mats: b.mats, quests: b.quests });
    this.noticeLeft = NOTICE_MS;
    useGame.setState({ notice: `Trampa: vuelven ${back.map((a) => a.name).join(' y ')}.` });
    this.publish(null);
    this.save();
  }

  dispose(): void {
    const i = live.indexOf(this);
    if (i >= 0) live.splice(i, 1);
  }

  private took(events: SimEvent[]): void {
    if (events.length === 0) return;
    this.pending.push(...events);
    const notice = describe(events, this.battle);
    if (notice !== null) {
      this.noticeLeft = NOTICE_MS;
      useGame.setState({ notice });
    }
    this.publish(useGame.getState().message);
  }

  /** Advance by real `dtMs`; returns what happened (for the renderer). `fresh` is true when a new battle began. */
  update(dtMs: number): { events: SimEvent[]; fresh: boolean } {
    const events: SimEvent[] = this.pending;
    this.pending = [];
    let fresh = false;
    if (this.noticeLeft > 0) {
      this.noticeLeft -= dtMs;
      if (this.noticeLeft <= 0) useGame.setState({ notice: null });
    }
    if (this.freshPending) {
      this.freshPending = false;
      fresh = true;
    }
    if (this.creating) return { events, fresh };
    if (this.pause > 0) {
      this.pause -= dtMs;
      if (this.pause <= 0) {
        this.nextBattle();
        fresh = true;
      }
      return { events, fresh };
    }
    if (this.battle.decision !== null) {
      // Waiting on the player: the fight is paused; only the decision's clock (if it has one) runs.
      this.acc = 0;
      const timedOut = wait(this.battle, dtMs);
      if (timedOut.length > 0) this.took(timedOut);
      events.push(...this.pending);
      this.pending = [];
    }
    this.acc += Math.min(dtMs, 1000); // never replay more than a second after a stall
    while (this.acc >= TICK && this.battle.outcome === 'fighting' && this.battle.decision === null) {
      this.acc -= TICK;
      const now = step(this.battle);
      events.push(...now);
      const said = describeWorld(now, this.battle);
      if (said !== null) {
        this.noticeLeft = NOTICE_MS;
        useGame.setState({ notice: said });
      }
      if (now.some((e) => e.type === 'decision')) this.acc = 0;
    }
    if (this.battle.outcome !== 'fighting') this.end();
    this.saveAcc += dtMs;
    if (this.saveAcc >= AUTOSAVE_MS) {
      this.saveAcc = 0;
      this.save();
    }
    this.publishAcc += dtMs;
    if (this.publishAcc >= 250 || events.some((e) => e.type === 'death' || e.type === 'wave' || e.type === 'decision')) {
      this.publishAcc = 0;
      this.publish(useGame.getState().message);
    }
    return { events, fresh };
  }

  private end(): void {
    const b = this.battle;
    this.pause = END_PAUSE_MS;
    useGame.setState((s) => ({ monument: [...s.monument, ...b.fallen] }));
    b.fallen = [];
    this.publish(b.outcome === 'gameOver' ? 'Has muerto. Empiezas de cero.' : 'El grupo se retira a la ciudad para descansar.');
  }

  private nextBattle(): void {
    const b = this.battle;
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    const over = b.outcome === 'gameOver';
    // A game over is a new character: everything starts again (floor, purse, bag, map, who waits); only the
    // monument remembers. Otherwise the survivors come back as they are, with what they carry: in town they choose
    // the inn (gold) or sleeping out (data 'lodging'), and the smith and the shops take their gold.
    this.battle = over
      ? createBattle({ seed: this.seed, floor: START_FLOOR, party: startingParty(lastHero()), mode: useGame.getState().mode, potions: START_POTIONS, gold: 0, setting: 'ciudad', rested: false, clock: b.clock })
      : createBattle({ seed: this.seed, floor: b.floor, party: b.party.filter((a) => a.alive), mode: useGame.getState().mode, potions: b.potions, gold: b.gold, places: b.places, setting: 'ciudad', rested: false, clock: b.clock, aspirants: b.aspirants, gone: b.gone, food: b.food, morale: b.morale, bag: b.bag, market: b.market, mats: b.mats, quests: b.quests });
    // a game over is a new character: the player makes them before the run goes on
    if (over) this.creating = true;
    this.publish(null);
    this.save();
  }

  private publish(message: string | null): void {
    const b = this.battle;
    useGame.setState({
      creating: this.creating,
      floor: b.floor,
      setting: b.setting,
      townLeft: Math.ceil(b.townLeft / 1000),
      scene: b.setting === 'ciudad' ? 'ciudad' : b.biome,
      night: isNight(b),
      wave: b.wave,
      gold: b.gold,
      risk: assessRisk(b.party, b.zoneLevel).label,
      mode: b.mode,
      potions: b.potions,
      mods: b.mods.map((m) => ({ label: m.label, waves: m.waves })),
      places: placesHere(b).map((p) => ({ id: p.id, name: p.name, kind: p.kind, depth: p.depth, visits: p.visits })),
      travel: travellingTo(b)?.name ?? null,
      decision: b.decision === null ? null : { ...b.decision, options: [...b.decision.options] },
      message,
      survival: survivalLine(b),
      aspirants: b.aspirants.map((x) => {
        const progress = requestProgress(b, x);
        return {
          id: x.id,
          name: x.name,
          weapon: x.weapon,
          ...(x.look !== undefined ? { look: x.look } : {}),
          lookName: x.unique !== undefined ? '' : lookName(x.look),
          make: makeOf(x.weapon, x.make ?? {}),
          makeName: makeName(x.weapon, makeOf(x.weapon, x.make ?? {})),
          fantasy: isFantasy(makeOf(x.weapon, x.make ?? {})),
          epithet: x.unique !== undefined ? UNIQUES[x.unique].epithet : null,
          skill: skillOf(x, WEAPONS[x.weapon].skill).name,
          level: x.level,
          mood: x.mood,
          story: x.story,
          request: x.request.text,
          progress,
          met: requestMet(b, x),
          patience: Math.ceil(x.patience / 1000),
          patienceShare: x.patience / Math.max(1, x.patienceTotal),
          six: sixOf(statsOf(makeAdventurer({ id: x.id, name: x.name, weapon: x.weapon, level: x.level, traits: x.traits, look: x.look, skill: x.skill, unique: x.unique, ...(x.make !== undefined ? { make: x.make } : {}) }))),
          fee: hireFee(x),
          swap: b.party.filter((m) => m.alive).length >= MAX_PARTY ? ((w) => (w === undefined ? null : { id: w.id, name: w.name, level: w.level }))(weakest(b)) : null,
        };
      }),
      kit: b.party
        .filter((a) => a.alive)
        .map((a) => {
          const st = statsOf(a);
          return {
            id: a.id,
            name: a.name,
            level: a.level,
            unique: a.unique !== undefined,
            atk: Math.round(st.atk),
            def: Math.round(st.def),
            maxHp: st.maxHp,
            crit: Math.round(st.crit * 100),
            dodge: Math.round(st.dodge * 100),
            six: sixOf(st),
            weapon: a.weapon,
            ...(a.look !== undefined ? { look: a.look } : {}),
            layered: dollLookOf(a, makeOf(a.weapon, a.gear)),
            make: makeOf(a.weapon, a.gear),
            items: wornItems(a).map((it) => itemLine(b, it)),
          };
        }),
      bag: b.bag.map((it) => itemLine(b, it)),
      quests: b.quests.map((q) => ({ id: q.id, text: q.text, need: q.need, progress: progress(b, q), reward: rewardText(q.reward), taken: q.taken, ready: ready(b, q) })),
      questMax: MAX_TAKEN,
      mats: matList(b).map(({ key, n }) => ({ key, name: MATS[key].name, n, colour: swatchOf(key)[0], light: swatchOf(key)[1] })),
      forge: {
        gold: { arma: forgeGold(b, 'arma'), armadura: forgeGold(b, 'armadura') },
        blades: (Object.keys(BLADES) as BladeKey[]).map((k) => ({ key: k, name: BLADES[k].name, have: matsOf(b, k), need: BLADE_COST, swatch: swatchOf(k) })),
        hilts: (Object.keys(HILTS) as HiltKey[]).map((k) => ({ key: k, name: HILTS[k].name, have: matsOf(b, k), need: HILT_COST, swatch: swatchOf(k) })),
        armours: ARMOURS.map((r) => ({ key: r.key, name: r.name, mat: MATS[r.mat].name, have: matsOf(b, r.mat), need: ARMOUR_COST, swatch: swatchOf(r.mat) })),
        who: b.party.filter((a) => a.alive).map((a) => ({ id: a.id, name: a.isPlayer && a.name !== 'Tú' ? `${a.name} (tú)` : a.name, weapon: WEAPONS[a.weapon].name, canArm: canArm(a) })),
      },
      market: (Object.keys(b.market) as Good[]).map((g) => ({ good: GOOD_NAME[g], index: b.market[g] })),
      party: b.party.map((a) => ({
        id: a.id,
        name: a.name,
        level: a.level,
        hp: Math.max(0, Math.round(a.hp)),
        maxHp: statsOf(a).maxHp,
        alive: a.alive,
      })),
    });
  }
}

/** A material's two colours for its little ingot: a mid one and a light one of its ramp. */
function swatchOf(k: MatKey): [string, string] {
  const r = MATS[k].ramp;
  return [r[2] ?? '#888', r[4] ?? r.at(-1) ?? '#ccc'];
}

function itemLine(b: Battle, it: Item): ItemLine {
  const r = RARITIES[it.rarity];
  return {
    id: it.id,
    slot: it.slot,
    name: it.name,
    rarity: r.name,
    colour: r.colour,
    power: it.power,
    durability: Math.round(it.durability),
    maxDurability: it.maxDurability,
    traits: itemTraits(it),
    makeName: it.weapon !== undefined && it.make !== undefined ? makeName(it.weapon, it.make) : null,
    sell: sellPrice(b, it),
    icon: iconOf(it),
    scrap: scrapText(it),
  };
}

const ARMOUR_ICON: [string, string][] = [['Jubón', 'a_leather'], ['Peto', 'a_leather'], ['Armadura de hueso', 'a_leather'], ['Coraza', 'a_plate'], ['Brigantina', 'a_plate']];
const TRINKET_ICON: [string, string][] = [['Anillo', 't_ring'], ['Brazalete', 't_bracelet']];

/** Which picture a piece gets (assets/items): a weapon by its kind, armour and trinkets by what they are. */
function iconOf(it: Item): string {
  if (it.slot === 'arma') return `w_${it.weapon ?? 'sword'}`;
  const table = it.slot === 'armadura' ? ARMOUR_ICON : TRINKET_ICON;
  return table.find(([start]) => it.name.startsWith(start))?.[1] ?? (it.slot === 'armadura' ? 'a_mail' : 't_amulet');
}

function sixOf(st: { atk: number; def: number; maxHp: number; crit: number; dodge: number; swingMs: number }): StatSix {
  return { atk: Math.round(st.atk), def: Math.round(st.def), hp: st.maxHp, crit: Math.round(st.crit * 100), dodge: Math.round(st.dodge * 100), speed: Math.round((1000 / st.swingMs) * 100) / 100 };
}

function survivalLine(b: Battle): SurvivalLine {
  const party = b.party.filter((a) => a.alive);
  const worst = (k: 'stress' | 'fatigue'): Adventurer | undefined => [...party].sort((x, y) => (y[k] ?? 0) - (x[k] ?? 0))[0];
  const s = worst('stress');
  const f = worst('fatigue');
  return {
    food: Math.floor(b.food * 10) / 10,
    foodMax: MAX_FOOD,
    bag: bagUsed(b),
    bagMax: BAG_SLOTS,
    morale: Math.round(b.morale),
    stress: Math.round(s?.stress ?? 0),
    stressWho: s?.name ?? '',
    fatigue: Math.round(f?.fatigue ?? 0),
    fatigueWho: f?.name ?? '',
    levels: levels(b),
  };
}

/** Uniques already fallen in this run (they never come back). */
function goneUniques(monument: Fallen[]): UniqueKey[] {
  return monument.flatMap((f) => (f.unique !== undefined ? [f.unique] : []));
}

/** A line for the world changing: leaving town, nightfall, dawn. */
function describeWorld(events: SimEvent[], b: Battle): string | null {
  for (const e of events) {
    if (e.type === 'setting') return `Salís de la ciudad: ${SCENE_NAME[b.biome].toLowerCase()}.`;
    if (e.type === 'time') return e.night ? 'Cae la noche: los monstruos se vuelven más peligrosos.' : 'Amanece.';
    if (e.type === 'aspirant') return e.text;
    if (e.type === 'survival' && e.what !== 'falter') return e.text;
  }
  return null;
}

/** A short line about what an answer did, or null when there is nothing worth saying. */
function describe(events: SimEvent[], b: Battle): string | null {
  const name = (id: string | undefined): string => b.party.find((a) => a.id === id)?.name ?? '';
  for (const e of events) {
    switch (e.type) {
      case 'aspirant':
        return e.text;
      case 'survival':
        if (e.what !== 'falter') return e.text;
        break;
      case 'potion':
        return `${name(e.to)} bebe una poción (+${e.amount}).`;
      case 'swap':
        return `${name(e.back)} pasa atrás; ${name(e.front)} delante.`;
      case 'flank':
        return e.ok ? 'Los rodean: tardarán en golpear.' : 'El rodeo sale mal: pierden la iniciativa.';
      case 'outcome':
        if (e.text === '') break;
        return e.ok === null ? e.text : `${e.ok ? 'Sale bien.' : 'Sale mal.'} ${e.text}`;
      case 'retreat':
        return e.ok ? null : 'La retirada falla.';
      case 'setting':
        return describeWorld([e], b);
    }
  }
  const chosen = events.find((e) => e.type === 'chosen');
  return chosen?.type === 'chosen' && chosen.auto ? 'Se acabó el tiempo: opción prudente.' : null;
}
