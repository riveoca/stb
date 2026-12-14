"""The equipment icons of the inventory (16 x 16, like the interface signs): one per kind of weapon, three armours
and three trinkets. The rarity is not drawn: the inventory shows it as the colour of the slot.

Run: python3 tools/pixel/items.py [preview.png]   -> src/assets/items/*.png
"""

from __future__ import annotations

import os
import sys

from kit import OUTLINE, OUTLINE_COLD, RAMP, Sprite, check, preview

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'assets', 'items')
G, ST, W, R, M, WT, C, L = (RAMP[k] for k in ('gold', 'steel', 'wood', 'red', 'magic', 'water', 'canvas', 'leaf'))


def blade(s: Sprite, x0: int, y0: int, n: int, light: str, dark: str) -> None:
    """A diagonal blade going up-right from (x0, y0), two pixels wide, lit on its upper edge."""
    for i in range(n):
        s.set(x0 + i, y0 - i, light)
        s.set(x0 + i + 1, y0 - i, dark)


def sword() -> Sprite:
    s = Sprite(16, 16)
    blade(s, 4, 11, 10, ST[6], ST[4])
    s.set(14, 1, ST[6])
    s.line(2, 10, 6, 14, G[3])  # guard
    s.set(3, 11, G[4])
    s.line(3, 13, 1, 15, W[2])  # grip
    s.set(2, 14, W[3])
    s.set(0, 15, G[3])  # pommel
    s.outline(OUTLINE_COLD)
    return s


def shield() -> Sprite:
    """Sword and shield: a kite shield, the sword's hilt behind it."""
    s = Sprite(16, 16)
    blade(s, 9, 6, 5, ST[6], ST[4])
    s.poly([(2, 3), (11, 3), (11, 9), (6.5, 15), (2, 9)], ST[3])
    s.shade(ST, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == ST[3]], base=3)
    s.poly([(3.5, 4.5), (9.5, 4.5), (9.5, 8.5), (6.5, 13), (3.5, 8.5)], ST[1])
    s.vline(6, 5, 7, G[3])  # the cross
    s.hline(4, 7, 5, G[3])
    s.set(6, 7, G[5])
    s.outline(OUTLINE_COLD)
    return s


def rapier() -> Sprite:
    s = Sprite(16, 16)
    for i in range(11):  # a thin blade
        s.set(4 + i, 11 - i, ST[6] if i % 3 else ST[5])
    s.ellipse(4, 12, 2.6, 2.6, G[3])  # the cup guard
    s.shade(G, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == G[3]], base=3)
    s.set(4, 12, G[1])
    s.line(3, 13, 1, 15, R[2])  # grip
    s.outline(OUTLINE_COLD)
    return s


def daggers() -> Sprite:
    """Two daggers, crossed."""
    s = Sprite(16, 16)
    for i in range(7):
        s.set(5 + i, 9 - i, ST[6])
        s.set(6 + i, 9 - i, ST[4])
        s.set(10 - i, 9 - i, ST[5])
        s.set(9 - i, 9 - i, ST[3])
    s.hline(3, 10, 4, G[3])
    s.hline(9, 10, 4, G[3])
    s.line(4, 11, 2, 13, W[2])
    s.line(11, 11, 13, 13, W[2])
    s.set(1, 14, G[3])
    s.set(14, 14, G[3])
    s.outline(OUTLINE_COLD)
    return s


def mace() -> Sprite:
    """A mace: a flanged head on a wooden shaft."""
    s = Sprite(16, 16)
    s.line(2, 14, 9, 7, W[3])
    s.line(3, 14, 9, 8, W[2])
    s.ellipse(11, 5, 3.6, 3.6, ST[4])
    s.shade(ST, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == ST[4]], base=4)
    for x, y in ((11, 0), (15, 5), (11, 9), (7, 4), (14, 2), (14, 8)):  # flanges
        s.set(x, y, ST[5])
    s.set(10, 4, ST[6])
    s.set(1, 15, G[3])
    s.outline(OUTLINE_COLD)
    return s


def torso(s: Sprite, ramp: list[str], base: int) -> list[tuple[int, int]]:
    """A cuirass silhouette: shoulders, chest narrowing to the waist."""
    s.poly([(1, 3), (5, 2), (11, 2), (15, 3), (15, 7), (12, 7), (12, 14), (4, 14), (4, 7), (1, 7)], ramp[base])
    s.ellipse(8, 2.2, 2.4, 1.6, None)  # the neck
    return [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == ramp[base]]


