"""Heroes drawn and animated by PixelLab (side view, facing right) into the strip's sheets.

PixelLab gives each animation on its own canvas and at its own scale (the attack's canvas is bigger and the figure in
it a little larger), sometimes with an effect painted in (a burst of light). Here every animation is brought to the
idle's size, its feet put on the ground and its body over the root, the painted effects taken out, and every frame
shrunk to the strip's size in the game's palette (sheet.pixelate). An animation PixelLab hasn't made yet is
filled in from the hero's drawing (a bob for the run, a fall for the death).

Run: python3 tools/pixel/pixellab_import.py [preview.png]   -> src/assets/figs/<hero>.png and figs.json
     python3 tools/pixel/pixellab_import.py --lineup [new_rotation.png ...]   -> ref/estilo/grupo.png (the party side by side)
"""

from __future__ import annotations

import json
import math
import os
import sys

from PIL import Image

from sheet import CH, CW, add_spans, FIGS, GROUND, RX, pixelate

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, 'ref', 'pixellab')
HEIGHT = 42  # px from the top of the head to the soles, standing, as the other heroes

# Per hero: the PixelLab download (folder with rotations/ and animations/<name>/east/frame_NNN.png), which of its
# animations plays each of the game's (the first that exists), each one's frame times, and optionally the frames to
# leave out (a fourth item: their numbers). effects=False keeps glowing colours that are part of the design (a
# glowing blade, glowing eyes) instead of peeling them off as painted effects.
HEROES = {
    'hero_shield': dict(
        src='paladin/v3',
        anims={
            'idle': (['idle_shield', 'idle'], 170, True),
            'run': (['run'], 70, True),
            'attack': (['attack'], [110, 90, 80, 70, 50, 50, 60, 80, 130], False),
            'hurt': (['hurt_shield', 'hurt'], [50, 60, 70, 70, 80, 80, 90], False),
            'death': (['death'], 80, False),
        },
    ),
    'hero_mace': dict(
        src='sacerdotisa/v1',
        anims={
            'idle': (['idle'], 170, True),
            'run': (['run'], 70, True),
            # the staff is pointed like a spell: the sparks at its tip are peeled off as painted effects
            'attack': (['attack'], [120, 90, 80, 70, 60, 60, 70, 90, 130], False),
            # frame 2 has a white flash painted over the face
            'hurt': (['hurt'], [50, 60, 70, 70, 80, 90], False, {2}),
            'death': (['death'], 80, False),
        },
    ),
    'hero_rapier': dict(
        src='estoque/v1',
        anims={
            'idle': (['idle'], 170, True),
            'run': (['run'], 70, True),
            # 'attack' and 'hurt' came with big painted slash arcs; 'estocada' and 'golpe' are the clean redo
            'attack': (['estocada', 'attack'], [120, 90, 60, 50, 60, 80, 90, 100, 130], False),
            'hurt': (['golpe', 'hurt'], [50, 60, 70, 70, 80, 80, 90], False),
            'death': (['death'], 80, False),
        },
    ),
    'hero_daggers': dict(
        src='dagas/v1',
        anims={
            'idle': (['idle'], 170, True),
            'run': (['run'], 70, True),
            'attack': (['attack'], [110, 80, 60, 60, 70, 60, 70, 90, 130], False),
            'hurt': (['hurt'], [50, 60, 70, 70, 80, 80, 90], False),
            'death': (['death'], 80, False),
        },
    ),
    'hero_cazador': dict(
        src='cazador/v1',
        effects=False,
        anims={
            'idle': (['idle'], 170, True),
            'run': (['run'], 70, True),
            # frames 5 and 6 have a white flash painted over the hand
            'attack': (['attack'], [120, 90, 70, 50, 50, 70, 130], False, {5, 6}),
            'hurt': (['hurt'], [50, 60, 70, 70, 80, 80, 90], False),
            'death': (['death'], 80, False),
        },
    ),
}


def frames_of(folder: str, names: list[str]) -> list[Image.Image] | None:
    for n in names:
        d = os.path.join(folder, 'animations', n, 'east')
        if os.path.isdir(d):
            files = sorted(f for f in os.listdir(d) if f.endswith('.png'))
            if files:
                return [Image.open(os.path.join(d, f)).convert('RGBA') for f in files]
    return None


def solid(im: Image.Image):
    return im.getchannel('A').point(lambda a: 255 if a > 100 else 0)


