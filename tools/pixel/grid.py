"""Hand-drawn sprites as text grids: one character per pixel, a shared legend of palette colours.

The kit (kit.py) draws with shapes; these are drawn pixel by pixel, the way the figures of the original art are,
for people (docs/ARTE.md). A grid row may be shorter than the others: it is padded with transparency.
"""

from __future__ import annotations

from PIL import Image

LEGEND: dict[str, str] = {
    'o': '#1e1520', 'O': '#0b0d17',  # outlines: warm, cold
    # skin, dark -> light, and a blush
    'a': '#9c5c4f', 'b': '#c47e64', 'c': '#e0a37f', 'd': '#f2c7a2', '!': '#da7b66',
    # wood, leather, brown hair
    '1': '#4d3030', '2': '#6b4535', '3': '#8c5e3e', '4': '#ae7b4c', '5': '#cb9a63', '6': '#e3bd88',
    # red cloth
    'q': '#3d1427', 'r': '#63192e', 's': '#8f2433', 't': '#bb3a3a', 'u': '#dc5f48', 'v': '#f08a62',
    # linen
    'A': '#8e7c74', 'B': '#b09f91', 'C': '#cfc1af', 'D': '#e8ddca', 'E': '#f8f2e4',
    # steel
    'G': '#151a2b', 'H': '#303c55', 'I': '#5b6880', 'J': '#77839a', 'K': '#97a1b3', 'L': '#bcc3cf', 'M': '#e6e6e8',
    # gold, straw, blond hair
    'w': '#7d4526', 'x': '#a96628', 'y': '#d08f34', 'z': '#ebb94f', 'Z': '#f8dc84', 'Y': '#fff4c6',
    # leaf green
    'e': '#1d3f33', 'f': '#2a573b', 'g': '#3f7343', 'h': '#5e8f4b', 'i': '#86ab5a', 'j': '#b3c873',
    # blue cloth
    'k': '#213268', 'l': '#2e4a88', 'm': '#3f68a6', 'n': '#5a8bc2', 'p': '#82b0da',
    # dark wine-brown, night
    'P': '#4a2a35', 'Q': '#73403f', 'N': '#212a40', 'R': '#2a1f3d',
    # water, for tears and glints
    'T': '#a6d8c2', 'W': '#e1f0fb',
    # deep night and a light skin
    '7': '#1c1830', '0': '#fbe3c8', '8': '#43506a',
    # purple cloth
    'U': '#45294f', 'V': '#673d94', 'X': '#8556ad', 'F': '#a879c6', 'S': '#cba2dd',
}


def render(rows: list[str], w: int = 96, h: int = 70, x: int = 0, y: int = 0, into: Image.Image | None = None) -> Image.Image:
    """Lay the grid onto a w x h cell (or `into`), its top-left at (x, y)."""
    im = into if into is not None else Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in '. ':
                continue
            c = LEGEND[ch]
            im.putpixel((x + i, y + j), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
    return im


def zoom(images: list[Image.Image], path: str, z: int = 10, bg: tuple[int, int, int] = (60, 62, 74)) -> None:
    ims = [i.crop(i.getbbox()) for i in images]
    W = sum(i.width * z + 2 * z for i in ims)
    H = max(i.height for i in ims) * z
    out = Image.new('RGBA', (W, H), bg + (255,))
    x = 0
    for i in ims:
        s = i.resize((i.width * z, i.height * z), Image.NEAREST)
        out.paste(s, (x, H - s.height), s)
        x += s.width + 2 * z
    out.save(path)
