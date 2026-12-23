"""Builds the "maket" map of the pilot area for the card.

    python3 tools/maket/build.py osm.json Nunito.ttf      (needs shapely, mapbox_earcut, pillow, numpy)

osm.json is an Overpass extract (query: tools/maket/overpass.txt); map data (c)
OpenStreetMap contributors, ODbL 1.0. Nunito is under the SIL Open Font License.
Writes data/maket.bin (streets, water, parks, low blocks, trees in 96 m tiles),
data/yapilar.bin (3D landmarks) and src/maket_data.h (places, tram, icons, font).

The rule that keeps the map readable: every ordinary building has the same low
height, so roofs can never hide a street beyond a few metres, and the route is
drawn above all of them. Landmarks are models shrunk within their own footprint.
"""
import hashlib, json, math, pathlib, re, struct, sys
import mapbox_earcut as earcut
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely import make_valid
from shapely.affinity import scale as sscale
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import yapilar

ROOT = pathlib.Path(__file__).resolve().parents[2]
els = json.load(open(sys.argv[1]))['elements']
FONT = sys.argv[2]
P = lambda q: ((q['lon'] - 28.98) * 84090, (q['lat'] - 41.008) * 111055)
X0, Y0, CELL, COLS, ROWS = -3648, -768, 96, 47, 43
AREA = box(X0, Y0, X0 + COLS * CELL, Y0 + ROWS * CELL)
WATER, PARK, PLAZA, STREET, ROAD, RAIL, PIER, GRAVE = range(1, 9)      # colours: see maket.h


def poly(e):
    """Shapely polygon of a way or multipolygon relation, or None."""
    try:
        if e['type'] == 'way':
            g = [P(q) for q in e.get('geometry', []) if q]
            if len(g) < 4 or g[0] != g[-1]:
                return None
            s = Polygon(g)
        else:
            o = [LineString([P(q) for q in m['geometry'] if q]) for m in e['members'] if m.get('role') == 'outer' and len(m.get('geometry') or []) > 1]
            i = [LineString([P(q) for q in m['geometry'] if q]) for m in e['members'] if m.get('role') == 'inner' and len(m.get('geometry') or []) > 1]
            s = unary_union(list(polygonize(unary_union(o)))).difference(unary_union(list(polygonize(unary_union(i)))) if i else Polygon())
        s = make_valid(s)
        return s if s.area > 0 else None
    except Exception:
        return None


def polys(s):
    if s.is_empty:
        return []
    if s.geom_type == 'Polygon':
        return [s]
    return [q for g in getattr(s, 'geoms', []) for q in polys(g)]


# ---- landmarks -----------------------------------------------------------------
byid = {e['id']: e for e in els if e['type'] != 'node'}
SUN = np.array([-.55, -.45, .70]) / np.linalg.norm([-.55, -.45, .70])


def lit_colour(c, n):
    k = .60 + .46 * max(0, float(np.dot(n, SUN))) + .05 * n[2]
    return tuple(max(0, min(255, int(((c >> s) & 255) * k + (1 - k) * (12 if s else 26)))) for s in (16, 8, 0))


def normal(p):
    a = np.array(p, float)
    n = np.zeros(3)
    for i in range(len(a)):
        n += np.cross(a[i], a[(i + 1) % len(a)])
    l = np.linalg.norm(n)
    return n / l if l > 1e-9 else np.array([0, 0, 1.])


models = []    # name, id, cx, cy, radius, height, faces [(pts, rgb, lit)]
plazas, cleared = [], []


def finish(pid, name, cx, cy, faces, outline):
    faces.sort(key=lambda f: f[3])
    pts = [q for f in faces for q in f[0]]
    rad = max(math.hypot(q[0], q[1]) for q in pts)
    models.append((pid, name, cx, cy, rad, max(q[2] for q in pts), faces))
    hull = MultiPoint([(cx + q[0], cy + q[1]) for q in pts if q[2] < 2]).convex_hull.buffer(5, join_style=2)
    out = unary_union([hull] + [o for o in (poly(byid[i]) for i in outline if i in byid) if o])
    plazas.append(out)
    cleared.append(out.buffer(2))


