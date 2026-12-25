"""PROVISIONAL layers of the layered character (docs/SPRITES.md): one sheet per layer — body by sex, hair, clothes,
boots, helmet, weapon — all on one skeleton and one timeline, so any combination lines up in every frame.

These are stand-ins drawn by code, not the game's art: they fix the choreography (where the head, the hands and the
feet are in each frame) and let the game be built and tested. A finished drawing with the same file name in
src/assets/figs/layers/ takes the place of the one in layers/provisional/ by itself (src/game/doll.ts).

Writes src/assets/figs/layers/provisional/*.png, the weapons' part masks in provisional/masks/ (red the blade, green
the hilt, as masks.py) and the shared timeline in src/assets/figs/layers/doll.json.

Run: python3 tools/pixel/layers.py [--preview out.png]
     python3 tools/pixel/layers.py --check   (measures every sheet, finished ones too; writes nothing)
     python3 tools/pixel/layers.py --guide out.png   (the bodies' frames with head, hands and feet marked, to draw over)
"""

from __future__ import annotations

import json
import math
import os
import sys
from dataclasses import dataclass, replace

from PIL import Image, ImageDraw

from kit import RAMP
from sheet import CH, CW, FIGS, GROUND, OUTLINE, PAL, RX

LAYERS = os.path.join(FIGS, 'layers')
PROV = os.path.join(LAYERS, 'provisional')
SS = 4  # shapes are drawn this much bigger, then reduced to hard pixels
SEXES = ('hombre', 'mujer')

ANIMS = {
    'idle': ([170] * 6, True),
    'run': ([70] * 8, True),
    'attack': ([110, 80, 70, 40, 50, 60, 80, 90, 120], False),
    'hurt': ([50, 60, 70, 70, 80, 80, 90], False),
    'death': ([80, 80, 80, 80, 80, 80, 80, 80, 700], False),
}
COLS = max(len(ms) for ms, _ in ANIMS.values())

Pt = tuple[float, float]


# ── The skeleton ───────────────────────────────────────────────────────────────────────────────────────────────────
# Lengths in art px. Angles in degrees on the screen: 0 = right, 90 = down. Feet and hip are measured from the root on
# the ground, hands from the shoulder.

@dataclass(frozen=True)
class Pose:
    hip: Pt = (0, -14.5)
    lean: float = 3  # the torso, forward
    nod: float = 0  # the head, forward (on top of the lean)
    foot_f: Pt = (4.5, -2.5)
    foot_b: Pt = (-4.5, -2.5)
    hand_f: Pt = (7, 6.5)
    hand_b: Pt = (-4, 8)
    blade: float = -40  # the front weapon
    blade_b: float = 150  # the back one
    sway: float = 0  # how far loose hair and skirts trail behind
    rot: float = 0  # the whole figure, falling forward
    shift: float = 0  # and moved along the ground, to stay in the cell


IDLE = Pose()


