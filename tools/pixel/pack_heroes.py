"""The party from the sprite pack (ref/pack/*.png: big static chibi heroes, front view), animated as puppets.

Each hero is cut into pieces at full size: the weapon arm (hand, weapon), the two legs, and the rest (head, torso,
cloak). The pieces move on their own — the legs step, the arm winds up and strikes, the body sinks and recoils —
and every frame is put together at full size, then shrunk to the strip's size, snapped to the game's palette and
outlined (sheet.pixelate). All face right, where the foes stand. Each class strikes its own way (a
two-cut combo, a shield bash, a dash, a flurry of jabs, a spell), with effects drawn crisp after the shrink.

Run: python3 tools/pixel/pack_heroes.py [preview.png] [--debug]   -> src/assets/figs/hero_*.png and figs.json
"""

from __future__ import annotations

import json
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

from sheet import CH, CW, add_spans, FIGS, GROUND, RX, flash, nearest, pixelate

HERE = os.path.dirname(os.path.abspath(__file__))
PACK = os.path.join(HERE, 'ref', 'pack')
SRC_W = 144  # the pack's canvas (before trimming): rig coordinates are in it
HEIGHT = 42  # px from the top of the head to the soles, in the strip


# Rigs, in the pack's 144x176 canvas as drawn (before mirroring):
#   arm     polygon of the weapon arm with its weapon
#   pivot   the shoulder it turns about
#   torso   box under the arm, filled in when the arm moves away
#   leg_y   where the legs start; legs split at cx, within lx..rx
#   flip    mirror so the weapon is on the right
#   swing   the attack, one per class (see anims): 'combo' sword, 'bash' shield, 'dash' ninja, 'flurry' daggers,
#           'cast' staff
#   shield  (bash) polygon of the shield, a piece of its own; shield_hole the box behind it filled in when it moves
#   gem     (cast) the staff's crystal, where the spell lights up
#   blade2  a second blade held by the body (box), part of the weapon's blade
#   hilt    box of the hilt (the crossguard; the mace's shaft): the weapon's second part (game/looks.ts)
RIGS = {
    'hero_sword': dict(src='swordsman', flip=False, swing='combo', hilt=(36, 108, 54, 126),
                       arm=[(0, 158), (40, 112), (48, 106), (58, 100), (66, 108), (62, 128), (50, 132), (14, 172), (0, 172)],
                       pivot=(60, 104), torso=(48, 86, 122, 150), leg_y=148, cx=85, lx=50, rx=120),
    'hero_shield': dict(src='paladin', flip=False, swing='bash',
                        shield=[(98, 82), (118, 72), (141, 81), (141, 106), (133, 126), (120, 139), (104, 125), (97, 106)],
                        shield_hole=(90, 76, 112, 140),
                        arm=[(0, 164), (0, 176), (12, 176), (52, 134), (62, 118), (62, 98), (48, 94), (36, 104), (34, 126)],
                        pivot=(54, 100), torso=(46, 84, 100, 150), leg_y=150, cx=82, lx=44, rx=118),
    'hero_rapier': dict(src='ninja', flip=False, swing='dash', blade2=(108, 112, 142, 148), hilt=(34, 116, 44, 128),
                        arm=[(0, 150), (0, 168), (12, 168), (48, 130), (58, 114), (58, 96), (44, 96), (32, 108), (28, 124)],
                        pivot=(52, 100), torso=(50, 86, 108, 150), leg_y=150, cx=80, lx=48, rx=106),
    'hero_daggers': dict(src='assassin', flip=False, swing='flurry', hilt=(110, 116, 122, 128),
                         arm=[(98, 98), (112, 102), (120, 118), (144, 140), (144, 154), (132, 154), (112, 136), (98, 126)],
                         pivot=(104, 104), torso=(50, 90, 108, 148), leg_y=148, cx=78, lx=44, rx=110),
    'hero_mace': dict(src='priestess', flip=False, swing='cast', gem=(119, 42), hilt=(104, 58, 124, 140),
                      arm=[(100, 18), (140, 18), (140, 62), (118, 62), (113, 96), (113, 118), (107, 174), (99, 174), (99, 118), (95, 104), (98, 62)],
                      pivot=(105, 106), torso=(56, 86, 104, 150), leg_y=152, cx=72, lx=48, rx=100),
}


# The eyes on the pack's canvas (x0, y0, x1, y1), for the blink.
EYES = {
    'swordsman': [(71, 61, 81, 70), (92, 61, 102, 70)],
    'paladin': [(64, 54, 76, 67), (86, 54, 96, 67)],
    'ninja': [(57, 62, 67, 70), (79, 62, 87, 70)],
    'assassin': [(65, 71, 75, 78), (85, 71, 93, 78)],
    'priestess': [(52, 54, 62, 65), (74, 54, 83, 65)],
}
INK = (0x1c, 0x18, 0x30, 255)


