"""Looks of the generic heroes: colour variants of a built sheet, cell by cell (hair and armour, recolor.py's way).

A generic hero (docs/DISENO.md §4b-ter) can turn up in any of these looks; unique heroes never get variants.
Each variant is its own sheet, `hero_<weapon>_<hair>_<armour>.png`, with the same geometry as the base sheet, and
its own entry in figs.json (a copy of the base's). The game lists them in src/data/heroes.ts (LOOKS).

Run: python3 tools/pixel/variants.py
"""

from __future__ import annotations

import json
import os

from PIL import Image

from recolor import ARMOR, HAIR, recolor
from sheet import FIGS

# Base sheet -> variants (hair, armour). The paladin is drawn blue and blond, the colours recolor.py looks for.
VARIANTS = {
    'hero_shield': [
        ('castano', 'roja'),
        ('negro', 'negra'),
        ('plateado', 'blanca'),
        ('pelirrojo', 'verde'),
        ('rosa', 'morada'),
        ('negro', 'azul'),
    ],
}


def main() -> None:
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    for base, looks in VARIANTS.items():
        sheet = Image.open(os.path.join(FIGS, f'{base}.png')).convert('RGBA')
        e = defs[base]
        for hair, armor in looks:
            out = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
            for a in e['anims'].values():
                for i in range(a['n']):
                    box = (i * e['w'], a['row'] * e['h'], (i + 1) * e['w'], (a['row'] + 1) * e['h'])
                    out.paste(recolor(sheet.crop(box), HAIR[hair], ARMOR[armor]), box[:2])
            name = f'{base}_{hair}_{armor}'
            out.save(os.path.join(FIGS, f'{name}.png'), optimize=True)
            defs[name] = json.loads(json.dumps(e))
            print(name)
    json.dump(defs, open(defs_path, 'w'), indent=2)


if __name__ == '__main__':
    main()
