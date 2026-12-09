"""The scenery the party comes across (game/props.ts), drawn with the kit in the game's style (docs/ARTE.md).

Run: python3 tools/pixel/props.py [preview.png]
Writes src/assets/props/*.png (stills) and src/assets/figs/prop_*.png + their figs.json entries (animated).
"""

from __future__ import annotations

import json
import math
import os
import random
import sys

from kit import OUTLINE, OUTLINE_COLD, RAMP, Sprite, check, preview, sheet

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
PROPS = os.path.join(ROOT, 'src', 'assets', 'props')
FIGS = os.path.join(ROOT, 'src', 'assets', 'figs')

W, S, ST, F, G, M, C, L, N, WT, R = (RAMP[k] for k in ('wood', 'stone', 'steel', 'fire', 'gold', 'magic', 'canvas', 'leaf', 'night', 'water', 'red'))


def stone(s: Sprite, x: int, y: int, w: int, h: int, seed: int, warm: float = 0.0, base: int = 3) -> None:
    """A rounded stone: lit top-left, shadowed bottom-right, grit, sometimes a crack; `warm` reddens the side facing
    a fire (0…1)."""
    rng = random.Random(seed)
    s.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, S[base])
    cells = [(xx, yy) for yy in range(y, y + h) for xx in range(x, x + w) if s.get(xx, yy) == S[base]]
    s.shade(S, cells, base=base)
    s.speckle(x, y, w, h, [S[base - 1], S[base + 1]], 0.12, seed, only=S)
    if w >= 5 and rng.random() < 0.5:
        s.crack(x + rng.randint(1, w - 3), y + 1, h - 2, S[0], seed + 1)
    if warm > 0:
        for xx, yy in cells:
            if (yy - y) < h * 0.6 and rng.random() < warm:
                s.set(xx, yy, F[2] if s.get(xx, yy) in S[4:] else R[2])


# ── Campfire: a ring of stones warmed by the fire, two split logs with bark and glowing embers, tongues of flame,
#    sparks and a thread of smoke (6 frames). ───────────────────────────────────────────────────────────────────────
def campfire(frame: int) -> Sprite:
    s = Sprite(36, 40)
    g = 39
    # Ash and scorched earth under it.
    s.hline(8, g, 20, S[1])
    s.speckle(8, g, 20, 1, [S[2], N[2]], 0.4, 3)
    # Stones: separate, a little warmed on the side facing the fire.
    for i, (x, w, h) in enumerate(((2, 6, 5), (8, 5, 4), (13, 5, 3), (18, 5, 3), (23, 5, 4), (28, 6, 5))):
        stone(s, x, g - h + 1, w, h, 40 + i)
    # Logs: bark (dark, grained), cut ends with rings, embers along the underside.
    for side, (x0, dx) in enumerate(((6, 1), (29, -1))):
        for i in range(18):
            x = x0 + dx * i
            y = g - 5 - i // 3
            s.set(x, y + 1, W[1])
            s.set(x, y, W[2] if side == 0 else W[1])
            s.set(x, y - 1, W[3] if side == 0 else W[2])
            if i % 5 == 2:
                s.set(x, y, W[0])  # bark crease
        ex, ey = x0, g - 6
        s.rect(ex - (1 if dx > 0 else 0), ey - 1, 2, 3, W[4])  # cut end
        s.set(ex, ey, W[2])  # ring
        s.set(ex - (1 if dx > 0 else 0), ey - 1, W[5])
    for k in range(7):  # embers glowing along the logs (flicker)
        x = 11 + k * 2 + (frame + k) % 2
        s.set(x, g - 5 - (k % 3 == 0), F[1 + (frame + k) % 3])
    s.outline(OUTLINE)
    # Flame: three tongues of teardrop shape; heat decides the tone (no outline: it is light).
    sway = [0, 1, 1, 0, -1, -1][frame % 6]
    base = g - 8

    def tongue(cx: float, height: int, width: float, lean: float) -> list[tuple[int, int, float]]:
        out = []
        for y in range(height):
            t = y / height
            half = width * math.sin(math.pi * (0.12 + 0.88 * (1 - t))) * (1 - t) ** 0.3
            x0 = cx + lean * t * t * 3
            for x in range(round(x0 - half), round(x0 + half) + 1):
                out.append((x, base - y, max(abs(x - x0) / max(0.6, half), t)))
        return out

    hs = [15, 16, 18, 16, 15, 17]
    cells = (
        tongue(18, hs[frame % 6], 5.0, sway)
        + tongue(13, hs[(frame + 2) % 6] - 6, 2.6, sway - 1.2)
        + tongue(23, hs[(frame + 4) % 6] - 7, 2.6, sway + 1.2)
        + tongue(17 + sway, 5 + frame % 3, 1.4, sway * 2)  # a licking tip
    )
    heat: dict[tuple[int, int], float] = {}
    for x, y, h in cells:
        heat[(x, y)] = min(heat.get((x, y), 9), h)
    for (x, y), h in heat.items():
        s.set(x, y, F[0] if h > 0.88 else F[1] if h > 0.7 else F[2] if h > 0.5 else F[3] if h > 0.3 else F[4] if h > 0.12 else F[5])
    # Sparks rising, smoke above.
    for k, (dx, dy) in enumerate([(-5, 20), (4, 23), (0, 26), (-2, 29)]):
        if (frame + k) % 3 != 2:
            s.set(18 + dx + sway, base - dy + (frame % 2), F[4 if k % 2 else 3])
    for k in range(5):
        y = 4 + k * 2 - frame % 2
        x = 18 + round(math.sin((k + frame) * 0.9) * 2)
        s.set(x, y, S[4] if k % 2 else S[3])
    return s


