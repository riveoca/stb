import { cleanDoll } from '@/data/doll';
import type { Item } from '@/data/items';
import type { Market } from '@/sim/market';
import type { Adventurer, Aspirant, Fallen, Mats, Mode, Place, Quest } from '@/sim/types';

// The saved run: what carries from one outing to the next (docs/DISENO.md §4c) — the floor, the party as it is
// (levels, gear, traits, wounds), the purse, the map, the hour, the mode and the monument. A game loaded from it
// starts in town, like every outing; the wave under way when it was saved is not kept.

export const SAVE_KEY = 'stb.save';
const VERSION = 1;

export interface SaveData {
  v: number;
  seed: number;
  floor: number;
  party: Adventurer[];
  gold: number;
  places: Place[];
  clock: number;
  mode: Mode;
  monument: Fallen[];
  /** Waiting at the rest spot (missing in saves from before they existed). */
  aspirants?: Aspirant[];
  /** Survival (missing in older saves: full rations, starting morale). */
  food?: number;
  morale?: number;
  /** Potions in the bag (older saves: the starting few). */
  potions?: number;
  /** Equipment in the bag and the market's prices (older saves: none, base prices). */
  bag?: Item[];
  market?: Market;
  /** Raw materials and the board's jobs (older saves: none; the board fills on reaching town). */
  mats?: Mats;
  quests?: Quest[];
  savedAt: number;
}

/** Where saves live: localStorage (the desktop webview keeps it between runs), or a stand-in in tests. */
export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultStore = (): SaveStore | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function writeSave(data: Omit<SaveData, 'v' | 'savedAt'>, store: SaveStore | null = defaultStore()): boolean {
  if (store === null) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify({ ...data, v: VERSION, savedAt: Date.now() }));
    return true;
  } catch {
    return false; // full or unavailable storage: the game goes on unsaved
  }
}

/** The saved run, or null when there is none or it can't be trusted (another version, damaged). */
export function readSave(store: SaveStore | null = defaultStore()): SaveData | null {
  if (store === null) return null;
  let raw: unknown;
  try {
    const text = store.getItem(SAVE_KEY);
    if (text === null) return null;
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!valid(raw)) return null;
  // the pieces of a layered character may have changed since it was saved
  return {
    ...raw,
    party: raw.party.map(({ doll: kept, ...a }) => {
      const doll = cleanDoll(kept);
      return doll === undefined ? a : { ...a, doll };
    }),
  };
}

export function clearSave(store: SaveStore | null = defaultStore()): void {
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    /* nothing to clear */
  }
}

function valid(d: unknown): d is SaveData {
  if (typeof d !== 'object' || d === null) return false;
  const s = d as Partial<SaveData>;
  const num = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x);
  return (
    s.v === VERSION &&
    num(s.seed) &&
    num(s.floor) &&
    (s.floor ?? 0) >= 1 &&
    num(s.gold) &&
    num(s.clock) &&
    (s.mode === 'farm' || s.mode === 'active') &&
    Array.isArray(s.places) &&
    Array.isArray(s.monument) &&
    (s.aspirants === undefined || Array.isArray(s.aspirants)) &&
    (s.quests === undefined || Array.isArray(s.quests)) &&
    (s.mats === undefined || (typeof s.mats === 'object' && s.mats !== null)) &&
    Array.isArray(s.party) &&
    s.party.length > 0 &&
    s.party.some((a) => a.isPlayer && a.alive) &&
    s.party.every((a) => typeof a.id === 'string' && typeof a.weapon === 'string' && num(a.level) && num(a.hp) && typeof a.gear === 'object' && Array.isArray(a.traits))
  );
}
