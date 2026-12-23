"""Hazır semt rotalarının sokak çizgileri: src/data/readyLegs.json

    python3 tools/semt-rotalari.py osm.json      (osm.json: firmware/pusula-seyir/tools/maket/overpass.txt sorgusu)

src/data/readyRoutes.ts içindeki duraklar arasında, OpenStreetMap yaya yollarında en kısa yürüyüşü
bulur. (c) OpenStreetMap katkıcıları, ODbL 1.0. Uygulama bunları internet yokken kullanır.
"""
import heapq, json, math, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
KX, KY = 84090, 111055
COST = dict(footway=1, pedestrian=.95, path=1.1, living_street=1, residential=1.05, steps=1.25, service=1.2, unclassified=1.1,
            tertiary=1.15, secondary=1.35, primary=1.5, cycleway=1.2, tertiary_link=1.3, secondary_link=1.5, primary_link=1.7)
xy = lambda q: ((q['lon'] - 28.98) * KX, (q['lat'] - 41.008) * KY)
graph, pos = {}, {}
for e in json.load(open(sys.argv[1]))['elements']:
    t = e.get('tags', {})
    h = t.get('highway')
    if e['type'] != 'way' or h not in COST or t.get('foot') == 'no' or t.get('access') in ('private', 'no') or t.get('indoor') == 'yes':
        continue
    g = [(round(q['lat'], 6), round(q['lon'], 6)) for q in e['geometry']]
    for q in g:
        pos[q] = ((q[1] - 28.98) * KX, (q[0] - 41.008) * KY)
    for a, b in zip(g, g[1:]):
        d = math.dist(pos[a], pos[b])
        graph.setdefault(a, []).append((b, d, d * COST[h]))
        graph.setdefault(b, []).append((a, d, d * COST[h]))
# yalnız en büyük bağlı parça: kopuk bir avlu yoluna takılmasın
left, best = set(graph), set()
while left:
    seen, todo = set(), [next(iter(left))]
    while todo:
        n = todo.pop()
        if n not in seen:
            seen.add(n)
            todo += [m for m, _, _ in graph[n] if m not in seen]
    left -= seen
    best = max(best, seen, key=len)
pois = {}
for b in re.split(r'\n  \{\n', (ROOT / 'src/data/pois.ts').read_text())[1:]:
    g = lambda p: re.search(p, b)[1]
    pois[g(r"id: '([^']+)'")] = (float(g(r'lat: ([\d.]+)')), float(g(r'lng: ([\d.]+)')))
near = lambda p: min(best, key=lambda n: math.dist(pos[n], ((p[1] - 28.98) * KX, (p[0] - 41.008) * KY)))


def path(a, b):
    q, cost, back = [(0, a)], {a: 0}, {}
    while q:
        c, n = heapq.heappop(q)
        if n == b:
            break
        if c > cost[n]:
            continue
        for m, _, w in graph[n]:
            if c + w < cost.get(m, 1e18):
                cost[m], back[m] = c + w, n
                heapq.heappush(q, (c + w, m))
    out = [b]
    while out[-1] != a:
        out.append(back[out[-1]])
    return out[::-1]


def thin(p, tol=1.2):      # Douglas–Peucker
    if len(p) < 3:
        return p
    (ax, ay), (bx, by) = pos[p[0]], pos[p[-1]]
    l = math.hypot(bx - ax, by - ay) or 1e-9
    d = [abs((bx - ax) * (pos[q][1] - ay) - (by - ay) * (pos[q][0] - ax)) / l if l > .1 else math.dist(pos[q], (ax, ay)) for q in p]
    i = max(range(len(p)), key=lambda k: d[k])
    return [p[0], p[-1]] if d[i] < tol else thin(p[:i + 1], tol)[:-1] + thin(p[i:], tol)


legs = {}
for rid, stops in re.findall(r"id: '([\w-]+)',[\s\S]*?stops: \[([^\]]+)\]", (ROOT / 'src/data/readyRoutes.ts').read_text()):
    ids, total, text = re.findall(r"'([^']+)'", stops), 0, []
    for a, b in zip(ids, ids[1:]):
        p = thin(path(near(pois[a]), near(pois[b])))
        d = sum(math.dist(pos[m], pos[n]) for m, n in zip(p, p[1:]))
        legs[f'{a}>{b}'] = [[round(v, 5) for v in q] for q in p]
        total += d
        text.append(f'{b} {d:.0f}m/{len(p)}')
    print(f'{rid}: {total:.0f} m | ' + ', '.join(text))
(ROOT / 'src/data/readyLegs.json').write_text(json.dumps(legs, separators=(',', ':')))
print(len(legs), 'bacak', (ROOT / 'src/data/readyLegs.json').stat().st_size, 'bayt')