def drop_effects(im: Image.Image) -> Image.Image:
    """Painted effects out: the burst's glowing cyan and white, then any specks left apart from the figure."""
    out = im.copy()
    px = out.load()
    W, H = out.size
    glow = set()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a > 0 and g > 170 and b > 170 and g - r > 50:
                glow.add((x, y))
    # white hot core next to the glow
    grow = set(glow)
    for _ in range(3):
        nxt = set()
        for x, y in grow:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if 0 <= q[0] < W and 0 <= q[1] < H and q not in glow:
                    r, g, b, a = px[q]
                    if a > 0 and min(r, g, b) > 225:
                        nxt.add(q)
        glow |= nxt
        grow = nxt
    for q in glow:
        px[q] = (0, 0, 0, 0)
    # keep the biggest piece (the figure and what it holds); specks apart from it go
    seen = set()
    parts = []
    for y in range(H):
        for x in range(W):
            if px[x, y][3] > 100 and (x, y) not in seen:
                part, stack = [], [(x, y)]
                seen.add((x, y))
                while stack:
                    p = stack.pop()
                    part.append(p)
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            q = (p[0] + dx, p[1] + dy)
                            if 0 <= q[0] < W and 0 <= q[1] < H and q not in seen and px[q][3] > 100:
                                seen.add(q)
                                stack.append(q)
                parts.append(part)
    if parts:
        keep = max(len(p) for p in parts)
        for p in parts:
            if len(p) < keep and len(p) < 40:
                for q in p:
                    px[q] = (0, 0, 0, 0)
    return out