# ── Signpost / notice board: two boards with grain, pinned notices with writing, nails, a post with grass at its foot ─
def signpost() -> Sprite:
    s = Sprite(32, 40)
    g = 39
    s.box(14, 12, 4, 28, W, base=2)
    s.grain(14, 12, 4, 28, W[1], 7, horizontal=False)
    for i, y in enumerate((6, 13)):  # two boards
        s.box(2, y, 28, 7, W, base=3)
        s.grain(2, y, 28, 7, W[2], 11 + i)
        s.hline(3, y + 6, 26, W[1])
    s.rect(2, 12, 28, 1, W[0])  # gap between boards
    # Notices: paper with a curled corner and lines of writing, a red seal.
    for x, y, w, h, seed in ((5, 7, 9, 10, 1), (18, 8, 8, 8, 2)):
        s.box(x, y, w, h, C, base=4)
        s.set(x + w - 1, y + h - 1, C[2])
        rng = random.Random(seed)
        for yy in range(y + 2, y + h - 2, 2):
            ln = rng.randint(w - 5, w - 3)
            s.hline(x + 1, yy, ln, C[1])
        s.set(x + w // 2, y, ST[5])  # pin
    s.set(9, 15, R[3])
    for x, y in ((3, 7), (28, 7), (3, 14), (28, 14)):
        s.set(x, y, ST[5])  # nails
    s.outline(OUTLINE)
    s.grass(10, g, 12, 5, tall=4)
    return s


# ── Tent: canvas with folds and a patch, the flap tied back, ropes to stakes, grass and a lantern ────────────────────
def tent() -> Sprite:
    s = Sprite(48, 40)
    g = 39
    ax, ay = 23, 8
    s.poly([(ax, ay), (5, g + 1), (ax, g + 1)], C[4])
    s.poly([(ax, ay), (ax, g + 1), (42, g + 1)], C[2])
    # Folds: streaks running down from the ridge, lighter on the lit face.
    for k, x_end in enumerate((9, 14, 18, 29, 34, 38)):
        tone = C[3] if x_end < ax else C[1]
        s.line(ax, ay + 3, x_end, g - 1, tone)
        if x_end < ax:
            s.line(ax - 1, ay + 4, x_end + 1, g - 1, C[5])
    s.speckle(5, ay, 38, g - ay, [C[3], C[5]], 0.05, 9, only=[C[4]])
    s.speckle(5, ay, 38, g - ay, [C[1], C[3]], 0.05, 10, only=[C[2]])
    # Patch on the shaded side, with stitches.
    s.rect(31, 27, 5, 4, W[3])
    for x in range(31, 36, 2):
        s.set(x, 27, W[1])
        s.set(x, 30, W[1])
    # Opening: dark inside, the flap tied back on the left.
    s.poly([(ax, 20), (17, g + 1), (29, g + 1)], N[1])
    s.poly([(ax, 25), (20, g + 1), (ax, g + 1)], N[2])
    s.poly([(ax, 20), (15, g + 1), (19, g + 1)], C[5])
    s.set(17, 31, W[1])  # the tie
    s.set(18, 31, W[2])
    s.vline(ax, 3, 6, W[2])
    s.set(ax, 3, W[4])
    s.set(ax + 1, 4, R[3])  # pennant
    s.set(ax + 2, 4, R[2])
    s.set(ax + 1, 5, R[2])
    s.hline(5, g, 38, C[0])
    s.outline(OUTLINE)
    # Ropes and stakes, a lantern glowing at the door.
    s.line(ax, ay, 1, g - 1, W[1])
    s.line(ax, ay, 46, g - 1, W[1])
    s.rect(0, g - 2, 2, 3, W[3])
    s.rect(45, g - 2, 2, 3, W[3])
    s.rect(28, g - 4, 3, 4, G[2])
    s.set(29, g - 3, F[5])
    s.set(29, g - 5, ST[3])
    s.grass(0, g, 48, 21, tall=3)
    return s


# ── Altar: weathered steps with cracks and moss, glowing runes, candles, a faceted crystal pulsing (4 frames) ───────
def altar(frame: int) -> Sprite:
    s = Sprite(36, 40)
    g = 39
    s.box(3, g - 6, 30, 7, S, base=3)  # bottom step
    s.box(7, g - 15, 22, 10, S, base=3)  # block
    s.box(5, g - 18, 26, 4, S, base=4)  # slab
    for i in range(3):
        s.speckle(3, g - 18, 30, 19, [S[2], S[4]], 0.08, 30 + i, only=S[2:6])
    s.crack(10, g - 14, 6, S[1], 4, S[4])
    s.crack(25, g - 17, 5, S[1], 6, S[5])
    s.crack(30, g - 5, 4, S[1], 8)
    s.moss(5, g - 18, 26, 12, depth=2)
    s.moss(3, g - 6, 30, 13, depth=1)
    # Runes on the block glow with the crystal.
    pulse = [0, 1, 2, 1][frame % 4]
    rune = WT[3 + pulse]
    for x0 in (10, 16, 22):
        s.vline(x0 + 1, g - 13, 5, rune)
        s.set(x0, g - 12, rune)
        s.set(x0 + 2, g - 10, rune)
    s.outline(OUTLINE_COLD)
    # Candles on the slab, little flames.
    for x in (7, 27):
        s.rect(x, g - 22, 2, 4, C[5])
        s.set(x + 1, g - 22, C[3])
        s.set(x, g - 23 - frame % 2, F[4])
        s.set(x, g - 24 - frame % 2, F[3])
    # Crystal: facets (light left, dark right), a glint, a halo that pulses.
    cy = g - 28
    s.poly([(18, cy - 9), (13, cy), (18, cy + 8), (23, cy)], WT[3])
    s.poly([(18, cy - 9), (13, cy), (18, cy)], WT[5])
    s.poly([(18, cy - 9), (18, cy), (21, cy - 3)], WT[4])
    s.poly([(18, cy), (18, cy + 8), (23, cy)], WT[2])
    s.poly([(13, cy), (18, cy + 8), (18, cy)], WT[3])
    s.set(16, cy - 4, WT[6])
    s.set(17, cy - 5, WT[6])
    for i in range(pulse + 1):
        for x, y in ((18, cy - 11 - i), (11 - i, cy), (25 + i, cy), (18, cy + 10 + i)):
            if s.get(x, y) is None:
                s.set(x, y, WT[6 - i])
    for x, y in ((12, cy - 3), (24, cy + 4), (15, cy + 7)):
        if (frame + x) % 4 == 0:
            s.set(x, y, WT[6])
    return s


# ── Dungeon entrance: bricks of varied tone with cracks, an arch with a carved keystone, ivy, a torch, rubble, steps
#    down into the dark ─────────────────────────────────────────────────────────────────────────────────────────────────
def doorway() -> Sprite:
    s = Sprite(48, 46)
    g = 45
    # The dark inside, deeper further in.
    s.rect(12, 12, 24, 34, N[0])
    s.rect(14, 28, 20, 18, N[1])
    for i, y in enumerate((42, 39, 36, 33)):  # steps going down, each lit on its edge
        w = 20 - i * 4
        s.hline(14 + i * 2, y, w, S[3 - i] if i < 3 else N[3])
        s.hline(14 + i * 2, y + 1, w, N[2] if i else S[1])
    # Pillars of bricks.
    for x0, base in ((3, 3), (36, 2)):
        rng = random.Random(x0)
        for row, y in enumerate(range(12, g, 4)):
            off = 0 if row % 2 else 2
            for bx in range(x0 - off, x0 + 9, 5):
                xa, xb = max(x0, bx), min(x0 + 9, bx + 5)
                if xb - xa < 2:
                    continue
                s.box(xa, y, xb - xa, 4, S, base=base + rng.choice((-1, 0, 0, 1)))
        s.crack(x0 + 4, 20, 8, S[0], x0 + 2, S[5] if base == 3 else None)
    # The arch: voussoirs fanning around the opening, keystone with a carved mark.
    cx = 24
    for i in range(-12, 13):
        q = (i / 12) ** 2
        top = 3 + round(6 * q)
        bottom = 11 + round(2 * q)
        for y in range(top, bottom):
            s.set(cx + i, y, S[3] if (i + 12) // 4 % 2 else S[4])
        s.set(cx + i, top, S[5] if i < 6 else S[4])
        s.set(cx + i, bottom - 1, S[1])
        if (i + 12) % 4 == 0:
            s.vline(cx + i, top + 1, bottom - top - 1, S[1])
    s.box(cx - 3, 1, 6, 8, S, base=4)
    s.vline(cx, 3, 4, S[1])
    s.hline(cx - 1, 5, 3, S[1])
    # Ivy hanging from the arch and up the left pillar.
    rng = random.Random(77)
    for x in list(range(8, 17)) + list(range(30, 34)):
        if rng.random() < 0.6:
            for d in range(rng.randint(1, 6)):
                y = 9 + d + (x % 3)
                if s.get(x, y) is not None:
                    s.set(x, y, L[2 + (d + x) % 3])
    s.outline(OUTLINE_COLD)
    # Torch on the right pillar.
    s.rect(38, 19, 2, 6, W[1])
    s.rect(37, 18, 4, 2, ST[3])
    s.set(38, 16, F[3])
    s.set(39, 16, F[2])
    s.set(38, 15, F[4])
    s.set(38, 17, F[5])
    # Rubble and grass at the foot.
    for i, x in enumerate((1, 41, 44)):
        stone(s, x, g - 2, 3, 3, 90 + i, base=2)
    s.grass(0, g, 12, 31)
    s.grass(36, g, 12, 32)
    return s


# ── Portal: a frame of crackling violet energy around a starry void, a turning swirl and stray sparks (4 frames) ─────
def portal(frame: int) -> Sprite:
    s = Sprite(36, 46)
    cx, cy, rx, ry = 18, 23, 12, 20
    s.ellipse(cx, cy, rx + 3, ry + 3, M[1])
    s.ellipse(cx, cy, rx + 2, ry + 2, M[3])
    s.ellipse(cx, cy, rx, ry, M[5])
    s.ellipse(cx, cy, rx - 2, ry - 2, N[1])
    s.ellipse(cx, cy, rx - 4, ry - 4, N[0])
    # Rim lit top-left, dim bottom-right; crackles of light running round it.
    for y in range(s.h):
        for x in range(s.w):
            c = s.get(x, y)
            lit = (x - cx) / rx + (y - cy) / ry
            if c in (M[3], M[5]) and lit < -0.7:
                s.set(x, y, M[6] if c == M[5] else M[4])
            elif c in (M[3], M[5]) and lit > 0.8:
                s.set(x, y, M[4] if c == M[5] else M[2])
    for k in range(10):
        a = k * 0.63 + frame * 0.4
        x, y = cx + round(math.cos(a) * (rx + 1)), cy + round(math.sin(a) * (ry + 1))
        s.set(x, y, M[7])
    # Stars inside and a two-armed swirl turning.
    rng = random.Random(5)
    for _ in range(9):
        x, y = cx + rng.randint(-6, 6), cy + rng.randint(-14, 14)
        if s.get(x, y) == N[0] and (rng.random() < 0.7 or frame % 2):
            s.set(x, y, M[6] if rng.random() < 0.5 else ST[6])
    for arm in (0, math.pi):
        for k in range(16):
            a = arm + k * 0.42 + frame * math.pi / 4
            r = 0.6 + k * 0.55
            x, y = cx + round(math.cos(a) * r * 0.6), cy + round(math.sin(a) * r)
            s.set(x, y, M[7] if k < 4 else M[6] if k < 10 else M[4])
    s.outline(OUTLINE)
    for k, (dx, dy) in enumerate(((-15, -8), (14, 5), (-12, 17), (15, -15))):  # stray sparks
        if (frame + k) % 2 == 0:
            s.set(cx + dx, cy + dy, M[6])
    return s


def main() -> None:
    os.makedirs(PROPS, exist_ok=True)
    stills = {'sign': signpost(), 'tent': tent(), 'doorway': doorway()}
    for name, sp in stills.items():
        sp.save(os.path.join(PROPS, f'{name}.png'))
    figs_path = os.path.join(FIGS, 'figs.json')
    figs = json.load(open(figs_path))
    animated = {
        'campfire': ([campfire(i) for i in range(6)], 110),
        'altar': ([altar(i) for i in range(4)], 220),
        'portal': ([portal(i) for i in range(4)], 140),
    }
    for name, (frames, ms) in animated.items():
        im, entry = sheet({'idle': frames}, {'idle': ms}, {'idle': True}, root=frames[0].w // 2, ground=frames[0].h - 1)
        im.save(os.path.join(FIGS, f'prop_{name}.png'))
        figs[f'prop_{name}'] = entry
    json.dump(figs, open(figs_path, 'w'), separators=(',', ':'))
    problems = {p: check(os.path.join(PROPS, p)) for p in os.listdir(PROPS)}
    problems.update({f'prop_{n}': check(os.path.join(FIGS, f'prop_{n}.png')) for n in animated})
    bad = {k: v for k, v in problems.items() if v}
    print('off-palette / soft pixels:', bad or 'none')
    if len(sys.argv) > 1:
        imgs = [campfire(0).image(), signpost().image(), tent().image(), altar(2).image(), doorway().image(), portal(0).image()]
        preview(imgs, sys.argv[1])


if __name__ == '__main__':
    main()