def poses() -> dict[str, list[Pose]]:
    out: dict[str, list[Pose]] = {}
    breath = [0, 0.4, 0.9, 1, 0.7, 0.2]
    out['idle'] = [replace(IDLE, hip=(0, -14.5 + 0.6 * b), hand_f=(7, 6.5 + 0.7 * b), hand_b=(-4, 8 + 0.6 * b), blade=-40 + 3 * b, sway=b) for b in breath]

    run = []
    for i in range(8):
        a = 2 * math.pi * i / 8

        def foot(ph: float) -> Pt:
            return (7.5 * math.cos(ph) + 0.5, -2.5 - max(0.0, 5 * math.sin(-ph)))
        run.append(Pose(hip=(0, -14.5 - 1.2 * abs(math.sin(a))), lean=12, foot_f=foot(a), foot_b=foot(a + math.pi),
                        hand_f=(5.5 - 2.5 * math.cos(a), 6 + 0.8 * math.sin(a)), hand_b=(-1 + 6 * math.cos(a), 6.5), blade=-25 + 5 * math.sin(a),
                        blade_b=160, sway=4 + math.sin(2 * a)))
    out['run'] = run

    step = replace(IDLE, foot_f=(8, -2.5), foot_b=(-6.5, -2.5))
    out['attack'] = [
        replace(IDLE, hand_f=(5, 1), blade=-75, lean=0),
        replace(IDLE, hand_f=(0, -6.5), blade=-115, lean=-5, hip=(-1, -14), hand_b=(4, 6)),
        replace(IDLE, hand_f=(-2.5, -8.5), blade=-140, lean=-8, hip=(-1.5, -13.5), hand_b=(6, 5), sway=-1),
        replace(step, hand_f=(7, -7), blade=-45, lean=8, hip=(2, -13.5), hand_b=(1, 8), sway=4, blade_b=60),
        replace(step, hand_f=(10.5, 0.5), blade=10, lean=14, hip=(3, -12.5), hand_b=(-5, 7), sway=5, blade_b=20),
        replace(step, hand_f=(9.5, 5), blade=35, lean=15, hip=(3, -12.5), hand_b=(-6, 6), sway=3, blade_b=10),
        replace(step, hand_f=(9, 6), blade=38, lean=12, hip=(2.5, -13), hand_b=(-5, 7), sway=1, blade_b=40),
        replace(IDLE, hand_f=(8, 6.5), blade=0, lean=7, hip=(1, -14), foot_f=(6, -2.5), blade_b=110),
        replace(IDLE, hand_f=(7, 6.5), blade=-30, lean=4),
    ]

    def hit(k: float) -> Pose:
        return replace(IDLE, hip=(-2.5 * k, -14.5 + 0.8 * k), lean=3 - 17 * k, nod=8 * k, hand_f=(7 + 1.5 * k, 6.5 - 5 * k), hand_b=(-4 + 9 * k, 8 - 5 * k), blade=-40 - 30 * k, sway=-3 * k)
    out['hurt'] = [hit(k) for k in (0.5, 1, 1, 0.8, 0.55, 0.3, 0.1)]

    down = Pose(hip=(-1, -7.5), lean=14, foot_f=(4.5, -2.5), foot_b=(-9, -2.5), hand_f=(7, 7), hand_b=(3, 8), blade=25, nod=14)
    flat = Pose(hip=(0, -14.5), lean=0, foot_f=(1.5, -1.5), foot_b=(-1.5, -2.5), hand_f=(3, -9.5), hand_b=(-3, 9), blade=0, blade_b=5, nod=-10)
    out['death'] = [
        hit(0.8),
        replace(hit(0.6), hip=(-2, -12.5), hand_f=(7, 5), blade=0),
        replace(down, hip=(-1, -10.5), lean=8),
        down,
        replace(down, lean=22, nod=18),
        replace(down, lean=38, nod=16, hand_f=(6, 4), blade=15, blade_b=30, hip=(0, -7)),
        replace(flat, rot=66, shift=-16, hand_f=(4, -8), blade=8, blade_b=20),
        replace(flat, rot=84, shift=-18),
        replace(flat, rot=86, shift=-18),
    ]
    return out


class Rig:
    """A pose solved: where every joint is in the cell, and shapes in the frames of the torso and the head."""

    THIGH = SHIN = 6.6
    ARM = 5.6
    TORSO = 11.0

    def __init__(self, p: Pose) -> None:
        self.p = p
        self.dy = 0.0
        lean = math.radians(p.lean)
        up = (math.sin(lean), -math.cos(lean))
        hip = p.hip
        neck = (hip[0] + up[0] * self.TORSO, hip[1] + up[1] * self.TORSO)
        shoulder = (neck[0] - up[0] * 1.8, neck[1] - up[1] * 1.8)
        self.head_a = p.lean + p.nod
        h = math.radians(self.head_a)
        head = (neck[0] + 8 * math.sin(h) + 0.8 * math.cos(h), neck[1] - 8 * math.cos(h) + 0.8 * math.sin(h))
        raw = {'hip': hip, 'neck': neck, 'shoulder': shoulder, 'head': head}
        for side, foot, hand in (('f', p.foot_f, p.hand_f), ('b', p.foot_b, p.hand_b)):
            raw[f'knee_{side}'], raw[f'ankle_{side}'] = self.bend(hip, foot, self.THIGH, self.SHIN, 1)
            raw[f'elbow_{side}'], raw[f'hand_{side}'] = self.bend(shoulder, (shoulder[0] + hand[0], shoulder[1] + hand[1]), self.ARM, self.ARM, -1)
        self.raw = raw
        if p.rot:  # lying: the lowest of the body rests on the ground
            low = max(self.at(raw[k])[1] + r for k, r in (('head', 8.5), ('hip', 4), ('neck', 3), ('ankle_f', 2), ('ankle_b', 2), ('knee_f', 2)))
            self.dy = GROUND - 1 - low

    @staticmethod
    def bend(a: Pt, b: Pt, l1: float, l2: float, way: int) -> tuple[Pt, Pt]:
        """Two bones from a towards b: the joint in the middle and where the end gets to."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 0.01
        reach = min(d, (l1 + l2) * 0.995)
        ux, uy = dx / d, dy / d
        along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
        off = math.sqrt(max(0.0, l1 * l1 - along * along))
        # `way` 1 bends towards the front (knees), -1 towards the back (elbows)
        side = (uy, -ux)
        return (a[0] + ux * along + side[0] * off * way, a[1] + uy * along + side[1] * off * way), (a[0] + ux * reach, a[1] + uy * reach)

    def at(self, q: Pt) -> Pt:
        r = math.radians(self.p.rot)
        x, y = q
        return (RX + self.p.shift + x * math.cos(r) - y * math.sin(r), GROUND + x * math.sin(r) + y * math.cos(r) + self.dy)

    def j(self, name: str) -> Pt:
        return self.at(self.raw[name])

    def local(self, origin: str, angle: float, pts: list[Pt]) -> list[Pt]:
        """Points given in the frame of a joint turned by `angle` (x to the front, y down)."""
        a = math.radians(angle)
        ox, oy = self.raw[origin]
        return [self.at((ox + x * math.cos(a) - y * math.sin(a), oy + x * math.sin(a) + y * math.cos(a))) for x, y in pts]

    def head(self, pts: list[Pt]) -> list[Pt]:
        return self.local('head', self.head_a, pts)

    def torso(self, pts: list[Pt]) -> list[Pt]:
        """In the torso's frame: from the hip (y 0) up to the neck (y -11)."""
        return self.local('hip', self.p.lean, pts)

    def foot(self, side: str, pts: list[Pt]) -> list[Pt]:
        lift = -2.5 - self.raw[f'ankle_{side}'][1]
        return self.local(f'ankle_{side}', min(40.0, max(0.0, lift) * 9), pts)