for pid, name, idx, k, outline in yapilar.DEMO:
    m = json.load(open(ROOT / 'tools/detay/models.json'))[idx]
    pts = [q for f in m['faces'] for q in f['p']]
    if pid == 'galata-kulesi':
        cx, cy = -486.6, 1958.4
    elif pid == 'gulhane':
        cx, cy = -85.5, 277.0
    else:
        cx, cy = (min(q[0] for q in pts) + max(q[0] for q in pts)) / 2, (min(q[2] for q in pts) + max(q[2] for q in pts)) / 2
    fs = []
    for f in m['faces']:
        p = [((q[0] - cx) * k, (q[2] - cy) * k, q[1] * k) for q in f['p']]
        n = np.array([f['n'][0], f['n'][2], f['n'][1]])
        if np.dot(normal(p), n) < 0:
            p.reverse()
        if f['d']:
            p = [tuple(np.array(q) + n * .1) for q in p]
        c = f['c']
        fs.append((p, ((c >> 16) & 255, (c >> 8) & 255, c & 255), f['w'], f['d']))
    if pid == 'galata-koprusu':      # its ferries are drawn moving instead
        fs = [f for f in fs if min(math.hypot(1, 0) * abs((q[0]) * math.cos(-.5012) + (q[1]) * math.sin(-.5012)) for q in f[0]) < 26]
    finish(pid, name, cx, cy, fs, outline)
for pid, name, cx, cy, brg, k, builder, outline in yapilar.MODELS:
    b = math.radians(brg)
    U, V = (math.sin(b), math.cos(b)), (math.cos(b), -math.sin(b))
    fs = []
    for p, c, d, w in builder().faces:
        q = [((u * U[0] + v * V[0]) * k, (u * U[1] + v * V[1]) * k, z * k) for u, v, z in p]
        q.reverse()                  # (u,v) is left-handed on the map
        fs.append((q, lit_colour(c, normal(q)), w, d))
    finish(pid, name, cx, cy, fs, outline)
bridge = [m for m in models if m[0] == 'galata-koprusu'][0]

blob, table = bytearray(), []
nfaces = 0
for pid, name, cx, cy, rad, height, faces in models:
    start = len(blob)
    patches, vert, tris = [], {}, []

    def flush():
        global nfaces
        if tris:
            nfaces += len(tris)
            blob.extend(struct.pack('<HH', len(vert), len(tris)))
            for v in vert:
                blob.extend(struct.pack('<3h', *v))
            for a, b_, c_, rgb, w in tris:
                blob.extend(struct.pack('<3H4B', a, b_, c_, *rgb, w))
            patches.append(1)
        vert.clear(), tris.clear()

    for p, rgb, w, d in faces:
        if len(vert) + len(p) > 1000:
            flush()
        ix = [vert.setdefault(tuple(int(round(q * 20)) for q in v), len(vert)) for v in p]
        for i in range(1, len(ix) - 1):
            if len({ix[0], ix[i], ix[i + 1]}) == 3:
                tris.append((ix[0], ix[i], ix[i + 1], rgb, 1 if w else 0))
    flush()
    table.append((pid, name, cx, cy, rad, height, start, len(patches)))
(ROOT / 'data/yapilar.bin').write_bytes(blob)

