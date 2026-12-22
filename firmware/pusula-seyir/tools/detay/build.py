#!/usr/bin/env python3
"""Detailed ("detay") map for the card, from the Seyir demo page's data.

    node tools/detay/export.js > tools/detay/models.json
    python3 tools/detay/build.py

Reads tools/detay/demo.json (OSM geometry of the demo) and models.json (the six
stop models the demo builds) and writes
  data/istanbul-detay.bin   tile stream in the format of data/istanbul-tiles.bin
  src/detay.h               stop pins and showcase camera targets
The ground is drawn like the plain map (light colours, flat building plots), so the
route reads clearly; only the stops stand up, as detailed models with shadows.
Colours are baked per triangle.

Draw order matters: the card's depth buffer lets a later triangle win a tie, so
flat ground layers and wall decals (windows, bands) are written after what they
lie on. Tiles are therefore emitted pass by pass.
Map data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import json, math, struct
from pathlib import Path
from collections import defaultdict

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
D = json.loads((HERE / 'demo.json').read_text(encoding='utf-8'))
MODELS = json.loads((HERE / 'models.json').read_text(encoding='utf-8'))

CELL = 32.0
MAX_VERTICES = 1024   # city::maxVertices
MAX_FACES = 700


def rgb(c):
    return (c >> 16 & 255, c >> 8 & 255, c & 255)


def mix(a, b, t):
    m = int(max(0.0, min(1.0, t)) * 256)
    return tuple((x * (256 - m) + y * m) >> 8 for x, y in zip(rgb(a) if isinstance(a, int) else a,
                                                              rgb(b) if isinstance(b, int) else b))


def noise(x):
    a = (x * 149 + 7013) & 32767
    return ((a * a + 173 * a + 41) >> 5) & 65535


def pairs(f):
    return [(f[i], f[i + 1]) for i in range(0, len(f) - 1, 2)]


def area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2


# ---- route (for "near the route" decisions) ----
ROUTE = D['route']


def route_dist(x, y):
    best = 1e9
    for a, b in zip(ROUTE, ROUTE[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dy * dy or 1e-9
        t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2))
        best = min(best, math.hypot(x - a[0] - t * dx, y - a[1] - t * dy))
    return best


def route_at(m):
    for a, b in zip(ROUTE, ROUTE[1:]):
        if b[2] >= m:
            t = (m - a[2]) / max(1e-6, b[2] - a[2])
            return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    return ROUTE[-1][0], ROUTE[-1][1]


# ---- triangle store: passes[n] = list of (A,B,C,colour), points (east,north,height) ----
passes = defaultdict(list)


_xs = [q[0] for q in ROUTE]
_ys = [q[1] for q in ROUTE]
BOUNDS = (min(_xs) - 450, min(_ys) - 450, max(_xs) + 450, max(_ys) + 450)   # the card never sees farther


def tri(n, a, b, c, col, lit=0):
    cx, cy = (a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3
    if not (BOUNDS[0] < cx < BOUNDS[2] and BOUNDS[1] < cy < BOUNDS[3]):
        return
    passes[n].append((a, b, c, (col if not isinstance(col, int) else rgb(col)) + (lit,)))


def ear_clip(p):
    """Triangles (index triples) of a simple 2D polygon, any winding."""
    idx = list(range(len(p)))
    if area(p) < 0:
        idx.reverse()
    out = []

    def cross(a, b, c):
        return (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0])

    guard = 0
    while len(idx) > 3 and guard < 20000:
        guard += 1
        n = len(idx)
        for i in range(n):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % n]
            if cross(a, b, c) <= 1e-9:
                continue
            ok = True
            for t in idx:
                if t in (a, b, c):
                    continue
                if cross(a, b, t) >= 0 and cross(b, c, t) >= 0 and cross(c, a, t) >= 0:
                    ok = False
                    break
            if ok:
                out.append((a, b, c))
                idx.pop(i)
                break
        else:
            idx.pop(0)   # degenerate: drop a vertex and go on
    if len(idx) == 3:
        out.append(tuple(idx))
    return out


def clip_cell(poly, x0, y0, x1, y1):
    """Convex polygon clipped to an axis-aligned cell."""
    def cut(pts, axis, lim, keep_less):
        res = []
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            ina = a[axis] <= lim if keep_less else a[axis] >= lim
            inb = b[axis] <= lim if keep_less else b[axis] >= lim
            if ina:
                res.append(a)
            if ina != inb:
                t = (lim - a[axis]) / (b[axis] - a[axis])
                res.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        return res
    for axis, lim, less in ((0, x0, False), (0, x1, True), (1, y0, False), (1, y1, True)):
        if len(poly) < 3:
            return []
        poly = cut(poly, axis, lim, less)
    return poly


def flat(n, poly, h, col, grid=CELL):
    """Horizontal polygon, facing up. Cut along the tile grid so fog is per tile."""
    poly = [tuple(q) for q in poly]
    if len(poly) < 3:
        return
    for a, b, c in ear_clip(poly):
        t = [poly[a], poly[b], poly[c]]
        if area(t) < 0:
            t.reverse()
        xs = [q[0] for q in t]
        ys = [q[1] for q in t]
        if grid and (max(xs) - min(xs) > grid or max(ys) - min(ys) > grid):
            for i in range(math.floor(max(min(xs), BOUNDS[0]) / grid), math.floor(min(max(xs), BOUNDS[2]) / grid) + 1):
                for j in range(math.floor(max(min(ys), BOUNDS[1]) / grid), math.floor(min(max(ys), BOUNDS[3]) / grid) + 1):
                    piece = clip_cell(t, i * grid, j * grid, (i + 1) * grid, (j + 1) * grid)
                    for k in range(1, len(piece) - 1):
                        tri(n, (*piece[0], h), (*piece[k], h), (*piece[k + 1], h), col)
        else:
            tri(n, (*t[0], h), (*t[1], h), (*t[2], h), col)


def facing(n, pts, normal, col, lit=0):
    """Planar polygon in space, wound so that it faces `normal`."""
    if len(pts) < 3:
        return
    # Project on the dominant plane for ear clipping.
    ax = max(range(3), key=lambda i: abs(normal[i]))
    u, v = [i for i in range(3) if i != ax]
    flat2 = [(q[u], q[v]) for q in pts]
    for a, b, c in ear_clip(flat2):
        A, B, C = pts[a], pts[b], pts[c]
        e1 = [B[i] - A[i] for i in range(3)]
        e2 = [C[i] - A[i] for i in range(3)]
        cr = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
        if cr[0] * normal[0] + cr[1] * normal[1] + cr[2] * normal[2] < 0:
            B, C = C, B
        tri(n, tuple(A), tuple(B), tuple(C), col, lit)


def quad_out(n, a, b, z0, z1, col, off=0.0):
    """Wall quad a->b of a counter-clockwise footprint (faces outwards)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = math.hypot(dx, dy) or 1
    ox, oy = dy / l * off, -dx / l * off
    A = (a[0] + ox, a[1] + oy)
    B = (b[0] + ox, b[1] + oy)
    tri(n, (*A, z0), (*B, z0), (*B, z1), col)
    tri(n, (*A, z0), (*B, z1), (*A, z1), col)


