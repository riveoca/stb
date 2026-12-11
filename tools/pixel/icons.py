"""The interface signs STB draws itself (16 x 16, the size of the kit icons from taskbar-legion), and the bar's plate.

Run: python3 tools/pixel/icons.py [preview.png]   -> src/assets/ui/*.png
"""

from __future__ import annotations

import math
import os
import sys

from kit import OUTLINE, OUTLINE_COLD, RAMP, Sprite, check, preview

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
UI = os.path.join(ROOT, 'src', 'assets', 'ui')
G, ST, S, W, R, M, WT, C, L = (RAMP[k] for k in ('gold', 'steel', 'stone', 'wood', 'red', 'magic', 'water', 'canvas', 'leaf'))


def sun() -> Sprite:
    s = Sprite(16, 16)
    for a in range(8):  # rays
        ang = a * math.pi / 4
        for r in (6, 7):
            s.set(round(7.5 + math.cos(ang) * r), round(7.5 + math.sin(ang) * r), G[3] if r == 6 else G[2])
    s.ellipse(8, 8, 4.2, 4.2, G[3])
    s.shade(G, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == G[3] and (x - 7.5) ** 2 + (y - 7.5) ** 2 < 18], base=3)
    s.set(6, 6, G[5])
    s.set(7, 5, G[5])
    s.outline(OUTLINE)
    return s


def moon() -> Sprite:
    s = Sprite(16, 16)
    s.ellipse(8, 8, 6, 6, ST[5])
    s.ellipse(11, 6, 5, 5, None)  # the bite: a crescent
    cells = [(x, y) for y in range(16) for x in range(16) if s.get(x, y) is not None]
    s.shade(ST, cells, base=5)
    for x, y in ((5, 9), (6, 12), (4, 7)):
        if s.get(x, y) is not None:
            s.set(x, y, ST[4])  # craters
    s.outline(OUTLINE_COLD)
    s.set(13, 3, ST[6])
    s.set(14, 9, ST[5])  # stars
    return s


def potion() -> Sprite:
    s = Sprite(16, 16)
    s.rect(6, 1, 4, 2, W[3])  # cork
    s.set(6, 1, W[4])
    s.rect(6, 3, 4, 3, WT[5])  # neck (glass)
    s.ellipse(8, 10.5, 5, 4.6, WT[5])  # flask
    for y in range(8, 15):  # the liquid, red, lit top-left
        for x in range(2, 14):
            if s.get(x, y) == WT[5] and y >= 9:
                s.set(x, y, R[3])
    s.shade(R, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == R[3]], base=3)
    s.hline(4, 9, 8, R[5])  # surface
    s.set(5, 7, WT[6])
    s.set(4, 8, WT[6])  # glint on the glass
    s.outline(OUTLINE)
    return s


def town() -> Sprite:
    s = Sprite(16, 16)
    s.box(3, 8, 10, 7, S, base=4)  # walls
    s.poly([(1.5, 9), (8, 2.5), (14.5, 9)], R[2])  # roof
    s.shade(R, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == R[2]], base=2)
    s.rect(7, 11, 2, 4, W[1])  # door
    s.set(7, 11, W[2])
    s.rect(4, 10, 2, 2, G[4])  # lit window
    s.rect(10, 10, 2, 2, G[4])
    s.rect(11, 2, 2, 4, S[3])  # chimney
    s.outline(OUTLINE)
    return s


def field() -> Sprite:
    """The fields: a tree on a hill."""
    s = Sprite(16, 16)
    s.ellipse(8, 15, 8, 4, L[3])
    s.shade(L, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == L[3]], base=3)
    s.rect(9, 7, 2, 6, W[2])
    s.ellipse(10, 5.5, 4.4, 3.8, L[4])
    s.shade(L, [(x, y) for y in range(10) for x in range(16) if s.get(x, y) == L[4]], base=4)
    s.outline(OUTLINE)
    return s


def shrink() -> Sprite:
    """Back to the compact band: an arrow down onto a bar."""
    s = Sprite(16, 16)
    s.rect(7, 2, 3, 6, ST[5])
    s.poly([(3.5, 7), (8.5, 12), (13.5, 7)], ST[5])
    s.shade(ST, [(x, y) for y in range(13) for x in range(16) if s.get(x, y) == ST[5]], base=5)
    s.box(2, 13, 13, 2, G, base=3)
    s.outline(OUTLINE_COLD)
    return s


def grow() -> Sprite:
    """To the full view: an arrow up off a bar."""
    s = Sprite(16, 16)
    s.rect(7, 6, 3, 6, ST[5])
    s.poly([(3.5, 7), (8.5, 2), (13.5, 7)], ST[5])
    s.shade(ST, [(x, y) for y in range(13) for x in range(16) if s.get(x, y) == ST[5]], base=5)
    s.box(2, 13, 13, 2, G, base=3)
    s.outline(OUTLINE_COLD)
    return s


