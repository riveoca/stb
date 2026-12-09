"""Draws STB's placeholder app icon: a pixel tower on a dusk sky, scaled up to 512 px. No dependencies."""
import struct, sys, zlib

N = 32  # art pixels
SKY_TOP, SKY_BOTTOM = (36, 28, 72), (226, 122, 84)
STONE, STONE_DARK, WINDOW, CLOUD = (196, 190, 210), (120, 112, 140), (255, 214, 110), (240, 232, 246)

def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

art = [[lerp(SKY_TOP, SKY_BOTTOM, y / (N - 1)) for _ in range(N)] for y in range(N)]
# The tower: wider at the base, narrowing in tiers up to a spire.
tiers = [(24, 31, 9, 23), (16, 24, 11, 21), (9, 16, 12, 20), (4, 9, 14, 18), (1, 4, 15, 17)]
for y0, y1, x0, x1 in tiers:
    for y in range(y0, y1):
        for x in range(x0, x1):
            art[y][x] = STONE_DARK if x in (x0, x1 - 1) else STONE
for y, x in [(26, 15), (26, 16), (19, 15), (19, 16), (12, 15), (12, 16), (6, 15), (6, 16)]:
    art[y][x] = WINDOW
# A band of cloud the tower rises out of.
for y in range(27, 30):
    for x in range(N):
        if (x + y) % 7 != 0:
            art[y][x] = CLOUD

S = 16  # 32 × 16 = 512
rows = b"".join(b"\x00" + bytes(c for x in range(N * S) for c in art[y // S][x // S]) for y in range(N * S))
def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N * S, N * S, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")
open(sys.argv[1], "wb").write(png)
