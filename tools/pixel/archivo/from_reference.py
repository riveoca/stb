"""ARCHIVED: the first party, no longer used (the heroes now come from pack_heroes.py and pixellab_import.py).
Running it overwrites the heroes in src/assets/figs.

The party from the player's reference sheet (ref/clases.png: chibi classes, one row each, ~19 poses per row:
front views, back views, attacks with their effects). Each pose is cut out of the sheet (the background is smooth,
the figure is detailed: what differs from a blur of itself, filled in; the glow peeled; specks dropped), scaled to
the strip's size (the compact band shows 45 rows above the ground, so ~42 px tall), snapped to the game's palette
(nearest colour in Lab) and outlined. Then the five animations the strip plays are made of those poses:

  idle    the front pose, breathing (a pixel down and back)
  run     the front pose, bobbing and leaning into the stride
  attack  the class's own attack poses, turned to strike to the right, then back
  hurt    knocked back, a flash, back again
  death   a fall: the front pose turned a quarter, lying on the ground

Run: python3 tools/pixel/archivo/from_reference.py [preview.png]   -> src/assets/figs/hero_*.png and figs.json
"""

from __future__ import annotations

import json
import os
import sys

from PIL import Image, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # tools/pixel (this script is archived)
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
FIGS = os.path.join(ROOT, 'src', 'assets', 'figs')
CW, CH, RX, GROUND = 96, 70, 40, 64
from PIL import Image, ImageFilter
REF=os.path.join(HERE, 'ref', 'archivo', 'clases.png')
PAL=[tuple(int(c[i:i+2],16) for i in (1,3,5)) for c in json.load(open(os.path.join(HERE, 'palette.json')))]
im=Image.open(REF).convert('RGB')
ROWS_Y=[50,133,214,294,375,455,536,612,688,757,828,899,970]
def frame(row, k, half=44):
    x0=round(160+k*68.8); y=ROWS_Y[row]
    return im.crop((x0-2, y-half, x0+71, y+half))
def cutout(fr, thr=26):
    blur=fr.filter(ImageFilter.GaussianBlur(9))
    w,h=fr.size; a=fr.load(); b=blur.load()
    edge=set()
    for y in range(h):
        for x in range(w):
            d=sum(abs(a[x,y][i]-b[x,y][i]) for i in range(3))
            dark=sum(a[x,y])<150
            if d>thr or dark: edge.add((x,y))
    # flood from border through non-edge
    out=set(); st=[(x,0) for x in range(w)]+[(x,h-1) for x in range(w)]+[(0,y) for y in range(h)]+[(w-1,y) for y in range(h)]
    while st:
        p=st.pop()
        if p in out or p in edge: continue
        x,y=p
        if not(0<=x<w and 0<=y<h): continue
        out.add(p); st+= [(x+1,y),(x-1,y),(x,y+1),(x,y-1)]
    m=Image.new('L',(w,h),0); mp=m.load()
    for y in range(h):
        for x in range(w):
            if (x,y) not in out: mp[x,y]=255
    m=m.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))  # close: no notches in the silhouette
    # peel the glow: outer pixels close to the far background go, layer by layer
    bg=fr.filter(ImageFilter.GaussianBlur(30)).load()
    mp=m.load()
    for _ in range(12):
        gone=[]
        for y in range(h):
            for x in range(w):
                if mp[x,y] and any(not(0<=x+dx<w and 0<=y+dy<h) or not mp[x+dx,y+dy] for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):
                    p=a[x,y]; q=bg[x,y]
                    sat=max(p)-min(p)
                    lighter=sum(p)>sum(q)+24  # the glow is lighter than the background; dark hair is not
                    if lighter and sum(abs(p[i]-q[i]) for i in range(3))<90 and sat<60: gone.append((x,y))
        if not gone: break
        for p in gone: mp[p]=0
    # keep only pieces of some size (the figure, its effects), not specks
    seen=set()
    for y in range(h):
        for x in range(w):
            if mp[x,y] and (x,y) not in seen:
                comp=[];st=[(x,y)]
                while st:
                    p=st.pop()
                    if p in seen: continue
                    px_,py_=p
                    if not(0<=px_<w and 0<=py_<h) or not mp[p]: continue
                    seen.add(p); comp.append(p); st+=[(px_+1,py_),(px_-1,py_),(px_,py_+1),(px_,py_-1)]
                ys=[q[1] for q in comp]
                if len(comp)<60 or (len(comp)<600 and (min(ys)==0 or max(ys)==h-1)):  # specks, and bits of the rows above/below
                    for p in comp: mp[p]=0
    r=fr.convert('RGBA'); r.putalpha(m); return r
