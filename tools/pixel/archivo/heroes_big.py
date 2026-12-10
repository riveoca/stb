"""ARCHIVED: an early try at drawing the heroes by hand, no longer used.

STB's heroes at the size of the user's class sheet (about 40 x 60), built piece by piece after it.

The sheet (ref/clases.png) is only looked at: proportions, which pieces each class wears, colours. Nothing is taken
from its pixels. Each hero is a stack of pieces (the back of the hair, the face, every lock of the fringe, the coat,
sleeves, boots, the weapon), each one a shape filled from its own palette ramp and lit from the top-left: a lit rim,
a base, a shadow down-right, and a cleft where it overlaps what lies under it. Faces are drawn by hand on top.

Run: python3 tools/pixel/archivo/heroes_big.py [preview.png]
"""

from __future__ import annotations

import sys

from PIL import Image


INK = '#1c1830'
RAMPS: dict[str, list[str]] = {
    'hair': ['#0b0d17', '#1c1830', '#2a1f3d', '#45294f', '#8556ad'],
    'coat': ['#0d1230', '#161f4a', '#241446', '#371e62', '#673d94'],
    'pants': ['#0b0d17', '#150d2a', '#1c1830', '#2a1f3d', '#45294f'],
    'skin': ['#9c5c4f', '#c47e64', '#e0a37f', '#f2c7a2', '#fbe3c8'],
    'silver': ['#303c55', '#5b6880', '#97a1b3', '#bcc3cf', '#e6e6e8'],
    'leather': ['#1e1520', '#33212a', '#4d3030', '#6b4535', '#8c5e3e'],
    'gold': ['#7d4526', '#a96628', '#d08f34', '#ebb94f', '#f8dc84'],
}


def hexrgb(c: str) -> tuple[int, int, int]:
    return int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)


Cell = tuple[int, int]


def poly(pts: list[tuple[float, float]]) -> set[Cell]:
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    out = set()
    for y in range(int(min(ys)), int(max(ys)) + 1):
        for x in range(int(min(xs)), int(max(xs)) + 1):
            cx, cy = x + 0.5, y + 0.5
            inside = False
            j = len(pts) - 1
            for i in range(len(pts)):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > cy) != (yj > cy) and cx < (xj - xi) * (cy - yi) / (yj - yi) + xi:
                    inside = not inside
                j = i
            if inside:
                out.add((x, y))
    return out


def ellipse(cx: float, cy: float, rx: float, ry: float) -> set[Cell]:
    return {(x, y) for y in range(int(cy - ry) - 1, int(cy + ry) + 2) for x in range(int(cx - rx) - 1, int(cx + rx) + 2)
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1}


def rect(x: int, y: int, w: int, h: int) -> set[Cell]:
    return {(i, j) for j in range(y, y + h) for i in range(x, x + w)}


def line(x0: float, y0: float, x1: float, y1: float, width: float = 1) -> set[Cell]:
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    out = set()
    for k in range(n + 1):
        t = k / n
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        out |= {(round(x + dx), round(y)) for dx in [i * 0.5 - (width - 1) / 2 for i in range(int(width * 2) - 1)]} if width > 1 else {(round(x), round(y))}
    return out


