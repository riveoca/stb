"""ARCHIVED: an early try at drawing the heroes by hand, no longer used.

STB's heroes, drawn pixel by pixel (text grids) after the user's chibi class sheet (ref/clases.png).

The sheet is a guide for shapes, colours and proportions, not a source of pixels: every hero is redrawn here.
Run: python3 tools/pixel/archivo/heroes_drawn.py [preview.png]
"""

from __future__ import annotations

import sys

from PIL import Image


L: dict[str, str] = {
    'o': '#1c1830',  # outline
    # hair, indigo-black
    'A': '#150d2a', 'B': '#2a1f3d', 'C': '#371e62', 'D': '#4d2b7c',
    # skin
    's': '#c47e64', 't': '#f2c7a2', 'u': '#fbe3c8', 'r': '#ee9f72', 'q': '#bb5b62',
    # eyes
    'i': '#2e4a88', 'j': '#5a8bc2', 'w': '#fffaf0',
    # navy coat
    'k': '#0d1230', 'l': '#161f4a', 'm': '#213268', 'n': '#2e4a88', 'p': '#3f68a6',
    # gold
    'g': '#a96628', 'G': '#ebb94f',
    # steel
    'X': '#43506a', 'S': '#97a1b3', 'W': '#e6e6e8',
    # boots, leather
    'b': '#303c55', 'd': '#151a2b', 'e': '#4f2b22', 'f': '#7d4526',
}

SWORD = [
    '..........o...o..o..........',
    '.........oBo.oBooBo.........',
    '......o.oBBBoBBBBBBo.o......',
    '......oooBBBBBBBBBBBooBo....',
    '.....oBBBBBBBCCCBBBBBBBo....',
    '....ooBBBBBCBBBBBCBBBBBoo...',
    '...oABBBBBBBBBBBBBBBBBBBBo..',
    '..oAABBBBBBBBBBBBBBBBBBBBo..',
    '..oAABBBBBABBBBBBBABBBBBBAo.',
    '..oAABBBBAuABBBBBAuABBBBBAo.',
    '..oAABBBAuuuABBBAuuuABBBAAo.',
    '..oAAABBuuuuuABAuuuuuABBtAo.',
    '...oAABtooottttttoootBBAo...',
    '...oAAttoiwttttttoiwtAAo....',
    '..oAAAttijittttttijitAAAo...',
    '..oAAAstiiittttttiiitsAAo...',
    '...oAAottrrttqtttrrtoAAAo...',
    '....oAoossttttttttssoAAo....',
    '.....o..oossssssssoo.oo.....',
    '..........oolkXkloo.........',
    '........oolmlkXklmloo.......',
    '.......opnnolkXkloonnpo.....',
    '.......onmnolkXklolnmno.....',
    '.......olnmolkXklolmnlo.....',
    '.......olmmodddddddommlo....',
    '.......otuuolmkSkmlouuto....',
    '......oXtuolmmkkkmmloutXo...',
    '.....oSXo.olmnmkmnmlo.oXSo..',
    '.....oWSo.olmnmomnmlo.oSWo..',
    '....oWSo.olmnmlolmnmlo.oSWo.',
    '....oSXo.ollllo.ollllo.oXSo.',
    '...oWXo...obbo...obbo..oXWo.',
    '...oXo...obbdo...obbdo..oXo.',
    '..oo.....obbdo...obbdo...oo.',
    '........odddoo...odddoo.....',
    '........ooooo.....ooooo.....',
]


def render(rows: list[str]) -> Image.Image:
    w = max(len(r) for r in rows)
    im = Image.new('RGBA', (w, len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                c = L[ch]
                im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
    return im


def preview(images: list[Image.Image], path: str, z: int = 10) -> None:
    W = sum(i.width * z + 4 * z for i in images)
    H = max(i.height for i in images) * z
    out = Image.new('RGBA', (W, H), (200, 200, 210, 255))
    x = 0
    for i in images:
        s = i.resize((i.width * z, i.height * z), Image.NEAREST)
        out.paste(s, (x, H - s.height), s)
        x += s.width + 4 * z
    out.save(path)


if __name__ == '__main__':
    preview([render(SWORD)], sys.argv[1] if len(sys.argv) > 1 else 'heroes_drawn.png')
