"""
Rovia cihazının 3B modeli: ölçüler cihaz-kaynak.webp görselinden (100 piksel = 1 birim).
Görselde yalnız ön yüz var: kalınlık varsayım, arka yüz modellenmedi ve hiçbir karede gösterilmez.

  Blender -b -P cihaz.py -- <çıktı klasörü> <lcd kare klasörü> <sahne> [başlangıç] [bitiş]
  sahne: arama | bulundu | bagli | kapali (tek kare, siyah ekran)
"""
import bpy, math, os, sys
from mathutils import Vector

OUT, LCD, SCENE, *REST = sys.argv[sys.argv.index('--') + 1:]
FPS = 30
T = 2.5            # kalınlık
B = 0.72           # ön kenar yuvarlaklığı (görseldeki dış halka)
F = T / 2          # ön yüz
SCR = (0.0, 0.0)   # ekran merkezi başlangıç noktası; gövde ona göre
def px(x, y): return ((x - 750) / 100, (817 - y) / 100)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection

def srgb(h):
    v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v] + [1]

def mat(name, hexc, rough, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = srgb(hexc)
    p.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): p.inputs[k.replace('_', ' ')].default_value = v
    return m
BODY = mat('govde', 'F6B117', .42)
CUT = mat('oyma', 'DB8408', .5)
GROOVE = mat('oluk', 'A8650A', .6)
BLACK = mat('cerceve', '050506', .18)