def prism(n, ring, z0, z1, col, top=None):
    """Closed ring (ccw) extruded; flat top."""
    for i, a in enumerate(ring):
        b = ring[(i + 1) % len(ring)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        lit = (dy / l * -0.55 + -dx / l * 0.83 + 1) / 2
        quad_out(n, a, b, z0, z1, mix(col[1], col[0], lit))
    flat(n, ring, z1, top or col[0], grid=0)


def inside(x, y, p):
    c = False
    for i in range(len(p)):
        a, b = p[i], p[i - 1]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
    return c


def vivid(c, k=1.28):
    """Colour with more saturation, same brightness."""
    r, g, b = rgb(c) if isinstance(c, int) else c
    m = max(r, g, b)
    return tuple(max(0, min(255, round(m - (m - v) * k))) for v in (r, g, b))


def disk(x, y, r, k, phase=0.0):
    return [(x + r * math.cos(phase + 2 * math.pi * i / k), y + r * math.sin(phase + 2 * math.pi * i / k)) for i in range(k)]


# Pass numbers
WATER, SHADOW, DECK, LAWN, PLOT, ROOF, EDGE, ROAD, MAIN, TRAM, SOLID, DECAL, LM_SOLID, LM_DECAL = range(14)
NAMES = ['water', 'shadow', 'deck', 'lawn', 'plot', 'roof', 'edge', 'road', 'main road', 'tram', 'solid', 'decal', 'landmark', 'landmark decal']

# ---- ground, in the colours of the plain map ----
flat(WATER, pairs(D['water']), 0.05, 0x5fbfe6)
for g in D['greens']:
    flat(LAWN, pairs(g), 0.15, 0xa9d98c)
for w, kind, pts in D['roads']:
    p = pairs(pts)
    foot = any(k in kind for k in ('foot', 'pedestrian', 'steps', 'path', 'cycleway'))
    main = kind.split('_')[0] in ('primary', 'secondary', 'tertiary', 'unclassified')
    hw = w / 2
    for a, b in zip(p, p[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        if l < 0.05:
            continue
        ux, uy = dx / l, dy / l

        def strip(n, half, h, col, ext=0.0):
            # Slightly longer than the segment, so bends do not leave notches.
            nx, ny = -uy * half, ux * half
            A = (a[0] - ux * ext, a[1] - uy * ext)
            B = (b[0] + ux * ext, b[1] + uy * ext)
            flat(n, [(A[0] + nx, A[1] + ny), (B[0] + nx, B[1] + ny), (B[0] - nx, B[1] - ny), (A[0] - nx, A[1] - ny)], h, col)
        if not foot:
            strip(EDGE, hw + 0.65, 0.30, 0xcbc3b4, hw * 0.4)
        strip(MAIN if main else ROAD, hw, 0.40 if main else 0.35, 0xffe7a3 if main else 0xfffdf9, hw * 0.4)
for t in D.get('tram', []):
    p = pairs(t)
    for a, b in zip(p, p[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        if l < 0.05:
            continue
        nx, ny = -dy / l * 0.5, dx / l * 0.5
        flat(TRAM, [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)], 0.45, 0x9aa0a8)

# ---- ordinary buildings: flat coloured plots, so nothing hides the route ----
# Roof colours of the old city, kept light so the blue route stays the strongest thing on the map.
ROOFS = [0xeba98f, 0xdf9279, 0xf0bd9c, 0xf3dfae, 0xaab8cc, 0xc5dab6, 0xecbdb6, 0xb5d6d8, 0xe6c58f, 0xd3b9dd]
plots = 0
for i, (h, name, pts, part) in enumerate(D['buildings']):
    p = pairs(pts)
    holy = part or any(k in name for k in ('Cami', 'Ayasofya', 'Kilise', 'Türbe'))
    roof = 0x9db7d6 if holy else ROOFS[noise(i * 7 + 3) % len(ROOFS)]
    # Darker rim, lighter roof inside: each plot reads as a building seen from above.
    flat(PLOT, p, 0.20, mix(roof, 0x6b5a4c, 0.30))
    cx = sum(q[0] for q in p) / len(p)
    cy = sum(q[1] for q in p) / len(p)
    r = max(math.hypot(q[0] - cx, q[1] - cy) for q in p)
    k = max(0.6, 1 - 1.1 / max(r, 1.2))    # rim about a metre wide
    if len(p) <= 14 and inside(cx, cy, p):
        flat(ROOF, [(cx + (q[0] - cx) * k, cy + (q[1] - cy) * k) for q in p], 0.25, roof, grid=0)
    else:
        flat(ROOF, p, 0.25, mix(roof, 0x6b5a4c, 0.10), grid=0)
    plots += 1

# ---- trees and lamps ----
trees = 0
for i, (x, y) in enumerate(D['trees']):
    d = route_dist(x, y)
    if d > 150:
        continue
    trees += 1
    H = 3.6 + (i % 4) * 0.4
    k = 5
    ph = (i % 7) * 0.3
    rings = [(0.9, H - 1.9), (2.1, H - 0.3), (1.45, H + 1.1), (0.0, H + 1.9)]
    cols = [0x3f9a5c, 0x57bb6c, 0x93d672]
    flat(PLOT, disk(x + 1.6, y + 0.8, 2.0, 6), 0.20, 0x8cc474)   # canopy shadow, over the lawn
    for (r0, z0), (r1, z1), col in zip(rings, rings[1:], cols):
        lo, hi = disk(x, y, r0, k, ph), disk(x, y, r1, k, ph)
        for s in range(k):
            a0, a1 = lo[s], lo[(s + 1) % k]
            b0, b1 = hi[s], hi[(s + 1) % k]
            ang = ph + 2 * math.pi * (s + 0.5) / k
            c = mix(0x3f7f5f, col, 0.45 + 0.55 * (math.cos(ang) * -0.55 + math.sin(ang) * 0.83 + 1) / 2)
            if r1 > 0:
                tri(SOLID, (*a0, z0), (*a1, z0), (*b1, z1), c)
                tri(SOLID, (*a0, z0), (*b1, z1), (*b0, z1), c)
            else:
                tri(SOLID, (*a0, z0), (*a1, z0), (x, y, z1), c)
    if d < 45:   # trunk, only where it can be seen
        ring = disk(x, y, 0.22, 3, ph)
        for s in range(3):
            quad_out(SOLID, ring[s], ring[(s + 1) % 3], 0, H - 1.9, rgb(0x71565b))


def lamp(x, y, top=5.2):
    ring = disk(x, y, 0.14, 3)
    for s in range(3):
        quad_out(SOLID, ring[s], ring[(s + 1) % 3], 0, top - 0.3, rgb(0x465065))
    sq = disk(x, y, 0.5, 4, math.pi / 4)
    for s in range(4):
        a, b = sq[s], sq[(s + 1) % 4]
        tri(SOLID, (*a, top), (*b, top), (x, y, top + 0.55), rgb(0xfff3c4))
        tri(SOLID, (*b, top), (*a, top), (x, y, top - 0.55), rgb(0xe0a04a))


lamps = 0
# ---- Galata bridge: deck, rails, lamps, fishermen ----
fishers = 0
for l in D['landmarks']:
    if l.get('deck'):
        flat(DECK, pairs(l['deck']), 0.10, 0xd9cfc0)
    for r in l.get('rail', []):
        a, b = (r[0], r[1]), (r[2], r[3])
        for s, e in ((a, b), (b, a)):   # both sides
            quad_out(SOLID, s, e, 0, 1.15, rgb(0x8f9aa6))
            quad_out(DECAL, s, e, 1.0, 1.25, rgb(0xeef0f0), off=0.1)
    for x, y in l.get('lamps', []):
        lamp(x, y)
        lamps += 1
    for x, y, ox, oy in l.get('fishers', []):
        fishers += 1
        ink = rgb(0x2b2f46)
        body = disk(x, y, 0.28, 3, fishers)
        for s in range(3):
            quad_out(SOLID, body[s], body[(s + 1) % 3], 0, 1.45, ink)
        head = disk(x, y, 0.3, 4, 0.6)
        for s in range(4):
            a, b = head[s], head[(s + 1) % 4]
            tri(SOLID, (*a, 1.65), (*b, 1.65), (x, y, 2.0), rgb(0x4a5068))
            tri(SOLID, (*b, 1.65), (*a, 1.65), (x, y, 1.35), ink)
        # Rod out over the water, and the line down to the sea; thin two-sided blades.
        tip = (x + ox * 4.6, y + oy * 4.6, 4.2)
        hook = (x + ox * 5.0, y + oy * 5.0, 0.1)
        px, py = -oy * 0.09, ox * 0.09
        rod = rgb(0x5a4a40)
        base = (x, y, 1.5)
        for sgn in (1, -1):
            A = (base[0] + px * sgn, base[1] + py * sgn, base[2])
            B = (base[0] - px * sgn, base[1] - py * sgn, base[2])
            tri(SOLID, A, B, tip, rod)
            if sgn > 0:
                tri(SOLID, (base[0], base[1], 1.36), (base[0], base[1], 1.64), tip, rod)
            else:
                tri(SOLID, (base[0], base[1], 1.64), (base[0], base[1], 1.36), tip, rod)
            L0 = (tip[0] + px * sgn, tip[1] + py * sgn, tip[2])
            L1 = (tip[0] - px * sgn, tip[1] - py * sgn, tip[2])
            tri(SOLID, L0, L1, hook, rgb(0xffffff))

# ---- the six stop models, each with a soft shadow on the ground ----
lm_faces = 0
for l in MODELS:
    over_water = 'Köprü' in l['name']
    for f in l['faces']:
        pts = [(q[0], q[2], q[1]) for q in f['p']]            # demo (x, height, z) -> (east, north, height)
        nrm = (f['n'][0], f['n'][2], f['n'][1])
        if f['d']:
            pts = [(q[0] + nrm[0] * 0.08, q[1] + nrm[1] * 0.08, q[2] + nrm[2] * 0.08) for q in pts]
        elif not over_water:
            sh = [(q[0] + 0.30 * q[2], q[1] + 0.15 * q[2]) for q in pts]
            if abs(area(sh)) > 0.5:
                flat(SHADOW, sh, 0.10, 0xc2c3bd, grid=0)
        facing(LM_DECAL if f['d'] else LM_SOLID, pts, nrm, vivid(f['c']), f.get('w', 0))
        lm_faces += 1

# ---- tiles ----
out = bytearray()
tiles = 0
first_landmark_tile = 0
counts = {}
for n in sorted(passes):
    if n == LM_SOLID:
        first_landmark_tile = tiles
    cells = defaultdict(list)
    kept = 0
    for a, b, c, col in passes[n]:
        q = [(round(p[0] * 10), round(p[1] * 10), round(p[2] * 20)) for p in (a, b, c)]
        if len(set(q)) < 3:
            continue
        # Zero-area after rounding?
        e1 = [q[1][i] - q[0][i] for i in range(3)]
        e2 = [q[2][i] - q[0][i] for i in range(3)]
        cr = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
        if cr == (0, 0, 0):
            continue
        kept += 1
        cx = (q[0][0] + q[1][0] + q[2][0]) / 3 / (CELL * 10)
        cy = (q[0][1] + q[1][1] + q[2][1]) / 3 / (CELL * 10)
        cells[(math.floor(cx), math.floor(cy))].append((q, col))
    counts[n] = kept
    for key in sorted(cells):
        group = cells[key]
        start = 0
        while start < len(group):
            verts, faces = {}, []
            while start < len(group) and len(faces) < MAX_FACES and len(verts) <= MAX_VERTICES - 3:
                q, col = group[start]
                ids = [verts.setdefault(p, len(verts)) for p in q]
                faces.append((*ids, *col))   # r, g, b, lit: Face.pad 1 = a lit window
                start += 1
            vs = list(verts)
            xs = [v[0] for v in vs]
            ys = [v[1] for v in vs]
            assert all(-32768 <= v[i] <= 32767 for v in vs for i in range(3)), 'coordinate out of range'
            out += struct.pack('<hhhhHH', min(xs), min(ys), max(xs), max(ys), len(vs), len(faces))
            for v in vs:
                out += struct.pack('<hhh', *v)
            for f in faces:
                out += struct.pack('<HHHBBBB', *f)
            tiles += 1

dst = ROOT / 'data' / 'istanbul-detay.bin'
dst.write_bytes(out)
names = NAMES
print(f'{dst.name}: {len(out)} bytes, {tiles} tiles, {sum(counts.values())} triangles')
print('  ' + ', '.join(f'{names[n]} {counts[n]}' for n in sorted(counts)))
print(f'  plots {plots}, trees {trees}, lamps {lamps}, fishermen {fishers}, landmark faces {lm_faces}')
assert len(out) < 4 * 1024 * 1024, 'PatchRef.offset holds 4 MB'

stops = D['stops']
lines = ['// Written by tools/detay/build.py. Stop pins and showcase camera targets of the',
         '// detailed map: {east, north, height}, and the orbit {east, north, height, distance}.',
         'constexpr int detayFirstLandmark=%d;   // tiles from here on are stop models: never lowered' % first_landmark_tile,
         'static const float detayPin[][3]={' + ','.join('{%.2ff,%.2ff,%.1ff}' % tuple(s['pin']) for s in stops) + '};',
         'static const float detayFocus[][4]={' + ','.join('{%.2ff,%.2ff,%.1ff,%.1ff}' % tuple(s['focus']) for s in stops) + '};']
lines.append('')
(ROOT / 'src' / 'detay.h').write_text('\n'.join(lines), encoding='utf-8')
print('src/detay.h: first landmark tile', first_landmark_tile)
# PlatformIO does not notice that the .incbin file changed: drop the stale object.
for obj in ROOT.glob('.pio/build/*/src/city.S.o'):
    obj.unlink()
