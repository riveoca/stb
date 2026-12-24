import type { ActiveKey, AffixStat, Item, PassiveKey, Rarity } from '@/data/items';
import type { Market } from './market';
import type { BladeKey, CharmKey, HiltKey, Make } from '@/data/materials';
import type { UniqueKey } from '@/data/heroes';
import type { Doll } from '@/data/doll';
import type { Biome } from '@/data/biomes';
import type { RequestKind } from '@/data/aspirants';
import type { Mood } from '@/data/moods';
import type { Rng } from './rng';
import type { Row, WeaponKind } from '@/data/weapons';
import type { MatKey } from '@/data/crafting';

// The battle's state. Plain data only (serializable for saves and offline runs); the functions in battle.ts
// advance it. Ids are stable strings for adventurers (they live across battles) and numbers for foes.

export type RetreatPolicy = 'prudent' | 'normal' | 'reckless';
/** farm: the party plays on its own (choices are made for it); active: the player decides (docs/DISENO.md §2). */
export type Mode = 'farm' | 'active';
/** How the player's character is: for how they are spoken of, and (later) which drawn body they get. */
export type Sex = 'hombre' | 'mujer';
export type TraitKey = 'coward' | 'reckless' | 'sturdy' | 'quick';

export interface Gear {
  /** Equipment power on top of the weapon's base numbers (scales attack and defence). */
  power: number;
  /** Wear: at 0 the gear is broken and gives much less (docs/DISENO.md §7). */
  durability: number;
  maxDurability: number;
  /** What the weapon is made of (data/materials): missing = as the weapon is drawn. */
  blade?: BladeKey;
  hilt?: HiltKey;
  charm?: CharmKey;
  /** A weapon that was found or bought (data/items): its name, rarity, bonuses and abilities. Missing: the plain
   *  weapon a character comes with. */
  name?: string;
  rarity?: Rarity;
  affixes?: Partial<Record<AffixStat, number>>;
  passive?: PassiveKey;
  active?: ActiveKey;
}

export interface Adventurer {
  id: string;
  name: string;
  /** The player's own character: if they die, the run is over. */
  isPlayer: boolean;
  /** Chosen when the player makes their character (game/session createHero); companions say nothing yet. */
  sex?: Sex;
  /** The layers they are drawn with (data/doll); missing = the whole drawing of `look`, as everyone before them. */
  doll?: Doll;
  weapon: WeaponKind;
  row: Row;
  level: number;
  xp: number;
  hp: number;
  gear: Gear;
  /** The other two slots (data/items): missing = nothing worn there. */
  armor?: Item;
  trinket?: Item;
  traits: TraitKey[];
  alive: boolean;
  /** Generic: which of the weapon's looks (data/heroes LOOKS) and which of its two skills. Unique: who they are. */
  look?: string;
  skill?: string;
  unique?: UniqueKey;
  /** Survival (sim/survival): stress 0…100 (sanity) and fatigue 0…100; missing in old saves = 0. */
  stress?: number;
  fatigue?: number;
  /** Combat-only: ms until the next blow, weapon-skill charge, guard time left. */
  swing: number;
  charge: number;
  guardMs: number;
  /** Combat-only: blows towards the worn active ability; whether «Segundo aliento» was spent this outing. */
  activeCharge?: number;
  secondWind?: boolean;
  /** Combat-only: ms left of «Barrera» (half damage). */
  shieldMs?: number;
}

export interface Foe {
  id: number;
  kind: string;
  level: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  swingMs: number;
  swing: number;
  xp: number;
  gold: number;
  /** A rare, stronger foe (more life, harder blows, better rewards). */
  elite: boolean;
}

export type DecisionKind = 'lowLife' | 'bigWave' | 'encounter' | 'aspirant' | 'home';

/** Values an encounter rolled when it came up (names, places, prices…), kept with its decision. */
export type Vars = Record<string, string | number>;

export interface DecisionOption {
  key: string;
  label: string;
  /** Shown on hover: what it does, with its odds when it is a gamble. */
  hint: string;
  /** For a gamble: the chance it goes well (0…1) and who tries it. */
  odds?: number;
  actor?: string;
  /** When it can end in a fight or a loss: the estimated chance nobody dies (sim/estimate), shown on the button. */
  survive?: number;
}