# ---- ground --------------------------------------------------------------------
tag = lambda e, k: e.get('tags', {}).get(k)
coast = unary_union([LineString([P(q) for q in e['geometry']]) for e in els if tag(e, 'natural') == 'coastline'])
frame = AREA.buffer(60)
segs = [(a, b) for g in (coast.geoms if hasattr(coast, 'geoms') else [coast]) for a, b in zip(g.coords, g.coords[1:])]
sea = []
for face in polygonize(unary_union([coast, frame.exterior])):
    if not frame.contains(face.representative_point()):
        continue
    votes = 0
    for a, b_ in segs:             # the sea is on the right-hand side of a coastline
        l = math.dist(a, b_)
        if l < .5:
            continue
        mx, my, nx, ny = (a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2, (b_[1] - a[1]) / l * .2, -(b_[0] - a[0]) / l * .2
        votes += face.contains(Point(mx + nx, my + ny)) - face.contains(Point(mx - nx, my - ny))
    print('coast face', round(face.area / 1e4), 'ha', 'sea' if votes > 0 else 'land', votes)
    if votes > 0:
        sea.append(face)
for e in els:
    if tag(e, 'natural') == 'water' and (poly(e) or Point()).area > 3e4:
        print('water', e['type'], e['id'], e['tags'].get('name'), e['tags'].get('water'), round(poly(e).area / 1e4), 'ha')
sea = unary_union(sea + [p for p in (poly(e) for e in els if tag(e, 'natural') == 'water') if p])

WIDTH = dict(trunk=13, primary=11, secondary=9, tertiary=8, trunk_link=6, primary_link=6, secondary_link=6, tertiary_link=6, residential=5.4,
             living_street=5, unclassified=5, pedestrian=5, service=3.6, footway=2.4, path=2, steps=2.6, cycleway=2)
major, minor, walk, rails, plaza, park, grave, pier, tram = [], [], [], [], [], [], [], [], []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node' or t.get('tunnel') in ('yes', 'building_passage') or t.get('indoor') == 'yes' or t.get('covered') == 'yes' or (t.get('layer') or '0').startswith('-'):
        continue
    h = t.get('highway')
    if h in WIDTH and e.get('geometry'):
        if t.get('area') == 'yes':
            q = poly(e)
            if q:
                plaza.append(q)
            continue
        l = LineString([P(q) for q in e['geometry']]).simplify(.4)
        s = l.buffer(WIDTH[h] / 2, quad_segs=2, cap_style=1)
        (major if WIDTH[h] >= 6 else minor if WIDTH[h] >= 3.6 else walk).append(s)
    elif t.get('railway') in ('tram', 'rail') and e.get('geometry'):
        l = LineString([P(q) for q in e['geometry']]).simplify(.3)
        rails.append(l.buffer(1.5, cap_style=2))
        if t['railway'] == 'tram':
            tram.append(l)
    else:
        q = poly(e) if e['type'] == 'relation' or e.get('geometry') else None
        if not q or t.get('building'):
            continue
        if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') in ('wood', 'scrub'):
            park.append(q)
        elif t.get('landuse') == 'cemetery':
            grave.append(q)
        elif t.get('place') == 'square':
            plaza.append(q)
        elif t.get('man_made') in ('pier', 'bridge'):
            pier.append(q)
major, minor, walk = unary_union(major), unary_union(minor), unary_union(walk)
park_u = unary_union(park).difference(sea)
layers = [(WATER, sea), (PIER, unary_union(pier)), (PARK, park_u), (GRAVE, unary_union(grave)), (PLAZA, unary_union(plaza + plazas).difference(sea.difference(unary_union(pier + [major])))),
          (STREET, unary_union([minor, walk])), (ROAD, major), (RAIL, unary_union(rails))]
layers = [(c, make_valid(s.simplify(.45))) for c, s in layers]

# ---- ordinary buildings, trees --------------------------------------------------
clear = unary_union(cleared)
streets = unary_union([major.buffer(-.4), minor.buffer(-.8)])
blocks = []
for e in els:
    if not tag(e, 'building') or tag(e, 'building') == 'roof' or e['type'] == 'node':
        continue
    q = poly(e)
    if not q:
        continue
    q = make_valid(q.simplify(.8)).difference(streets)
    for s in polys(q):
        if s.area < 22 or not AREA.contains(s.representative_point()) or s.intersection(clear).area > .25 * s.area:
            continue
        s = Polygon(s.exterior, [h for h in s.interiors if Polygon(h).area > 40]).simplify(.8)
        if s.is_empty or s.geom_type != 'Polygon' or s.area < 22:
            continue
        blocks.append(s.normalize())
seen = set()
blocks = [b for b in blocks if not ((round(b.centroid.x), round(b.centroid.y), round(b.area)) in seen or seen.add((round(b.centroid.x), round(b.centroid.y), round(b.area))))]
trees = [P(e) for e in els if e['type'] == 'node' and tag(e, 'natural') == 'tree']
hard = unary_union([major, minor, unary_union(rails), sea, clear]).buffer(1.5)
rnd = lambda *a: int(hashlib.md5(repr(a).encode()).hexdigest()[:8], 16) / 2**32
btree = STRtree(blocks)
for area, step in ((park_u, 13), (unary_union(grave), 17)):
    x0, y0, x1, y1 = area.bounds
    for i in range(int((x1 - x0) / step) + 1):
        for j in range(int((y1 - y0) / step) + 1):
            q = Point(x0 + (i + rnd(i, j, 1)) * step, y0 + (j + rnd(i, j, 2)) * step)
            if area.contains(q) and not hard.contains(q) and rnd(i, j, 3) < .8 and not any(blocks[k].distance(q) < 2 for k in btree.query(q.buffer(3))):
                trees.append((q.x, q.y))
trees = [t for t in trees if AREA.contains(Point(t)) and not clear.contains(Point(t))]


def cut(shape):
    """earcut: (vertices, triangles, ring lengths), rings without the closing point, outer counter-clockwise."""
    shape = Polygon(shape.exterior, shape.interiors)
    rings = [list(shape.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in shape.interiors]
    a = lambda r: sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:] + r[:1]))
    rings = [r if (a(r) > 0) == (i == 0) else r[::-1] for i, r in enumerate(rings)]
    v = np.array([p for r in rings for p in r], np.float64)
    t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
    return v, t, [len(r) for r in rings]


