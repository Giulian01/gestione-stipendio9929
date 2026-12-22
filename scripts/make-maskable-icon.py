import struct, zlib, math

SIZE = 512
BG = (15, 23, 42, 255)
CARD = (30, 41, 59, 255)
EMERALD = (16, 185, 129, 255)
EMERALD_L = (52, 211, 153, 255)
INDIGO = (99, 102, 241, 255)
WHITE = (255, 255, 255, 255)

# Artwork designed in a 64-unit box, scaled into the central 72% safe zone
SCALE = SIZE * 0.72 / 64.0
OFF = (SIZE - 64 * SCALE) / 2.0


def rr(x, y, x0, y0, x1, y1, r):
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    dx = max(x0 + r - x, 0, x - (x1 - r))
    dy = max(y0 + r - y, 0, y - (y1 - r))
    return dx * dx + dy * dy <= r * r


def seg(px, py, x1, y1, x2, y2):
    vx, vy = x2 - x1, y2 - y1
    wx, wy = px - x1, py - y1
    c1 = wx * vx + wy * vy
    if c1 <= 0:
        return math.hypot(px - x1, py - y1)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - x2, py - y2)
    b = c1 / c2
    return math.hypot(px - (x1 + b * vx), py - (y1 + b * vy))


rows = []
for y in range(SIZE):
    row = bytearray([0])
    for x in range(SIZE):
        px = (x + 0.5 - OFF) / SCALE
        py = (y + 0.5 - OFF) / SCALE
        col = BG
        if rr(px, py, 8, 16, 56, 52, 8):
            col = CARD
            if not rr(px, py, 10.5, 18.5, 53.5, 49.5, 5.5):
                col = EMERALD
        if rr(px, py, 38, 32, 56, 42, 5):
            col = INDIGO
        if math.hypot(px - 43, py - 37) <= 2.2:
            col = WHITE
        if min(seg(px, py, 16, 38, 25, 30), seg(px, py, 25, 30, 33, 34), seg(px, py, 33, 34, 46, 22)) <= 1.7:
            col = EMERALD
        if math.hypot(px - 46, py - 22) <= 3.1:
            col = EMERALD_L
        row.extend(col)
    rows.append(bytes(row))


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)


png = (
    b'\x89PNG\r\n\x1a\n'
    + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
    + chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
    + chunk(b'IEND', b'')
)
with open('public/icons/icon-maskable-512.png', 'wb') as f:
    f.write(png)
print('maskable icon written')
