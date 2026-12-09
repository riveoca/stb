"""STB's own townsfolk, drawn by hand as pixel grids (grid.py) in the manner of the original figures (docs/ARTE.md):
3/4 view facing right (the strip flips them to face the party), light from the top-left, a warm 1 px outline, the
palette's ramps, 96 x 70 cells with the feet on row 64 and the body centred on x 40.

  npc_innkeeper  la posadera   lodging          `wave`: raises her mug
  npc_guard      el guardia    sparring         `wave`: knocks his halberd on the ground
  npc_child      la niña       lost_child       idle: a tear falls; `wave`: she hops, holding her doll
  npc_farmer     el campesino  rumor, thanks    `wave`: points down the road

Run: python3 tools/pixel/npcs.py [preview.png]   -> src/assets/figs/npc_*.png and their entries in figs.json
"""

from __future__ import annotations

import json
import os
import sys

from PIL import Image

from grid import render
from kit import check, preview

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
FIGS = os.path.join(ROOT, 'src', 'assets', 'figs')
CW, CH, RX, GROUND = 96, 70, 40, 64

INN = [
    '........oooo......................',
    '.......o4565o.....................',
    '.......o3454o.....................',
    '.......oo3322oooo.................',
    '.......o2sttuuvvvo................',
    '.....oo2sstttuuuvvo...............',
    '....oqo2rss33444556o..............',
    '....oqo23334ccccdddo..............',
    '.....oo2333cccccc1co..............',
    '.......o233bccccccddo.............',
    '.......o223bcc!cccco..............',
    '.......o1223abbbbbo...............',
    '........o11ooaabbo................',
    '.......oDEDooaabooDEDo............',
    '......oDEEEDDEEEDDDEEEDo...ooooo..',
    '.....oCDEDCotzsszroCDEDCo.oEEEEEo.',
    '.....oBCDCBotszzsroBCDCBooDEEEEDCo',
    '.....oABCBAotzsszroABCBAo.oC5443o.',
    '.....oabAAootszzsrooAAAbooo54432o.',
    '....oabco..otzsszro.obcccdoyzyxwo.',
    '....obco...otszzsro.oobbbco54432o.',
    '.....obco..o2222222o...oooo54332o.',
    '......obcoo2zyyyz22o......o43321o.',
    '.......oo2DEEEEED22o.......ooooo..',
    '......otuDEEEEEEDsro..............',
    '......otuDEEEEEEDtsro.............',
    '.....ottuDEDDDDEDtssro............',
    '.....otuuDEBBBBEDtssro............',
    '....ottuuDEB44BEDttssro...........',
    '....otuuuDEBBBBEDttssro...........',
    '....otuvuDEEEEEEDtttssro..........',
    '...ottuvuDDDDDDDDtttssro..........',
    '...otuuvuCCCCCCCCttttssro.........',
    '...ooqrrrssssssssrrrrrqqo.........',
    '....oooooo2332o2332ooooo..........',
    '........o12232o12232o.............',
    '........oooooooooooo..............',
]

GUARD = [
    '.....................oo.......',
    '....................oMLo......',
    '....................oLKo......',
    '....................oLJooo....',
    '..........oo........oKJoMLoo..',
    '.........otuo.......o53oLKKLo.',
    '........otuvuo......o53oKJJKKo',
    '.......ooLMLKoo.....o53oJIIJJo',
    '......oLMMLKKJJo....o53oIHIIIo',
    '.....oLMLKKKJJIIo...o53ooHIIo.',
    '....oKLKKJJJJIIIHo..o53o.ooo..',
    '.....ooH2ccccccoo...o53o......',
    '......oH2cccc1cdo...o53o......',
    '......oH2bccccccdo..o53o......',
    '.......o2ab!c2332o..o53o......',
    '........oaabbbbbo...o53o......',
    '.....oo.oIKLKJIo....o53o......',
    '....okkoKLLKJoKLMLo.o53o......',
    '...okmlkoJKKxzzzzxLoo53o......',
    '...oklkoIJJItutzsrIoo53o......',
    '..okmlkoIJIotuZzsrJobcco......',
    '..oklkkoHIIotuZzsrIodcdo......',
    '..okmlkkoHHotuzysroobbco......',
    '.okmlkkko22111yz11o.o53o......',
    '.okllkkkoIJItuttsro.o53o......',
    '.oklkkkkoIJItuttsro.o53o......',
    '.okkkkkkoHIHtuttsro.o53o......',
    '.ollkkkkkoHotuttsro.o53o......',
    '..okkkkkkoooxyyyyxo.o53o......',
    '..okkkkkoNNo...oNNo.o53o......',
    '..ookkkkoNHo.oo.NHo..o53o.....',
    '....oookoIKo...oIJo..o53o.....',
    '.......oNJKo...oNJo..o53o.....',
    '.......oNIJo...oNIo..o53o.....',
    '......o2332o..o2332o.o53o.....',
    '......o12221o.o12221oo53o.....',
    '......oooooooooooooo.o21o.....',
]

