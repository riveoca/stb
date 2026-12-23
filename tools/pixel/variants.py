"""Looks of the generic heroes: colour variants of a built sheet, cell by cell, the shading kept (recolor.py's way).

A generic hero (docs/DISENO.md §4b-ter) can turn up in any of these looks; unique heroes never get variants.
Each variant is its own sheet, `hero_<weapon>_<a>_<b>.png`, with the same geometry as the base sheet, its own entry
in figs.json (a copy of the base's) and, if the base has one, a copy of its weapon mask (figs/masks). The list of
looks per weapon and how each is said go to src/data/looks.json, which src/data/heroes.ts reads.

Each hero recolours two parts of its own:
- paladin (shield): the hair (the biggest gold patch) and the armour (the blues);
- priestess (mace): the hair (the same gold patch) and the robe's blue trim;
- rapier: the red of the scarf and the coat's trim (and nothing else: his hair and coat are black, like the outline);
- daggers: the hood and cloak (the slate purples) and the red of the mask and straps.

Run: python3 tools/pixel/variants.py [--preview out.png]   (after pixellab_import.py and masks.py)
"""

from __future__ import annotations

import colorsys
import json
import os
import shutil
import sys

from PIL import Image

from recolor import ARMOR, HAIR, hsv, parts as gold_and_blue, shift
from sheet import FIGS

HERE = os.path.dirname(os.path.abspath(__file__))
LOOKS_JSON = os.path.join(HERE, '..', '..', 'src', 'data', 'looks.json')

# hue 0-1, saturation factor, value factor, unused — as recolor.py's tables
ACCENT = {  # from red
    'azul': (0.61, 0.72, 0.95, None),
    'verde': (0.37, 0.62, 0.8, None),
    'morada': (0.80, 0.68, 0.95, None),
    'dorada': (0.12, 0.82, 1.15, None),
    'blanca': (0.60, 0.08, 1.45, None),
}
HOOD = {  # from slate purple
    'verde': (0.38, 0.8, 1.0, None),
    'parda': (0.07, 0.75, 1.05, None),
    'gris': (0.60, 0.12, 1.1, None),
    'azul': (0.60, 0.95, 1.05, None),
    'granate': (0.98, 0.85, 0.95, None),
}
FEM = {'roja': 'roja', 'negra': 'negra', 'blanca': 'blanca', 'verde': 'verde', 'morada': 'morada', 'azul': 'azul',
       'dorada': 'dorada', 'parda': 'parda', 'gris': 'gris', 'granate': 'granate'}
HAIR_SAID = {'castano': 'pelo castaño', 'negro': 'pelo negro', 'plateado': 'pelo plateado', 'pelirrojo': 'pelo pelirrojo',
             'rosa': 'pelo rosa', 'rubio': 'pelo rubio'}


def opaque(im):
    px = im.load()
    return px, [(x, y) for y in range(im.height) for x in range(im.width) if px[x, y][3] > 100]


def red(im):
    px, op = opaque(im)
    out = set()
    for q in op:
        h, s, v = hsv(px[q])
        if (h < 0.035 or h > 0.93) and s > 0.45 and v > 0.25:
            out.add(q)
    return out


def hood(im):
    px, op = opaque(im)
    out = set()
    for q in op:
        h, s, v = hsv(px[q])
        if 0.62 < h < 0.86 and s > 0.15 and v > 0.23:
            out.add(q)
    return out


def rapier_parts(im):
    return red(im), set()


def daggers_parts(im):
    return hood(im), red(im)


# base sheet -> (parts finder, [(look a, look b)], tables for a and b, how a look is said)
SPECS = {
    'hero_shield': (gold_and_blue, [('castano', 'roja'), ('negro', 'negra'), ('plateado', 'blanca'), ('pelirrojo', 'verde'),
                                    ('rosa', 'morada'), ('negro', 'azul')], HAIR, ARMOR, lambda a, b: f'armadura {FEM[b]}'),
    'hero_mace': (gold_and_blue, [('castano', 'roja'), ('negro', 'morada'), ('plateado', 'verde'), ('pelirrojo', 'blanca'),
                                  ('rosa', 'azul')], HAIR, ARMOR, lambda a, b: HAIR_SAID[a]),
    'hero_rapier': (rapier_parts, [('azul', '-'), ('verde', '-'), ('morada', '-'), ('dorada', '-'), ('blanca', '-')],
                    ACCENT, {}, lambda a, b: f'bufanda {FEM[a]}'),
    'hero_daggers': (daggers_parts, [('verde', 'roja'), ('parda', 'dorada'), ('gris', 'azul'), ('azul', 'blanca'),
                                     ('granate', 'dorada')], HOOD, {**ACCENT, 'roja': None}, lambda a, b: f'capucha {FEM[a]}'),
}
BASE_SAID = {'hero_shield': 'armadura azul', 'hero_mace': 'pelo rubio', 'hero_rapier': 'bufanda roja',
             'hero_daggers': 'capucha morada', 'hero_sword': ''}


def recolor(im, look_a, look_b, pts):
    out = im.copy()
    px = out.load()
    for ps, look in zip(pts, (look_a, look_b)):
        if look is None:
            continue
        for q in ps:
            r, g, b, a = px[q]
            px[q] = shift((r, g, b), look) + (a,)
    return out


def main() -> None:
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    looks = {}
    said = {}
    previews = []
    for base, (finder, combos, ta, tb, say) in SPECS.items():
        sheet = Image.open(os.path.join(FIGS, f'{base}.png')).convert('RGBA')
        e = defs[base]
        cells = []
        for an in e['anims'].values():
            for i in range(an['n']):
                box = (i * e['w'], an['row'] * e['h'], (i + 1) * e['w'], (an['row'] + 1) * e['h'])
                cell = sheet.crop(box)
                cells.append((box, cell, finder(cell)))
        weapon = base.removeprefix('hero_')
        looks[weapon] = [base]
        said[base] = BASE_SAID[base]
        row = [cells[0][1]]
        for a, b in combos:
            out = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
            for box, cell, pts in cells:
                out.paste(recolor(cell, ta.get(a), tb.get(b), pts), box[:2])
            name = f'{base}_{a}_{b}' if b != '-' else f'{base}_{a}'
            out.save(os.path.join(FIGS, f'{name}.png'), optimize=True)
            defs[name] = json.loads(json.dumps(e))
            mask = os.path.join(FIGS, 'masks', f'{base}.png')
            if os.path.exists(mask):
                shutil.copy(mask, os.path.join(FIGS, 'masks', f'{name}.png'))
            looks[weapon].append(name)
            said[name] = say(a, b)
            row.append(out.crop(cells[0][0]))
            print(name, '-', said[name])
        previews.append(row)
    looks.setdefault('sword', ['hero_sword'])
    said.setdefault('hero_sword', '')
    json.dump(defs, open(defs_path, 'w'), indent=2)
    json.dump({'looks': looks, 'said': said}, open(LOOKS_JSON, 'w'), indent=2, ensure_ascii=False)
    if '--preview' in sys.argv:
        W = max(c.width for r in previews for c in r)
        H = max(c.height for r in previews for c in r)
        n = max(len(r) for r in previews)
        P = Image.new('RGBA', (W * n, H * len(previews)), (30, 32, 44, 255))
        for j, r in enumerate(previews):
            for i, c in enumerate(r):
                P.alpha_composite(c, (i * W, j * H))
        P.resize((P.width * 3, P.height * 3), Image.NEAREST).save(sys.argv[sys.argv.index('--preview') + 1])


if __name__ == '__main__':
    main()