out, index = bytearray(), []
stats = [0, 0, 0, 0, 0]
bt = {}
for b in blocks:
    c = b.centroid
    bt.setdefault((int((c.x - X0) // CELL), int((c.y - Y0) // CELL)), []).append(b)
tt = {}
for x, y in trees:
    tt.setdefault((int((x - X0) // CELL), int((y - Y0) // CELL)), []).append((x, y))
trees_l = [(c, STRtree(polys(s)), polys(s)) for c, s in layers]
for row in range(ROWS):
    for col in range(COLS):
        index.append(len(out))
        ox, oy = X0 + col * CELL, Y0 + row * CELL
        cell = box(ox - .25, oy - .25, ox + CELL + .25, oy + CELL + .25)
        q10 = lambda v: (int(round((v[0] - ox) * 10)), int(round((v[1] - oy) * 10)))
        verts, groups = {}, []
        for c, st, ps in trees_l:
            tris = []
            for k in st.query(cell):
                for s in polys(make_valid(ps[k].intersection(cell))):
                    if s.area < .6:
                        continue
                    v, t, _ = cut(s)
                    ix = [verts.setdefault(q10(p), len(verts)) for p in v]
                    tris += [tuple(ix[i] for i in f) for f in t if len({ix[i] for i in f}) == 3]
            if tris:
                groups.append((c, tris))
        assert len(verts) <= 1000, (col, row, len(verts))
        out += struct.pack('<HBB', len(verts), len(groups), 0)
        for v in verts:
            out += struct.pack('<2h', *v)
        for c, tris in groups:
            out += struct.pack('<HH', c, len(tris))
            seen_e = {}
            for f in tris:
                for i in range(3):
                    k = frozenset((f[i], f[(i + 1) % 3]))
                    seen_e[k] = seen_e.get(k, 0) + 1
            pt = list(verts)
            for f in tris:         # bit 15 of a corner: the edge to the next corner is an outline
                w = []
                for i in range(3):
                    p, q = pt[f[i]], pt[f[(i + 1) % 3]]
                    rim = any(p[x] == q[x] and (p[x] <= 0 or p[x] >= CELL * 10) for x in (0, 1))
                    w.append(f[i] | (0x8000 if seen_e[frozenset((f[i], f[(i + 1) % 3]))] == 1 and not rim else 0))
                out += struct.pack('<3H', *w)
            stats[0] += len(tris)
        stats[4] = max(stats[4], len(verts))
        bl = [b for b in bt.get((col, row), [])]
        body = bytearray()
        n = 0
        for b in bl:
            v, t, rings = cut(b)
            if len(v) > 120 or not len(t):
                b = b.simplify(2.5)
                if b.geom_type != 'Polygon' or b.is_empty:
                    continue
                v, t, rings = cut(b)
                if len(v) > 120 or not len(t):
                    continue
            c = int(rnd(round(b.centroid.x), round(b.centroid.y)) * 6)
            body += struct.pack('<4B', c, len(v), len(t), len(rings))
            body += bytes(rings) + (b'\0' if len(rings) & 1 else b'')
            for p in v:
                body += struct.pack('<2h', *q10(p))
            f = bytes(int(i) for tr in t for i in tr)
            body += f + (b'\0' if len(f) & 1 else b'')
            n += 1
            stats[1] += 1
            stats[2] += len(v)
        tl = tt.get((col, row), [])
        stats[3] += len(tl)
        out += struct.pack('<HH', n, len(tl)) + body
        for p in tl:
            out += struct.pack('<2h', *q10(p))
index.append(len(out))
head = struct.pack('<4s2h4H', b'MAK1', X0, Y0, CELL, COLS, ROWS, 0) + struct.pack(f'<{len(index)}I', *index)
(ROOT / 'data/maket.bin').write_bytes(head + out)
print('triangles %d, blocks %d (%d vertices), trees %d, most vertices in a tile %d' % tuple(stats))
print('maket.bin', len(head) + len(out), 'yapilar.bin', len(blob), 'faces', nfaces, 'models', len(models))

# ---- places --------------------------------------------------------------------
KINDS = ['history', 'architecture', 'museum', 'art', 'food', 'coffee', 'market', 'nature', 'view', 'sea', 'fun', 'night']
src = (ROOT / '../../src/data/pois.ts').read_text()
places = []
ids = {t[0]: i for i, t in enumerate(table)}
for b in re.split(r'\n  \{\n', src)[1:]:
    g = lambda p: (re.search(p, b) or [None, ''])[1]
    pid, name, kind = g(r"id: '([^']+)'"), g(r"tr: ['\"]([^'\"]+)"), g(r"category: '(\w+)'")
    x, y = (float(g(r'lng: ([\d.]+)')) - 28.98) * 84090, (float(g(r'lat: ([\d.]+)')) - 41.008) * 111055
    m = ids.get(pid, -1)
    if m >= 0:
        x, y, name = table[m][2], table[m][3], table[m][1]
    if 'örnek' in name:          # sample shops in the app's list: shown by kind, without a made-up name
        name = name.split(' (')[0]
    if pid in ('sofra-cay-ocagi',):
        kind = 'coffee'
    if 'terasi' in pid:
        kind = 'view'
    if 'sahil' in pid:
        kind = 'sea'
    places.append((name, x, y, KINDS.index(kind), m))
have = {p[4] for p in places}
for i, t in enumerate(table):
    if i not in have:
        places.append((t[1], t[2], t[3], KINDS.index('market' if 'hamam' in t[0] else 'architecture' if 'Cami' in t[1] else 'history'), i))

# ---- the tram line through the pilot area, joined into one path --------------------
from shapely.ops import linemerge
lines = sorted((l for l in getattr(linemerge(unary_union(tram)), 'geoms', [linemerge(unary_union(tram))])), key=lambda l: -l.length)
line = list(lines[0].coords)
rest = lines[1:]
grown = True
while grown:
    grown = False
    for l in sorted(rest, key=lambda l: -l.length):
        c = list(l.coords)
        for end in (0, -1):
            a = np.array(line[end]); b = np.array(line[1 if end == 0 else -2])
            d = (a - b) / (np.linalg.norm(a - b) + 1e-9)
            for cc in (c, c[::-1]):
                e = np.array(cc[1]) - np.array(cc[0])
                e = e / (np.linalg.norm(e) + 1e-9)
                if np.linalg.norm(np.array(cc[0]) - a) < 3 and np.dot(d, e) > .8:
                    line = (cc[::-1][:-1] + line) if end == 0 else (line + cc[1:])
                    rest.remove(l)
                    grown = True
                    break
            if grown:
                break
        if grown:
            break
line = [p for p in LineString(line).simplify(.5).coords]
acc, tpts = 0, []
for i, p in enumerate(line):
    if i:
        acc += math.dist(p, line[i - 1])
    tpts.append((p[0], p[1], acc))
print('tram', len(tpts), 'points', round(acc), 'm')

# ---- icons (20 px, one alpha byte per pixel) and font ------------------------------
S = 8
def icon(draw):
    im = Image.new('L', (20 * S, 20 * S), 0)
    d = ImageDraw.Draw(im)
    s = lambda *a: [v * S for v in a]
    draw(d, s)
    return im.resize((20, 20), Image.LANCZOS).tobytes()
def i_history(d, s):
    d.polygon(s(3, 7, 10, 2.5, 17, 7), 255); d.rectangle(s(3, 15, 17, 17), 255)
    for x in (4.4, 9, 13.6): d.rectangle(s(x, 8, x + 2, 14.2), 255)
def i_arch(d, s):
    d.pieslice(s(4.5, 5, 15.5, 16), 180, 360, 255); d.rectangle(s(4, 11, 16, 17), 255); d.rectangle(s(9.6, 2.5, 10.4, 6), 255)
    d.rectangle(s(1.6, 6, 3, 17), 255); d.polygon(s(1.4, 6, 3.2, 6, 2.3, 2), 255); d.rectangle(s(17, 6, 18.4, 17), 255); d.polygon(s(16.8, 6, 18.6, 6, 17.7, 2), 255)
    d.rectangle(s(8.8, 13, 11.2, 17), 0)
def i_museum(d, s):
    d.polygon(s(5, 3, 15, 3, 14, 8, 15.5, 11, 13, 16, 7, 16, 4.5, 11, 6, 8), 255); d.ellipse(s(7.6, 8.6, 12.4, 13), 0); d.rectangle(s(6.5, 16.6, 13.5, 18), 255)
def i_art(d, s):
    d.ellipse(s(2.5, 3.5, 17.5, 16.5), 255); d.ellipse(s(11, 11, 15, 15), 0)
    for x, y in ((5, 8), (8.5, 5.4), (12.6, 6)): d.ellipse(s(x, y, x + 2.2, y + 2.2), 0)
def i_food(d, s):
    for x in (4, 5.9, 7.8): d.rectangle(s(x, 2.5, x + .9, 8), 255)
    d.rounded_rectangle(s(4, 7, 8.7, 9.4), S, 255); d.rounded_rectangle(s(5.5, 9, 7.2, 17.5), S * .8, 255)
    d.pieslice(s(10.6, 2.5, 17, 14), 270, 90, 255); d.pieslice(s(11.4, 2.5, 16, 14), 90, 270, 255); d.rounded_rectangle(s(12.9, 9, 14.6, 17.5), S * .8, 255)
def i_coffee(d, s):
    d.polygon(s(5.5, 5.5, 13.5, 5.5, 12.4, 10.5, 13.5, 15, 5.5, 15, 6.6, 10.5), 255); d.ellipse(s(3, 14.6, 16, 18), 255)
    for x in (7.4, 10.4): d.arc(s(x, .8, x + 2, 4.6), 100, 300, 255, int(S * .9))
def i_market(d, s):
    d.rounded_rectangle(s(3.5, 7, 16.5, 17.5), S * 1.6, 255); d.arc(s(6.5, 2.5, 13.5, 11), 180, 360, 255, int(S * 1.4))
def i_nature(d, s):
    d.ellipse(s(4, 2, 16, 12.5), 255); d.ellipse(s(2.5, 6, 9.5, 13), 255); d.ellipse(s(10.5, 6, 17.5, 13), 255); d.rectangle(s(9, 11, 11, 18), 255)
def i_view(d, s):
    d.polygon(s(1.5, 16.5, 7.5, 6, 11, 12, 13, 9, 18.5, 16.5), 255); d.ellipse(s(12.5, 3, 16.5, 7), 255)
def i_sea(d, s):
    d.polygon(s(2.5, 11.5, 17.5, 11.5, 15, 16, 5, 16), 255); d.rectangle(s(6, 7.8, 14, 10.6), 255); d.rectangle(s(8.8, 3.6, 11.2, 7), 255)
def i_fun(d, s):
    q = []
    for i in range(10):
        a, r = math.pi * i / 5 - math.pi / 2, 8.4 if i % 2 == 0 else 3.8
        q += [10 + r * math.cos(a), 10.5 + r * math.sin(a)]
    d.polygon(s(*q), 255)
def i_night(d, s):
    d.ellipse(s(3, 3, 17, 17), 255); d.ellipse(s(7.6, 1, 19, 12.8), 0)
icons = [icon(f) for f in (i_history, i_arch, i_museum, i_art, i_food, i_coffee, i_market, i_nature, i_view, i_sea, i_fun, i_night)]
CHARS = ''.join(chr(c) for c in range(32, 127)) + 'ÇĞİÖŞÜçğıöşüâîûÂÎ’·…éäßèêñóáíúàòùìôœæøåÄÉÑ'
def font(px, wght):
    f = ImageFont.truetype(FONT, px)
    f.set_variation_by_axes([wght])
    asc = f.getmetrics()[0]
    data, glyphs = bytearray(), []
    for ch in sorted(CHARS):
        l, t, r, b = f.getbbox(ch)
        adv = f.getlength(ch)
        w, h = max(0, r - l), max(0, b - t)
        at = len(data)
        if w and h:
            im = Image.new('L', (w, h), 0)
            ImageDraw.Draw(im).text((-l, -t), ch, 255, font=f)
            data += im.tobytes()
        glyphs.append((ord(ch), at, w, h, l, t - asc, round(adv * 16)))
    return data, glyphs

h = ['#pragma once', '// Written by tools/maket/build.py. Map data (c) OpenStreetMap contributors, ODbL 1.0.',
     '// Letters: Nunito, (c) The Nunito Project Authors, SIL Open Font License 1.1.', 'namespace city {', 'namespace maket {']
fl = lambda v: f'{v:.1f}f'
h.append('// Landmark models in data/yapilar.bin: centre, radius, height (m), offset, patches.')
h.append('struct Model{float x,y,radius,height;uint32_t offset;uint16_t patches;const char* name;};')
h.append('static const Model models[]={' + ',\n'.join(f'{{{fl(t[2])},{fl(t[3])},{fl(t[4])},{fl(t[5])},{t[6]},{t[7]},{json.dumps(t[1], ensure_ascii=False)}}}' for t in table) + '};')
h.append('constexpr int modelCount=%d;' % len(table))
h.append('// Places of the app (src/data/pois.ts): kind = index in INTERESTS, model = index above or -1.')
h.append('struct Spot{float x,y;int8_t kind,model;const char* name;};')
h.append('static const Spot spots[]={' + ',\n'.join(f'{{{fl(p[1])},{fl(p[2])},{p[3]},{p[4]},{json.dumps(p[0], ensure_ascii=False)}}}' for p in places) + '};')
h.append('constexpr int spotCount=%d;' % len(places))
h.append('// Tram line T1: east, north, metres along.')
h.append('static const float tramLine[][3]={' + ','.join('{%s,%s,%s}' % tuple(fl(v) for v in p) for p in tpts) + '};')
h.append('constexpr int tramCount=%d;' % len(tpts))
h.append('static const uint8_t icons[12][400]={' + ',\n'.join('{' + ','.join(map(str, i)) + '}' for i in icons) + '};')
h.append('struct Glyph{uint16_t code;uint16_t at;uint8_t w,h;int8_t left,top;uint16_t advance;};')
for nm, px, wg in (('small', 13, 800), ('large', 20, 900)):
    data, gl = font(px, wg)
    h.append(f'static const uint8_t {nm}Ink[]={{' + ','.join(map(str, data)) + '};')
    h.append(f'static const Glyph {nm}Glyphs[]={{' + ','.join('{%d,%d,%d,%d,%d,%d,%d}' % g for g in gl) + '};')
h.append('constexpr int glyphCount=%d;' % len(CHARS))
h += ['}', '}', '']
(ROOT / 'src/maket_data.h').write_text('\n'.join(h))
if len(sys.argv) > 3:       # plan view for checking
    sc = .5
    im = Image.new('RGB', (int(COLS * CELL * sc), int(ROWS * CELL * sc)), (240, 226, 200))
    d = ImageDraw.Draw(im)
    T = lambda p: ((p[0] - X0) * sc, im.height - (p[1] - Y0) * sc)
    pal = {WATER: (70, 170, 200), PARK: (140, 200, 120), PLAZA: (250, 244, 226), STREET: (255, 252, 240), ROAD: (255, 214, 130), RAIL: (150, 150, 160), PIER: (200, 190, 170), GRAVE: (110, 160, 100)}
    for c, s in layers:
        for p in polys(s):
            v, t, _ = cut(p)
            for f in t: d.polygon([T(v[i]) for i in f], pal[c])
    for b in blocks: d.polygon([T(p) for p in b.exterior.coords], (214, 140, 110))
    for t in trees: x, y = T(t); d.ellipse((x - 1, y - 1, x + 1, y + 1), (60, 140, 80))
    d.line([T(p) for p in tpts], (220, 0, 0), 2)
    for t in table:
        x, y = T((t[2], t[3])); r = t[4] * sc; d.ellipse((x - r, y - r, x + r, y + r), outline=(200, 0, 200), width=2); d.text((x, y), t[0], (120, 0, 120))
    for p in places: x, y = T((p[1], p[2])); d.ellipse((x - 3, y - 3, x + 3, y + 3), (0, 60, 255))
    im.save(sys.argv[3])
