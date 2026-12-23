"""Miniature 3D models of the historic places on the "maket" map.

Each model is a list of faces (polygon, base colour, decal, lit) in metres
around its own centre: u along the building's axis, v to its right, z up. They
are models, not surveys: recognisable shapes, built from a few solids.
"""
import math

STONE, CREAM, OCHRE, BRICK, LEAD, GOLD, DARK, GLASS = 0xE9DCC3, 0xFFF6E0, 0xEFB489, 0xD9785A, 0x7F9DBB, 0xFFC93C, 0x4A3A48, 0x5B4A66
WHITE, WOOD, TILE, GREEN, RED, MARBLE = 0xFBFAF4, 0xB97A4B, 0xD8694A, 0x4E9B62, 0xD8453C, 0xF1EDE4


class Kit:
    def __init__(self):
        self.faces = []

    def face(self, pts, col, decal=0, lit=0):
        self.faces.append((pts, col, decal, lit))

    def prism(self, ring, z0, z1, col, top=None):
        """Vertical walls on a counter-clockwise ring (u,v), with a flat top."""
        a = sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1] for i in range(len(ring)))
        if a < 0:
            ring = ring[::-1]
        for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
            self.face([(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], col)
        self.face([(x, y, z1) for x, y in ring], top or col)

    def box(self, u, v, lu, lv, z0, z1, col, top=None, win=None):
        a, b = lu / 2, lv / 2
        self.prism([(u - a, v - b), (u + a, v - b), (u + a, v + b), (u - a, v + b)], z0, z1, col, top)
        if win:
            self.windows(u, v, lu, lv, z0, z1, *win)

    def windows(self, u, v, lu, lv, z0, z1, rows, step, w, h, arch=True, first=None):
        """Dark window decals on all four sides; every third one is lit at night."""
        gap = (z1 - z0) / rows
        for side in range(4):
            length, off = (lv, lu / 2) if side % 2 == 0 else (lu, lv / 2)
            n = max(1, int((length - w * .6) // step))
            for r in range(rows):
                z = (first if first is not None else z0 + (gap - h) * .5) + r * gap
                for i in range(n):
                    c = (i - (n - 1) / 2) * step
                    e = off + .12
                    prof = [(-w / 2, 0), (w / 2, 0), (w / 2, h * (.65 if arch else 1)), (0, h) if arch else None, (-w / 2, h * (.65 if arch else 1))]
                    pts = []
                    for q in prof:
                        if q is None:
                            continue
                        s, t = c + q[0], z + q[1]
                        pts.append({0: (u + e, v + s, t), 1: (u - s, v + e, t), 2: (u - e, v - s, t), 3: (u + s, v - e, t)}[side])
                    self.face(pts, DARK, 1, 1 if (i * 7 + r * 3 + side * 5) % 3 != 1 else 0)

    def ring(self, u, v, r, n, turn=0.0):
        return [(u + r * math.cos(turn + 2 * math.pi * i / n), v + r * math.sin(turn + 2 * math.pi * i / n)) for i in range(n)]

    def cyl(self, u, v, r, z0, z1, col, n=12, r1=None, top=None, turn=0.0):
        a, b = self.ring(u, v, r, n, turn), self.ring(u, v, r if r1 is None else r1, n, turn)
        for i in range(n):
            j = (i + 1) % n
            self.face([(*a[i], z0), (*a[j], z0), (*b[j], z1), (*b[i], z1)], col)
        self.face([(*q, z1) for q in b], top or col)

    def drumwin(self, u, v, r, z0, h, n, w):
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n
            cx, cy, tx, ty = u + (r + .15) * math.cos(a), v + (r + .15) * math.sin(a), -math.sin(a), math.cos(a)
            self.face([(cx - tx * w / 2, cy - ty * w / 2, z0), (cx + tx * w / 2, cy + ty * w / 2, z0),
                       (cx + tx * w / 2, cy + ty * w / 2, z0 + h), (cx - tx * w / 2, cy - ty * w / 2, z0 + h)], DARK, 1, 1 if i % 3 else 0)

    def cone(self, u, v, r, z0, h, col, n=12, turn=0.0):
        a = self.ring(u, v, r, n, turn)
        for i in range(n):
            self.face([(*a[i], z0), (*a[(i + 1) % n], z0), (u, v, z0 + h)], col)

    def dome(self, u, v, r, z0, h, col=LEAD, n=14, k=4, tip=True):
        rows = [(r * math.cos(math.pi / 2 * i / k), z0 + h * math.sin(math.pi / 2 * i / k)) for i in range(k + 1)]
        for (r0, a), (r1, b) in zip(rows, rows[1:]):
            p, q = self.ring(u, v, r0, n), self.ring(u, v, max(r1, 0), n)
            for i in range(n):
                j = (i + 1) % n
                if r1 < .01:
                    self.face([(*p[i], a), (*p[j], a), (u, v, b)], col)
                else:
                    self.face([(*p[i], a), (*p[j], a), (*q[j], b), (*q[i], b)], col)
        if tip and r > 3:
            self.cone(u, v, r * .06 + .15, z0 + h - .2, r * .32 + .6, GOLD, 5)

    def pyramid(self, u, v, lu, lv, z0, h, col, ridge=0.0):
        a, b, m = lu / 2, lv / 2, ridge / 2
        A, B, C, D = (u - a, v - b, z0), (u + a, v - b, z0), (u + a, v + b, z0), (u - a, v + b, z0)
        P, Q = (u - m, v, z0 + h), (u + m, v, z0 + h)
        if ridge:
            self.face([A, B, Q, P], col), self.face([C, D, P, Q], col)
        else:
            self.face([A, B, P], col), self.face([C, D, P], col)
        self.face([B, C, Q], col), self.face([D, A, P], col)

    def minaret(self, u, v, h, r=1.9, col=STONE, balconies=2):
        self.cyl(u, v, r * 1.5, 0, h * .18, col, 8)
        self.cyl(u, v, r, h * .18, h * .82, col, 10)
        for i in range(balconies):
            z = h * (.46 + .32 * i / max(1, balconies - 1) if balconies > 1 else .66)
            self.cyl(u, v, r * 1.55, z, z + 1.3, CREAM, 10)
        self.cone(u, v, r * 1.12, h * .82, h * .18, LEAD, 10)

    def arcade(self, u, v, lu, lv, h, n_u, n_v, col=STONE, dome=2.4):
        """A courtyard: low domed galleries round an open square."""
        t = dome * 2.3
        for s in (-1, 1):
            self.box(u, v + s * (lv - t) / 2, lu, t, 0, h, col)
            for i in range(n_u):
                self.dome(u + (i - (n_u - 1) / 2) * lu / n_u, v + s * (lv - t) / 2, dome, h, dome * .8, n=8, k=2, tip=False)
        self.box(u - (lu - t) / 2, v, t, lv - 2 * t, 0, h, col)
        for i in range(1, n_v - 1):
            self.dome(u - (lu - t) / 2, v + (i - (n_v - 1) / 2) * lv / n_v, dome, h, dome * .8, n=8, k=2, tip=False)
        self.windows(u, v, lu, lv, 0, h, 1, lu / n_u, lu / n_u * .55, h * .72, first=.4)
        self.cyl(u + t / 2, v, 3, 0, 3.4, MARBLE, 6), self.dome(u + t / 2, v, 3.3, 3.4, 1.8, n=6, k=2, tip=False)


def mosque(size, wall, drum, dome, minarets, mh, col=STONE, court=True, semi=4, r=1.8, balconies=2):
    """Classical Ottoman mosque: cube, half domes, great dome, courtyard toward -u."""
    k = Kit()
    c = size * .16 if court else 0
    k.box(c, 0, size, size, 0, wall, col, LEAD, (2, size / 7, size / 15, wall * .3))
    k.box(c, 0, size * .8, size * .8, wall, wall + drum * .45, col, LEAD)
    R = size * .27
    for i in range(semi):
        a = math.pi / 2 * i + (0 if semi == 4 else math.pi / 2)
        k.dome(c + R * 1.02 * math.cos(a), R * 1.02 * math.sin(a), R * .92, wall + drum * .3, R * .62, n=14, k=3, tip=False)
    for a in (1, 3, 5, 7):
        x, y = size * .39 * math.sqrt(2) * math.cos(a * math.pi / 4), size * .39 * math.sqrt(2) * math.sin(a * math.pi / 4)
        k.cyl(c + x, y, size * .062, wall, wall + drum * .75, col, 8)
        k.dome(c + x, y, size * .07, wall + drum * .75, size * .05, n=8, k=2, tip=False)
    k.cyl(c, 0, R, wall, wall + drum, col, 16, top=LEAD)
    k.drumwin(c, 0, R, wall + drum * .55, drum * .38, 16, R * .17)
    k.dome(c, 0, R * 1.03, wall + drum, dome, n=18, k=5)
    if court:
        lu = size * .72
        k.arcade(c - size / 2 - lu / 2, 0, lu, size, wall * .42, 5, 6, col, size * .055)
    for u, v in minarets:
        k.minaret(c + u * size, v * size, mh, r, col if col != BRICK else CREAM, balconies)
    return k


def obelisk():
    k = Kit()
    k.box(0, 0, 9, 9, 0, 1, MARBLE), k.box(0, 0, 6, 6, 1, 4.5, MARBLE), k.box(0, 0, 4.4, 4.4, 4.5, 6, 0xC9A46A)
    a, b, z0, z1 = 1.9, 1.25, 6, 27
    lo, hi = [(-a, -a), (a, -a), (a, a), (-a, a)], [(-b, -b), (b, -b), (b, b), (-b, b)]
    for i in range(4):
        j = (i + 1) % 4
        k.face([(*lo[i], z0), (*lo[j], z0), (*hi[j], z1), (*hi[i], z1)], 0xE8A98C)
        for r in range(6):       # hieroglyphs
            t = (r + .8) / 7
            w = a + (b - a) * t + .12
            z = z0 + (z1 - z0) * t
            d = [(-.55, -w), (w, -.55), (.55, w), (-w, .55)][i], [(.55, -w), (w, .55), (-.55, w), (-w, -.55)][i]
            k.face([(*d[0], z), (*d[1], z), (*d[1], z + 1.5), (*d[0], z + 1.5)], 0xA8644E, 1)
    k.pyramid(0, 0, 2.5, 2.5, 27, 2.6, 0xF6C8AE)
    # The serpent column beside it.
    for i in range(9):
        k.cyl(-15, 0, .95 if i % 2 else 1.2, i * .9, i * .9 + .9, 0x4F9A84, 7)
    k.cyl(-15, 0, 2.6, 0, .5, MARBLE, 10)
    return k


def column():
    k = Kit()
    k.box(0, 0, 11, 11, 0, 3, STONE), k.box(0, 0, 8, 8, 3, 9, MARBLE)
    for i in range(6):
        z = 9 + i * 4.2
        k.cyl(0, 0, 2.25, z, z + 3.5, 0xB4525A, 12), k.cyl(0, 0, 2.55, z + 3.5, z + 4.2, 0x4E4650, 12)
    k.cyl(0, 0, 3, 34.2, 37, MARBLE, 12)
    return k


def fire_tower():
    k = Kit()
    k.cyl(0, 0, 8, 0, 5, STONE, 12), k.cyl(0, 0, 4.6, 5, 50, CREAM, 14, r1=3.9)
    for i in range(3):
        k.drumwin(0, 0, 4.4 - i * .2, 14 + i * 12, 3.4, 4, 1.5)
    k.cyl(0, 0, 6.6, 50, 52, STONE, 14)
    for i in range(3):
        k.cyl(0, 0, 5.4 - i, 52 + i * 6.5, 57.5 + i * 6.5, WHITE, 12), k.drumwin(0, 0, 5.4 - i, 53.2 + i * 6.5, 2.8, 8, 1.5)
        k.cyl(0, 0, 6.1 - i, 57.5 + i * 6.5, 58.5 + i * 6.5, STONE, 12)
    k.cone(0, 0, 3.4, 71.5, 7, LEAD, 10), k.cyl(0, 0, .3, 78, 85, GOLD, 5)
    return k


def topkapi():
    """The Gate of Salutation with its two pointed towers, the Tower of Justice behind."""
    k = Kit()
    k.box(0, 0, 9, 54, 0, 11, STONE, LEAD)
    for i in range(18):
        k.box(3.7, (i - 8.5) * 3, 1.3, 1.5, 11, 12.6, STONE)
    for s in (-1, 1):
        k.cyl(4, s * 9, 5.2, 0, 19, STONE, 8), k.cyl(4, s * 9, 5.8, 19, 20.5, CREAM, 8)
        k.cone(4, s * 9, 5.7, 20.5, 15, LEAD, 8), k.cyl(4, s * 9, .35, 35, 38, GOLD, 5)
        k.drumwin(4, s * 9, 5.2, 13, 3, 8, 1.5)
    k.face([(4.65, -3.4, 0), (4.65, 3.4, 0), (4.65, 3.4, 6), (4.65, 0, 8.6), (4.65, -3.4, 6)], DARK, 1)
    k.face([(4.65, -4, 9), (4.65, 4, 9), (4.65, 4, 10.5), (4.65, -4, 10.5)], GOLD, 1)
    # Divan hall and tower
    k.box(-30, 12, 26, 20, 0, 9, CREAM, LEAD, (1, 4.5, 2, 4.5))
    for i in range(3):
        k.dome(-30 + (i - 1) * 8.5, 12, 4, 9, 3.4, n=10, k=3)
    k.box(-34, 27, 9, 9, 0, 27, STONE), k.box(-34, 27, 7.6, 7.6, 27, 35, WHITE, None, (1, 2.4, 1.5, 6))
    k.box(-34, 27, 9, 9, 35, 36.2, CREAM), k.pyramid(-34, 27, 8.6, 8.6, 36.2, 14, LEAD), k.cyl(-34, 27, .3, 49, 53, GOLD, 5)
    # Kitchen chimneys
    for i in range(5):
        k.box(-26 + i * 1.2, -40 + i * 9, 12, 8, 0, 8, STONE, LEAD), k.cyl(-26 + i * 1.2, -40 + i * 9, 2.2, 8, 15, STONE, 8, r1=1.3), k.cone(-26 + i * 1.2, -40 + i * 9, 1.8, 15, 2.6, LEAD, 8)
    return k


def bazaar():
    """The Grand Bazaar: rows of small lead domes and a portal."""
    k = Kit()
    k.box(0, 0, 118, 88, 0, 7.5, OCHRE, 0xC9A98A, (1, 6, 2.6, 4))
    for i in range(9):
        for j in range(7):
            if (i, j) in ((4, 3),):
                continue
            k.dome((i - 4) * 12.6, (j - 3) * 12, 4.7, 7.5, 3.6, 0x8FA9C2 if (i + j) % 2 else LEAD, n=8, k=2, tip=False)
    k.cyl(0, 0, 8.2, 7.5, 12, STONE, 12), k.drumwin(0, 0, 8.2, 8.7, 2.4, 12, 1.6), k.dome(0, 0, 8.6, 12, 7.5, n=14, k=4)
    for s in (-1, 1):
        k.box(s * 60, 0, 6, 20, 0, 13, STONE, LEAD)
        e = s * 63.15
        k.face([(e, -s * 4.5, 0), (e, s * 4.5, 0), (e, s * 4.5, 6), (e, 0, 9.5), (e, -s * 4.5, 6)], DARK, 1)
        k.face([(e, -s * 7, 10.2), (e, s * 7, 10.2), (e, s * 7, 12), (e, -s * 7, 12)], GREEN, 1)
    return k


def spice():
    """The Spice Bazaar: an L of domed halls with a tall gatehouse."""
    k = Kit()
    k.box(10, 0, 86, 22, 0, 9, BRICK, LEAD, (1, 6, 2.4, 4.6)), k.box(-34, 30, 22, 70, 0, 9, BRICK, LEAD, (1, 6, 2.4, 4.6))
    for i in range(7):
        k.dome(-16 + i * 11.5, 0, 4.4, 9, 3.6, n=10, k=3, tip=False)
    for i in range(5):
        k.dome(-34, 12 + i * 11.5, 4.4, 9, 3.6, n=10, k=3, tip=False)
    k.box(-34, 0, 24, 24, 0, 17, STONE, LEAD, (2, 6, 2.2, 4)), k.dome(-34, 0, 9.5, 17, 7.5, n=14, k=4)
    for a in (-1, 1):
        for b in (-1, 1):
            k.dome(-34 + a * 9.5, b * 9.5, 2.4, 17, 2.2, n=8, k=2, tip=False)
    k.box(52, 0, 10, 24, 0, 13, STONE, LEAD)
    k.face([(57.15, -4, 0), (57.15, 4, 0), (57.15, 4, 6), (57.15, 0, 9), (57.15, -4, 6)], DARK, 1)
    return k


def museum():
    k = Kit()
    k.box(0, 0, 20, 92, 0, 14, MARBLE, 0xC8B9A0, (2, 6, 2.2, 4))
    k.box(0, 0, 21, 93, 14, 15.4, CREAM)
    for c in (-28, 28, 0):
        w = 20 if c else 14
        k.box(12, c, 6, w, 0, 2, CREAM), k.box(12, c, 6, w, 12, 15, CREAM)
        for i in range(4):
            k.cyl(13.8, c + (i - 1.5) * w / 4.4, 1, 2, 12, WHITE, 7)
        for s in (-1, 1):
            pass
        k.face([(15.2, c - w / 2, 15), (15.2, c + w / 2, 15), (15.2, c, 20)], CREAM)
        k.face([(15.2, c + w / 2, 15), (2, c + w / 2, 15), (2, c, 20), (15.2, c, 20)], TILE)
        k.face([(2, c - w / 2, 15), (15.2, c - w / 2, 15), (15.2, c, 20), (2, c, 20)], TILE)
        k.face([(15.4, c - w * .2, 16), (15.4, c + w * .2, 16), (15.4, c, 18)], GOLD, 1)
    return k


def fountain():
    """The German Fountain: a domed octagon on eight columns."""
    k = Kit()
    k.cyl(0, 0, 8.4, 0, 1, MARBLE, 8), k.cyl(0, 0, 7.2, 1, 2, STONE, 8), k.cyl(0, 0, 4.2, 2, 5, MARBLE, 8)
    for i in range(8):
        a = math.pi / 4 * (i + .5)
        k.cyl(6 * math.cos(a), 6 * math.sin(a), .7, 2, 9, 0x4C8A6A, 7), k.cyl(6 * math.cos(a), 6 * math.sin(a), 1, 8.6, 9.6, GOLD, 7)
    k.cyl(0, 0, 7.2, 9.6, 11.6, CREAM, 8, turn=math.pi / 8), k.dome(0, 0, 7, 11.6, 6, 0x5FA79A, n=16, k=5)
    return k


def cistern():
    """The Basilica Cistern, opened like a box: columns standing in water."""
    k = Kit()
    for s in (-1, 1):
        k.box(0, s * 17, 46, 3, 0, 5, BRICK), k.box(s * 21.5, 0, 3, 31, 0, 5, BRICK)
    k.face([(-20, -15.5, 1.4), (20, -15.5, 1.4), (20, 15.5, 1.4), (-20, 15.5, 1.4)], 0x2FA6B8)
    for i in range(5):
        for j in range(3):
            u, v = (i - 2) * 8, (j - 1) * 9.5
            k.cyl(u, v, 1.05, 1.4, 11, 0xF2DDB0, 8), k.box(u, v, 3, 3, 11, 12.4, CREAM)
    for j in range(3):       # vault ribs over the back rows
        for i in range(4):
            u = (i - 1.5) * 8
            k.box(u, (j - 1) * 9.5, 8, 1.6, 12.4, 14, BRICK)
    return k


def palace():
    """Ibrahim Pasha Palace: a long terrace on arches with a hall."""
    k = Kit()
    k.box(6, 0, 20, 62, 0, 9, STONE, 0xC7D3B0, (1, 6.4, 4, 6)), k.box(-6, 8, 18, 44, 9, 19, BRICK, LEAD, (2, 5, 2, 3))
    k.box(-6, -22, 14, 14, 9, 23, STONE, LEAD, (2, 4.5, 2, 3.4)), k.pyramid(-6, -22, 15, 15, 23, 5, LEAD), k.pyramid(-6, 8, 19, 45, 19, 5, LEAD)
    return k


def irene():
    k = Kit()
    k.box(-8, 0, 50, 34, 0, 16, BRICK, 0xC48A6A, (2, 6, 2.4, 4)), k.box(6, 0, 28, 28, 16, 22, BRICK, LEAD)
    k.cyl(6, 0, 10.5, 22, 29, BRICK, 14), k.drumwin(6, 0, 10.5, 23.5, 4, 14, 1.8), k.dome(6, 0, 11, 29, 6.5, 0xC97B58, n=16, k=4)
    k.cyl(-16, 0, 9, 16, 19, BRICK, 12), k.dome(-16, 0, 9.4, 19, 4.6, 0xC97B58, n=12, k=3), k.cyl(20, 0, 9, 0, 15, BRICK, 10), k.cone(20, 0, 9.4, 15, 4, 0xC97B58, 10)
    return k


def konaks():
    """Soğukçeşme Street: a row of painted wooden houses with bay windows."""
    k = Kit()
    for i, c in enumerate((0xF29BB0, 0xF7D774, 0x8CC7A8, 0x9CC4EC, 0xF4B183, 0xCFB1E4)):
        v, h = (i - 2.5) * 10.4, 10 + (i * 5 % 3)
        k.box(0, v, 11, 9.8, 0, h, c, None, (3, 3.1, 1.5, 2.1, False)), k.box(6.4, v, 2.4, 4.6, 4, h - 1, WHITE, None, (2, 2.2, 1.4, 2, False)), k.pyramid(0, v, 13, 10.4, h, 3.6, TILE, 4)
    return k


def cruise():
    """Galataport: a cruise ship at the quay."""
    k = Kit()
    hull = [(-70, -9), (52, -9), (66, -5), (76, 0), (66, 5), (52, 9), (-70, 9)]
    k.prism(hull, 0, 8, 0x27476E, WHITE), k.prism([(x * .985, y * 1.0) for x, y in hull], 8, 10, WHITE)
    for i in range(5):
        k.box(-8 - i * 2.4, 0, 112 - i * 9, 16 - i * .8, 10 + i * 4, 14 + i * 4, WHITE, None, (1, 4, 2.6, 1.9, False))
    k.box(-42, 0, 11, 7, 30, 39, RED), k.box(-42, 0, 11.4, 7.4, 36.5, 39.2, 0x27476E), k.box(20, 0, 10, 15, 30, 33, WHITE), k.cyl(24, 0, .5, 33, 41, WHITE, 5)
    return k


def hamam():
    k = Kit()
    k.box(0, 0, 32, 26, 0, 8, OCHRE, 0xC9A98A, (1, 6, 1.8, 3)), k.cyl(-5, 0, 9, 8, 12, STONE, 12), k.dome(-5, 0, 9.4, 12, 7.5, n=14, k=4)
    for u, v in ((10, -7), (10, 7), (11, 0)):
        k.dome(u, v, 3.6, 8, 2.8, n=8, k=2, tip=False)
    return k


def lighthouse():
    k = Kit()
    k.cyl(0, 0, 5, 0, 2, STONE, 10)
    for i in range(5):
        k.cyl(0, 0, 3.3 - i * .25, 2 + i * 4, 6 + i * 4, MARBLE if i % 2 else WHITE, 12, r1=3.05 - i * .25)
    k.cyl(0, 0, 3.2, 22, 23, STONE, 12), k.cyl(0, 0, 1.7, 23, 26, 0xFFE58A, 8), k.cone(0, 0, 2.3, 26, 3, RED, 10)
    return k


# id: (name on the map, east, north, bearing of +u in degrees, scale, builder, outline ids that it replaces)
MOSQUE4 = [(-.5, -.5), (-.5, .5), (.5, -.5), (.5, .5)]
def iron_church():
    """Sveti Stefan: white cast iron, gilded trim, the bell tower over the door (-u)."""
    k = Kit()
    k.box(3, 0, 30, 9, 0, 15, WHITE, None, (1, 4, 1.8, 7)), k.box(3, 0, 27, 17, 0, 9, WHITE, 0xB9C6CF, (1, 4, 1.8, 5))
    k.box(6, 0, 8, 21, 0, 13, WHITE, None, (1, 3, 1.6, 7)), k.pyramid(3, 0, 31, 10, 15, 4, 0x9FB2BF, 31), k.pyramid(6, 0, 9, 22, 13, 3, 0x9FB2BF)
    k.cyl(18, 0, 5, 0, 11, WHITE, 10), k.cone(18, 0, 5.3, 11, 3.6, 0x9FB2BF, 10)
    k.box(-14, 0, 8, 8, 0, 22, WHITE, GOLD, (3, 2.8, 1.7, 4.4)), k.box(-14, 0, 6, 6, 22, 30, WHITE, GOLD, (1, 2.4, 1.5, 5))
    k.cyl(-14, 0, 2.7, 30, 33, WHITE, 8), k.dome(-14, 0, 3.2, 33, 4, GOLD, n=10, k=3)
    return k


def red_school():
    """Phanar Greek college: a red brick castle with a domed round tower."""
    k = Kit()
    R, D = 0xC4483A, 0x9C382F
    k.box(0, 0, 62, 20, 0, 17, R, D, (3, 4.4, 1.9, 3.6))
    for s in (-1, 1):
        k.box(s * 26, 2, 12, 26, 0, 21, R, D, (4, 3.8, 1.9, 3.4)), k.pyramid(s * 26, 2, 12.6, 26.6, 21, 4, D)
    k.box(0, 4, 17, 25, 0, 25, R, D, (4, 3.8, 1.9, 4))
    k.cyl(0, 4, 7.4, 25, 34, R, 14), k.drumwin(0, 4, 7.4, 27, 5, 14, 1.7), k.cyl(0, 4, 8, 34, 35, CREAM, 14), k.dome(0, 4, 7.6, 35, 6, D, n=14, k=4)
    return k


def patriarchate():
    """St George in the Patriarchate: a plain basilica with a marble front."""
    k = Kit()
    k.box(0, 0, 32, 20, 0, 8, STONE, LEAD, (1, 4.5, 1.8, 4)), k.box(0, 0, 32, 10, 8, 13, STONE, None, (1, 4, 1.7, 2.8)), k.pyramid(0, 0, 33, 11, 13, 4, TILE, 33)
    k.box(-16.5, 0, 2, 21, 0, 10, MARBLE, None, (1, 5, 2.4, 6)), k.cyl(16, 0, 4.4, 0, 9, STONE, 10), k.cone(16, 0, 4.7, 9, 3, TILE, 10)
    k.box(-12, 15, 5, 5, 0, 17, WHITE, None, (2, 3, 2, 4)), k.pyramid(-12, 15, 5.6, 5.6, 17, 4, TILE)
    return k


def kariye():
    k = Kit()
    k.box(0, 0, 30, 26, 0, 10, BRICK, LEAD, (1, 4.4, 2.2, 5.5)), k.box(3, 0, 15, 15, 10, 14, BRICK, LEAD)
    k.cyl(3, 0, 6, 14, 18.5, BRICK, 14), k.drumwin(3, 0, 6, 15, 2.8, 14, 1.1), k.dome(3, 0, 6.4, 18.5, 4.4, n=14, k=4)
    for u, v in ((-10, -7), (-10, 7), (6, 10.5), (-3, 10.5)):
        k.cyl(u, v, 3, 10, 13, BRICK, 10), k.dome(u, v, 3.3, 13, 2.2, n=10, k=3, tip=False)
    k.cyl(16, 0, 4.4, 0, 10, BRICK, 10), k.cone(16, 0, 4.7, 10, 3, LEAD, 10), k.minaret(-13, 14, 30, 1.2, STONE, 1)
    return k


def tekfur():
    """Palace of the Porphyrogenitus: striped brick and marble, arched windows."""
    k = Kit()
    for i in range(9):
        k.box(0, 0, 26, 15, i * 2, i * 2 + 2, BRICK if i % 2 else MARBLE)
    k.windows(0, 0, 26, 15, 0, 18, 3, 4.6, 2.6, 4)
    k.box(-22, 7, 18, 3, 0, 11, STONE), k.box(22, 7, 18, 3, 0, 11, STONE), k.box(31, 7, 7, 8, 0, 15, STONE)
    return k


MODELS = [
    ('demir-kilise', 'Demir Kilise', -2549, 2640, 47, .8, iron_church, [175519383]),
    ('fener-lisesi', 'Fener Rum Lisesi', -2577, 2356, 142, .85, red_school, [330352317]),
    ('patrikhane', 'Rum Patrikhanesi', -2363, 2346, 137, .85, patriarchate, [526875901]),
    ('balat-evleri', 'Renkli Evler', -2720, 2394, 12, .75, konaks, []),
    ('kariye', 'Kariye Camii', -3445, 2578, 118, .85, kariye, []),
    ('tekfur', 'Tekfur Sarayı', -3318, 2882, 63, .85, tekfur, []),
    ('sultanahmet-camii', 'Sultanahmet Camii', -290, -280, 141, 0.76, lambda: mosque(64, 20, 9, 14, MOSQUE4 + [(-1.2, -.5), (-1.2, .5)], 64, 0xDCE2E6, r=2.1, balconies=3), [18055570]),
    ('suleymaniye', 'Süleymaniye Camii', -1376, 934, 141, 0.76, lambda: mosque(62, 21, 10, 15, [(-.52, -.5), (-.52, .5), (-1.2, -.5), (-1.2, .5)], 70, STONE, semi=2, r=2.2, balconies=3), [1564032]),
    ('rustem-pasa', 'Rüstem Paşa Camii', -951, 1070, 145, .80, lambda: mosque(27, 14, 6, 8, [(-.6, .55)], 38, 0xE8D2B4, False, r=1.3, balconies=1), [175518494]),
    ('kucuk-ayasofya', 'Küçük Ayasofya', -655, -584, 120, .80, lambda: mosque(31, 11, 6, 7, [(-.62, .5)], 32, BRICK, False, r=1.3, balconies=1), [303179753]),
    ('sokollu', 'Sokollu Mehmed Paşa Camii', -672, -350, 141, 0.85, lambda: mosque(29, 13, 6, 8, [(-.05, .62)], 36, STONE, True, r=1.3, balconies=1), [4567928]),
    ('beyazit', 'Beyazıt Camii', -1238, 261, 141, 0.79, lambda: mosque(44, 16, 8, 11, [(-.55, -.95), (-.55, .95)], 50, 0xE6D5B8, semi=2, r=1.8), [12342892]),
    ('nuruosmaniye', 'Nuruosmaniye Camii', -817, 269, 141, 0.85, lambda: mosque(38, 20, 8, 14, [(-.62, -.55), (-.62, .55)], 54, MARBLE, False, r=1.5), [18161438]),
    ('kilic-ali', 'Kılıç Ali Paşa Camii', 80, 2044, 141, 0.85, lambda: mosque(34, 14, 7, 9, [(-.55, .6)], 42, STONE, False, semi=2, r=1.5, balconies=1), [165574748]),
    ('laleli', 'Laleli Camii', -1978, 235, 141, 0.85, lambda: mosque(34, 15, 7, 10, [(-.6, -.55), (-.6, .55)], 46, 0xEAD9C0, False, r=1.4), [7328116]),
    ('topkapi', 'Topkapı Sarayı', 280, 470, 208, 0.84, topkapi, [335402653, 194486639]),
    ('aya-irini', 'Aya İrini', 89, 208, 118, 0.84, irene, [4742554]),
    ('arkeoloji-muzesi', 'Arkeoloji Müzeleri', 119, 381, 245, 0.79, museum, [319020883]),
    ('kapalicarsi', 'Kapalıçarşı', -1010, 300, 100, .80, bazaar, []),
    ('misir-carsisi', 'Mısır Çarşısı', -749, 938, 55, 0.79, spice, [24234971]),
    ('hipodrom', 'Dikilitaş', -383, -196, 48, 1.15, obelisk, []),
    ('cemberlitas', 'Çemberlitaş', -732, 63, 0, 1.0, column, [1153684927]),
    ('beyazit-kulesi', 'Beyazıt Kulesi', -1270, 531, 0, 0.79, fire_tower, [639302102]),
    ('alman-cesmesi', 'Alman Çeşmesi', -280, -98, 0, 1.25, fountain, [109874498]),
    ('yerebatan', 'Yerebatan Sarnıcı', -176, 62, 48, .85, cistern, []),
    ('tiem', 'Türk ve İslam Eserleri', -433, -172, 48, 0.85, palace, [8120955]),
    ('sogukcesme', 'Soğukçeşme Sokağı', 50, 137, 222, 0.85, konaks, []),
    ('galataport-sahil', 'Galataport', 453, 2044, 58.4, .9, cruise, []),
    ('cemberlitas-hamami', 'Çemberlitaş Hamamı', -708, 25, 60, .8, hamam, []),
    ('ahirkapi-feneri', 'Ahırkapı Feneri', 459, -187, 0, 1.2, lighthouse, [109169902]),
]
# From the approved demo page (tools/detay/models.json), shrunk in place.
DEMO = [('ayasofya', 'Ayasofya', 0, .76, [109862851]), ('gulhane', 'Gülhane Parkı', 1, .95, []), ('sirkeci', 'Sirkeci Garı', 2, .82, [21063255]),
        ('yeni-cami', 'Yeni Cami', 3, .80, [7574356]), ('galata-koprusu', 'Galata Köprüsü', 4, 1.0, []), ('galata-kulesi', 'Galata Kulesi', 5, .95, [23236783])]