def pixelate(rgba, scale=0.6):
    w,h=rgba.size; W,H=round(w*scale),round(h*scale)
    small=rgba.resize((W,H),Image.BOX)
    out=Image.new('RGBA',(W,H),(0,0,0,0)); s=small.load(); o=out.load()
    for y in range(H):
        for x in range(W):
            r,g,b,a=s[x,y]
            if a>=100: o[x,y]=nearest((r,g,b))+(255,)
    N4=((1,0),(-1,0),(0,1),(0,-1))
    inside=lambda x,y: 0<=x<W and 0<=y<H and o[x,y][3]
    # fill bites: an empty pixel held by three or four sides of the figure takes its darkest neighbour
    for _ in range(2):
        fill=[]
        for y in range(H):
            for x in range(W):
                if not o[x,y][3]:
                    nb=[o[x+dx,y+dy] for dx,dy in N4 if inside(x+dx,y+dy)]
                    if len(nb)>=3: fill.append(((x,y),min(nb,key=lambda c:sum(c[:3]))))
        for p,c in fill: o[p]=c
    # drop lone pixels sticking out (held by one side only)
    for y in range(H):
        for x in range(W):
            if o[x,y][3] and sum(inside(x+dx,y+dy) for dx,dy in N4)<=1: o[x,y]=(0,0,0,0)
    # despeckle: a pixel unlike all four neighbours, three of which agree, joins them
    src=out.copy().load()
    for y in range(1,H-1):
        for x in range(1,W-1):
            if not src[x,y][3]: continue
            nb=[src[x+dx,y+dy] for dx,dy in N4]
            if all(n[3] for n in nb) and src[x,y] not in nb:
                for c in nb:
                    if nb.count(c)>=3: o[x,y]=c; break
    # outline: empty pixels next to the figure
    add=[(x,y) for y in range(H) for x in range(W) if not o[x,y][3] and any(inside(x+dx,y+dy) for dx,dy in N4)]
    for p in add: o[p]=(0x1c,0x18,0x30,255)
    return out

def lab(c):
    def f(u):
        u/=255; return ((u+0.055)/1.055)**2.4 if u>0.04045 else u/12.92
    r,g,b=(f(v) for v in c)
    X=(0.4124*r+0.3576*g+0.1805*b)/0.95047; Y=(0.2126*r+0.7152*g+0.0722*b); Z=(0.0193*r+0.1192*g+0.9505*b)/1.08883
    g_=lambda t: t**(1/3) if t>0.008856 else 7.787*t+16/116
    return (116*g_(Y)-16, 500*(g_(X)-g_(Y)), 200*(g_(Y)-g_(Z)))