# ── Drawing one layer's frame ──────────────────────────────────────────────────────────────────────────────────────

def rgb(c: str) -> tuple[int, int, int]:
    return int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)


class Cell:
    def __init__(self) -> None:
        self.px: dict[tuple[int, int], tuple[int, int, int]] = {}
        self.part: dict[tuple[int, int], str] = {}

    def shape(self, draw, ramp: list[str], part: str = '', keep: int = 128, line: bool = True) -> None:
        """Fill what `draw` paints (4x) with a ramp of dark, middle, light: lit from the top left, darker at the right and
        below, and a dark line where it lies over something of the same layer."""
        big = Image.new('L', (CW * SS, CH * SS), 0)
        draw(ImageDraw.Draw(big))
        small = big.reduce(SS).load()
        on = {(x, y) for y in range(CH) for x in range(CW) if small[x, y] >= keep}
        dark, mid, light = (rgb(c) for c in ramp)
        if line:
            for x, y in on:
                for n in ((x - 1, y), (x + 1, y), (x, y + 1)):
                    if n not in on and n in self.px:
                        self.px[n] = dark
        for x, y in on:
            lit = (x - 1, y - 1) not in on or (x, y - 1) not in on
            shade = (x + 1, y) not in on or (x, y + 1) not in on
            self.px[x, y] = mid if lit == shade else light if lit else dark
            self.part[x, y] = part

    def dots(self, pts: list[Pt], colour: str) -> None:
        for x, y in pts:
            self.px[math.floor(x), math.floor(y)] = rgb(colour)

    def image(self) -> Image.Image:
        im = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        p = im.load()
        # cloth and hair lie on the ground, they don't go through it
        self.px = {q: c for q, c in self.px.items() if q[1] < GROUND}
        for (x, y), c in self.px.items():
            if not (1 <= x < CW - 1 and 1 <= y < CH - 1):
                raise ValueError(f'out of the cell at {x},{y}')
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n not in self.px:
                    p[n] = OUTLINE
        for q, c in self.px.items():
            p[q] = c + (255,)
        return im

    def mask(self) -> Image.Image:
        im = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        p = im.load()
        for q, part in self.part.items():
            if part in ('blade', 'hilt'):
                p[q] = (255, 0, 0, 255) if part == 'blade' else (0, 255, 0, 255)
        return im

    def rest(self) -> None:
        """A weapon that would sink into the ground lies on it."""
        low = max((y for _, y in self.px), default=0)
        d = low - (GROUND - 1)
        if d > 0:
            self.px = {(x, y - d): c for (x, y), c in self.px.items()}
            self.part = {(x, y - d): c for (x, y), c in self.part.items()}


def poly(pts: list[Pt]):
    return lambda g: g.polygon([(x * SS, y * SS) for x, y in pts], fill=255)


