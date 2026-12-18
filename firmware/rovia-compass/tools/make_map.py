#!/usr/bin/env python3
"""Tarihi Yarımada haritasını OpenStreetMap verisinden firmware'e gömülecek C başlığına çevirir.

Girdi: Overpass API'nin `out tags geom;` JSON çıktısı (yollar, binalar, parklar).
Çıktı: src/map_data.h — yerel metre düzleminde (x doğu, z kuzey; birim 0,25 m) yollar,
bina tabanları (yükseklikleriyle) ve yeşil alanlar/meydanlar.

Veri: © OpenStreetMap katkıcıları, ODbL (https://www.openstreetmap.org/copyright).

Kullanım:
  python3 tools/make_map.py osm.json src/map_data.h

Telefon (src/lib/cardMap.ts) aynı başlangıç noktasını ve izdüşümü kullanır: MAP_LAT0/MAP_LNG0.
"""
import json
import math
import sys

LAT0, LNG0 = 41.0110, 28.9675  # Tarihi Yarımada'nın ortası (Sultanahmet - Çemberlitaş arası)
UNIT = 0.25  # metre
M_PER_DEG = 111320.0
KX = M_PER_DEG * math.cos(math.radians(LAT0))

# Yol sınıfı: 0 ana cadde, 1 sokak, 2 yaya caddesi, 3 patika/merdiven
ROAD_CLASS = {
    'trunk': 0, 'trunk_link': 0, 'primary': 0, 'primary_link': 0, 'secondary': 0, 'secondary_link': 0,
    'tertiary': 1, 'tertiary_link': 1, 'residential': 1, 'living_street': 1, 'unclassified': 1, 'service': 1,
    'busway': 1, 'pedestrian': 2, 'footway': 3, 'steps': 3, 'path': 3, 'cycleway': 3,
}
DOMED = {'mosque', 'church', 'cathedral', 'chapel', 'religious', 'synagogue'}


def xz(p):
    return ((p['lon'] - LNG0) * KX, (p['lat'] - LAT0) * M_PER_DEG)


def simplify(pts, eps):
    """Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dx, dz = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dz * dz
    best, at = -1.0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        if l2 == 0:
            d = math.hypot(p[0] - a[0], p[1] - a[1])
        else:
            t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
            d = math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1])
        if d > best:
            best, at = d, i
    if best <= eps:
        return [a, b]
    return simplify(pts[: at + 1], eps)[:-1] + simplify(pts[at:], eps)


def area(pts):
    s = 0.0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        s += x1 * z2 - x2 * z1
    return s / 2


def q(v):
    return max(-32767, min(32767, int(round(v / UNIT))))


def parse_height(t):
    for key in ('height', 'building:height'):
        if key in t:
            try:
                return float(t[key].replace('m', '').strip())
            except ValueError:
                pass
    if 'building:levels' in t:
        try:
            return float(t['building:levels'].split(';')[0]) * 3.2 + 1.5
        except ValueError:
            pass
    return None


def main(src, dst):
    els = json.load(open(src))['elements']
    pts = []  # düz nokta dizisi
    roads, buildings, areas = [], [], []

    def emit(poly):
        first = len(pts) // 2
        for x, z in poly:
            pts.extend((q(x), q(z)))
        xs = [p[0] for p in poly]
        zs = [p[1] for p in poly]
        return first, len(poly), (q(min(xs)), q(min(zs)), q(max(xs)), q(max(zs)))

    for e in els:
        t = e.get('tags', {})
        g = e.get('geometry') or []
        if len(g) < 2:
            continue
        poly = [xz(p) for p in g]
        closed = len(poly) > 3 and poly[0] == poly[-1]

        if 'building' in t:
            if not closed:
                continue
            ring = simplify(poly, 0.6)[:-1]
            if len(ring) < 3 or abs(area(ring)) < 12:
                continue
            if area(ring) < 0:  # saat yönünün tersine (dışa bakan normal sağda)
                ring.reverse()
            h = parse_height(t)
            domed = t.get('building') in DOMED or t.get('amenity') == 'place_of_worship'
            if h is None:
                h = 16.0 if domed else 7.5 + (hash(e['id']) % 7) * 1.1
            first, n, bb = emit(ring)
            buildings.append((first, n, bb, min(255, int(round(h * 4))), 1 if domed else 0))
            continue

        hw = t.get('highway')
        if hw in ROAD_CLASS:
            if closed and (t.get('area') == 'yes' or hw == 'pedestrian' and t.get('area') != 'no'):
                ring = simplify(poly, 0.8)[:-1]
                if len(ring) >= 3 and abs(area(ring)) > 30:
                    first, n, bb = emit(ring)
                    areas.append((first, n, bb, 1))  # meydan
                continue
            line = simplify(poly, 0.8)
            first, n, bb = emit(line)
            roads.append((first, n, bb, ROAD_CLASS[hw]))
            continue

        if t.get('leisure') == 'park' or t.get('landuse') == 'grass' or t.get('natural') == 'water':
            if not closed:
                continue
            ring = simplify(poly, 1.0)[:-1]
            if len(ring) >= 3 and abs(area(ring)) > 40:
                first, n, bb = emit(ring)
                areas.append((first, n, bb, 2 if t.get('natural') == 'water' else 0))

    # Büyük alanlar önce çizilsin (küçük meydanlar parkların üstünde kalsın).
    def bbarea(a):
        bb = a[2]
        return (bb[2] - bb[0]) * (bb[3] - bb[1])

    areas.sort(key=bbarea, reverse=True)

    out = []
    w = out.append
    w('// Üretildi: tools/make_map.py — elle düzenlemeyin. Veri © OpenStreetMap katkıcıları, ODbL.')
    w('#pragma once')
    w('#include <stdint.h>')
    w(f'#define MAP_LAT0 {LAT0}')
    w(f'#define MAP_LNG0 {LNG0}')
    w(f'#define MAP_UNIT {UNIT}f')
    w('struct MapShape { uint32_t first; uint16_t n; int16_t minx, minz, maxx, maxz; uint8_t a, b; };')
    w(f'static const int MAP_POINT_COUNT = {len(pts) // 2};')

    def arr(name, items, fmt):
        w(f'static const int {name}_COUNT = {len(items)};')
        w(f'static const MapShape {name}[] = {{')
        for it in items:
            w('  ' + fmt(it) + ',')
        w('};')

    w('static const int16_t MAP_POINTS[] = {')
    for i in range(0, len(pts), 24):
        w('  ' + ','.join(str(v) for v in pts[i:i + 24]) + ',')
    w('};')
    # a: yol sınıfı / alan türü / bina yüksekliği (0,25 m); b: kubbe
    arr('MAP_ROADS', roads, lambda r: f'{{{r[0]},{r[1]},{r[2][0]},{r[2][1]},{r[2][2]},{r[2][3]},{r[3]},0}}')
    arr('MAP_BUILDINGS', buildings,
        lambda b: f'{{{b[0]},{b[1]},{b[2][0]},{b[2][1]},{b[2][2]},{b[2][3]},{b[3]},{b[4]}}}')
    arr('MAP_AREAS', areas, lambda a: f'{{{a[0]},{a[1]},{a[2][0]},{a[2][1]},{a[2][2]},{a[2][3]},{a[3]},0}}')
    open(dst, 'w').write('\n'.join(out) + '\n')
    size = len(pts) * 2 + (len(roads) + len(buildings) + len(areas)) * 16
    print(f'{len(roads)} yol, {len(buildings)} bina, {len(areas)} alan, {len(pts) // 2} nokta, ~{size // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
