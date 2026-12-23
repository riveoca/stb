"""Weapon part masks for the heroes drawn in PixelLab (figs/masks/<hero>.png): red where the blade is (the mace's
head), green where the hilt is (the mace's shaft), so the game can paint the weapon in its materials
(src/game/looks.ts). The pack heroes got theirs from their rig (pack_heroes.py); these are found by colour on the
finished sheet, frame by frame:

- steel (rapier, daggers): light, nearly grey pixels in patches of 3 or more (the eyes' whites are smaller);
  the hilt is the dark pixels touching the blade's end nearest the body.
- the priestess's staff: the gold pixels that are not the hair (the hair is the biggest gold patch, the robe's
  trim is thin lines inside the body), and its head is the blue gem and the gold right around it.

Run: python3 tools/pixel/masks.py [--preview out.png]   (after pixellab_import.py and before variants.py)
"""

from __future__ import annotations

import colorsys
import json
import os
import sys

from PIL import Image

from sheet import FIGS

# Only where the weapon can be told from the figure reliably: the rapier's long blade sticks out of the body. The
# daggers are hidden by the body in most frames and the priestess's staff is the same gold as her hair, so they keep
# the weapon as drawn (their staff() and steel() catch only part of it in some frames).
HEROES = {'hero_rapier': 'steel'}


def hsv(c):
    return colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)


def patches(pts: set) -> list[set]:
    out, seen = [], set()
    for q in pts:
        if q in seen:
            continue
        part, stack = set(), [q]
        seen.add(q)
        while stack:
            x, y = stack.pop()
            part.add((x, y))
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    n = (x + dx, y + dy)
                    if n in pts and n not in seen:
                        seen.add(n)
                        stack.append(n)
        out.append(part)
    return out


def sparse(opaque: set, q, r: int = 4, most: float = 0.66) -> bool:
    """Whether q sticks out of the body: few opaque pixels around it (a blade or a staff held out, not a strap or an
    eye inside the figure)."""
    n = sum((q[0] + dx, q[1] + dy) in opaque for dx in range(-r, r + 1) for dy in range(-r, r + 1))
    return n <= most * (2 * r + 1) ** 2


def grow(core: set, ok, steps: int) -> set:
    out = set(core)
    edge = set(core)
    for _ in range(steps):
        nxt = set()
        for x, y in edge:
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n not in out and ok(n):
                    nxt.add(n)
        out |= nxt
        edge = nxt
    return out


def held(opaque: set, cand: set, min_size: int) -> set:
    """The candidate pixels that stick out of the body, in patches of at least min_size, grown back a little into
    the hand (where the weapon crosses the body)."""
    core = {q for q in cand if sparse(opaque, q)}
    core = set().union(*[p for p in patches(core) if len(p) >= min_size]) if core else set()
    return grow(core, lambda n: n in cand, 3)


def steel(im: Image.Image) -> tuple[set, set]:
    px = im.load()
    W, H = im.size
    opaque = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 100}
    if not opaque:
        return set(), set()
    cx = sum(q[0] for q in opaque) / len(opaque)
    cy = sum(q[1] for q in opaque) / len(opaque)
    grey = {q for q in opaque if hsv(px[q])[1] < 0.22 and hsv(px[q])[2] > 0.42}
    blade = held(opaque, grey, 3)
    hilt = set()
    for part in patches(blade):
        if len(part) < 4:
            continue
        end = min(part, key=lambda q: (q[0] - cx) ** 2 + (q[1] - cy) ** 2)
        for dx in range(-1, 2):
            for dy in range(-1, 2):
                n = (end[0] + dx, end[1] + dy)
                if n in opaque and n not in blade and hsv(px[n])[2] < 0.4:
                    hilt.add(n)
    return blade, hilt


def staff(im: Image.Image) -> tuple[set, set]:
    """The staff is held at the figure's front (right) edge and the hair falls behind, so: gold or blue pixels with
    empty space within 3 px to their right, in long patches."""
    px = im.load()
    W, H = im.size
    opaque = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 100}
    front = lambda q: any((q[0] + d, q[1]) not in opaque for d in (1, 2, 3))
    gold, gem = set(), set()
    for q in opaque:
        h, s, v = hsv(px[q])
        if s > 0.3 and v > 0.25 and 0.04 < h < 0.17:
            gold.add(q)
        elif s > 0.3 and v > 0.35 and 0.5 < h < 0.7:
            gem.add(q)
    cand = {q for q in gold | gem if front(q)}
    shaft = set()
    for p in patches(cand):
        ys = [q[1] for q in p]
        xs = [q[0] for q in p]
        if max(max(ys) - min(ys), max(xs) - min(xs)) >= 6:
            shaft |= p
    # the hand's side: the shaft's own gold just left of it
    shaft = grow(shaft, lambda n: n in gold and n[0] > min((q[0] for q in shaft), default=W) - 2, 1)
    head = grow({q for q in shaft if q in gem}, lambda n: n in shaft, 2)
    return head, shaft - head


def make(name: str, kind: str) -> Image.Image:
    sheet = Image.open(os.path.join(FIGS, f'{name}.png')).convert('RGBA')
    e = json.load(open(os.path.join(FIGS, 'figs.json')))[name]
    mask = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
    mp = mask.load()
    for a in e['anims'].values():
        for i in range(a['n']):
            x0, y0 = i * e['w'], a['row'] * e['h']
            cell = sheet.crop((x0, y0, x0 + e['w'], y0 + e['h']))
            blade, hilt = (steel if kind == 'steel' else staff)(cell)
            for x, y in blade:
                mp[x0 + x, y0 + y] = (255, 0, 0, 255)
            for x, y in hilt:
                mp[x0 + x, y0 + y] = (0, 255, 0, 255)
    return mask


def main() -> None:
    os.makedirs(os.path.join(FIGS, 'masks'), exist_ok=True)
    previews = []
    for name, kind in HEROES.items():
        m = make(name, kind)
        m.save(os.path.join(FIGS, 'masks', f'{name}.png'), optimize=True)
        sheet = Image.open(os.path.join(FIGS, f'{name}.png')).convert('RGBA')
        bg = Image.new('RGBA', sheet.size, (30, 32, 44, 255))
        bg.alpha_composite(sheet)
        over = Image.blend(bg, Image.alpha_composite(bg, m), 0.75)
        previews.append(over)
        print(name, 'mask')
    if '--preview' in sys.argv:
        out = sys.argv[sys.argv.index('--preview') + 1]
        W = max(p.width for p in previews)
        P = Image.new('RGBA', (W, sum(p.height for p in previews)), (0, 0, 0, 255))
        y = 0
        for p in previews:
            P.alpha_composite(p, (0, y))
            y += p.height
        P.resize((P.width * 2, P.height * 2), Image.NEAREST).save(out)


if __name__ == '__main__':
    main()