CHILD = [
    '......ooooo.......',
    '....ooyzZZzoo.....',
    '...oyzZZZZZzzo....',
    '..oxyzzZZZzzzyo...',
    '..oxyyzzzzyzzzyo..',
    '.oxyyyyzyyccyzcdo.',
    '.oxyyyyccccccccdo.',
    '.oxyyxbccccccOcdo.',
    '.oxyxbcccccccOTddo',
    '.oxyxbc!ccccccccco',
    '.oyxoobb!cccccbbo.',
    'oyxo..obbcccbbbo..',
    'oyyo..oaabbbbo....',
    'oxyo.ooDDaaDoo....',
    '.oyoohDEEDDEEDo...',
    '.oZoohiiiiiiiooo..',
    '..ooghiiiiiioDDDo.',
    '...oghiiiiiioODOo.',
    '...ogiiiiiiiccDCo.',
    '..oghiiiiiiioutso.',
    '..oghhiiiiiictsso.',
    '.oghhhiiiiiiossro.',
    '.ogghhhiiiiioCoCo.',
    '.oghhhhiiiiihhooo.',
    'ogghhhhhiiihhhgo..',
    'ogffggghhhhhhggo..',
    '.oofffgggggggffo..',
    '...oooccoooccooo..',
    '.....obco.obco....',
    '....o2332o2332o...',
    '....o1221o1221o...',
    '....ooooooooooo...',
]

FARMER = [
    '...........oooooo........',
    '..........oyzZZzyo.......',
    '..........oyzzzzyxo......',
    '..........osttttsro......',
    '....ooooooowyzzzyxwooooo.',
    '...oxyzZZZzzzzzzzzzzyyxo.',
    '....oowxxxyyyyyyyyyxxwoo.',
    '........o32ccccccccdo....',
    '........o32cccccc1cdo....',
    '..ooooo.o32bcccccccddo...',
    '.oBCCDBcb22b!ccc33333o...',
    'oBCDEDCcbo2b334444443o...',
    'oCDEEDCBAo334444443o.....',
    'oCDDDCBBAAo3444443o......',
    'oBCDCBBAAAAoo444ooo......',
    'oBCCBBAAAoDEhaabhDEo.....',
    'oACBBAAAAoDEhiabhgDEo....',
    'oACBBAAAoDEEhiihhgoDCo...',
    'oAABBAAoCDEDhiiihgobcco..',
    '.oAAAAAoBCDohiiihgocdddo.',
    '.oAAAA2oABCohiiihgoobcd!o',
    '..oooo1obcbohhiihgfo.ooo.',
    '.....o.occcyzyyxyyxo.....',
    '........oo2y3443232o.....',
    '.........o2443o3432o.....',
    '.........o2443o3432o.....',
    '.........o2443o3432o.....',
    '.........o2343o3322o.....',
    '........o23CB3oB3322o....',
    '........o2344oo34322o....',
    '.......oo1221oo12221o....',
    '.......o112211o122211o...',
    '.......ooooooooooooooo...',
]


def move(rows: list[str], c0: int, c1: int, r0: int, r1: int, dx: int = 0, dy: int = 0) -> list[str]:
    """Move the pixels in columns c0..c1, rows r0..r1 by (dx, dy), over what is there."""
    g = [list(r) for r in rows]
    picked = [(x, y, g[y][x]) for y in range(r0, r1 + 1) for x in range(c0, c1 + 1) if y < len(g) and x < len(g[y]) and g[y][x] != '.']
    for x, y, _ in picked:
        g[y][x] = '.'
    for x, y, ch in picked:
        if 0 <= y + dy < len(g) and 0 <= x + dx < len(g[y + dy]):
            g[y + dy][x + dx] = ch
    return [''.join(r) for r in g]


