"""Pixel-art kit for STB: draw sprites in code, the way the game's art is built (docs/ARTE.md).

Rules it enforces, learned from the original art (taskbar-legion's sprites and backdrops):
- one palette for everything (tools/pixel/palette.json, 97 colours; every sprite and backdrop uses only these);
- hard pixels: alpha is 0 or 255, no anti-aliasing, no blur, no gradients outside a ramp's steps;
- a 1 px outline in a dark, slightly coloured tone (OUTLINE, never pure black), added around the silhouette;
- materials are RAMPS of 5-7 palette tones; light comes from the top-left: top faces and the top-left edge take the
  lighter steps, the right edge and the bottom the darker ones, and the row touching the ground is the darkest.

Usage: from kit import Sprite, RAMP; s = Sprite(32, 32); s.box(...); s.outline(); s.save('out.png').
Only the standard library and Pillow.
"""

from __future__ import annotations

import json
import os
import random
from typing import Iterable, Sequence

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PALETTE: list[str] = json.load(open(os.path.join(HERE, 'palette.json')))
PALETTE_SET = set(PALETTE)

OUTLINE = '#1e1520'  # the warm near-black outline used on wood, cloth and skin
OUTLINE_COLD = '#0b0d17'  # the colder one, on metal, stone and at the darkest corners

# Ramps, dark -> light, all from the palette (the materials of the original art).
RAMP: dict[str, list[str]] = {
    'wood': ['#4d3030', '#6b4535', '#8c5e3e', '#ae7b4c', '#cb9a63', '#e3bd88'],
    'steel': ['#151a2b', '#303c55', '#5b6880', '#77839a', '#97a1b3', '#bcc3cf', '#e6e6e8'],
    'stone': ['#2e2530', '#4a3c42', '#6b5a59', '#8e7c74', '#b09f91', '#cfc1af', '#e8ddca'],
    'red': ['#3d1427', '#63192e', '#8f2433', '#bb3a3a', '#dc5f48', '#f08a62'],
    'gold': ['#7d4526', '#a96628', '#d08f34', '#ebb94f', '#f8dc84', '#fff4c6'],
    'leaf': ['#1d3f33', '#2a573b', '#3f7343', '#5e8f4b', '#86ab5a', '#b3c873', '#dde49c'],
    'magic': ['#241446', '#371e62', '#4d2b7c', '#673d94', '#8556ad', '#a879c6', '#cba2dd', '#ead2f0'],
    'water': ['#142a2a', '#1d5d68', '#2b7a7c', '#45998f', '#6fb9a6', '#a6d8c2', '#d9f1e3'],
    'fire': ['#8f2433', '#dc5f48', '#f08a62', '#ebb94f', '#f8dc84', '#fff4c6'],
    'canvas': ['#6b5a59', '#8e7c74', '#b09f91', '#cfc1af', '#e8ddca', '#f8f2e4'],
    'skin': ['#9c5c4f', '#c47e64', '#e0a37f', '#f2c7a2'],
    'night': ['#0b0d17', '#151a2b', '#1c1830', '#2a1f3d'],
}
for name, ramp in RAMP.items():
    for c in ramp:
        assert c in PALETTE_SET, f'{name}: {c} is not in the palette'


def rgb(c: str) -> tuple[int, int, int]:
    return int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)