def limb(pts: list[Pt], width: float):
    def draw(g: ImageDraw.ImageDraw) -> None:
        r = width * SS / 2
        big = [(x * SS, y * SS) for x, y in pts]
        g.line(big, fill=255, width=round(width * SS))
        for x, y in big:
            g.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return draw


def ball(c: Pt, r: float):
    return lambda g: g.ellipse(((c[0] - r) * SS, (c[1] - r) * SS, (c[0] + r) * SS, (c[1] + r) * SS), fill=255)


def lerp(a: Pt, b: Pt, t: float) -> Pt:
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t


def tones(name: str, i: int = 0) -> list[str]:
    return RAMP[name][i:i + 3]


SKIN = ['#c47e64', '#e0a37f', '#f2c7a2']
UNDER = ['#212a40', '#303c55', '#43506a']  # what the body wears under the clothes
CLOTH = ['#151a2b', '#212a40', '#303c55']


def leg(r: Rig, s: str) -> list[Pt]:
    return [r.j('hip'), r.j(f'knee_{s}'), r.j(f'ankle_{s}')]


def arm(r: Rig, s: str) -> list[Pt]:
    return [r.j('shoulder'), r.j(f'elbow_{s}'), r.j(f'hand_{s}')]


def torso_shape(r: Rig, sex: str, grow: float = 0) -> list[Pt]:
    if sex == 'hombre':
        pts = [(-5, -10.5), (4.5, -10.5), (5.2, -7), (3.8, 0.5), (-3.8, 0.5), (-5.2, -6)]
    else:
        pts = [(-3.6, -10.5), (3, -10.5), (4.6, -6.8), (2.4, -3.6), (3.8, 0.8), (-4.2, 0.8), (-2.8, -3.6), (-3.8, -7)]
    return r.torso([(x + math.copysign(grow, x), y) for x, y in pts])


def widths(sex: str) -> tuple[float, float]:
    return (4.4, 3.6) if sex == 'hombre' else (3.8, 3.0)  # legs, arms


# ── The layers ─────────────────────────────────────────────────────────────────────────────────────────────────────

def body(c: Cell, r: Rig, sex: str) -> None:
    lw, aw = widths(sex)
    foot = [(-2, -1.4), (1.6, -1.6), (4, 0.4), (4, 1.6), (-2, 1.6)]
    c.shape(limb(arm(r, 'b'), aw), SKIN)
    for s in 'bf':
        a, b, d = leg(r, s)
        c.shape(limb([a, b, d], lw), SKIN)
        c.shape(limb([a, lerp(a, b, 0.7)], lw + 0.5), UNDER)
        c.shape(poly(r.foot(s, foot)), SKIN, line=False)
    c.shape(limb([r.j('neck'), r.j('head')], 3.4), SKIN)
    c.shape(poly(torso_shape(r, sex)), UNDER)
    head = [(-8, -2), (-6, -7), (0, -8.5), (5.5, -7), (7.6, -3), (7.5, 0.4), (8.8, 2.4), (7.4, 3.4), (6.8, 6.2), (3.5, 8), (-2, 7.4), (-6, 4.5)]
    c.shape(poly(r.head(head)), SKIN)
    # the face, from the side: one eye, the brow (heavier on him, lashes on her), the cheek
    c.dots(r.head([(4, 0), (4, 1), (4, 2), (5, 0), (5, 2)]), '#0b0d17')
    c.dots(r.head([(5, 1)]), '#3f68a6')
    c.dots(r.head([(3, 0)] if sex == 'mujer' else [(3, -2.4), (4, -2.4), (5, -2.4)]), '#0b0d17')
    if sex == 'mujer':
        c.dots(r.head([(4, 4.4), (5, 4.4)]), '#ee9f72')
    c.shape(limb(arm(r, 'f'), aw), SKIN)
    c.shape(ball(r.j('hand_f'), aw / 2 + 0.4), SKIN, line=False)


HAIR = ['#73403f', '#ae7b4c', '#cb9a63']  # repainted in the chosen colour by the game (src/data/doll.ts)
CAP = [(-9.6, 3), (-10.6, -3), (-8, -8.6), (-2, -11), (4.6, -10), (8.8, -6)]


