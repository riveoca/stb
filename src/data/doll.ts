import type { Sex } from '@/sim/types';
import type { WeaponKind } from './weapons';

// The layered character (docs/SPRITES.md): instead of one drawing per hero, a stack of animated sheets — body by sex,
// clothes, boots, hair, helmet, weapon — all on the same timeline, so any combination lines up. This is the list of
// what can be chosen and which sheets it takes; src/game/doll.ts puts them together. A character without a doll (every
// one from before, and every companion) is drawn with their whole sheet as always (data/heroes LOOKS).

/** What the player picks, kept in the save. The body follows their sex and the weapon layer their weapon. */
export interface Doll {
  hair: string;
  hairColour: string;
  clothes: string;
  boots: string;
  /** 'ninguno' = bareheaded. */
  helmet: string;
}

export interface Piece {
  key: string;
  name: string;
}

/** The pieces of each kind; the first is the one worn when nothing (or something no longer there) is chosen. */
export const HAIRS: Piece[] = [
  { key: 'corto', name: 'corto' },
  { key: 'melena', name: 'melena' },
  { key: 'coleta', name: 'coleta' },
];
/** Dark to light: the hair's own shades are repainted with these. */
export const HAIR_COLOURS: (Piece & { ramp: string[] })[] = [
  { key: 'castano', name: 'castaño', ramp: ['#4d3030', '#8c5e3e', '#ae7b4c'] },
  { key: 'negro', name: 'negro', ramp: ['#151a2b', '#212a40', '#43506a'] },
  { key: 'rubio', name: 'rubio', ramp: ['#a96628', '#ebb94f', '#f8dc84'] },
  { key: 'pelirrojo', name: 'pelirrojo', ramp: ['#63192e', '#bb3a3a', '#f08a62'] },
  { key: 'plateado', name: 'plateado', ramp: ['#77839a', '#bcc3cf', '#e6e6e8'] },
];
export const CLOTHES: Piece[] = [
  { key: 'tunica', name: 'túnica' },
  { key: 'abrigo', name: 'abrigo' },
  { key: 'coraza', name: 'coraza' },
];
export const BOOTS: Piece[] = [
  { key: 'botas', name: 'botas' },
  { key: 'grebas', name: 'grebas' },
];
export const HELMETS: Piece[] = [
  { key: 'ninguno', name: 'ninguno' },
  { key: 'capucha', name: 'capucha' },
  { key: 'yelmo', name: 'yelmo' },
];
/** The hair each helmet covers: all of it, or only what is on the head (long hair still falls behind). */
const COVERS: Record<string, 'all' | 'top'> = { capucha: 'all', yelmo: 'top' };

export const DEFAULT_DOLL: Doll = { hair: 'corto', hairColour: 'castano', clothes: 'tunica', boots: 'botas', helmet: 'ninguno' };

const known = (list: Piece[], key: unknown): string => (list.find((p) => p.key === key) ?? list[0]!).key;

/** A doll out of whatever was kept: pieces that don't exist (any more) become the first of their kind. Undefined when
 *  there was none: that character has a drawing of their own. */
export function cleanDoll(raw: unknown): Doll | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const d = raw as Partial<Record<keyof Doll, unknown>>;
  return {
    hair: known(HAIRS, d.hair),
    hairColour: known(HAIR_COLOURS, d.hairColour),
    clothes: known(CLOTHES, d.clothes),
    boots: known(BOOTS, d.boots),
    helmet: known(HELMETS, d.helmet),
  };
}

/** One layer: the sheet it asks for, by name (assets/figs/layers). With `sex`, `<name>_<sex>` is preferred if drawn. */
export interface Layer {
  slot: 'body' | 'hair' | 'clothes' | 'boots' | 'helmet' | 'weapon';
  sheet: string;
  sex?: Sex;
  /** The body and what must be there to make a character; the others are left out when they have no sheet (a
   *  hairstyle with nothing behind the head, a weapon with nothing in the other hand). */
  needed: boolean;
}

/** The layers of a character, farthest first. */
export function layersOf(doll: Doll, sex: Sex, weapon: WeaponKind): Layer[] {
  const covers = COVERS[doll.helmet];
  const out: Layer[] = [
    { slot: 'weapon', sheet: `weapon_${weapon}_back`, needed: false },
    ...(covers !== 'all' ? [{ slot: 'hair', sheet: `hair_${doll.hair}_back`, needed: false } as const] : []),
    { slot: 'body', sheet: 'body', sex, needed: true },
    { slot: 'clothes', sheet: `clothes_${doll.clothes}`, sex, needed: true },
    { slot: 'boots', sheet: `boots_${doll.boots}`, needed: true },
    ...(covers === undefined ? [{ slot: 'hair', sheet: `hair_${doll.hair}`, needed: true } as const] : []),
    ...(doll.helmet !== 'ninguno' ? [{ slot: 'helmet', sheet: `helmet_${doll.helmet}`, needed: true } as const] : []),
    { slot: 'weapon', sheet: `weapon_${weapon}`, needed: true },
  ];
  return out;
}

/** The file each layer is drawn with, given which sheets exist: the finished drawing before the provisional one (at
 *  the same name), the one for their sex before the common one. */
export function pickSheet(layer: Layer, finished: (name: string) => boolean, provisional: (name: string) => boolean): { name: string; provisional: boolean } | null {
  const names = layer.sex !== undefined ? [`${layer.sheet}_${layer.sex}`, layer.sheet] : [layer.sheet];
  for (const name of names) if (finished(name)) return { name, provisional: false };
  for (const name of names) if (provisional(name)) return { name, provisional: true };
  return null;
}