def blink(im: Image.Image, eyes: list[tuple[int, int, int, int]]) -> Image.Image:
    """The eyes shut: each eye painted over with the skin just below it, and a lash drawn across its lower half."""
    out = im.copy()
    px = out.load()
    d = ImageDraw.Draw(out)
    for x0, y0, x1, y1 in eyes:
        cheek = [px[x, y1 + 2] for x in range(x0 + 1, x1 - 1) if px[x, y1 + 2][3] > 200]
        cheek.sort(key=lambda c: sum(c[:3]))
        skin = cheek[len(cheek) * 2 // 3] if cheek else (240, 200, 180, 255)  # a light one: skin, not shadow
        d.rectangle((x0, y0 + 1, x1, y1), fill=skin)
        ly = y0 + (y1 - y0) * 2 // 3
        d.line((x0, ly, x1, ly), fill=INK, width=2)
        d.line((x0, ly - 1, x0 + 2, ly), fill=INK, width=1)
    return out


def load(rig: dict) -> Image.Image:
    """The hero on the pack's own 144x176 canvas."""
    return Image.open(os.path.join(PACK, rig['src'] + '.png')).convert('RGBA')


def mask_poly(size: tuple[int, int], poly: list[tuple[int, int]]) -> Image.Image:
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m


def masked(im: Image.Image, m: Image.Image) -> Image.Image:
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel('A'), m))
    return out