def leather() -> Sprite:
    """Light armour: a padded or leather jerkin, laced."""
    s = Sprite(16, 16)
    s.shade(W, torso(s, W, 3), base=3)
    for y in (6, 8, 10, 12):
        s.set(7, y, C[4])
        s.set(9, y, C[4])
        s.set(8, y + 1, C[3])
    s.hline(4, 13, 8, W[1])  # belt
    s.set(8, 13, G[3])
    s.outline(OUTLINE)
    return s


def mail() -> Sprite:
    """Medium armour: mail, its rings dotted."""
    s = Sprite(16, 16)
    cells = torso(s, ST, 3)
    s.shade(ST, cells, base=3)
    for x, y in cells:
        if (x + y) % 2 == 0 and s.get(x, y) not in (ST[1],):
            s.set(x, y, ST[2] if y > 8 else ST[4])
    s.hline(4, 13, 8, W[2])
    s.set(8, 13, G[3])
    s.outline(OUTLINE_COLD)
    return s


def plate() -> Sprite:
    """Heavy armour: a plate cuirass with gold trim."""
    s = Sprite(16, 16)
    s.shade(ST, torso(s, ST, 4), base=4)
    s.vline(8, 4, 9, ST[6])  # the ridge
    s.hline(1, 7, 3, G[3])
    s.hline(12, 7, 3, G[3])
    s.hline(4, 13, 8, G[2])
    s.set(6, 5, ST[6])
    s.outline(OUTLINE_COLD)
    return s


def ring() -> Sprite:
    s = Sprite(16, 16)
    s.ellipse(8, 10, 5, 4.4, G[3])
    s.ellipse(8, 10, 3, 2.4, None)
    s.shade(G, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == G[3]], base=3)
    s.ellipse(8, 4.5, 2.6, 2.6, M[5])  # the stone
    s.shade(M, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == M[5]], base=5)
    s.set(7, 3, M[7])
    s.outline(OUTLINE)
    return s


def amulet() -> Sprite:
    s = Sprite(16, 16)
    for i in range(6):  # the chain, a V
        s.set(3 + i, 1 + i, G[4] if i % 2 else G[2])
        s.set(12 - i, 1 + i, G[4] if i % 2 else G[2])
    s.ellipse(8, 10.5, 4, 4.2, G[3])
    s.shade(G, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == G[3]], base=3)
    s.ellipse(8, 10.5, 2.2, 2.4, WT[4])
    s.shade(WT, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == WT[4]], base=4)
    s.set(7, 9, WT[6])
    s.outline(OUTLINE)
    return s


def bracelet() -> Sprite:
    s = Sprite(16, 16)
    s.ellipse(8, 8, 6.4, 4.6, ST[4])
    s.ellipse(8, 8, 4.2, 2.6, None)
    s.shade(ST, [(x, y) for y in range(16) for x in range(16) if s.get(x, y) == ST[4]], base=4)
    for x in (3, 8, 13):  # studs
        s.set(x, 4 if x == 8 else 6, G[4])
    s.set(8, 12, R[4])
    s.outline(OUTLINE_COLD)
    return s


def empty(kind: str) -> Sprite:
    """The faint sign of an empty slot (what goes there), drawn in the slot's own dark tones."""
    src = {'arma': sword(), 'armadura': plate(), 'abalorio': amulet()}[kind]
    s = Sprite(16, 16)
    for y in range(16):
        for x in range(16):
            if src.get(x, y) is not None:
                s.set(x, y, ST[1])
    return s


def main() -> None:
    made = {
        'w_sword': sword(), 'w_shield': shield(), 'w_rapier': rapier(), 'w_daggers': daggers(), 'w_mace': mace(),
        'a_leather': leather(), 'a_mail': mail(), 'a_plate': plate(),
        't_ring': ring(), 't_amulet': amulet(), 't_bracelet': bracelet(),
        'e_arma': empty('arma'), 'e_armadura': empty('armadura'), 'e_abalorio': empty('abalorio'),
    }
    os.makedirs(OUT, exist_ok=True)
    for name, sp in made.items():
        path = os.path.join(OUT, f'{name}.png')
        sp.save(path)
        bad = check(path)
        if bad:
            print(name, 'off palette:', bad)
    print('ok')
    if len(sys.argv) > 1:
        preview([sp.image() for sp in made.values()], sys.argv[1], zoom=8)


if __name__ == '__main__':
    main()