/** A choice the battle waits on (docs/DISENO.md §2, active mode). While one is open the fight is paused. */
export interface Decision {
  id: number;
  kind: DecisionKind;
  title: string;
  options: DecisionOption[];
  /** The prudent option: taken when the clock runs out, and what farm mode always picks. */
  auto: string;
  /** Ms left to choose (null: no clock, it waits as long as needed). */
  timeLeft: number | null;
  timeTotal: number | null;
  /** The adventurer it is about, if any. */
  who?: string;
  /** For an encounter: which one (src/data/encounters.ts) and what it rolled. */
  encounter?: string;
  vars?: Vars;
}

export type PlaceKind = 'chest' | 'ruins' | 'cave' | 'dungeon';

/** A place found on the way that the party can come back to (docs/DISENO.md §2): a chest left closed, ruins, a
 *  cave, a dungeon half explored… Kept from battle to battle on its floor; lost on a game over. */
export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  floor: number;
  /** Dungeons: the deepest room reached. */
  depth: number;
  visits: number;
  /** What the encounter that found it had rolled (to pick up where it was left). */
  vars: Vars;
}

/** An encounter waiting its turn (a journey back to a place, what comes after a fight…). */
export interface Queued {
  key: string;
  vars: Vars;
}

/** A lasting effect on the party for a number of waves: a route taken, a blessing, a curse… */
export interface Mod {
  key: string;
  label: string;
  /** Cleared waves left. */
  waves: number;
  /** Multipliers: the party's blows and armour, the foes' strength, the gold they drop. */
  atk: number;
  def: number;
  foes: number;
  gold: number;
}

export type Outcome = 'fighting' | 'retreated' | 'gameOver';

/** Where the party is on its floor. The town is safe: no waves and nothing hostile comes up on its own there; the
 *  fields are where monsters roam. Every encounter says where it can happen (data/encounters `where`). */
export type Setting = 'ciudad' | 'campo';

/** What an aspirant asks before joining (data/aspirants). `done` counts up to `need` for the ones the party plays
 *  out (kills, waves, a rare foe, a favour); gold and party conditions are checked as they are. */
export interface AspirantRequest {
  kind: RequestKind;
  /** As they say it. */
  text: string;
  need: number;
  done: number;
  /** For a favour: the monster kind (data/biomes foe key) they want dead. */
  foe?: string;
}

/** Someone waiting at the rest spot to join the party (docs/DISENO.md §4b-bis). Kept from battle to battle. */
export interface Aspirant {
  id: string;
  name: string;
  weapon: WeaponKind;
  level: number;
  traits: TraitKey[];
  mood: Mood;
  /** Who they are and why they want to join. */
  story: string;
  /** What their weapon is made of (data/materials). */
  make?: Make;
  /** Generic: which of the weapon's looks (data/heroes LOOKS) and which of its two skills. Unique: who they are. */
  look?: string;
  skill?: string;
  unique?: UniqueKey;

  request: AspirantRequest;
  /** Ms of patience left, and what it started at. */
  patience: number;
  patienceTotal: number;
  /** Ms until they may be asked again after «Más tarde» (0: whenever the request is met). */
  askIn: number;
}

/** Raw materials the party carries (data/crafting): how many of each. */
export type Mats = Partial<Record<MatKey, number>>;

export type QuestKind = 'caza' | 'oleadas' | 'elite' | 'materiales' | 'lugar';

/** A job from the town's board (docs/DISENO.md §6, sim/quests). Offered on the board until taken; once taken it
 *  counts what the party does, and is paid in town when done. */
export interface Quest {
  id: string;
  kind: QuestKind;
  /** As the board says it. */
  text: string;
  need: number;
  done: number;
  /** Hunt: the monster kind (data/biomes foe key). Gathering: the material. */
  foe?: string;
  mat?: MatKey;
  reward: { gold: number; xp: number; mats?: Mats; item?: Rarity };
  taken: boolean;
}

export interface Fallen {
  name: string;
  level: number;
  floor: number;
  killedBy: string;
  /** A unique who fell: they never come back (data/heroes). */
  unique?: UniqueKey;
}

