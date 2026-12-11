"""What every script that makes figure sheets shares: the paths, the cell the strip plays (docs/ARTE.md), the game's
palette in Lab, and the shrink that turns a big drawing into a strip-sized sprite.

  CW x CH   the cell of one frame (96 x 70); RX the x of the figure's root, GROUND the row its feet stand on
  nearest   the palette colour closest to an RGB colour (in Lab)
  pixelate  scale an RGBA image down, snap it to the palette, clean it up and outline it
  flash     the hit flash of a frame
"""

from __future__ import annotations

import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
FIGS = os.path.join(ROOT, 'src', 'assets', 'figs')
REF = os.path.join(HERE, 'ref')
CW, CH, RX, GROUND = 96, 70, 40, 64
OUTLINE = (0x1c, 0x18, 0x30, 255)

PAL = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in json.load(open(os.path.join(HERE, 'palette.json')))]


def lab(c):
    def f(u):
        u /= 255
        return ((u + 0.055) / 1.055) ** 2.4 if u > 0.04045 else u / 12.92
    r, g, b = (f(v) for v in c)
    X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    Y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883

    def g_(t):
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return (116 * g_(Y) - 16, 500 * (g_(X) - g_(Y)), 200 * (g_(Y) - g_(Z)))


PALLAB = [(p, lab(p)) for p in PAL]
_cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}


def nearest(c):
    """Looked up by 4-step bins of RGB, judged on the bin's middle colour, so the answer never depends on which
    colour of the bin came first (it did: regenerating one hero changed the others' shading)."""
    k = (c[0] // 4, c[1] // 4, c[2] // 4)
    if k not in _cache:
        L = lab((k[0] * 4 + 2, k[1] * 4 + 2, k[2] * 4 + 2))
        _cache[k] = min(PALLAB, key=lambda q: (q[1][0] - L[0]) ** 2 + (q[1][1] - L[1]) ** 2 + (q[1][2] - L[2]) ** 2)[0]
    return _cache[k]


N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))


def pixelate(rgba: Image.Image, scale: float = 0.6) -> Image.Image:
    w, h = rgba.size
    W, H = round(w * scale), round(h * scale)
    small = rgba.resize((W, H), Image.BOX)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    s = small.load()
    o = out.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = s[x, y]
            if a >= 100:
                o[x, y] = nearest((r, g, b)) + (255,)

    def inside(x, y):
        return 0 <= x < W and 0 <= y < H and o[x, y][3]
    # fill bites: an empty pixel held by three or four sides of the figure takes its darkest neighbour
    for _ in range(2):
        fill = []
        for y in range(H):
            for x in range(W):
                if not o[x, y][3]:
                    nb = [o[x + dx, y + dy] for dx, dy in N4 if inside(x + dx, y + dy)]
                    if len(nb) >= 3:
                        fill.append(((x, y), min(nb, key=lambda c: sum(c[:3]))))
        for p, c in fill:
            o[p] = c
    # drop lone pixels sticking out (held by one side only)
    for y in range(H):
        for x in range(W):
            if o[x, y][3] and sum(inside(x + dx, y + dy) for dx, dy in N4) <= 1:
                o[x, y] = (0, 0, 0, 0)
    # despeckle: a pixel unlike all four neighbours, three of which agree, joins them
    src = out.copy().load()
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if not src[x, y][3]:
                continue
            nb = [src[x + dx, y + dy] for dx, dy in N4]
            if all(n[3] for n in nb) and src[x, y] not in nb:
                for c in nb:
                    if nb.count(c) >= 3:
                        o[x, y] = c
                        break
    # outline: empty pixels next to the figure
    add = [(x, y) for y in range(H) for x in range(W) if not o[x, y][3] and any(inside(x + dx, y + dy) for dx, dy in N4)]
    for p in add:
        o[p] = OUTLINE
    return out


def flash(im: Image.Image) -> Image.Image:
    """The hit flash: every colour a third of the way toward white, snapped back to the palette."""
    out = im.copy()
    p = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = p[x, y]
            if a:
                p[x, y] = nearest(((2 * r + 255) // 3, (2 * g + 235) // 3, (2 * b + 225) // 3)) + (255,)
    return out


def add_spans(defs: dict) -> None:
    """Write each hero's `span` into its figs.json entry: how far it reaches left and right of its root while
    standing (all idle frames, weapon included). The strip spaces the party by it, so a wide hero gets more room.
    Reads the sheets on disk, so call it after they are saved."""
    for name, e in defs.items():
        if not name.startswith('hero_'):
            continue
        im = Image.open(os.path.join(FIGS, f'{name}.png')).convert('RGBA')
        idle = e['anims']['idle']
        left = right = 0
        for i in range(idle['n']):
            bb = im.crop((i * e['w'], idle['row'] * e['h'], (i + 1) * e['w'], (idle['row'] + 1) * e['h'])).getbbox()
            if bb:
                left = max(left, e['root'] - bb[0])
                right = max(right, bb[2] - e['root'])
        e['span'] = [left, right]