def breathe(rows: list[str], k: int) -> list[str]:
    """Everything above row k sinks a pixel (row k, a plain one, is dropped): the idle breath."""
    return ['.' * len(rows[0])] + rows[:k] + rows[k + 1:]


def put(rows: list[str], x: int, y: int, ch: str) -> list[str]:
    g = list(rows)
    g[y] = g[y][:x] + ch + g[y][x + 1:]
    return g


def cell(rows: list[str], centre: int, dy: int = 0) -> Image.Image:
    return render(rows, CW, CH, RX - centre, GROUND - (len(rows) - 1) + dy)


def build() -> dict[str, tuple[Image.Image, dict]]:
    made = {}

    def sheet(name: str, centre: int, anims: dict[str, tuple[list, list[int] | int, bool]]) -> None:
        cols = max(len(f) for f, _, _ in anims.values())
        im = Image.new('RGBA', (CW * cols, CH * len(anims)), (0, 0, 0, 0))
        entry = {'w': CW, 'h': CH, 'cols': cols, 'root': RX, 'ground': GROUND, 'anims': {}}
        for row, (anim, (frames, ms, loop)) in enumerate(anims.items()):
            for i, f in enumerate(frames):
                rows, dy = f if isinstance(f, tuple) else (f, 0)
                im.paste(cell(rows, centre, dy), (i * CW, row * CH))
            entry['anims'][anim] = {'row': row, 'n': len(frames), 'ms': ms if isinstance(ms, list) else [ms] * len(frames), 'loop': loop}
        made[name] = (im, entry)

    inn_b = breathe(INN, 25)
    lift = lambda n: move(INN, 25, 34, 12, 24, dy=-n)  # the mug, up
    sheet('npc_innkeeper', 13, {
        'idle': ([INN, INN, inn_b, inn_b], 200, True),
        'wave': ([lift(1), lift(2), lift(3), lift(3), lift(2), INN], [90, 90, 260, 200, 90, 120], False),
    })

    grd_b = breathe(GUARD, 32)
    knock = lambda n: move(GUARD, 20, 29, 0, 36, dy=-n)  # the halberd (and the hand on it)
    sheet('npc_guard', 10, {
        'idle': ([GUARD, GUARD, grd_b, grd_b], 230, True),
        'wave': ([knock(1), knock(2), knock(2), GUARD, GUARD], [90, 110, 140, 60, 260], False),
    })

    tear = [(14, 8), (14, 9), (15, 10), None]
    def cry(rows: list[str], at) -> list[str]:
        rows = put(rows, 14, 8, 'c')
        return rows if at is None else put(rows, at[0], at[1], 'T')
    ch_b = breathe(CHILD, 18)
    sheet('npc_child', 8, {
        'idle': ([cry(CHILD, tear[0]), cry(CHILD, tear[1]), cry(ch_b, tear[2]), cry(ch_b, tear[3])], 240, True),
        'wave': ([(CHILD, -1), (CHILD, -2), (CHILD, 0), (CHILD, -1), (CHILD, -2), (CHILD, 0)], [80, 110, 120, 80, 110, 160], False),
    })

    fr_b = breathe(FARMER, 25)
    point = lambda n: move(FARMER, 19, 24, 16, 21, dx=n // 2, dy=-n)  # the open hand, up the road
    sheet('npc_farmer', 14, {
        'idle': ([FARMER, FARMER, fr_b, fr_b], 210, True),
        'wave': ([point(1), point(2), point(3), point(3), point(2), FARMER], [90, 100, 260, 220, 100, 120], False),
    })
    return made


def main() -> None:
    made = build()
    defs_path = os.path.join(FIGS, 'figs.json')
    defs = json.load(open(defs_path))
    for name, (im, entry) in made.items():
        path = os.path.join(FIGS, f'{name}.png')
        im.save(path)
        bad = check(path)
        if bad:
            print(name, 'off palette:', bad)
        defs[name] = entry
        f = im.crop((0, 0, CW, CH))
        print(name, 'colours', len({p for p in f.getdata() if p[3]}), 'bbox', f.getbbox())
    json.dump(defs, open(defs_path, 'w'), indent=2)
    if len(sys.argv) > 1:
        frames = []
        for im, entry in made.values():
            for a in entry['anims'].values():
                for i in range(a['n']):
                    frames.append(im.crop((i * CW, a['row'] * CH, (i + 1) * CW, (a['row'] + 1) * CH)).crop((14, 4, 76, 66)))
        preview(frames, sys.argv[1], zoom=4)


if __name__ == '__main__':
    main()