PALLAB = [(p, lab(p)) for p in PAL]
cache={}
def nearest(c):
    k=(c[0]//4,c[1]//4,c[2]//4)
    if k not in cache:
        L=lab(c); cache[k]=min(PALLAB,key=lambda q:(q[1][0]-L[0])**2+(q[1][1]-L[1])**2+(q[1][2]-L[2])**2)[0]
    return cache[k]
def row_frames(row):
    y=ROWS_Y[row]; strip=im.crop((150,y-44,1536,y+44))
    m=cutout(strip)
    a=m.split()[3].load(); w,h=m.size
    cols=[any(a[x,y2] for y2 in range(h)) for x in range(w)]
    segs=[];s=None
    for x in range(w+1):
        on=x<w and cols[x]
        if on and s is None: s=x
        if not on and s is not None:
            if x-s>=6: segs.append((s,x))
            s=None
    return m, segs


def poses(row: int) -> list[Image.Image]:
    """Every pose in a row of the sheet, pixelated."""
    m, segs = row_frames(row)
    out = []
    for a, b in segs:
        if b - a < 12:
            continue
        fr = m.crop((a, 0, b, m.height))
        out.append(pixelate(fr.crop(fr.getbbox())))
    return out


def head_x(im: Image.Image) -> float:
    """Where the head is (the middle of the top third's pixels): frames line up on it, not on their weapons."""
    a = im.split()[3]
    bb = a.getbbox()
    xs = [x for y in range(bb[1], bb[1] + (bb[3] - bb[1]) // 3) for x in range(im.width) if a.getpixel((x, y))]
    return sum(xs) / max(1, len(xs))


def cell(im: Image.Image, dx: int = 0, dy: int = 0) -> Image.Image:
    c = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    bb = im.getbbox()
    x = round(RX - head_x(im)) + dx
    y = GROUND - bb[3] + 1 + dy
    c.paste(im, (x, y), im)
    return c


def breathe(im: Image.Image, cut: float = 0.62) -> Image.Image:
    """The body above the belt sinks a pixel (one row of the waist goes)."""
    w, h = im.size
    k = int(h * cut)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(im.crop((0, k + 1, w, h)), (0, k + 1))
    out.paste(im.crop((0, 0, w, k)), (0, 1))
    return out


def flash(im: Image.Image) -> Image.Image:
    """The hit flash: every colour a third of the way toward white, snapped back to the palette."""
    out = im.copy()
    p = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = p[x, y]
            if a:
                p[x, y] = nearest(((2 * r + 255) // 3, (2 * g + 235) // 3, (2 * b + 225) // 3)) + (255,)
    return out


def quarter(im: Image.Image) -> Image.Image:
    return im.transpose(Image.Transpose.ROTATE_90)


# The classes of the sheet that the game's weapons use: row, the front pose, the attack poses in order, each with
# whether it has to be mirrored to strike to the right (judged by eye on the sheet).
CLASSES = {
    'hero_sword': (0, 0, [(13, True), (12, False), (14, False), (16, True)]),     # Espadachín
    'hero_shield': (4, 0, [(13, False), (14, False), (12, False), (15, True)]),  # Caballero
    'hero_daggers': (6, 0, [(12, True), (14, False), (16, False)]),              # Asesino
    'hero_mace': (3, 0, [(11, True), (17, False), (18, True)]),                  # Sacerdote
    'hero_rapier': (11, 0, [(14, False), (16, False), (17, False)]),            # Explorador
}


def build(row: int, base_i: int, attack_i: list[tuple[int, bool]]) -> dict[str, tuple[list[Image.Image], list[int] | int, bool]]:
    ps = poses(row)
    base = ps[base_i]
    low = breathe(base)
    hits = []
    for i, flip in attack_i:
        hits.append(ImageOps.mirror(ps[i]) if flip else ps[i])
    lying = quarter(base)
    return {
        'idle': ([cell(base), cell(base), cell(base), cell(low), cell(low), cell(low)], 190, True),
        'run': ([cell(base, dx=1), cell(base, dx=1, dy=-1), cell(low, dx=1), cell(base, dx=1, dy=-1)], 110, True),
        'attack': ([cell(h) for h in hits] + [cell(base)], [110] * len(hits) + [120], False),
        'hurt': ([cell(flash(base), dx=-2), cell(base, dx=-3), cell(base, dx=-1), cell(base)], [70, 90, 90, 110], False),
        'death': ([cell(base, dx=-1), cell(low, dx=-2), cell(low, dx=-3, dy=1), cell(lying, dx=-4), cell(lying, dx=-4)], [110, 130, 150, 220, 400], False),
    }


def main() -> None:
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    sheets = []
    for name, (row, base_i, attack_i) in CLASSES.items():
        anims = build(row, base_i, attack_i)
        cols = max(len(f) for f, _, _ in anims.values())
        im = Image.new('RGBA', (CW * cols, CH * len(anims)), (0, 0, 0, 0))
        entry = {'w': CW, 'h': CH, 'cols': cols, 'root': RX, 'ground': GROUND, 'anims': {}}
        for r, (anim, (frames, ms, loop)) in enumerate(anims.items()):
            for i, f in enumerate(frames):
                im.paste(f, (i * CW, r * CH))
            entry['anims'][anim] = {'row': r, 'n': len(frames), 'ms': ms if isinstance(ms, list) else [ms] * len(frames), 'loop': loop}
        im.save(os.path.join(FIGS, f'{name}.png'))
        defs[name] = entry
        print(name, {a: e['n'] for a, e in entry['anims'].items()}, 'bbox', im.crop((0, 0, CW, CH)).getbbox())
        sheets.append(im)
    json.dump(defs, open(defs_path, 'w'), indent=2)
    if len(sys.argv) > 1:
        z = 3
        W = max(s.width for s in sheets) * z
        out = Image.new('RGBA', (W, sum(s.height for s in sheets) * z), (60, 62, 74, 255))
        y = 0
        for s in sheets:
            big = s.resize((s.width * z, s.height * z), Image.NEAREST)
            out.paste(big, (0, y), big)
            y += big.height
        out.save(sys.argv[1])


if __name__ == '__main__':
    main()