class Figure:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.px: dict[Cell, tuple[str, int]] = {}  # cell -> (ramp, tone)
        self.raw: dict[Cell, str] = {}  # hand-drawn pixels (exact colours)

    def part(self, cells: set[Cell], ramp: str, base: int = 2, rim: bool = True, shade: int = 2, cleft: bool = True) -> None:
        cells = {c for c in cells if 0 <= c[0] < self.w and 0 <= c[1] < self.h}
        if cleft:  # what lies under, just below/right of the new piece, falls into its shadow
            for (x, y) in cells:
                for q in ((x, y + 1), (x + 1, y), (x + 1, y + 1)):
                    if q not in cells and q in self.px:
                        r, t = self.px[q]
                        self.px[q] = (r, max(0, min(t, 1) if t > 1 else t - 1 if t > 0 else 0))
        for (x, y) in cells:
            t = base
            if shade and any(q not in cells for q in ((x + 1, y), (x, y + 1), (x + 1, y + 1)) + (((x + 2, y + 1), (x + 1, y + 2)) if shade > 1 else ())):
                t = base - 1
            if rim and ((x, y - 1) not in cells or (x - 1, y) not in cells) and (x + 1, y + 1) in cells:
                t = base + 1
            self.px[(x, y)] = (ramp, t)
            self.raw.pop((x, y), None)

    def tone(self, cells, ramp: str, t: int) -> None:
        for c in cells:
            if 0 <= c[0] < self.w and 0 <= c[1] < self.h:
                self.px[c] = (ramp, t)
                self.raw.pop(c, None)

    def stamp(self, x: int, y: int, rows: list[str], legend: dict[str, str]) -> None:
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != '.':
                    self.raw[(x + i, y + j)] = legend[ch]
                    self.px.setdefault((x + i, y + j), ('skin', 2))

    def image(self) -> Image.Image:
        im = Image.new('RGBA', (self.w + 2, self.h + 2), (0, 0, 0, 0))
        o = im.load()
        for (x, y), (r, t) in self.px.items():
            o[x + 1, y + 1] = hexrgb(self.raw.get((x, y), RAMPS[r][t])) + (255,)
        ink = hexrgb(INK) + (255,)
        for y in range(self.h + 2):
            for x in range(self.w + 2):
                if o[x, y][3] == 0 and any(0 <= x + dx < self.w + 2 and 0 <= y + dy < self.h + 2 and o[x + dx, y + dy][3] and o[x + dx, y + dy] != ink for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    o[x, y] = ink
        return im


FACE = {
    'o': INK, 'k': '#0d1230', 'i': '#2e4a88', 'j': '#5a8bc2', 'w': '#fffaf0', 'y': '#ebb94f',
    'S': '#c47e64', 'T': '#e0a37f', 'R': '#ee9f72', 'M': '#93455f', 'N': '#da7b66',
}

EYE_L = [
    '.oooo.',
    'oookko',
    'okkkwo',
    'okiiko',
    'okijio',
    'oijjjo',
    '.oooo.',
]
EYE_R = [
    '.oooo.',
    'okkooo',
    'owkkko',
    'okiiko',
    'oijiko',
    'ojjjio',
    '.oooo.',
]


EYE_FAR = [
    '.ooo.',
    'ookko',
    'okkwo',
    'okiio',
    'oijjo',
    '.ooo.',
]
EYE_NEAR = [
    '.ooooo',
    'ooookko',
    'okkkkwo',
    'okiikko',
    'okijiko',
    'oijjjio',
    '.ooooo.',
]
MOUTH = [
    'oMo',
    '.N.',
]


def swordsman() -> Image.Image:
    """The swordsman, three-quarters to the right: far side on the left of the picture."""
    f = Figure(40, 60)
    H, C, S, P, SV, G, LE = 'hair', 'coat', 'skin', 'pants', 'silver', 'gold', 'leather'
    # --- far leg (back, darker), near leg (front, a step ahead)
    f.part(poly([(13, 47), (18, 47), (17, 56), (13, 56)]), P, base=1)
    f.part(poly([(21, 47), (26, 47), (27, 56), (22, 56)]), P, base=2)
    f.part(ellipse(15, 51, 1.8, 1.5), SV, base=1)  # knee guards
    f.part(ellipse(24, 51, 2, 1.6), SV, base=2)
    f.part(poly([(12, 55), (18, 55), (18, 60), (11, 60)]), SV, base=1)  # boots
    f.part(poly([(21, 55), (27, 55), (30, 58), (30, 60), (21, 60)]), SV, base=2)
    f.tone(rect(11, 59, 7, 1) | rect(21, 59, 9, 1), SV, 0)
    f.tone(line(12, 56, 17, 56) | line(21, 56, 26, 56), SV, 3)
    # --- far arm, behind the body
    f.part(poly([(14, 34), (11, 36), (8, 44), (11, 45), (14, 40)]), C, base=1)
    # --- coat: body and tails; the opening sits toward the near side
    f.part(poly([(14, 33), (28, 33), (29, 43), (31, 51), (26, 49), (21, 46), (16, 49), (11, 51), (13, 43)]), C)
    f.part(poly([(20, 34), (24, 34), (24, 43), (20, 43)]), P, base=2, rim=False)  # dark shirt in the opening
    f.tone(line(24, 34, 25, 43), SV, 3)  # piping along the near lapel
    f.tone(line(19, 34, 19, 43), SV, 2)
    f.tone(line(25, 45, 27, 50) | line(12, 51, 16, 49) | line(27, 49, 31, 51), SV, 2)  # and on the tails
    f.part(rect(13, 42, 17, 2), LE, rim=False)  # belt
    f.tone({(22, 42), (23, 42), (22, 43), (23, 43)}, G, 3)  # buckle
    f.tone({(22, 43)}, G, 1)
    f.part(line(27, 35, 16, 42), LE, rim=False, shade=0)  # sword strap across the chest
    f.tone({(25, 37), (19, 40)}, SV, 4)  # studs
    f.part(poly([(15, 31), (27, 31), (26, 35), (16, 35)]), SV, base=2)  # high collar
    f.tone(line(16, 31, 26, 31), SV, 4)
    f.tone(line(17, 34, 25, 34), SV, 1)
    f.part(ellipse(13.5, 34.5, 2.6, 1.8), SV, base=1)  # far pauldron
    # --- near arm, in front
    f.part(poly([(27, 33), (30, 35), (33, 44), (30, 45), (27, 39)]), C, base=3)
    f.tone(line(28, 37, 30, 44), C, 1)
    f.part(ellipse(28.5, 34.5, 3, 2), SV, base=2)  # near pauldron, lit
    f.tone({(27, 33), (28, 33), (26, 34)}, SV, 4)
    # --- swords: grip in the fist, guard, blade with a lit edge and a dark spine
    f.part(line(10, 48, 3, 58, 2), SV, base=2, shade=1)
    f.tone(line(9, 48, 2, 58), SV, 4)
    f.tone(line(11, 48, 4, 58), SV, 0)
    f.part(line(8, 47, 11, 47), G, rim=False, shade=0)
    f.part(line(32, 48, 37, 59, 2), SV, base=3, shade=1)
    f.tone(line(33, 48, 38, 59), SV, 4)
    f.tone(line(31, 49, 36, 59), SV, 1)
    f.part(line(30, 47, 34, 47), G, rim=False, shade=0)
    f.part(ellipse(9.5, 45.2, 2.1, 1.8), P, base=2)  # gloved fists
    f.part(ellipse(31.5, 45.2, 2.3, 1.9), P, base=3)
    f.tone({(10, 43), (32, 43)}, G, 3)  # pommels
    # --- head: the back of the hair bulges behind (left), the face turns right
    back = ellipse(19, 17, 16, 14) | ellipse(13, 9, 8, 6) | ellipse(25, 8, 8, 5.5)
    back |= poly([(3, 15), (10, 16), (8, 30), (2, 27)]) | poly([(31, 16), (36, 16), (36, 27), (33, 29)])
    f.part(back, H)
    for sp in ([(15, 4), (19, -1), (21, 4)], [(29, 6), (35, 6), (33, 10)], [(2, 14), (1, 9), (6, 10)], [(5, 8), (5, 3), (10, 5)]):
        f.part(poly(sp), H, base=2, rim=False)
    f.tone(line(7, 11, 10, 8) | line(15, 5, 16, 9) | line(28, 9, 31, 12) | line(4, 18, 6, 15), H, 1)  # clefts between locks
    f.tone({(16, 7), (10, 11), (23, 7), (20, 8), (28, 10), (13, 9), (27, 10), (14, 9), (21, 8), (9, 11), (12, 8)}, H, 3)  # sheen: short strokes along the crown, one per lock
    f.tone({(14, 8), (26, 8), (11, 9), (15, 7), (22, 7), (10, 10), (27, 9), (21, 7)}, H, 4)
    f.part(ellipse(22, 25, 10, 8.5) | poly([(14, 27), (31, 26), (26, 33), (19, 32)]), S, base=3, shade=1)
    f.part(ellipse(31.5, 25, 1.6, 2.2), S, base=2)  # near cheek bulge
    for sp in ([(10, 13), (17, 13), (12, 26)], [(14, 13), (22, 13), (18, 22)], [(19, 13), (26, 13), (24, 24)],
               [(24, 13), (32, 13), (30, 22)], [(30, 13), (35, 15), (33, 26)], [(8, 14), (13, 14), (10, 30)]):
        f.part(poly(sp), H, base=2, rim=False, cleft=False)
    f.tone(line(12, 15, 13, 19) | line(19, 15, 20, 18) | line(26, 15, 27, 18), H, 3)
    f.tone(line(13, 21, 17, 21) | line(22, 21, 29, 21), S, 1)  # shade under the fringe
    # --- face, by hand
    f.stamp(14, 21, EYE_FAR, FACE)
    f.stamp(22, 21, EYE_NEAR, FACE)
    f.stamp(14, 28, ['RR'], FACE)
    f.stamp(28, 28, ['RR'], FACE)
    f.stamp(22, 29, MOUTH, FACE)
    return f.image()


def preview(images: list[Image.Image], path: str, z: int = 8) -> None:
    W = sum(i.width * z + 4 * z for i in images)
    H = max(i.height for i in images) * z
    out = Image.new('RGBA', (W, H), (200, 200, 210, 255))
    x = 0
    for i in images:
        s = i.resize((i.width * z, i.height * z), Image.NEAREST)
        out.paste(s, (x, H - s.height), s)
        x += s.width + 4 * z
    out.save(path)


if __name__ == '__main__':
    preview([swordsman()], sys.argv[1] if len(sys.argv) > 1 else 'heroes_big.png')