def sword() -> Sprite:
    """Risk: a sword."""
    s = Sprite(16, 16)
    for i in range(9):
        s.set(4 + i, 11 - i, ST[6])
        s.set(5 + i, 11 - i, ST[4])
    s.set(13, 2, ST[6])
    s.line(2, 10, 6, 14, G[3])  # guard
    s.set(3, 11, G[4])
    s.line(3, 13, 1, 15, W[2])  # grip
    s.set(2, 14, W[3])
    s.outline(OUTLINE_COLD)
    return s


def power() -> Sprite:
    """Switch the game off: the power sign, a ring open at the top and a bar through the gap."""
    s = Sprite(16, 16)
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - 7.5, y - 8.5)
            top = y < 7 and abs(x - 7.5) < 3.2
            if 4.2 <= d <= 6.2 and not top:
                s.set(x, y, R[3])
    s.shade(R, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == R[3]], base=3)
    s.rect(7, 1, 2, 8, R[4])
    s.set(7, 1, R[5])
    s.outline(OUTLINE)
    return s


def food() -> Sprite:
    """Rations: a roast leg, the meat browned and a bone sticking out."""
    s = Sprite(16, 16)
    s.ellipse(6.5, 6.5, 5.0, 4.2, W[3])
    s.shade(W, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == W[3]], base=3)
    s.set(4, 4, W[5])
    s.set(5, 4, W[5])
    s.line(9, 9, 12, 12, C[4])  # bone
    s.line(10, 9, 13, 12, C[3])
    s.rect(12, 12, 2, 2, C[5])
    s.set(14, 12, C[4])
    s.set(12, 14, C[4])
    s.outline(OUTLINE)
    return s


def mind() -> Sprite:
    """Sanity: a spiral, purple."""
    s = Sprite(16, 16)
    for i in range(140):
        t = i / 140 * 3.2 * math.pi
        r = 0.6 + t * 0.62
        s.set(round(7.5 + math.cos(t) * r), round(7.5 + math.sin(t) * r), M[5] if i < 70 else M[4])
    s.set(7, 7, M[7])
    s.outline(OUTLINE)
    return s


def rest() -> Sprite:
    """Fatigue: two Zs, big and small."""
    s = Sprite(16, 16)
    for (x, y, n, c) in ((1, 6, 7, ST[6]), (10, 1, 4, ST[5])):
        s.hline(x, y, n, c)
        s.hline(x, y + n - 1, n, c)
        for i in range(n):
            s.set(x + n - 1 - i, y + i, c)
    s.outline(OUTLINE_COLD)
    return s


def morale() -> Sprite:
    """Morale: a banner on a pole."""
    s = Sprite(16, 16)
    s.vline(3, 1, 14, W[2])
    s.set(3, 0, G[4])
    s.poly([(4, 2), (14, 2), (11, 5.5), (14, 9), (4, 9)], R[3])
    s.shade(R, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == R[3]], base=3)
    s.set(7, 5, G[4])
    s.set(8, 5, G[4])
    s.outline(OUTLINE)
    return s


def bar_plate() -> Sprite:
    """The bar's nine-slice (slice 5): the window plate of the kit, slimmer, brass at the corners."""
    K0, K1, K2, K3 = '#0b0d17', '#151a2b', '#212a40', '#303c55'
    s = Sprite(16, 16)
    s.rect(1, 1, 14, 14, K1)
    s.hline(1, 0, 14, K0)
    s.hline(1, 15, 14, K0)
    s.vline(0, 1, 14, K0)
    s.vline(15, 1, 14, K0)
    s.hline(1, 1, 14, K3)  # top bevel lit
    s.vline(1, 2, 13, K2)
    s.hline(2, 14, 13, K0)
    for x, y in ((1, 1), (14, 1), (1, 14), (14, 14)):  # brass corner studs
        s.set(x, y, G[3])
    s.set(2, 1, G[2])
    s.set(13, 1, G[2])
    return s


def main() -> None:
    made = {'i_sun': sun(), 'i_moon': moon(), 'i_potion': potion(), 'i_town': town(), 'i_field': field(), 'i_shrink': shrink(), 'i_grow': grow(), 'i_sword': sword(), 'i_power': power(), 'i_food': food(), 'i_mind': mind(), 'i_rest': rest(), 'i_morale': morale(), 'ui_bar': bar_plate()}
    for name, sp in made.items():
        sp.save(os.path.join(UI, f'{name}.png'))
        bad = check(os.path.join(UI, f'{name}.png'))
        if bad:
            print(name, 'off palette:', bad)
    print('ok')
    if len(sys.argv) > 1:
        preview([sp.image() for sp in made.values()], sys.argv[1], zoom=8)


if __name__ == '__main__':
    main()
