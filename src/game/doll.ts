import dollJson from '@/assets/figs/layers/doll.json';
import { HAIR_COLOURS, layersOf, pickSheet, type Doll } from '@/data/doll';
import { DRAWN, type Make } from '@/data/materials';
import type { WeaponKind } from '@/data/weapons';
import type { Sex } from '@/sim/types';
import { loadImage, paintMake, pixels, repaint } from './looks';

// The layered character put together (data/doll, docs/SPRITES.md): its layers are stacked into one sheet, all frames at
// once, so the strip, the portraits and the maker play it like any other figure and nothing can slip out of step. Made
// once per combination and kept. Finished drawings live in figs/layers/; until there is one, the provisional one of the
// same name in figs/layers/provisional/ (tools/pixel/layers.py) stands in.

const finishedUrls = import.meta.glob('../assets/figs/layers/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const provisionalUrls = import.meta.glob('../assets/figs/layers/provisional/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const finishedMaskUrls = import.meta.glob('../assets/figs/layers/masks/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const provisionalMaskUrls = import.meta.glob('../assets/figs/layers/provisional/masks/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const byName = (urls: Record<string, string>): Map<string, string> => new Map(Object.entries(urls).map(([path, url]) => [path.replace(/^.*\/(.+)\.png$/, '$1'), url]));
const FINISHED = { sheets: byName(finishedUrls), masks: byName(finishedMaskUrls) };
const PROVISIONAL = { sheets: byName(provisionalUrls), masks: byName(provisionalMaskUrls) };

/** The timeline and geometry every layer shares. */
export const DOLL_FIG = dollJson;

/** A character drawn by layers: what they wear, their body and what they hold. */
export interface DollLook {
  doll: Doll;
  sex: Sex;
  weapon: WeaponKind;
  make: Make;
}

/** Someone's layered look, or null when they have a drawing of their own. */
export function dollLookOf(a: { doll?: Doll; sex?: Sex; weapon: WeaponKind }, make: Make): DollLook | null {
  return a.doll === undefined ? null : { doll: a.doll, sex: a.sex ?? 'hombre', weapon: a.weapon, make };
}

export function dollKey(l: DollLook): string {
  const { hair, hairColour, clothes, boots, helmet } = l.doll;
  return ['doll', l.sex, l.weapon, hair, hairColour, clothes, boots, helmet, l.make.blade, l.make.hilt, l.make.charm ?? ''].join('|');
}

const pickedOf = (l: DollLook) =>
  layersOf(l.doll, l.sex, l.weapon).flatMap((layer) => {
    const found = pickSheet(layer, (n) => FINISHED.sheets.has(n), (n) => PROVISIONAL.sheets.has(n));
    return found === null ? [] : [{ layer, ...found }];
  });

/** Whether any of its layers is still a stand-in. */
export function isProvisional(l: DollLook): boolean {
  return pickedOf(l).some((p) => p.provisional);
}

const images = new Map<string, Promise<HTMLImageElement>>();
function image(url: string): Promise<HTMLImageElement> {
  let im = images.get(url);
  if (im === undefined) {
    im = loadImage(url);
    images.set(url, im);
  }
  return im;
}

const made = new Map<string, Promise<HTMLCanvasElement>>();

/** The character's sheet (geometry: DOLL_FIG). */
export function dollCanvas(l: DollLook): Promise<HTMLCanvasElement> {
  const key = dollKey(l);
  let c = made.get(key);
  if (c === undefined) {
    c = compose(l);
    made.set(key, c);
    // a failed load is not kept: the next one to ask tries again
    c.catch(() => made.delete(key));
  }
  return c;
}

async function compose(l: DollLook): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = DOLL_FIG.w * DOLL_FIG.cols;
  canvas.height = DOLL_FIG.h * Object.keys(DOLL_FIG.anims).length;
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('no 2d context');
  const layers = await Promise.all(
    pickedOf(l).map(async ({ layer, name, provisional }) => {
      const from = provisional ? PROVISIONAL : FINISHED;
      const im = await image(from.sheets.get(name) ?? '');
      if (layer.slot === 'hair') {
        const ramp = HAIR_COLOURS.find((c) => c.key === l.doll.hairColour)?.ramp;
        return ramp === undefined ? im : canvasOf(repaint(pixels(im), ramp));
      }
      const mask = layer.slot === 'weapon' ? from.masks.get(name) : undefined;
      if (mask === undefined) return im;
      return canvasOf(paintMake(pixels(im), pixels(await image(mask)), l.make, DRAWN[l.weapon]));
    }),
  );
  for (const layer of layers) g.drawImage(layer, 0, 0);
  return canvas;
}

function canvasOf(data: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = data.width;
  c.height = data.height;
  c.getContext('2d')?.putImageData(data, 0, 0);
  return c;
}

/** The same, as an image address (for the HTML panels). */
export async function dollUrl(l: DollLook): Promise<string> {
  return (await dollCanvas(l)).toDataURL('image/png');
}
