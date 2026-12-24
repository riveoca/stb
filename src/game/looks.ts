import { BLADES, CHARMS, DRAWN, HILTS, RECOLORABLE, type Make } from '@/data/materials';
import type { WeaponKind } from '@/data/weapons';

// A hero's weapon in its own materials (data/materials, docs/DISENO.md §7b): the hero's sheet with each part of the
// weapon — red in its mask, the blade (the mace's head); green, the hilt (the mace's shaft) — repainted in its
// material's colours by lightness, so the drawing's shading stays; an enchantment glows around the blade. Masks are
// made with the sheets (tools/pixel/pack_heroes.py). Made once per make and kept.

const sheetUrls = import.meta.glob('../assets/figs/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const maskUrls = import.meta.glob('../assets/figs/masks/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const nameOf = (path: string): string => path.replace(/^.*\/(.+)\.png$/, '$1');

const images = new Map<string, HTMLImageElement>();
const masks = new Map<string, ImageData>();
const made = new Map<string, HTMLCanvasElement | null>();
const urls = new Map<string, string>();

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = fail;
    im.src = url;
  });
}

export function pixels(im: HTMLImageElement): ImageData {
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g === null) throw new Error('no 2d context');
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

/** Load the sheets that have a parts mask, and their masks. Call before asking for any look. */
export async function preloadLooks(): Promise<void> {
  await Promise.all(
    Object.entries(maskUrls).map(async ([path, url]) => {
      const name = nameOf(path);
      const sheet = Object.entries(sheetUrls).find(([p]) => nameOf(p) === name)?.[1];
      if (sheet === undefined) return;
      const [im, mask] = await Promise.all([loadImage(sheet), loadImage(url)]);
      images.set(name, im);
      masks.set(name, pixels(mask));
    }),
  );
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Paint the pixels of one part (mask channel `ch`) with `ramp`, by their lightness within the part. */
function paint(d: Uint8ClampedArray, m: Uint8ClampedArray, ch: 0 | 1, ramp: string[]): void {
  const cols = ramp.map(hex);
  let lo = 255;
  let hi = 0;
  const lum = (i: number): number => 0.3 * (d[i] ?? 0) + 0.59 * (d[i + 1] ?? 0) + 0.11 * (d[i + 2] ?? 0);
  for (let i = 0; i < m.length; i += 4) {
    if ((m[i + ch] ?? 0) < 128 || (m[i + 3] ?? 0) < 128) continue;
    const l = lum(i);
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  for (let i = 0; i < m.length; i += 4) {
    if ((m[i + ch] ?? 0) < 128 || (m[i + 3] ?? 0) < 128) continue;
    const t = (lum(i) - lo) / Math.max(1, hi - lo);
    const c = cols[Math.min(cols.length - 1, Math.floor(t * cols.length))] ?? [0, 0, 0];
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
  }
}

/** Paint a whole drawing (the hair of a layered character) with `ramp`, by lightness; its outline stays. */
export function repaint(data: ImageData, ramp: string[]): ImageData {
  const d = data.data;
  const m = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) {
    const rgb = ((d[i] ?? 0) << 16) | ((d[i + 1] ?? 0) << 8) | (d[i + 2] ?? 0);
    if ((d[i + 3] ?? 0) < 128 || OUTLINES.includes(rgb)) continue;
    m[i] = 255;
    m[i + 3] = 255;
  }
  paint(d, m, 0, ramp);
  return data;
}
/** The outlines of the art (docs/ARTE.md §0): around a figure and inside it. */
const OUTLINES = [0x1c1830, 0x0b0d17];

/** Paint the weapon's parts (its mask) in the materials of `make`, where they are not those it is drawn in. */
export function paintMake(data: ImageData, mask: ImageData, make: Make, drawn: Make): ImageData {
  if (make.blade !== drawn.blade) paint(data.data, mask.data, 0, BLADES[make.blade].ramp);
  if (make.hilt !== drawn.hilt) paint(data.data, mask.data, 1, HILTS[make.hilt].ramp);
  if (make.charm !== undefined) glow(data.data, mask.data, data.width, data.height, CHARMS[make.charm].glow);
  return data;
}

/** The enchantment's glow: the blade's dark outline turns its colour, and a soft halo lies just outside it. */
function glow(d: Uint8ClampedArray, m: Uint8ClampedArray, w: number, h: number, colour: string): void {
  const [r, g, b] = hex(colour);
  const at = (x: number, y: number): number => (y * w + x) * 4;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h;
  const blade = (x: number, y: number): boolean => inside(x, y) && (m[at(x, y)] ?? 0) > 128 && (m[at(x, y) + 3] ?? 0) > 128;
  const near = (x: number, y: number, f: (x: number, y: number) => boolean): boolean => f(x - 1, y) || f(x + 1, y) || f(x, y - 1) || f(x, y + 1);
  // the outline: opaque, dark, not blade, touching the blade
  const rim = new Set<number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (blade(x, y) || (d[i + 3] ?? 0) < 128 || !near(x, y, blade)) continue;
      if ((d[i] ?? 0) + (d[i + 1] ?? 0) + (d[i + 2] ?? 0) < 200) rim.add(y * w + x);
    }
  }
  const onRim = (x: number, y: number): boolean => inside(x, y) && rim.has(y * w + x);
  const halo: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if ((d[i + 3] ?? 0) === 0 && (near(x, y, onRim) || near(x, y, blade))) halo.push(i);
    }
  }
  for (const k of rim) {
    const i = k * 4;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  for (const i of halo) {
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = 110;
  }
}

const same = (a: Make, b: Make): boolean => a.blade === b.blade && a.hilt === b.hilt && a.charm === b.charm;

/** The sheet `sprite` with its weapon made of `make`; null when it needs no repainting (as drawn) or can't be (no
 *  mask: the paladin, the uniques). */
export function lookCanvas(sprite: string, weapon: WeaponKind, make: Make): HTMLCanvasElement | null {
  if (!RECOLORABLE.includes(weapon) || same(make, DRAWN[weapon])) return null;
  const key = `${sprite}|${make.blade}|${make.hilt}|${make.charm ?? ''}`;
  if (made.has(key)) return made.get(key) ?? null;
  const im = images.get(sprite);
  const mask = masks.get(sprite);
  if (im === undefined || mask === undefined) return null;
  const data = paintMake(pixels(im), mask, make, DRAWN[weapon]);
  const c = document.createElement('canvas');
  c.width = data.width;
  c.height = data.height;
  c.getContext('2d')?.putImageData(data, 0, 0);
  made.set(key, c);
  return c;
}

/** The same, as an image address (for the HTML rest spot); null as for lookCanvas. */
export function lookUrl(sprite: string, weapon: WeaponKind, make: Make): string | null {
  const c = lookCanvas(sprite, weapon, make);
  if (c === null) return null;
  const key = `${sprite}|${make.blade}|${make.hilt}|${make.charm ?? ''}`;
  let url = urls.get(key);
  if (url === undefined) {
    url = c.toDataURL('image/png');
    urls.set(key, url);
  }
  return url;
}