def arc(cx, cy, r, a0, a1, n=40, ry=None):
    ry = r if ry is None else ry
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def shape(name, loops, extrude, bevel=0.0, z=0.0, m=None, holes_ok=True):
    """Kapalı çokgenlerden (içtekiler delik) katı cisim."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = extrude; cu.bevel_depth = bevel; cu.bevel_resolution = 10
    for pts in loops:
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); col.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    o = bpy.data.objects.new(name, me); o.location.z = z; col.objects.link(o)
    me.materials.clear(); me.materials.append(m or BODY)
    return o

def weld(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()

def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me

def cut(o, tool):
    weld(tool)
    bpy.context.view_layer.update()
    md = o.modifiers.new('kes', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = tool; md.solver = 'EXACT'
    bpy.context.view_layer.update(); apply_mods(o); bpy.data.objects.remove(tool)

def line(name, pts, r, z, m):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, z, 1)
    sp.use_cyclic_u = True; cu.materials.append(m)
    o = bpy.data.objects.new(name, cu); col.objects.link(o); return o

# Gövde: üstü yarım daire, altı yuvarlak köşeli. İç çizgi = ön yüzdeki ince oluk.
cy = px(0, 787)[1]; bottom = px(0, 1890)[1]
def outline(inset):
    w = 5.19 - inset; r = 2.55 - inset; b = bottom + inset
    return arc(0, cy, w, 0, 180, 96) + arc(-w + r, b + r, r, 180, 270, 32) + arc(w - r, b + r, r, 270, 360, 32)
body = shape('govde', [outline(B)], T / 2 - B, B); weld(body)

# Ekran yuvası, sonra yazı.
RIM = 3.5
cut(body, shape('yuva', [arc(0, 0, RIM, 0, 360, 160)[:-1]], .16, z=F, m=BODY))
def ref(x, y): return px(470 + x / 2, 1440 + y / 2)     # yazı kırpımındaki piksel
def stroke(x0, y0, x1, y1, w):
    a, b = Vector(ref(x0, y0)), Vector(ref(x1, y1)); r = w / 400
    ang = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
    return [arc(b.x, b.y, r, ang - 90, ang + 90, 16) + arc(a.x, a.y, r, ang + 90, ang + 270, 16)]
def ring(x, y, rx, ry, ix, iy):
    c = ref(x, y); return [arc(*c, rx / 200, 0, 360, 72, ry / 200)[:-1], arc(*c, ix / 200, 0, 360, 72, iy / 200)[:-1]]
def bowl():
    # R'nin göbeği: düz, yarım daire, düz; kısa çubuklardan.
    path = [(150, 129), (226, 129)] + [(226 + 53.5 * math.sin(math.radians(a)), 182.5 - 53.5 * math.cos(math.radians(a))) for a in range(20, 181, 20)] + [(150, 236)]
    return [stroke(*p, *q, 53) for p, q in zip(path, path[1:])]
LETTERS = [*bowl(), stroke(148, 136, 148, 306, 66), stroke(205, 245, 276, 308, 62),
           ring(422, 250, 95, 91, 38, 42), stroke(553, 192, 613, 308, 58), stroke(674, 192, 613, 308, 58),
           stroke(758, 194, 758, 307, 62), [arc(*ref(758, 115), 31 / 200, 0, 360, 40)[:-1]],
           ring(912, 250, 95, 91, 38, 42), stroke(975, 192, 975, 307, 62)]
# Derinlikler kıl payı farklı: üst üste binen düzlemler kesimi bozuyor.
# İlk çubuk iki kez: ekran yuvasından hemen sonraki kesim etkisiz kalıyor.
for i, l in enumerate([LETTERS[0], *LETTERS]):
    cut(body, shape(f'harf{i}', l, .1 + .0011 * i, z=F, m=CUT))
for p in body.data.polygons: p.use_smooth = True
# Yumuşak gölgeleme yalnız yuvarlak kenarda; oyma ve yuva köşeleri keskin kalsın.
body.data.set_sharp_from_angle(angle=math.radians(32))
sb = body.modifiers.new('normal', 'WEIGHTED_NORMAL'); sb.keep_sharp = True

# Askı halkası.
def rrect(l, t, r, b, rad, brad=None):
    brad = rad if brad is None else brad
    L, Tt = px(l, t); R, Bb = px(r, b); q = rad / 100; k = brad / 100
    return arc(R - q, Tt - q, q, 0, 90, 24) + arc(L + q, Tt - q, q, 90, 180, 24) + arc(L + k, Bb + k, k, 180, 270, 8) + arc(R - k, Bb + k, k, 270, 360, 8)
e = 13
loop = shape('aski', [rrect(553 + e, 110 + e, 947 - e, 420, 95 - e, 4), rrect(622 - e, 161 - e, 878 + e, 259 + e, 48 + e)], .42, e / 100)
weld(loop)
for p in loop.data.polygons: p.use_smooth = True
loop.data.set_sharp_from_angle(angle=math.radians(40))

# İnce oluklar.
line('oluk-kenar', outline(B), .011, F, GROOVE)
line('oluk-halka', arc(0, 0, 4.29, 0, 360, 200)[:-1], .011, F, GROOVE)

# Ekran: siyah çerçeve ve kartın görüntüsü.
floor = F - .16
shape('cerceve', [arc(0, 0, RIM - .005, 0, 360, 160)[:-1]], .05, z=floor + .04, m=BLACK)
R_LCD = 3.36
me = bpy.data.meshes.new('lcd'); pts = arc(0, 0, R_LCD, 0, 360, 160)[:-1]
me.from_pydata([(x, y, 0) for x, y in pts], [], [list(range(len(pts)))])
uv = me.uv_layers.new(); 
for l in me.loops:
    x, y = pts[l.vertex_index]; uv.data[l.index].uv = (.5 + x / (2 * R_LCD), .5 + y / (2 * R_LCD))
lcd = bpy.data.objects.new('lcd', me); lcd.location.z = floor + .1; col.objects.link(lcd)
m = bpy.data.materials.new('lcd'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); tex = nt.nodes.new('ShaderNodeTexImage')
nt.links.new(tex.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs['Surface']); me.materials.append(m)
images = sorted(os.path.join(LCD, f) for f in os.listdir(LCD) if f.endswith('.png'))

# Döndürülen kök.
root = bpy.data.objects.new('kok', None); col.objects.link(root)
center = Vector((0, (px(0, 110)[1] + bottom) / 2, 0))
root.location = center
bpy.context.view_layer.update()
for o in list(col.objects):
    if o is not root: o.parent = root; o.matrix_parent_inverse = root.matrix_world.inverted()

# Işık: sol üstten büyük yumuşak ışık, sağdan dolgu, arkadan kenar ışığı.
def area(name, loc, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size; l.energy = power; l.color = color
    o = bpy.data.objects.new(name, l); o.location = center + Vector(loc); col.objects.link(o)
    o.rotation_euler = (center - o.location).to_track_quat('-Z', 'Y').to_euler()
area('ana', (-9, 14, 21), 15, 3600)
area('dolgu', (12, -10, 18), 14, 1050, (1, .95, .88))
area('kenar', (4, 16, -10), 8, 1800)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (1, .97, .93, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6

cam = bpy.data.cameras.new('cam'); cam.lens = 85; co = bpy.data.objects.new('cam', cam); col.objects.link(co); sc.camera = co
W, H = 760, 960
view_h = 20.4      # karede görünen yükseklik (gövde 17.8)
cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24
co.location = center + Vector((0, 0, view_h * cam.lens / cam.sensor_height + F))
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.compression = 40

rad = math.radians
def pose(i):
    """(yaw, eğim, yatıklık, yükselme) — döngülerin başı ve sonu aynı."""
    if SCENE == 'arama':
        p = 2 * math.pi * i / 150; return 24 * math.sin(p), 5 * math.sin(p + 1.1) - 5 * math.sin(1.1), 0, .22 * math.sin(p)
    if SCENE == 'bagli':
        p = 2 * math.pi * i / 180; return 13 * math.sin(p), 0, 0, .14 * math.sin(p)
    if SCENE == 'bulundu':
        # Yandan hızla öne döner, hafifçe taşıp oturur.
        s = i / FPS; k = math.exp(-4.2 * s); return -58 * k * math.cos(7 * s), 10 * k * math.cos(7 * s), 0, -.5 * k * math.cos(6 * s)
    return 0, 0, 0, 0

first = int(REST[0]) if REST else 0; lastf = int(REST[1]) if len(REST) > 1 else len(images) - 1
os.makedirs(OUT, exist_ok=True)
for i in range(first, lastf + 1):
    y, x, z, up = pose(i)
    root.rotation_euler = (rad(x), rad(y), rad(z)); root.location = center + Vector((0, up, 0))
    old = tex.image
    tex.image = bpy.data.images.load(images[min(i, len(images) - 1)])
    if old: bpy.data.images.remove(old)
    sc.render.filepath = os.path.join(OUT, f'{i:04d}.png'); bpy.ops.render.render(write_still=True)