def hair_front(c: Cell, r: Rig, style: str) -> None:
    if style == 'corto':
        c.shape(poly(r.head([(-12, 1), (-10.6, -3), (-11.4, -7), (-7.4, -8.4), (-5, -11.6), (-1, -10.6), (3.6, -11.4), (5, -9), (9.8, -7), (8.6, -4), (10, -0.6), (6.4, -3), (5, 0), (2.6, -3.4), (0.6, 0.4), (-1.6, -2), (-2.6, 4), (-4.6, 2), (-6.4, 6.4), (-8, 4)])), HAIR)
    elif style == 'melena':
        c.shape(poly(r.head(CAP + [(9.4, -1.4), (6.6, -4), (3, -3.2), (0.4, -1), (0.6, 5), (-0.8, 10.5), (-3.4, 8), (-5.4, 11), (-8.6, 8)])), HAIR)
    else:
        c.shape(poly(r.head(CAP + [(9.6, -0.6), (7, -3.4), (3.4, -4.4), (0, -3), (-1.6, 4.6), (-3.6, 1.4), (-6.4, 3.6)])), HAIR)


def hair_back(c: Cell, r: Rig, style: str) -> None:
    w = r.p.sway

    def trail(pts: list[Pt]) -> list[Pt]:
        return r.head([(x - w * max(0.0, y + 2) / 14, y) for x, y in pts])
    if style == 'melena':
        c.shape(poly(trail([(-4, -8), (-10, -4), (-11.6, 4), (-12.6, 12), (-13.6, 18), (-10, 16.6), (-8, 20), (-5.6, 16.6), (-3, 18.4), (-1, 9), (0, 0)])), HAIR)
    elif style == 'coleta':
        c.shape(poly(trail([(-7.6, -7), (-11, -8.6), (-15, -5), (-17.4, 2), (-17, 9), (-18.4, 14), (-14, 11.6), (-12.4, 5), (-11.4, 0), (-8, -2)])), HAIR)
        c.shape(ball(r.head([(-9.6, -5.6)])[0], 1.6), tones('red', 1))


def clothes(c: Cell, r: Rig, kind: str, sex: str) -> None:
    lw, aw = widths(sex)
    w = r.p.sway

    def skirt(length: float, flare: float) -> list[Pt]:
        # it hangs from the belt and follows the legs
        spread = max(0.0, (abs(r.raw['knee_f'][0] - r.raw['knee_b'][0]) - 4) * 0.45)
        return r.torso([(-4.6, -2), (4.4, -2), (4.8 + flare + spread, length), (0.6, length - 1), (-5.2 - flare - spread - w * 0.7, length)])

    main = {'tunica': tones('leaf', 1), 'abrigo': tones('red', 0), 'coraza': RAMP['steel'][2:5]}[kind]
    sleeve = tones('canvas', 1) if kind == 'tunica' else main
    full = 0.72 if kind != 'coraza' else 0.8
    c.shape(limb([r.j('shoulder'), r.j('elbow_b'), lerp(r.j('elbow_b'), r.j('hand_b'), full)], aw + 1.2), sleeve)
    for s in 'bf':
        c.shape(limb(leg(r, s), lw + 1), CLOTH)
    if kind == 'abrigo':
        c.shape(poly(skirt(9.5, 1.6)), main)
    elif kind == 'tunica':
        c.shape(poly(skirt(7.5 if sex == 'mujer' else 4.5, 1.8 if sex == 'mujer' else 0.8)), main)
    else:
        c.shape(poly(skirt(3.6, 1.0)), main)
    c.shape(poly(torso_shape(r, sex, 0.9)), main)
    c.shape(limb(r.torso([(-3.6, -1.4), (3.6, -1.4)]), 1.7), tones('wood', 1) if kind != 'coraza' else tones('gold', 1))
    if kind == 'abrigo':
        c.shape(limb(r.torso([(2.4, -10), (3.6, -3)]), 1.3), tones('gold', 1), line=False)
    if kind == 'coraza':
        c.shape(limb(r.torso([(-3.6, -10.2), (3.4, -10.2)]), 1.5), tones('gold', 1), line=False)
    c.shape(limb([r.j('shoulder'), r.j('elbow_f'), lerp(r.j('elbow_f'), r.j('hand_f'), full)], aw + 1.2), sleeve)
    if kind == 'coraza':
        c.shape(ball(r.j('shoulder'), 3.3), RAMP['steel'][3:6])


def boots(c: Cell, r: Rig, kind: str) -> None:
    ramp = tones('wood', 0) if kind == 'botas' else RAMP['steel'][2:5]
    top = 0.35 if kind == 'botas' else 0.05
    for s in 'bf':
        k, a = r.j(f'knee_{s}'), r.j(f'ankle_{s}')
        c.shape(limb([lerp(k, a, top), a], 5.4), ramp)
        c.shape(poly(r.foot(s, [(-2.8, -1.6), (1.6, -2.2), (5, 0), (5, 1.6), (-2.8, 1.6)])), ramp, line=False)
        if kind == 'grebas':
            c.shape(ball(k, 1.9), tones('gold', 1))


