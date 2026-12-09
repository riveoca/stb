"""Colour variants of a drawn hero: the hair and the armour recoloured in every frame, the shading kept.

The parts are told apart by colour and shape: the armour (with the cape and the shield) is the blues; the hair is
the biggest patch of gold/orange (the gold trim on the armour is thin lines, the skin is too pale to count). Each
part's pixels keep their own lightness and get the new hue and saturation, so the shading stays as drawn.

Run: python3 tools/pixel/recolor.py <hero folder with animations/> <out folder>   (writes every variant, + previews)
"""

from __future__ import annotations

import colorsys
import os
import sys

from PIL import Image

# hue 0-1, saturation factor, value factor (and a floor/ceiling on value for black or white looks)
HAIR = {
    'rubio': None,
    'negro': (0.70, 0.35, 0.38, None),
    'pelirrojo': (0.02, 1.15, 0.92, None),
    'castano': (0.07, 0.85, 0.62, None),
    'plateado': (0.60, 0.10, 1.08, None),
    'rosa': (0.93, 0.70, 1.02, None),
}
ARMOR = {
    'azul': None,
    'roja': (0.99, 1.0, 0.92, None),
    'negra': (0.72, 0.25, 0.55, None),
    'blanca': (0.60, 0.12, 1.25, None),
    'verde': (0.36, 0.85, 0.85, None),
    'morada': (0.78, 0.85, 0.95, None),
}


def hsv(c):
    return colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)


def is_gold(c) -> bool:
    h, s, v = hsv(c)
    return s > 0.3 and v > 0.25 and 0.04 < h < 0.17


def is_blue(c) -> bool:
    h, s, v = hsv(c)
    return s > 0.3 and 0.55 < h < 0.72


def parts(im: Image.Image) -> tuple[set, set]:
    """The hair's pixels and the armour's pixels."""
    px = im.load()
    W, H = im.size
    gold = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 100 and is_gold(px[x, y])}
    blue = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 100 and is_blue(px[x, y])}
    # hair: the biggest 4-connected patch of gold
    seen, best = set(), set()
    for q in gold:
        if q in seen:
            continue
        part, stack = set(), [q]
        seen.add(q)
        while stack:
            x, y = stack.pop()
            part.add((x, y))
            for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (x + d[0], y + d[1])
                if n in gold and n not in seen:
                    seen.add(n)
                    stack.append(n)
        if len(part) > len(best):
            best = part
    # the eyes are blue too: small blue patches inside the head stay as they are
    if best:
        x0, x1 = min(q[0] for q in best), max(q[0] for q in best)
        y0, y1 = min(q[1] for q in best), max(q[1] for q in best)
        seen = set()
        for q in list(blue):
            if q in seen or not (x0 <= q[0] <= x1 and y0 <= q[1] <= y1):
                continue
            part, stack = set(), [q]
            seen.add(q)
            while stack:
                x, y = stack.pop()
                part.add((x, y))
                for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    n = (x + d[0], y + d[1])
                    if n in blue and n not in seen:
                        seen.add(n)
                        stack.append(n)
            if len(part) <= 10:
                blue -= part
    return best, blue


def shift(c, look):
    h, s, v = hsv(c)
    nh, ks, kv, _ = look
    r, g, b = colorsys.hsv_to_rgb(nh, min(1.0, s * ks), min(1.0, v * kv))
    return (round(r * 255), round(g * 255), round(b * 255))


def recolor(im: Image.Image, hair, armor, cache=None) -> Image.Image:
    out = im.copy()
    px = out.load()
    hp, ap = parts(im) if cache is None else cache
    for pts, look in ((hp, hair), (ap, armor)):
        if look is None:
            continue
        for q in pts:
            r, g, b, a = px[q]
            px[q] = shift((r, g, b), look) + (a,)
    return out


def frames(folder: str) -> dict[str, list[tuple[str, Image.Image]]]:
    out = {}
    root = os.path.join(folder, 'animations')
    for anim in sorted(os.listdir(root)):
        d = os.path.join(root, anim, 'east')
        if os.path.isdir(d):
            out[anim] = [(f, Image.open(os.path.join(d, f)).convert('RGBA')) for f in sorted(os.listdir(d)) if f.endswith('.png')]
    return out


def main() -> None:
    src, dst = sys.argv[1], sys.argv[2]
    anims = frames(src)
    cache = {(a, f): parts(im) for a, fs in anims.items() for f, im in fs}
    combos = [(h, a) for h in HAIR for a in ARMOR]
    for h, a in combos:
        for anim, fs in anims.items():
            d = os.path.join(dst, f'{h}_{a}', 'animations', anim, 'east')
            os.makedirs(d, exist_ok=True)
            for f, im in fs:
                recolor(im, HAIR[h], ARMOR[a], cache[(anim, f)]).save(os.path.join(d, f))
    # preview: every hair (rows) by every armour (columns), the idle's first frame, 4x
    z = 4
    W, H = anims['idle'][0][1].size
    sheet = Image.new('RGBA', (W * z * len(ARMOR), H * z * len(HAIR)), (30, 32, 42, 255))
    for i, h in enumerate(HAIR):
        for j, a in enumerate(ARMOR):
            f, im = anims['idle'][0]
            v = recolor(im, HAIR[h], ARMOR[a], cache[('idle', f)]).resize((W * z, H * z), Image.NEAREST)
            sheet.alpha_composite(v, (j * W * z, i * H * z))
    sheet.save(os.path.join(dst, 'preview_grid.png'))
    print(len(combos), 'variants ->', dst)


if __name__ == '__main__':
    main()