export interface Battle {
  rng: Rng;
  /** Simulated ms since the battle began. */
  t: number;
  floor: number;
  zoneLevel: number;
  party: Adventurer[];
  foes: Foe[];
  wave: number;
  nextFoeId: number;
  /** Where the party is: in town nothing fights; out in the fields the waves come. */
  setting: Setting;
  /** In town: ms until the party sets out for the fields. */
  townLeft: number;
  /** The fields this outing goes out into (data/biomes): their scene, monsters and encounters. */
  biome: Biome;
  /** Time of day, ms since dawn (a day lasts sim/battle DAY_MS; night is its last part). Carried between battles. */
  clock: number;
  /** In town: whether the party has already chosen where to sleep (the inn or out in the open). */
  rested: boolean;
  /** Ms until the next wave arrives (between waves the party catches its breath). */
  waveDelay: number;
  /** Ms until the party may try to retreat again after a failed attempt. */
  retreatCooldown: number;
  policy: RetreatPolicy;
  mode: Mode;
  /** Healing potions the party carries. */
  potions: number;
  /** The open choice, or null. */
  decision: Decision | null;
  nextDecisionId: number;
  /** Adventurers the player chose to let hold on while low (not asked again until they recover). */
  holding: string[];
  /** Effects in force (routes, blessings…). */
  mods: Mod[];
  /** Places found on this run (all floors). */
  places: Place[];
  /** Encounters waiting for the next breather, in order. */
  queue: Queued[];
  /** Cleared waves since the last encounter. */
  sinceEncounter: number;
  /** Gold the party carries (the run's purse: carried from battle to battle, lost on a game over). */
  gold: number;
  outcome: Outcome;
  /** Who died in this battle (for the Monument). */
  fallen: Fallen[];
  /** Waiting at the rest spot to join (sim/aspirants). */
  aspirants: Aspirant[];
  /** Uniques who fell in this run (data/heroes): they never turn up again. */
  gone: UniqueKey[];
  /** Survival (sim/survival): rations carried, ms to the next meal, the party's morale (0…100). */
  food: number;
  mealIn: number;
  morale: number;
  /** The aspirants' own dice, apart from the fight's, so who turns up never changes how the waves go. */
  aspRng: Rng;
  /** Ms until the next chance of a new aspirant turning up. */
  aspirantIn: number;
  /** Ms left on the road back to town (0: not going back). Nothing attacks on the way; meals still go. */
  homeward: number;
  /** Ms before the party considers going back again (after choosing to stay out). */
  homeAskIn: number;
  /** Chance for what is found and traded (loot, the shop, the market): apart, so it never shifts the fights' dice
   *  nor who turns up at the rest spot. */
  lootRng: Rng;
  /** Equipment in the bag (food and potions are counted apart: they stack). */
  bag: Item[];
  /** Prices right now (sim/market): what each kind of thing costs against its base. */
  market: Market;
  /** Raw materials in the bag (data/crafting): they stack, sim/forge. */
  mats: Mats;
  /** The board's jobs, offered and taken (sim/quests). */
  quests: Quest[];
  /** The board's own dice (what is offered), apart from the rest. */
  questRng: Rng;
}

/** What happened during a step, for the renderer, the log and the tests. */
export type SimEvent =
  | { type: 'wave'; wave: number; foes: number[] }
  | { type: 'hit'; from: string | number; to: string | number; dmg: number; crit: boolean }
  | { type: 'dodge'; from: string | number; to: string | number }
  | { type: 'skill'; who: string; skill: string }
  | { type: 'heal'; who: string; to: string; amount: number }
  | { type: 'foeDown'; foe: number; xp: number; gold: number }
  | { type: 'death'; who: string; killedBy: string }
  | { type: 'levelUp'; who: string; level: number }
  | { type: 'retreat'; ok: boolean }
  | { type: 'decision'; decision: Decision }
  | { type: 'chosen'; kind: DecisionKind; choice: string; auto: boolean }
  | { type: 'potion'; to: string; amount: number }
  | { type: 'swap'; back: string; front: string }
  | { type: 'flank'; ok: boolean }
  | { type: 'outcome'; text: string; ok: boolean | null }
  | { type: 'setting'; setting: Setting }
  | { type: 'time'; night: boolean }
  | { type: 'joined'; who: string }
  | { type: 'left'; who: string }
  | { type: 'aspirant'; who: string; what: 'came' | 'met' | 'joined' | 'left'; text: string }
  | { type: 'survival'; what: 'hungry' | 'fed' | 'breaking' | 'falter' | 'home' | 'cheer' | 'errand'; who?: string; text: string }
  | { type: 'gameOver' };