def helmet(c: Cell, r: Rig, kind: str) -> None:
    if kind == 'capucha':
        c.shape(poly(r.head([(-14, 3), (-11, -7), (-5, -11.6), (2, -12), (7.6, -9.6), (9.4, -4.6), (5, -5), (2.2, -1.4), (2, 4), (4, 8.6), (0, 10.6), (-8, 10)])), tones('magic', 0))
    else:
        c.shape(poly(r.head([(-9.6, 5), (-10.4, -3), (-7.6, -8.8), (-1, -11), (5, -9.8), (8.8, -6), (9.4, -2.4), (2.6, -2.4), (1.8, 2), (3.4, 7.6), (-0.6, 9), (-6, 8)])), RAMP['steel'][2:5])
        c.shape(limb(r.head([(-9, -2.4), (9, -2.8)]), 1.4), tones('gold', 1), line=False)
        c.shape(poly(r.head([(-10, -10), (-3, -13), (4, -12.4), (4, -10.4), (-3, -10.6), (-9, -6.6)])), tones('red', 1))


def blade(c: Cell, hand: Pt, angle: float, length: float, width: float, guard: float, steel: list[str], hilt: list[str]) -> None:
    a = math.radians(angle)
    d = (math.cos(a), math.sin(a))
    n = (-d[1], d[0])

    def at(along: float, side: float = 0) -> Pt:
        return hand[0] + d[0] * along + n[0] * side, hand[1] + d[1] * along + n[1] * side
    c.shape(limb([at(-2), at(2)], 2), hilt, 'hilt', 100)
    c.shape(poly([at(2, -width / 2), at(length - 2, -width / 2), at(length), at(length - 2, width / 2), at(2, width / 2)]), steel, 'blade', 84, line=False)
    c.shape(limb([at(2, -guard), at(2, guard)], 1.5), hilt, 'hilt', 100, line=False)


STEEL = RAMP['steel'][3:5] + ['#e6e6e8']
IRON = RAMP['steel'][1:4]


def weapon(c: Cell, r: Rig, kind: str) -> None:
    hand, a = r.j('hand_f'), r.p.blade
    if kind == 'sword':
        blade(c, hand, a, 19, 2.4, 2.6, STEEL, IRON)
    elif kind == 'rapier':
        # held to the front, it thrusts
        blade(c, hand, a * 0.35 - 3 if abs(a) < 60 else -30, 21, 1.5, 2, STEEL, tones('gold', 1))
    elif kind == 'daggers':
        blade(c, hand, a * 0.6, 10, 2.1, 1.4, STEEL, IRON)
    elif kind == 'mace':
        up = math.radians(a - 25 if not r.p.rot else a)
        d = (math.cos(up), math.sin(up))
        end = (hand[0] + d[0] * 13, hand[1] + d[1] * 13)
        c.shape(limb([(hand[0] - d[0] * 8, hand[1] - d[1] * 8), end], 1.9), tones('gold', 1), 'hilt', 100)
        c.shape(ball(end, 3), ['#3f68a6', '#82b0da', '#e1f0fb'], 'blade')
    else:  # the shield; its sword is in the other hand (weapon_back)
        turn = r.p.rot * 0.9
        kite = [(-4.6, -7.4), (0, -8.8), (4.6, -7.4), (4.4, 1.4), (0, 9), (-4.4, 1.4)]
        t = math.radians(turn)

        def place(k: float) -> list[Pt]:
            return [(hand[0] + 0.6 + (x * math.cos(t) - y * math.sin(t)) * k, hand[1] - 1 + (x * math.sin(t) + y * math.cos(t)) * k) for x, y in kite]
        c.shape(poly(place(1)), tones('gold', 1))
        c.shape(poly(place(0.72)), ['#2e4a88', '#3f68a6', '#5a8bc2'], line=False)
        c.shape(limb([place(0.42)[1], place(0.42)[4]], 1.3), tones('gold', 2), line=False)
    c.rest()


def weapon_back(c: Cell, r: Rig, kind: str) -> None:
    if kind == 'shield':
        blade(c, r.j('hand_b'), r.p.blade_b, 16, 2.4, 2.4, STEEL, tones('wood', 1))
    elif kind == 'daggers':
        blade(c, r.j('hand_b'), r.p.blade_b, 10, 2.1, 1.4, STEEL, IRON)
    c.rest()


