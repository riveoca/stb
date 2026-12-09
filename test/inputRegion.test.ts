import { describe, it, expect } from 'vitest';
import { gridToRects, type Rect } from '@/platform/inputRegion';

// The Linux overlay's clickable area is the set of grid cells over a real surface (src/platform/inputRegion.ts).
// The rectangles must cover exactly those cells, no more, and merge so the window manager gets a short list.

const box = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1;
const covered = (rects: Rect[], x: number, y: number): boolean =>
  rects.some(([rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h);

describe('gridToRects', () => {
  it('returns nothing for a fully transparent window', () => {
    expect(gridToRects(() => false, 200, 100, 10)).toEqual([]);
  });

  it('merges one solid block into a single rectangle', () => {
    expect(gridToRects(box(20, 60, 180, 100), 200, 100, 10)).toEqual([[20, 60, 160, 40]]);
  });

  it('covers the whole window when everything is interactive, including a ragged last row and column', () => {
    expect(gridToRects(() => true, 205, 95, 10)).toEqual([[0, 0, 205, 95]]);
  });

  it('keeps separate surfaces apart and covers exactly the hit cells', () => {
    const strip = box(0, 80, 200, 100);
    const panel = box(50, 10, 90, 50);
    const hit = (x: number, y: number): boolean => strip(x, y) || panel(x, y);
    const rects = gridToRects(hit, 200, 100, 10);
    expect(rects).toHaveLength(2);
    for (let y = 5; y < 100; y += 10) {
      for (let x = 5; x < 200; x += 10) expect(covered(rects, x, y)).toBe(hit(x, y));
    }
  });
});