class Sprite:
    """A grid of palette colours (None = transparent). (0, 0) is the top-left."""

    def __init__(self, w: int, h: int) -> None:
        self.w, self.h = w, h
        self.px: list[list[str | None]] = [[None] * w for _ in range(h)]

    # ── Plain drawing ──────────────────────────────────────────────────────────────────────────────────────────────
    def set(self, x: int, y: int, c: str | None) -> None:
        if c is not None and c not in PALETTE_SET:
            raise ValueError(f'{c} is not in the palette')
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = c

    def get(self, x: int, y: int) -> str | None:
        return self.px[y][x] if 0 <= x < self.w and 0 <= y < self.h else None

    def rect(self, x: int, y: int, w: int, h: int, c: str | None) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, c)

    def hline(self, x: int, y: int, w: int, c: str) -> None:
        self.rect(x, y, w, 1, c)

    def vline(self, x: int, y: int, h: int, c: str) -> None:
        self.rect(x, y, 1, h, c)

    def line(self, x0: int, y0: int, x1: int, y1: int, c: str) -> None:
        """A 1 px Bresenham line (clean pixel steps, no doubled corners)."""
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            self.set(x0, y0, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def poly(self, pts: Sequence[tuple[float, float]], c: str) -> None:
        """Fill a polygon (scanline, pixel centres)."""
        ys = [p[1] for p in pts]
        for y in range(max(0, int(min(ys))), min(self.h, int(max(ys)) + 1)):
            cy = y + 0.5
            xs = []
            for i in range(len(pts)):
                (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
                if (y0 <= cy < y1) or (y1 <= cy < y0):
                    xs.append(x0 + (cy - y0) * (x1 - x0) / (y1 - y0))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                for x in range(int(round(a)), int(round(b))):
                    self.set(x, y, c)

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, c: str) -> None:
        for y in range(self.h):
            for x in range(self.w):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                    self.set(x, y, c)

    # ── Shading (light from the top-left) ──────────────────────────────────────────────────────────────────────────
    def box(self, x: int, y: int, w: int, h: int, ramp: Sequence[str], base: int | None = None) -> None:
        """A shaded block: base tone, a lighter top row and left column, a darker right column and bottom row."""
        b = len(ramp) // 2 if base is None else base
        tone = lambda i: ramp[max(0, min(len(ramp) - 1, i))]
        self.rect(x, y, w, h, tone(b))
        self.hline(x, y, w, tone(b + 2))
        self.vline(x, y, h, tone(b + 1))
        self.vline(x + w - 1, y + 1, h - 1, tone(b - 1))
        self.hline(x + 1, y + h - 1, w - 1, tone(b - 1))
        self.set(x, y, tone(b + 2))

    def shade(self, ramp: Sequence[str], mask: Iterable[tuple[int, int]] | None = None, base: int | None = None) -> None:
        """Re-tone every pixel of the shape (or `mask`) along `ramp` by how lit it is: pixels with open space to their
        top-left get lighter steps, those with open space to the bottom-right darker ones (a rounded, lit volume)."""
        b = len(ramp) // 2 if base is None else base
        cells = list(mask) if mask is not None else [(x, y) for y in range(self.h) for x in range(self.w) if self.px[y][x] is not None]
        inside = set(cells)
        out = {}
        for x, y in cells:
            lit = sum(1 for dx, dy in ((-1, 0), (0, -1), (-1, -1)) if (x + dx, y + dy) not in inside)
            dark = sum(1 for dx, dy in ((1, 0), (0, 1), (1, 1)) if (x + dx, y + dy) not in inside)
            out[(x, y)] = ramp[max(0, min(len(ramp) - 1, b + lit - dark))]
        for (x, y), c in out.items():
            self.px[y][x] = c

    def outline(self, c: str = OUTLINE) -> None:
        """A 1 px outline around the silhouette (4-neighbours), drawn on the transparent side."""
        edge = [
            (x, y)
            for y in range(self.h)
            for x in range(self.w)
            if self.px[y][x] is None
            and any(self.get(x + dx, y + dy) not in (None, c) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        ]
        for x, y in edge:
            self.px[y][x] = c

    # ── Detail: texture, wear, nature ──────────────────────────────────────────────────────────────────────────────
    def speckle(self, x: int, y: int, w: int, h: int, tones: Sequence[str], density: float, seed: int, only: Sequence[str] | None = None) -> None:
        """Scatter single pixels of `tones` over the area (texture: grain, grit, rust…), only on pixels whose colour is
        in `only` (default: any painted pixel). Deterministic for a seed."""
        rng = random.Random(seed)
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                cur = self.get(xx, yy)
                if cur is None or (only is not None and cur not in only):
                    continue
                if rng.random() < density:
                    self.set(xx, yy, rng.choice(list(tones)))

    def grain(self, x: int, y: int, w: int, h: int, dark: str, seed: int, horizontal: bool = True) -> None:
        """Wood grain: broken 1 px lines along the board, with a knot now and then."""
        rng = random.Random(seed)
        if horizontal:
            for yy in range(y + 1, y + h - 1, 2):
                xx = x + rng.randint(0, 3)
                while xx < x + w - 1:
                    run = rng.randint(2, 6)
                    for k in range(run):
                        if self.get(xx + k, yy) is not None and xx + k < x + w - 1:
                            self.set(xx + k, yy, dark)
                    xx += run + rng.randint(2, 5)
        else:
            for xx in range(x + 1, x + w - 1, 2):
                yy = y + rng.randint(0, 3)
                while yy < y + h - 1:
                    run = rng.randint(2, 6)
                    for k in range(run):
                        if self.get(xx, yy + k) is not None and yy + k < y + h - 1:
                            self.set(xx, yy + k, dark)
                    yy += run + rng.randint(2, 5)

    def crack(self, x: int, y: int, length: int, dark: str, seed: int, light: str | None = None) -> None:
        """A crack wandering down from (x, y), with a lit pixel beside it (its edge catching the light)."""
        rng = random.Random(seed)
        for _ in range(length):
            if self.get(x, y) is None:
                break
            self.set(x, y, dark)
            if light is not None and self.get(x - 1, y) not in (None, dark):
                self.set(x - 1, y, light)
            y += 1
            x += rng.choice((-1, 0, 0, 1))

    def moss(self, x: int, y: int, w: int, seed: int, tones: Sequence[str] | None = None, depth: int = 2) -> None:
        """Moss on a top edge: clumps hanging down a pixel or two from row y."""
        rng = random.Random(seed)
        tones = tones or RAMP['leaf'][2:6]
        for xx in range(x, x + w):
            if self.get(xx, y) is None or rng.random() < 0.3:
                continue
            for d in range(rng.randint(1, depth)):
                if self.get(xx, y + d) is not None:
                    self.set(xx, y + d, tones[min(len(tones) - 1, max(0, len(tones) - 1 - d - rng.randint(0, 1)))])

    def grass(self, x: int, y: int, w: int, seed: int, tall: int = 3) -> None:
        """Tufts of grass standing on row y (blades of 1-`tall` px, lit tips)."""
        rng = random.Random(seed)
        L = RAMP['leaf']
        for xx in range(x, x + w):
            if rng.random() < 0.45:
                continue
            h = rng.randint(1, tall)
            for k in range(h):
                self.set(xx + (1 if k == h - 1 and rng.random() < 0.3 else 0), y - k, L[2 + min(3, k + rng.randint(0, 1))])

    # ── Out ────────────────────────────────────────────────────────────────────────────────────────────────────────
    def image(self) -> Image.Image:
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for y, row in enumerate(self.px):
            for x, c in enumerate(row):
                if c is not None:
                    im.putpixel((x, y), rgb(c) + (255,))
        return im

    def save(self, path: str) -> None:
        self.image().save(path)

    def copy(self) -> 'Sprite':
        s = Sprite(self.w, self.h)
        s.px = [row[:] for row in self.px]
        return s


def sheet(frames: dict[str, list[Sprite]], ms: dict[str, list[int] | int], loop: dict[str, bool], root: int, ground: int) -> tuple[Image.Image, dict]:
    """Frames -> one sheet (a row per animation) and its entry in the FigDef format of src/assets/figs/figs.json."""
    first = next(iter(frames.values()))[0]
    w, h = first.w, first.h
    cols = max(len(f) for f in frames.values())
    im = Image.new('RGBA', (w * cols, h * len(frames)), (0, 0, 0, 0))
    anims = {}
    for row, (name, fs) in enumerate(frames.items()):
        for i, f in enumerate(fs):
            im.paste(f.image(), (i * w, row * h))
        t = ms[name]
        anims[name] = {'row': row, 'n': len(fs), 'ms': t if isinstance(t, list) else [t] * len(fs), 'loop': loop.get(name, True)}
    return im, {'w': w, 'h': h, 'cols': cols, 'root': root, 'ground': ground, 'anims': anims}


def check(path: str) -> list[str]:
    """What breaks the rules in a PNG: colours off the palette, half-transparent pixels."""
    im = Image.open(path).convert('RGBA')
    bad = set()
    for p in im.getdata():
        if p[3] not in (0, 255):
            bad.add(f'alpha {p[3]}')
        elif p[3] == 255 and '#%02x%02x%02x' % p[:3] not in PALETTE_SET:
            bad.add('#%02x%02x%02x' % p[:3])
    return sorted(bad)


def preview(images: list[Image.Image], path: str, zoom: int = 6, bg: tuple[int, int, int] = (60, 62, 74)) -> None:
    """Images side by side, zoomed, bottoms aligned (to look at them)."""
    W = sum(i.width * zoom + 10 for i in images)
    H = max(i.height for i in images) * zoom
    out = Image.new('RGBA', (W, H), bg + (255,))
    x = 0
    for i in images:
        z = i.resize((i.width * zoom, i.height * zoom), Image.NEAREST)
        out.paste(z, (x, H - z.height), z)
        x += z.width + 10
    out.save(path)