# Every sheet: its file name and how each frame is drawn. The names are the ones src/data/doll.ts puts together.
SHEETS = {
    **{f'body_{s}': lambda c, r, s=s: body(c, r, s) for s in SEXES},
    **{f'hair_{h}': lambda c, r, h=h: hair_front(c, r, h) for h in ('corto', 'melena', 'coleta')},
    **{f'hair_{h}_back': lambda c, r, h=h: hair_back(c, r, h) for h in ('melena', 'coleta')},
    **{f'clothes_{k}_{s}': lambda c, r, k=k, s=s: clothes(c, r, k, s) for k in ('tunica', 'abrigo', 'coraza') for s in SEXES},
    **{f'boots_{k}': lambda c, r, k=k: boots(c, r, k) for k in ('botas', 'grebas')},
    **{f'helmet_{k}': lambda c, r, k=k: helmet(c, r, k) for k in ('capucha', 'yelmo')},
    **{f'weapon_{k}': lambda c, r, k=k: weapon(c, r, k) for k in ('sword', 'shield', 'rapier', 'daggers', 'mace')},
    **{f'weapon_{k}_back': lambda c, r, k=k: weapon_back(c, r, k) for k in ('shield', 'daggers')},
}
WEAPONS = ('sword', 'shield', 'rapier', 'daggers', 'mace')


def build() -> tuple[dict[str, Image.Image], dict[str, Image.Image]]:
    rigs = {an: [Rig(p) for p in ps] for an, ps in poses().items()}
    for an, (ms, _) in ANIMS.items():
        assert len(rigs[an]) == len(ms), an
    sheets, masks = {}, {}
    for name, draw in SHEETS.items():
        sheet = Image.new('RGBA', (CW * COLS, CH * len(ANIMS)), (0, 0, 0, 0))
        mask = sheet.copy()
        for row, an in enumerate(ANIMS):
            for i, r in enumerate(rigs[an]):
                c = Cell()
                draw(c, r)
                try:
                    sheet.paste(c.image(), (i * CW, row * CH))
                except ValueError as e:
                    raise ValueError(f'{name} {an} {i}: {e}') from None
                mask.paste(c.mask(), (i * CW, row * CH))
        sheets[name] = sheet
        if name.startswith('weapon_') and mask.getbbox():
            masks[name] = mask
    return sheets, masks


def spans(sheets: dict[str, Image.Image]) -> dict[str, list[int]]:
    """How far the figure reaches left and right of its root while standing, by weapon (as sheet.add_spans)."""
    out = {}
    others = [n for n in sheets if not n.startswith('weapon_')]
    for w in WEAPONS:
        left = right = 0
        for n in others + [f'weapon_{w}', f'weapon_{w}_back']:
            for i in range(len(ANIMS['idle'][0])):
                bb = sheets[n].crop((i * CW, 0, (i + 1) * CW, CH)).getbbox() if n in sheets else None
                if bb:
                    left, right = max(left, RX - bb[0]), max(right, bb[2] - RX)
        out[w] = [left, right]
    return out


def check() -> int:
    """What a sheet must fulfil to be a layer: the size of the timeline, hard pixels, palette colours, nothing touching
    the edge of its cell, and (the bodies) something in every frame with the feet on the ground."""
    bad = 0
    pal = set(PAL)
    for folder in (LAYERS, PROV):
        for f in sorted(os.listdir(folder)):
            if not f.endswith('.png'):
                continue
            im = Image.open(os.path.join(folder, f)).convert('RGBA')
            wrong = []
            if f[:-4] not in SHEETS:
                wrong.append('no layer has this name')
            if im.size != (CW * COLS, CH * len(ANIMS)):
                wrong.append(f'is {im.size}, not {(CW * COLS, CH * len(ANIMS))}')
            else:
                tones_used = im.getcolors(1 << 16) or []
                if any(c[3] not in (0, 255) for _, c in tones_used):
                    wrong.append('soft pixels')
                if any(c[3] and c[:3] not in pal for _, c in tones_used):
                    wrong.append('colours outside the palette')
                for row, (an, (ms, _)) in enumerate(ANIMS.items()):
                    for i in range(COLS):
                        bb = im.crop((i * CW, row * CH, (i + 1) * CW, (row + 1) * CH)).getbbox()
                        if i >= len(ms):
                            if bb:
                                wrong.append(f'{an} {i}: past the last frame')
                            continue
                        if bb and (bb[0] == 0 or bb[1] == 0 or bb[2] == CW or bb[3] == CH):
                            wrong.append(f'{an} {i}: touches the edge')
                        if f.startswith('body_'):
                            if bb is None:
                                wrong.append(f'{an} {i}: empty')
                            elif abs(bb[3] - GROUND) > (1 if an != 'run' else 2):
                                wrong.append(f'{an} {i}: feet at {bb[3]}, not {GROUND}')
            bad += len(wrong)
            print(f"{'ok ' if not wrong else 'BAD'} {os.path.relpath(os.path.join(folder, f), FIGS)}" + ''.join(f'\n      {w}' for w in wrong))
    return 1 if bad else 0