def body_x(im: Image.Image) -> float:
    """The body's middle: the middle of the figure's widest-filled rows around the hips (weapons and shields stick
    out at the sides, the trunk doesn't)."""
    bb = solid(im).getbbox()
    a = solid(im).load()
    y0 = bb[1] + (bb[3] - bb[1]) * 2 // 5
    y1 = bb[1] + (bb[3] - bb[1]) * 3 // 5
    xs = [x for y in range(y0, y1) for x in range(bb[0], bb[2]) if a[x, y]]
    xs.sort()
    return xs[len(xs) // 2] if xs else (bb[0] + bb[2]) / 2


def place(frames: list[Image.Image], ref_h: float, ref_x: float | None) -> list[tuple[Image.Image, float, int]]:
    """An animation at the idle's size: scaled so its first frame stands as tall as the idle, the feet of its first
    frame are the ground for all of it, and its first frame's body is the root for all of it."""
    bb0 = solid(frames[0]).getbbox()
    k = ref_h / (bb0[3] - bb0[1])
    feet = bb0[3]
    root = body_x(frames[0])
    return [(f, k, feet, root) for f in frames]


def shrink(frame: Image.Image, scale: float, root_x: float, feet: int) -> Image.Image:
    small = pixelate(frame, scale)
    c = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    x = round(RX - root_x * scale)
    y = round(GROUND + 1 - feet * scale) - 1
    c.paste(small, (x, y), small)
    return c


def bob(base: Image.Image, n: int = 8) -> list[Image.Image]:
    """A stand-in run: the drawing bobbing in step (until PixelLab's run is made)."""
    out = []
    for i in range(n):
        dy = round(-3 * abs(math.sin(math.pi * i / (n / 2))))
        f = Image.new('RGBA', base.size, (0, 0, 0, 0))
        f.alpha_composite(base, (0, max(dy, 0)), (0, max(-dy, 0)))
        out.append(f)
    return out


def fall(base: Image.Image) -> list[Image.Image]:
    """A stand-in death: tipping over backwards about the heels, faster and faster, then lying still."""
    W, H = base.size
    pad = Image.new('RGBA', (W * 3, H * 2), (0, 0, 0, 0))
    bb = solid(base).getbbox()
    pad.alpha_composite(base, (W, H - bb[3] + H // 2))
    heel = (W + bb[0] + 4, H + H // 2)
    out = []
    for t in (0, 0.05, 0.15, 0.32, 0.55, 0.8, 1.0, 1.0):
        f = pad.rotate(88 * t, resample=Image.NEAREST, center=heel)  # backwards: the head goes left (counter-clockwise)
        out.append(f)
    return out


def build(name: str, cfg: dict) -> tuple[Image.Image, dict]:
    folder = os.path.join(REF, cfg['src'])
    idle = frames_of(folder, cfg['anims']['idle'][0])
    rot = Image.open(os.path.join(folder, 'rotations', 'east.png')).convert('RGBA')
    if idle is None:
        idle = [rot]
    ref_h = solid(idle[0]).getbbox()[3] - solid(idle[0]).getbbox()[1]
    scale = HEIGHT / ref_h
    rows = {}
    for anim, (names, ms, loop, *rest) in cfg['anims'].items():
        got = frames_of(folder, names)
        if got is not None and rest:
            got = [f for i, f in enumerate(got) if i not in rest[0]]
        if got is None:
            got = bob(rot) if anim == 'run' else fall(rot) if anim == 'death' else [rot]
            print(f'  {name}.{anim}: no PixelLab frames yet, stand-in')
        if cfg.get('effects', True):
            got = [drop_effects(f) for f in got]
        k_list = place(got, ref_h, None)
        cells = []
        for f, k, feet, root in k_list:
            cells.append(shrink(f, scale * k, root, feet))
        ms_list = ms if isinstance(ms, list) else [ms] * len(cells)
        ms_list = (ms_list + [ms_list[-1]] * len(cells))[:len(cells)]
        if anim == 'death':
            ms_list[-1] = 700
        rows[anim] = (cells, ms_list, loop)
    cols = max(len(c) for c, _, _ in rows.values())
    sheet = Image.new('RGBA', (CW * cols, CH * len(rows)), (0, 0, 0, 0))
    entry = {'w': CW, 'h': CH, 'cols': cols, 'root': RX, 'ground': GROUND, 'anims': {}}
    for r, (anim, (cells, ms_list, loop)) in enumerate(rows.items()):
        for i, c in enumerate(cells):
            sheet.paste(c, (i * CW, r * CH))
        entry['anims'][anim] = {'row': r, 'n': len(cells), 'ms': ms_list, 'loop': loop}
    return sheet, entry


def lineup(candidates: list[str], out_path: str) -> None:
    """Every hero standing (idle, first frame) side by side at the strip's size, 4x, on one ground line, with guides
    at the head top and at the style anchor's neck (tools/pixel/ref/estilo/ancla_estilo.png: head ~37% of the
    height), so a hero with a bigger head, a different height or colours that clash shows at a glance. A candidate
    is a PixelLab drawing not yet animated (its east rotation), shrunk the same way."""
    from PIL import ImageDraw
    defs = json.load(open(os.path.join(FIGS, 'figs.json')))
    cells = []
    for name in sorted(n for n in defs if n.startswith('hero_')):
        e = defs[name]
        sheet = Image.open(os.path.join(FIGS, f'{name}.png')).convert('RGBA')
        r = e['anims']['idle']['row']
        cells.append((name.removeprefix('hero_'), sheet.crop((0, r * CH, CW, r * CH + CH))))
    for path in candidates:
        im = Image.open(path).convert('RGBA')
        bb = solid(im).getbbox()
        cells.append(('nuevo: ' + os.path.basename(path), shrink(im, HEIGHT / (bb[3] - bb[1]), body_x(im), bb[3])))
    z = 4
    out = Image.new('RGBA', (CW * z * len(cells), (CH + 10) * z), (30, 32, 42, 255))
    d = ImageDraw.Draw(out)
    top, neck = (GROUND + 1 - HEIGHT) * z, round((GROUND + 1 - HEIGHT * (1 - 0.37)) * z)
    for y, col in ((GROUND * z + z, (120, 120, 140, 255)), (top, (90, 160, 90, 255)), (neck, (170, 120, 60, 255))):
        for x in range(0, out.width, 12):
            d.line((x, y, x + 6, y), fill=col, width=2)
    for i, (label, cell) in enumerate(cells):
        out.alpha_composite(cell.resize((CW * z, CH * z), Image.NEAREST), (i * CW * z, 0))
        d.text((i * CW * z + 8, CH * z + 8), label, fill=(220, 220, 230, 255))
    out.save(out_path)
    print('lineup ->', out_path)


def main() -> None:
    if '--lineup' in sys.argv:
        lineup([a for a in sys.argv[1:] if a != '--lineup'], os.path.join(HERE, 'ref', 'estilo', 'grupo.png'))
        return
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    sheets = []
    for name, cfg in HEROES.items():
        sheet, entry = build(name, cfg)
        sheet.save(os.path.join(FIGS, f'{name}.png'))
        defs[name] = entry
        sheets.append(sheet)
        print(name, {a: e['n'] for a, e in entry['anims'].items()})
    add_spans(defs)
    json.dump(defs, open(defs_path, 'w'), indent=2)
    if len(sys.argv) > 1:
        z = 3
        W = max(s.width for s in sheets) * z
        out = Image.new('RGBA', (W, sum(s.height for s in sheets) * z), (60, 62, 74, 255))
        y = 0
        for s in sheets:
            big = s.resize((s.width * z, s.height * z), Image.NEAREST)
            out.alpha_composite(big, (0, y))
            y += big.height
        out.save(sys.argv[1])


if __name__ == '__main__':
    main()