def inpaint(im: Image.Image, hole: Image.Image, steps: int = 40) -> Image.Image:
    """Fill the hole from its surroundings, a ring at a time (each pixel the mean of its filled neighbours)."""
    out = im.copy()
    p = out.load()
    h = hole.load()
    w, ht = out.size
    todo = {(x, y) for y in range(ht) for x in range(w) if h[x, y]}
    for _ in range(steps):
        if not todo:
            break
        ring = []
        for x, y in todo:
            nb = [p[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))
                  if 0 <= x + dx < w and 0 <= y + dy < ht and (x + dx, y + dy) not in todo and p[x + dx, y + dy][3] > 200]
            if len(nb) >= 2:
                ring.append(((x, y), tuple(sum(c[i] for c in nb) // len(nb) for i in range(3)) + (255,)))
        if not ring:
            break
        for q, c in ring:
            p[q] = c
            todo.discard(q)
    return out


class Puppet:
    def __init__(self, rig: dict, shut: bool = False):
        src = load(rig)
        if shut:
            src = blink(src, EYES[rig['src']])
        # room around the hero, so a swing or a fall is not cut off
        PX, PY, PB = 120, 40, 80  # sides, above, below the soles
        im = Image.new('RGBA', (src.width + 2 * PX, src.height + PY + PB), (0, 0, 0, 0))
        im.paste(src, (PX, PY))
        W, H = im.size
        mv = lambda q: (q[0] + PX, q[1] + PY)
        arm = [mv(q) for q in rig['arm']]
        pivot = mv(rig['pivot'])
        t = rig['torso']
        torso = (t[0] + PX, t[1] + PY, t[2] + PX, t[3] + PY)
        lx, rx, cx, leg_y = rig['lx'] + PX, rig['rx'] + PX, rig['cx'] + PX, rig['leg_y'] + PY
        if rig['flip']:
            im = ImageOps.mirror(im)
            fx = lambda x: W - 1 - x
            arm = [(fx(x), y) for x, y in arm]
            pivot = (fx(pivot[0]), pivot[1])
            torso = (fx(torso[2]), torso[1], fx(torso[0]), torso[3])
            lx, rx, cx = fx(rx), fx(lx), fx(cx)
        self.size = (W, H)
        self.offset = (PX, PY)
        if 'shield' in rig:
            sm = mask_poly(im.size, [mv(q) for q in rig['shield']])
            self.shield = masked(im, sm)
            b = rig['shield_hole']
            behind = ImageChops.multiply(sm, mask_poly(im.size, [mv((b[0], b[1])), mv((b[2], b[1])), mv((b[2], b[3])), mv((b[0], b[3]))]))
            im = inpaint(masked(im, ImageOps.invert(sm)), behind)
        else:
            self.shield = None
        am = mask_poly(im.size, arm)
        self.arm = masked(im, am)
        self.pivot = pivot
        # the weapon's tip: the arm's pixel farthest from the shoulder (its distance, and its angle, y up)
        aa = self.arm.getchannel('A').load()
        far = max(((x, y) for y in range(H) for x in range(W) if aa[x, y] > 128),
                  key=lambda q: (q[0] - pivot[0]) ** 2 + (q[1] - pivot[1]) ** 2)
        self.reach = math.hypot(far[0] - pivot[0], far[1] - pivot[1])
        self.tip = math.degrees(math.atan2(pivot[1] - far[1], far[0] - pivot[0]))
        self.tip_pt = far
        self.gem = mv(rig['gem']) if 'gem' in rig else far
        rest = masked(im, ImageOps.invert(am))
        # under the arm: the torso goes on behind it
        hole = ImageChops.multiply(am, mask_poly(im.size, [(torso[0], torso[1]), (torso[2], torso[1]), (torso[2], torso[3]), (torso[0], torso[3])]))
        rest = inpaint(rest, hole)
        self.upper = masked(rest, mask_poly(im.size, [(0, 0), (W, 0), (W, leg_y), (0, leg_y)]))
        # legs reach a little above leg_y, so the body can lift without a gap
        lo = leg_y - 12
        self.leg_l = masked(rest, mask_poly(im.size, [(lx, lo), (cx, lo), (cx, H), (lx, H)]))
        self.leg_r = masked(rest, mask_poly(im.size, [(cx, lo), (rx, lo), (rx, H), (cx, H)]))
        # what lies below leg_y outside the legs (coat tails, dress) goes with the body
        skirt = mask_poly(im.size, [(0, leg_y), (W, leg_y), (W, H), (0, H)])
        skirt = ImageChops.subtract(skirt, mask_poly(im.size, [(lx, leg_y), (rx, leg_y), (rx, H), (lx, H)]))
        self.upper.alpha_composite(masked(rest, skirt))
        self.feet = PY + src.height - 2
        self.top = im.getbbox()[1]

    def on_arm(self, pt, arm=0.0, body=(0, 0), arm_shift=(0, 0), **_):
        """Where a point of the arm (the gem, the blade's tip) is in a pose."""
        a = math.radians(arm)
        dx, dy = pt[0] - self.pivot[0], pt[1] - self.pivot[1]
        return (self.pivot[0] + dx * math.cos(a) + dy * math.sin(a) + body[0] + arm_shift[0],
                self.pivot[1] - dx * math.sin(a) + dy * math.cos(a) + body[1] + arm_shift[1])

    def pose(self, body=(0, 0), lean=0.0, arm=0.0, arm_shift=(0, 0), leg_l=(0, 0), leg_r=(0, 0), tilt=0.0,
             shield=(0, 0)) -> Image.Image:
        """One frame: offsets in source px, angles in degrees (positive turns counter-clockwise, as PIL does)."""
        W, H = self.size
        out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        out.alpha_composite(shift(self.leg_l, leg_l))
        out.alpha_composite(shift(self.leg_r, leg_r))
        up = self.upper
        if lean:
            up = up.rotate(lean, resample=Image.BICUBIC, center=(W // 2, self.feet))
        out.alpha_composite(shift(up, body))
        if self.shield is not None:
            sh = self.shield.rotate(lean, resample=Image.BICUBIC, center=(W // 2, self.feet)) if lean else self.shield
            out.alpha_composite(shift(sh, (body[0] + shield[0], body[1] + shield[1])))
        a = self.arm.rotate(arm, resample=Image.BICUBIC, center=self.pivot) if arm else self.arm
        out.alpha_composite(shift(a, (body[0] + arm_shift[0], body[1] + arm_shift[1])))
        if tilt:
            out = out.rotate(tilt, resample=Image.BICUBIC, center=(W // 2, self.feet))
            # a falling body rests on the ground, and lying down it stays over the spot it fell on
            bb = out.getchannel('A').point(lambda a: 255 if a > 100 else 0).getbbox()
            dx = round(W / 2 - (bb[0] + bb[2]) / 2) * min(1.0, tilt / 80) if bb else 0
            out = shift(out, (dx, self.feet + 1 - bb[3])) if bb else out
        return out


# The weapon's two parts (docs/DISENO.md §7b), each of its own material: the game paints them (game/looks.ts) from
# a mask per hero, figs/masks/<hero>.png, red where the blade (the mace's head) is and green where the hilt (the
# mace's shaft) is. The mask is found by drawing the hero twice, once with the parts painted in marker colours, and
# keeping what changed: so it matches every frame of the sheet, pixel for pixel.
MARK_BLADE = ['#241446', '#371e62', '#4d2b7c', '#673d94', '#8556ad', '#a879c6', '#cba2dd']
MARK_HILT = ['#1d3f33', '#2a573b', '#3f7343', '#5e8f4b', '#86ab5a', '#b3c873']


def _hsv(c):
    import colorsys
    return colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)


def _skin(c) -> bool:
    h, s_, v = _hsv(c)
    return h <= 0.12 and 0.15 < s_ < 0.6 and v > 0.55


def weapon_parts(p: 'Puppet', rig: dict) -> tuple[list, list]:
    """The arm piece's blade pixels and hilt pixels."""
    px = p.arm.load()
    W, H = p.arm.size
    ox, oy = p.offset
    hx0, hy0, hx1, hy1 = rig['hilt']
    blade, hilt = [], []
    for y in range(H):
        for x in range(W):
            c = px[x, y]
            if c[3] < 100 or _skin(c):
                continue
            h, s_, v = _hsv(c)
            if hx0 + ox <= x < hx1 + ox and hy0 + oy <= y < hy1 + oy:
                gold = 0.05 < h < 0.17 and s_ > 0.3
                if ('gem' in rig and gold) or ('gem' not in rig and v > 0.4):
                    hilt.append((x, y))
                    continue
            if 'gem' in rig:
                if math.hypot(x - p.gem[0], y - p.gem[1]) <= p.reach * 0.3:
                    blade.append((x, y))
            elif math.hypot(x - p.pivot[0], y - p.pivot[1]) > p.reach * 0.42 and s_ < 0.35:
                blade.append((x, y))
    return blade, hilt


def _paint(im: Image.Image, pts: list, ramp: list[str]) -> None:
    px = im.load()
    if not pts:
        return
    lum = {pt: 0.3 * px[pt][0] + 0.59 * px[pt][1] + 0.11 * px[pt][2] for pt in pts}
    lo, hi = min(lum.values()), max(lum.values())
    cols = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in ramp]
    for pt in pts:
        t = (lum[pt] - lo) / max(1.0, hi - lo)
        px[pt] = cols[min(len(cols) - 1, int(t * len(cols)))] + (px[pt][3],)


def marked(p: 'Puppet', rig: dict) -> 'Puppet':
    """A copy of the puppet with the weapon's parts in marker colours."""
    import copy
    q = copy.copy(p)
    q.arm = p.arm.copy()
    blade, hilt = weapon_parts(p, rig)
    _paint(q.arm, blade, MARK_BLADE)
    _paint(q.arm, hilt, MARK_HILT)
    if 'blade2' in rig:
        q.upper = p.upper.copy()
        up = q.upper.load()
        x0, y0, x1, y1 = rig['blade2']
        ox, oy = p.offset
        steel = [(x, y) for y in range(y0 + oy, y1 + oy) for x in range(x0 + ox, x1 + ox)
                 if up[x, y][3] > 100 and _hsv(up[x, y])[1] < 0.3 and sum(up[x, y][:3]) / 3 > 70]
        _paint(q.upper, steel, MARK_BLADE)
    return q


def parts_mask(base: Image.Image, mark: Image.Image) -> Image.Image:
    """Red where the marked sheet's blade differs from the base, green where its hilt does."""
    out = Image.new('RGBA', base.size, (0, 0, 0, 0))
    a, b, o = base.load(), mark.load(), out.load()
    for y in range(base.height):
        for x in range(base.width):
            if a[x, y] == b[x, y] or b[x, y][3] == 0:
                continue
            h, s_, v = _hsv(b[x, y])
            if 0.6 < h < 0.9:
                o[x, y] = (255, 0, 0, 255)
            elif 0.15 < h < 0.45:
                o[x, y] = (0, 255, 0, 255)
    return out


def shift(im: Image.Image, d: tuple[float, float]) -> Image.Image:
    dx, dy = round(d[0]), round(d[1])
    if not dx and not dy:
        return im
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.alpha_composite(im, (max(dx, 0), max(dy, 0)), (max(-dx, 0), max(-dy, 0)))
    return out


def trail(frame: Image.Image, p: Puppet, shift_: tuple[int, int], a0: float, a1: float) -> Image.Image:
    """The swing's streak: a pale crescent where the weapon's tip passed, from arm angle a0 to a1 (degrees)."""
    cx, cy = p.pivot[0] + shift_[0], p.pivot[1] + shift_[1]
    r1 = p.reach
    r0 = p.reach * 0.8
    lo, hi = sorted((-(p.tip + a0), -(p.tip + a1)))  # PIL measures clockwise, from +x
    m = Image.new('L', frame.size, 0)
    d = ImageDraw.Draw(m)
    d.pieslice((cx - r1, cy - r1, cx + r1, cy + r1), lo, hi, fill=255)
    d.ellipse((cx - r0, cy - r0, cx + r0, cy + r0), fill=0)
    streak = Image.new('RGBA', frame.size, (236, 240, 255, 255))
    streak.putalpha(m)
    out = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    out.alpha_composite(streak)
    out.alpha_composite(frame)
    return out


POSE_KEYS = ('body', 'lean', 'arm', 'arm_shift', 'leg_l', 'leg_r', 'tilt', 'shield')
PAIRS = ('body', 'arm_shift', 'leg_l', 'leg_r', 'shield')


def mix(a: dict, b: dict, t: float) -> dict:
    """The pose t of the way from a to b (every number and pair in between)."""
    out = {}
    for k in POSE_KEYS + ('glow',):
        va, vb = a.get(k, (0, 0) if k in PAIRS else 0.0), b.get(k, (0, 0) if k in PAIRS else 0.0)
        out[k] = tuple(x + (y - x) * t for x, y in zip(va, vb)) if isinstance(va, tuple) else va + (vb - va) * t
    return out


EASE = {
    'lin': lambda t: t,
    'in': lambda t: t * t,                      # speeding up (a fall, a strike)
    'out': lambda t: 1 - (1 - t) ** 2,          # slowing down (a wind-up, settling)
    'io': lambda t: (1 - math.cos(math.pi * t)) / 2,  # both (breathing)
}


def tween(keys: list[tuple[dict, int, str]], last: bool = True) -> list[dict]:
    """Frames between key poses: each key goes on to the next in n frames, eased; the last key ends the run."""
    out = []
    for (a, n, ease), (b, _, _) in zip(keys, keys[1:]):
        for i in range(n):
            f = mix(a, b, EASE[ease](i / n))
            f['swish'] = b.get('swish', False) and i > 0
            f['ghost'] = b.get('ghost', False) and i > 0
            f['fx'] = a.get('fx', []) if i == 0 else []  # a key's effects show on its own frame
            f['from_arm'] = a.get('arm', 0.0)
            out.append(f)
    if last:
        f = mix(keys[-1][0], keys[-1][0], 0)
        f['swish'] = False
        f['fx'] = keys[-1][0].get('fx', [])
        out.append(f)
    return out


def draw(p: Puppet, poses: list[dict]) -> list[Image.Image]:
    frames = []
    for f in poses:
        im = p.pose(**{k: f[k] for k in POSE_KEYS if k in f})
        if f.get('swish'):
            # the streak covers where the tip went since the stroke began, up to 70 degrees back
            a1 = f['arm']
            a0 = a1 + max(-70.0, min(70.0, f['from_arm'] - a1))
            if abs(a0 - a1) > 8:
                sx = f['body'][0] + f['arm_shift'][0]
                sy = f['body'][1] + f['arm_shift'][1]
                im = trail(im, p, (sx, sy), a0, a1)
        # effects drawn after the shrink, crisp: (kind, point on the full-size canvas, size)
        im.fx = []
        if f.get('glow', 0) > 0.05:
            im.fx.append(('glow', p.on_arm(p.gem, **f), f['glow']))
        for kind, where, size in f.get('fx', []):
            pt = p.on_arm(p.gem, **f) if where == 'gem' else p.on_arm(p.tip_pt, **f) if where == 'tip' else where(f)
            im.fx.append((kind, pt, size))
        # a dash leaves the last two frames behind it, fading
        im.ghosts = [g for g in frames[-2:]] if f.get('ghost') else []
        frames.append(im)
    return frames


def anims(p: Puppet, swing: str, shut: Puppet | None = None) -> dict[str, tuple[list[Image.Image], list[int], bool]]:
    S = 4  # source px per strip px, roughly: smaller moves vanish in the shrink
    # idle: a slow breath (the body sinks and rises, the weapon sways with it), a blink near the top of it
    rest = dict()
    low = dict(body=(0, S), arm=-5)
    idle = draw(p, tween([(rest, 6, 'io'), (low, 6, 'io'), (rest, 0, 'lin')], last=False))
    if shut is not None:
        idle[2] = draw(shut, tween([(rest, 6, 'io'), (low, 6, 'io'), (rest, 0, 'lin')], last=False)[2:3])[0]
    # run: each foot swings forward lifted and comes down; the body bobs twice a stride, the arm swings
    run_p = []
    N = 8
    for i in range(N):
        ph = 2 * math.pi * i / N
        lift = lambda q: -3 * S * max(0.0, math.sin(q))
        run_p.append(dict(body=(3, -S * (1 - math.cos(2 * ph)) / 2), lean=-6, arm=8 * math.cos(ph),
                          leg_l=(-7 * math.cos(ph), lift(ph)), leg_r=(-7 * math.cos(ph + math.pi), lift(ph + math.pi))))
    run = draw(p, run_p)
    # Swings are set by where the weapon points (degrees, 0 ahead, 90 up), so they work for either hand: a weapon in
    # the near hand (on the left, behind the body as it faces right) swings over the head to the front all the same.
    # A hand that starts behind reaches further forward. Each class strikes its own way.
    reach = 22 if p.pivot[0] < p.size[0] / 2 else 0
    if swing == 'combo':
        # the swordsman: two cuts. Up behind the head, down in front; then the blade comes back up in a rising cut,
        # a step further in, and he settles back on guard.
        up = dict(body=(-4, 0), lean=7, dir=95, arm_shift=(-4, -8), leg_l=(-4, 0))
        hit = dict(body=(6, S), lean=-8, dir=-20, arm_shift=(6 + reach, 2), leg_r=(6, 0), swish=True)
        low = dict(body=(8, S), lean=-6, dir=-55, arm_shift=(8 + reach, 4), leg_r=(6, 0))
        rise = dict(body=(16, 0), lean=-12, dir=60, arm_shift=(10 + reach, -6), leg_r=(12, 0), leg_l=(4, 0), swish=True)
        keys = [(rest, 2, 'out'), (up, 1, 'lin'), (up, 2, 'in'), (hit, 1, 'out'), (low, 1, 'lin'), (low, 2, 'in'),
                (rise, 2, 'out'), (rise, 2, 'io'), (dict(body=(8, S), lean=-4, dir=-35, arm_shift=(6 + reach, 2), leg_r=(6, 0)), 2, 'io'),
                (dict(dir=None), 0, 'lin')]
        ms = [50, 60, 80, 30, 30, 50, 60, 50, 30, 30, 70, 70, 80, 90, 90]
    elif swing == 'bash':
        # the paladin: braces behind the shield, then charges into the foe shield first (a jolt on impact); the sword
        # stays low at his side
        brace = dict(body=(-12, 2 * S), lean=10, shield=(-6, 2), arm=6, arm_shift=(-6, 0), leg_l=(-8, 0), leg_r=(-2, 0))
        bash = dict(body=(30, S), lean=-14, shield=(18, -4), arm=-8, arm_shift=(6, 2), leg_r=(22, 0), leg_l=(8, 0),
                    ghost=True,
                    fx=[('impact', lambda f: (p.size[0] / 2 + 64 + f['body'][0] + f['shield'][0], p.feet - 72), 1.0)])
        jolt = dict(body=(24, S), lean=-8, shield=(12, 0), arm=-4, arm_shift=(4, 2), leg_r=(18, 0), leg_l=(6, 0))
        keys = [(rest, 3, 'out'), (brace, 2, 'lin'), (brace, 2, 'in'), (bash, 1, 'lin'), (jolt, 2, 'io'), (jolt, 3, 'io'),
                (rest, 0, 'lin')]
        ms = [60, 60, 70, 90, 80, 40, 30, 90, 60, 60, 70, 80, 90, 90]
    elif swing == 'dash':
        # the ninja: crouches, darts past in a blur with the blade swept forward low, and hops back
        crouch = dict(body=(-6, 3 * S), lean=8, dir=-150, arm_shift=(-6, 4), leg_l=(-6, 0), leg_r=(-2, 0))
        cut = dict(body=(46, S), lean=-16, dir=-5, arm_shift=(14 + reach, 0), leg_l=(26, 0), leg_r=(40, 0),
                   swish=True, ghost=True)
        hold = dict(body=(50, S), lean=-10, dir=-15, arm_shift=(14 + reach, 2), leg_l=(34, 0), leg_r=(44, 0), ghost=True)
        hop = dict(body=(22, -4 * S), lean=4, dir=-60, arm_shift=(4, 0), leg_l=(18, -2 * S), leg_r=(24, -2 * S))
        keys = [(rest, 2, 'out'), (crouch, 2, 'lin'), (crouch, 2, 'in'), (cut, 1, 'out'), (hold, 2, 'out'),
                (hop, 2, 'out'), (dict(dir=None), 0, 'lin')]
        ms = [50, 60, 80, 70, 30, 30, 50, 80, 70, 60, 70, 90]
    elif swing == 'flurry':
        # the assassin: three quick jabs, each from a different height, a glint at the point of each
        back = dict(body=(-4, 0), lean=5, dir=-5, arm_shift=(-12, -4), leg_l=(-4, 0))
        jabs = []
        for i, (dy, d) in enumerate(((-6, 5), (4, -12), (-10, 12))):
            out_ = dict(body=(8 + 2 * i, S), lean=-8, dir=d, arm_shift=(26, dy), leg_r=(8, 0), fx=[('spark', 'tip', 0.7)])
            pull = dict(body=(4 + 2 * i, S), lean=-3, dir=d - 4, arm_shift=(4, dy // 2), leg_r=(6, 0))
            jabs += [(out_, 1, 'out'), (pull, 1, 'in')]
        held = {k: v for k, v in jabs[-2][0].items() if k != 'fx'}
        keys = [(rest, 2, 'out'), (back, 2, 'in')] + jabs[:-1] + [(held, 3, 'io'), (dict(dir=None), 0, 'lin')]
        ms = [50, 60, 70, 40, 60, 40, 60, 40, 80, 70, 80, 90, 90]
    else:  # cast
        # the priestess: lifts the staff high, the crystal gathers light, then she points it at the foe and the light
        # bursts out
        lift = dict(body=(-2, -S), lean=3, arm=10, arm_shift=(-2, -4 * S), glow=0.3)
        charged = dict(body=(-2, -S), lean=3, arm=12, arm_shift=(-2, -4 * S - 2), glow=1.0)
        point = dict(body=(6, S), lean=-6, arm=-38, arm_shift=(14, 4), leg_r=(4, 0), glow=0.6,
                     fx=[('burst', 'gem', 1.0)])
        after = dict(body=(5, S), lean=-5, arm=-34, arm_shift=(12, 4), leg_r=(4, 0), glow=0.0,
                     fx=[('ring', 'gem', 1.0)])
        keys = [(rest, 3, 'out'), (lift, 3, 'io'), (charged, 1, 'lin'), (charged, 2, 'out'), (point, 1, 'lin'),
                (after, 3, 'io'), (rest, 0, 'lin')]
        ms = [60, 60, 80, 70, 70, 80, 90, 60, 40, 80, 70, 70, 90, 90]
    # directions to arm turns: each the nearest to the last (the swing goes the short way round); None is the rest pose
    prev = 0.0
    for k, _, _ in keys:
        if 'dir' not in k:
            prev = k.get('arm', 0.0)
            continue
        want = (k.pop('dir') - p.tip) if k.get('dir') is not None else 0.0
        k['arm'] = want + 360 * round((prev - want) / 360)
        prev = k['arm']
    attack_p = tween(keys)
    attack = draw(p, attack_p)
    ms = (ms + [90] * len(attack))[:len(attack)]
    # hurt: snapped back at once, then easing back to stand
    hit_back = dict(body=(-12, S), lean=14, arm=16, leg_l=(-5, 0))
    hurt = draw(p, tween([(hit_back, 1, 'lin'), (hit_back, 5, 'out'), (rest, 0, 'lin')]))
    # death: thrown back, the knees go, a fall backwards (faster and faster), a small bounce, still
    thrown = dict(body=(-8, 0), lean=12, arm=15, leg_l=(-3, 0))
    knees = dict(body=(-6, 3 * S), lean=8, arm=25, leg_l=(-5, 0), leg_r=(3, 0))
    tip = dict(body=(-2, 2 * S), lean=6, arm=35, leg_l=(-3, 0), leg_r=(2, 0), tilt=35)
    down_ = dict(body=(0, S), arm=-20, tilt=95)
    lie = dict(body=(0, S), arm=-28, tilt=90)
    death = draw(p, tween([(rest, 2, 'out'), (thrown, 2, 'io'), (knees, 2, 'in'), (tip, 3, 'in'), (down_, 2, 'out'), (lie, 0, 'lin')]))
    return {
        'idle': (idle, [130] * len(idle), True),
        'run': (run, [60] * len(run), True),
        'attack': (attack, ms, False),
        'hurt': (hurt, [50, 70, 60, 60, 60, 60, 70][:len(hurt)], False),
        'death': (death, [70, 70, 80, 80, 90, 90, 70, 60, 50, 70, 80, 700][:len(death)], False),
    }


def shrink(frame: Image.Image, scale: float, root_x: float, feet: int, fx: bool = True) -> Image.Image:
    """A full-size frame into one cell: scaled, pixelated, the root (body middle) at RX and the soles on GROUND; then
    its afterimages behind it and its effects over it, in the game's palette."""
    rgb = frame.convert('RGB').filter(ImageFilter.UnsharpMask(radius=2, percent=70, threshold=2))
    sharp = rgb.convert('RGBA')
    sharp.putalpha(frame.getchannel('A'))
    small = pixelate(sharp, scale)
    c = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    x = round(RX - root_x * scale)
    y = round(GROUND + 1 - feet * scale) - 1
    if fx:
        for i, g in enumerate(getattr(frame, 'ghosts', [])):
            c.alpha_composite(afterimage(shrink(g, scale, root_x, feet, fx=False), 2 - i))
    c.paste(small, (x, y), small)
    if fx:
        to_cell = lambda q: (x + q[0] * scale, y + q[1] * scale)
        for kind, pt, size in getattr(frame, 'fx', []):
            FX[kind](c, to_cell(pt), size)
    return c


def afterimage(cell: Image.Image, fade: int) -> Image.Image:
    """A frame left behind by a dash: the figure in one pale colour, every other pixel (the older, the fewer)."""
    out = Image.new('RGBA', cell.size, (0, 0, 0, 0))
    src, o = cell.load(), out.load()
    col = nearest((150, 170, 230)) + (255,)
    for yy in range(cell.height):
        for xx in range(cell.width):
            if src[xx, yy][3] and (xx + yy) % 2 == 0 and (fade == 1 or yy % 2 == 0):
                o[xx, yy] = col
    return out


WHITE, LIGHT, GOLD, BLUE = (nearest(c) + (255,) for c in ((255, 255, 255), (255, 245, 200), (250, 225, 120), (120, 200, 255)))


def fx_glow(c: Image.Image, q, level: float) -> None:
    """Light gathering in the staff's crystal: a halo, a bright core, rays when it is full."""
    d = ImageDraw.Draw(c)
    x, y = round(q[0]), round(q[1])
    r = 1 + round(level * 3)
    d.ellipse((x - r, y - r, x + r, y + r), fill=GOLD)
    if r > 1:
        d.ellipse((x - r + 1, y - r + 1, x + r - 1, y + r - 1), fill=LIGHT)
    d.point((x, y), fill=WHITE)
    if level > 0.7:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            d.line((x + dx * (r + 1), y + dy * (r + 1), x + dx * (r + 3), y + dy * (r + 3)), fill=LIGHT)


def fx_burst(c: Image.Image, q, size: float) -> None:
    """The spell let loose: a white flash, rays in eight directions, and a bolt of light shot at the foe."""
    d = ImageDraw.Draw(c)
    x, y = round(q[0]), round(q[1])
    d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=LIGHT)
    d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=WHITE)
    for a in range(0, 360, 45):
        L = 7 if a % 90 == 0 else 5
        dx, dy = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.line((x + dx * 4, y + dy * 4, x + dx * L, y + dy * L), fill=GOLD if a % 90 else LIGHT)
    d.line((x + 4, y, CW - 1, y), fill=LIGHT, width=2)
    d.line((x + 4, y, CW - 1, y), fill=WHITE)


def fx_ring(c: Image.Image, q, size: float) -> None:
    """After the burst: a thin ring spreading out, a few motes."""
    d = ImageDraw.Draw(c)
    x, y = round(q[0]), round(q[1])
    d.ellipse((x - 6, y - 6, x + 6, y + 6), outline=GOLD)
    for dx, dy in ((8, -3), (-5, 7), (3, 8), (10, 4)):
        d.point((x + dx, y + dy), fill=LIGHT)


def fx_impact(c: Image.Image, q, size: float) -> None:
    """A shield striking home: a white star of short lines at the point of contact."""
    d = ImageDraw.Draw(c)
    x, y = round(q[0]), round(q[1])
    for a in (-60, -25, 0, 25, 60):
        dx, dy = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.line((x + dx * 2, y + dy * 2, x + dx * 6, y + dy * 6), fill=WHITE)
    d.point((x, y), fill=LIGHT)


def fx_spark(c: Image.Image, q, size: float) -> None:
    """A glint at a blade's point."""
    d = ImageDraw.Draw(c)
    x, y = round(q[0]), round(q[1])
    d.line((x - 2, y, x + 2, y), fill=WHITE)
    d.line((x, y - 2, x, y + 2), fill=WHITE)


FX = {'glow': fx_glow, 'burst': fx_burst, 'ring': fx_ring, 'impact': fx_impact, 'spark': fx_spark}


def main() -> None:
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    debug = '--debug' in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    sheets = []
    from pixellab_import import HEROES as DRAWN
    jobs = []
    for name, rig in RIGS.items():
        if name in DRAWN:  # this hero comes from PixelLab now (pixellab_import.py)
            continue
        base, base_shut = Puppet(rig), Puppet(rig, shut=True)
        jobs.append((name, rig, base, base_shut))
        # the same hero with the weapon's parts marked, for the parts mask (written below, not a sheet of its own)
        if 'hilt' in rig:
            jobs.append((f'{name}.mask', rig, marked(base, rig), marked(base_shut, rig)))
    built = {}
    for name, rig, p, shut in jobs:
        scale = HEIGHT / (p.feet - p.top)
        root_x = p.size[0] / 2
        an = anims(p, rig['swing'], shut)
        an['hurt'][0][0] = flash_full(an['hurt'][0][0])
        cols = max(len(f) for f, _, _ in an.values())
        sheet = Image.new('RGBA', (CW * cols, CH * len(an)), (0, 0, 0, 0))
        entry = {'w': CW, 'h': CH, 'cols': cols, 'root': RX, 'ground': GROUND, 'anims': {}}
        for r, (anim, (frames, ms, loop)) in enumerate(an.items()):
            for i, f in enumerate(frames):
                sheet.paste(shrink(f, scale, root_x, p.feet), (i * CW, r * CH))
            entry['anims'][anim] = {'row': r, 'n': len(frames), 'ms': ms, 'loop': loop}
        if debug:
            dbg = Image.new('RGBA', (p.size[0] * cols, p.size[1] * len(an)), (70, 72, 84, 255))
            for r, (frames, _, _) in enumerate(an.values()):
                for i, f in enumerate(frames):
                    dbg.alpha_composite(f, (i * p.size[0], r * p.size[1]))
            dbg.save(os.path.join('/tmp', f'dbg_{name}.png') if len(args) < 2 else os.path.join(args[1], f'dbg_{name}.png'))
        if name.endswith('.mask'):
            hero = name.removesuffix('.mask')
            os.makedirs(os.path.join(FIGS, 'masks'), exist_ok=True)
            parts_mask(built[hero], sheet).save(os.path.join(FIGS, 'masks', f'{hero}.png'), optimize=True)
            print(hero, 'parts mask')
            continue
        built[name] = sheet
        sheet.save(os.path.join(FIGS, f'{name}.png'))
        defs[name] = entry
        print(name, {a: e['n'] for a, e in entry['anims'].items()}, 'scale %.3f' % scale)
        sheets.append(sheet)
    add_spans(defs)
    json.dump(defs, open(defs_path, 'w'), indent=2)
    if args:
        z = 3
        W = max(s.width for s in sheets) * z
        out = Image.new('RGBA', (W, sum(s.height for s in sheets) * z), (60, 62, 74, 255))
        y = 0
        for s in sheets:
            big = s.resize((s.width * z, s.height * z), Image.NEAREST)
            out.paste(big, (0, y), big)
            y += big.height
        out.save(args[0])


def flash_full(im: Image.Image) -> Image.Image:
    """The hit flash at full size: every colour a third of the way toward white."""
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = ((3 * r + 255) // 4, (3 * g + 235) // 4, (3 * b + 225) // 4, a)
    return out


if __name__ == '__main__':
    main()