def stack(sheets: dict[str, Image.Image], names: list[str]) -> Image.Image:
    out = Image.new('RGBA', next(iter(sheets.values())).size, (0, 0, 0, 0))
    for n in names:
        if n in sheets:
            out.alpha_composite(sheets[n])
    return out


def on_night(im: Image.Image, scale: int) -> Image.Image:
    bg = Image.new('RGBA', im.size, (60, 64, 84, 255))
    bg.alpha_composite(im)
    return bg.resize((im.width * scale, im.height * scale), Image.NEAREST)


def guide(path: str) -> None:
    """Both bodies, frame by frame, with the head, the hands and the feet marked: what a drawing must line up with."""
    sheets, _ = build()
    out = []
    for sex in SEXES:
        im = on_night(sheets[f'body_{sex}'], 2)
        g = ImageDraw.Draw(im)
        for row, ps in enumerate(poses().values()):
            y0 = row * CH * 2
            g.line((0, y0 + GROUND * 2, im.width, y0 + GROUND * 2), fill=(134, 171, 90, 255))
            for i, p in enumerate(ps):
                r = Rig(p)
                x0 = i * CW * 2
                g.rectangle((x0, y0, x0 + CW * 2 - 1, y0 + CH * 2 - 1), outline=(91, 104, 128, 255))
                for j, col in (('head', '#82b0da'), ('hand_f', '#ebb94f'), ('hand_b', '#a96628'), ('ankle_f', '#dc5f48'), ('ankle_b', '#8f2433')):
                    x, y = r.j(j)
                    g.ellipse((x0 + x * 2 - 2, y0 + y * 2 - 2, x0 + x * 2 + 2, y0 + y * 2 + 2), fill=col)
        out.append(im)
    P = Image.new('RGBA', (out[0].width, out[0].height * 2))
    for k, im in enumerate(out):
        P.paste(im, (0, k * im.height))
    P.save(path)


def main() -> int:
    if '--check' in sys.argv:
        return check()
    if '--guide' in sys.argv:
        guide(sys.argv[sys.argv.index('--guide') + 1])
        return 0
    sheets, masks = build()
    os.makedirs(os.path.join(PROV, 'masks'), exist_ok=True)
    for name, im in sheets.items():
        im.save(os.path.join(PROV, f'{name}.png'), optimize=True)
    for name, im in masks.items():
        im.save(os.path.join(PROV, 'masks', f'{name}.png'), optimize=True)
    anims = {an: {'row': row, 'n': len(ms), 'ms': ms, 'loop': loop} for row, (an, (ms, loop)) in enumerate(ANIMS.items())}
    doll = {'w': CW, 'h': CH, 'cols': COLS, 'root': RX, 'ground': GROUND, 'anims': anims, 'spans': spans(sheets)}
    with open(os.path.join(LAYERS, 'doll.json'), 'w') as f:
        json.dump(doll, f, indent=2)
        f.write('\n')
    print(len(sheets), 'provisional sheets,', len(masks), 'masks')
    if '--preview' in sys.argv:
        looks = [
            ['body_hombre', 'clothes_tunica_hombre', 'boots_botas', 'hair_corto', 'weapon_sword'],
            ['weapon_shield_back', 'hair_melena_back', 'body_mujer', 'clothes_coraza_mujer', 'boots_grebas', 'hair_melena', 'weapon_shield'],
            ['hair_coleta_back', 'body_mujer', 'clothes_abrigo_mujer', 'boots_botas', 'hair_coleta', 'weapon_rapier'],
            ['weapon_daggers_back', 'body_hombre', 'clothes_abrigo_hombre', 'boots_botas', 'helmet_capucha', 'weapon_daggers'],
            ['body_hombre', 'clothes_coraza_hombre', 'boots_grebas', 'helmet_yelmo', 'weapon_mace'],
        ]
        ims = [stack(sheets, x) for x in looks]
        P = Image.new('RGBA', (ims[0].width, ims[0].height * len(ims)))
        for k, im in enumerate(ims):
            P.paste(im, (0, k * im.height))
        on_night(P, 2).save(sys.argv[sys.argv.index('--preview') + 1])
    return 0


if __name__ == '__main__':
    sys.exit(main())
