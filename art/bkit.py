# Modelling kit for the Rajarata buildings (used by art/buildings.py).
# Game axes: u runs right-down on screen, v runs left-down, z is up. One tile = 1 unit.
# The two walls the player sees are 'F' (v = +b, the sunny side) and 'R' (u = +a).
import bpy, math, random
from mathutils import Vector, noise

pi = math.pi
ACC = {}            # material -> verts, faces, smooth, shade
XF = []             # moves for props: (u, v, z, turn, scale)
PATCH = []

def lin(h):
    h = h.lstrip('#'); r = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255; r.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return (*r, 1)

# ------------------------------------------------------------ materials
MATS = {}; GLOW = []; SPEC = {}
def spec(name, col, kind='plain', rough=.85, metal=0, glow=None, col2=None): SPEC[name] = (col, kind, rough, metal, glow, col2)
def M(name):
    if name in MATS: return MATS[name]
    col, kind, rough, metal, glow, col2 = SPEC[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n, l = nt.nodes, nt.links; b = n.get('Principled BSDF')
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    def out(nd, k=0): return nd.outputs[k]
    def math_(op, a, b_=None, clamp=False):
        q = n.new('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
        for i, x in enumerate((a, b_)):
            if x is None: continue
            if isinstance(x, (int, float)): q.inputs[i].default_value = x
            else: l.new(x, q.inputs[i])
        return q.outputs[0]
    def rng(x, a0, a1, b0, b1):
        q = n.new('ShaderNodeMapRange'); l.new(x, q.inputs[0])
        for i, v in enumerate((a0, a1, b0, b1)): q.inputs[i + 1].default_value = v
        return q.outputs[0]
    def mix(f, A, B, mode='MIX'):
        q = n.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = mode; I = [i for i in q.inputs if i.type == 'RGBA']
        if isinstance(f, (int, float)): q.inputs[0].default_value = f
        else: l.new(f, q.inputs[0])
        for i, x in zip(I, (A, B)):
            if isinstance(x, tuple): i.default_value = x
            else: l.new(x, i)
        return [o for o in q.outputs if o.type == 'RGBA'][0]
    def grey(x):
        q = n.new('ShaderNodeCombineColor'); [l.new(x, q.inputs[i]) for i in range(3)]; return q.outputs[0]
    geo = n.new('ShaderNodeNewGeometry'); pos = geo.outputs['Position']; at = n.new('ShaderNodeAttribute'); at.attribute_name = 'sh'; sh = at.outputs['Fac']
    sep = n.new('ShaderNodeSeparateXYZ'); l.new(pos, sep.inputs[0]); z = sep.outputs[2]
    sn = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['True Normal'], sn.inputs[0]); nz = sn.outputs[2]
    def nse(s, d=3, v=None, r=.55):
        q = n.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = s; q.inputs['Detail'].default_value = d; q.inputs['Roughness'].default_value = r; l.new(v or pos, q.inputs['Vector']); return q.outputs[0]
    def scaled(x, y, zz):
        q = n.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'; l.new(pos, q.inputs[0]); q.inputs[1].default_value = (x, y, zz); return q.outputs[0]
    c = lin(col); src = c; height = None; var = .22
    dark = lambda k: tuple(x * k for x in c[:3]) + (1,)
    lite = lambda k: tuple(min(1, x * k) for x in c[:3]) + (1,)
    if kind == 'plaster':
        a = nse(5, 5); src = mix(rng(a, .35, .7, 0, 1), dark(.86), lite(1.05)); streak = nse(1, 4, scaled(22, 22, 2.2)); src = mix(math_('MULTIPLY', rng(streak, .52, .75, 0, .3), 1), src, dark(.6))
        g = math_('MULTIPLY', rng(z, 0, .2, 1, 0), rng(nse(14, 3), .3, .62, 0, 1)); src = mix(math_('MULTIPLY', g, .55), src, lin('#8a6f4c')); var = .08; height = math_('MULTIPLY', a, .25)
    elif kind in ('brick', 'ashlar'):
        s = math_('ADD', sep.outputs[0], sep.outputs[1]); cv = n.new('ShaderNodeCombineXYZ'); l.new(s, cv.inputs[0]); l.new(z, cv.inputs[1])
        br = n.new('ShaderNodeTexBrick'); l.new(cv.outputs[0], br.inputs['Vector']); br.inputs['Scale'].default_value = 1
        bw, rh, ms = (.085, .034, .0045) if kind == 'brick' else (.15, .075, .006)
        for k, v in (('Brick Width', bw), ('Row Height', rh), ('Mortar Size', ms), ('Mortar Smooth', .3), ('Bias', 0)): br.inputs[k].default_value = v
        br.inputs['Color1'].default_value = lite(1.16); br.inputs['Color2'].default_value = dark(.68); br.inputs['Mortar'].default_value = lin(col2) if col2 else dark(.5)
        top = mix(rng(nse(12, 4), .3, .7, 0, 1), dark(.82), lite(1.12)); src = mix(rng(math_('ABSOLUTE', nz), .6, .75, 0, 1), br.outputs[0], top)
        src = mix(rng(nse(4, 4), .5, .78, 0, .42), src, lin('#6d6a52')); g = math_('MULTIPLY', rng(z, 0, .16, 1, 0), rng(nse(14, 3), .3, .62, 0, 1)); src = mix(math_('MULTIPLY', g, .4), src, lin('#6b5a3c')); var = .12
        height = math_('ADD', math_('MULTIPLY', br.outputs[1], -1), math_('MULTIPLY', nse(30, 3), .35))
    elif kind == 'stone':
        a = nse(9, 6, r=.65); src = mix(rng(a, .3, .72, 0, 1), dark(.66), lite(1.18)); src = mix(rng(nse(5, 4), .55, .75, 0, .4), src, lin('#6f7350')); height = a; var = .3
    elif kind == 'rock':
        a = nse(3.2, 8, r=.68); st = nse(1, 6, scaled(7, 7, 1.1), .65); src = mix(rng(a, .3, .72, 0, 1), dark(.55), lite(1.25)); src = mix(rng(st, .48, .7, 0, .6), src, lin('#5b4632')); src = mix(rng(nse(2.3, 5), .56, .72, 0, .4), src, lin('#e0b48a')); height = math_('ADD', a, math_('MULTIPLY', st, .6)); var = .1
    elif kind == 'tile':
        src = mix(rng(nse(7, 4), .3, .72, 0, 1), dark(.74), lite(1.2)); src = mix(rng(nse(3.4, 5), .55, .78, 0, .42), src, lin('#57563a')); var = .62
    elif kind == 'thatch':
        src = mix(rng(nse(9, 3), .3, .7, 0, 1), dark(.66), lite(1.18)); var = .8
    elif kind == 'wood':
        a = nse(1, 4, scaled(26, 26, 5)); src = mix(rng(a, .3, .7, 0, 1), dark(.62), lite(1.3)); var = .5; height = math_('MULTIPLY', a, .5)
    elif kind == 'leaf':
        src = mix(sh, dark(.42), lin(col2) if col2 else lite(1.7)); var = .25
    elif kind == 'dirt':
        a = nse(11, 6, r=.7); src = mix(rng(a, .3, .72, 0, 1), dark(.74), lite(1.2)); height = a; var = .06
    elif kind == 'water':
        a = nse(5, 3, scaled(1, 1.9, 1)); src = mix(rng(a, .34, .68, 0, 1), dark(.72), lite(1.3)); height = math_('MULTIPLY', a, .8); var = 0
    elif kind == 'pave':
        ck = n.new('ShaderNodeTexBrick'); l.new(pos, ck.inputs['Vector']); ck.inputs['Scale'].default_value = 1
        for k, v in (('Brick Width', .2), ('Row Height', .1), ('Mortar Size', .005), ('Mortar Smooth', .2), ('Bias', 0)): ck.inputs[k].default_value = v
        ck.inputs['Color1'].default_value = lite(1.12); ck.inputs['Color2'].default_value = dark(.8); ck.inputs['Mortar'].default_value = dark(.45)
        src = mix(rng(nse(6, 5), .45, .75, 0, .45), ck.outputs[0], dark(.5)); height = math_('MULTIPLY', ck.outputs[1], -1); var = .1
    elif kind == 'plain':
        src = mix(rng(nse(8, 4), .3, .7, 0, 1), dark(.86), lite(1.08)); var = .22
    elif kind == 'smooth': var = .1
    if var:
        f = rng(sh, 0, 1, 1 - var * .6, 1 + var * .6); q = n.new('ShaderNodeVectorMath'); q.operation = 'SCALE'
        if isinstance(src, tuple): q.inputs[0].default_value = src[:3]
        else: l.new(src, q.inputs[0])
        l.new(f, q.inputs['Scale']); l.new(q.outputs[0], b.inputs['Base Color'])
    elif isinstance(src, tuple): b.inputs['Base Color'].default_value = src
    else: l.new(src, b.inputs['Base Color'])
    nrm = None
    if kind not in ('leaf', 'tile', 'thatch', 'water', 'dirt'):
        bv = n.new('ShaderNodeBevel'); bv.samples = 4; bv.inputs[0].default_value = .009; nrm = bv.outputs[0]; l.new(nrm, b.inputs['Normal'])
    if height is not None:
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = {'plaster': .18, 'brick': .6, 'ashlar': .6, 'stone': .5, 'rock': .95, 'wood': .35, 'dirt': .5, 'water': .35, 'pave': .5}[kind]; bp.inputs['Distance'].default_value = .05 if kind == 'rock' else .02
        l.new(height, bp.inputs['Height']); nrm and l.new(nrm, bp.inputs['Normal']); l.new(bp.outputs[0], b.inputs['Normal'])
    if kind == 'leaf':
        tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = lite(1.6); ms = n.new('ShaderNodeMixShader'); ms.inputs[0].default_value = .22; l.new(b.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2]); l.new(ms.outputs[0], n['Material Output'].inputs[0])
    if glow:  # colour, strength at night, strength by day
        b.inputs['Emission Color'].default_value = lin(glow[0]); d = glow[2] if len(glow) > 2 else 0; b.inputs['Emission Strength'].default_value = d; GLOW.append((b, glow[1], d))
    MATS[name] = m; return m
def patchmat(name):  # ground whose edge dissolves
    k = 'P_' + name
    if k in MATS: return MATS[k]
    m = M(name).copy(); nt = m.node_tree; n, l = nt.nodes, nt.links; at = n.new('ShaderNodeAttribute'); at.attribute_name = 'al'; geo = n.new('ShaderNodeNewGeometry'); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 17; no.inputs['Detail'].default_value = 6; l.new(geo.outputs['Position'], no.inputs['Vector'])
    a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; l.new(no.outputs[0], a.inputs[0]); a.inputs[1].default_value = .9; a.inputs[2].default_value = -.45
    s = n.new('ShaderNodeMath'); s.operation = 'ADD'; l.new(a.outputs[0], s.inputs[0]); l.new(at.outputs['Fac'], s.inputs[1])
    r = n.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; l.new(s.outputs[0], r.inputs[0]); r.inputs[1].default_value = .22; r.inputs[2].default_value = .78
    b = n.get('Principled BSDF'); l.new(r.outputs[0], b.inputs['Alpha']); MATS[k] = m; return m

# ------------------------------------------------------------ meshes
def add(vs, fs, m, sm=False, sh=None):
    a = ACC.setdefault(m, ([], [], [], [])); o = len(a[0])
    for X in reversed(XF):
        cu, cv, cz, r, s = X; c, k = math.cos(r), math.sin(r); vs = [(cu + (u * c - v * k) * s, cv + (u * k + v * c) * s, cz + z * s) for u, v, z in vs]
    a[0].extend((v, u, z) for u, v, z in vs); s0 = random.uniform(.36, .64) if sh is None else sh
    for i, f in enumerate(fs): a[1].append(tuple(j + o for j in f)); a[2].append(sm); a[3].append(s0[i] if isinstance(s0, list) else s0)
class at:  # with at(u, v, z, turn, scale): ...
    def __init__(s, u=0, v=0, z=0, r=0, k=1): s.x = (u, v, z, r, k)
    def __enter__(s): XF.append(s.x)
    def __exit__(s, *a): XF.pop()
HEX = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
def frus(cu, cv, a, b, z0, a1, b1, z1, m, sh=None):
    add([(cu - a, cv - b, z0), (cu + a, cv - b, z0), (cu + a, cv + b, z0), (cu - a, cv + b, z0), (cu - a1, cv - b1, z1), (cu + a1, cv - b1, z1), (cu + a1, cv + b1, z1), (cu - a1, cv + b1, z1)], HEX, m, False, sh)
def box(cu, cv, a, b, z0, z1, m, sh=None): frus(cu, cv, a, b, z0, a, b, z1, m, sh)
def hexa(P, m, sh=None): add(P, HEX, m, False, sh)
def lathe(cu, cv, prof, m, n=32, sm=True, sq=1, sh=None, ph=0):
    V = []; F = []; N = len(prof)
    for r, z in prof:
        for i in range(n): a = 2 * pi * i / n + ph; V.append((cu + r * math.cos(a), cv + r * sq * math.sin(a), z))
    for j in range(N - 1):
        for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    add(V, F, m, sm, sh); s = ACC[m][3][-1]; add(V[:n], [tuple(range(n))], m, False, s); add(V[-n:], [tuple(range(n))], m, False, s)
def cyl(cu, cv, r, z0, z1, m, r1=None, n=20, sh=None): lathe(cu, cv, [(r, z0), (r if r1 is None else r1, z1)], m, n, n > 8, 1, sh)
def ball(cu, cv, z, r, m, sz=1, n=18, sh=None, rough=0):
    k = max(6, n // 2); P = [(max(.001, r * math.sin(pi * i / k)), z - r * sz * math.cos(pi * i / k)) for i in range(k + 1)]
    if not rough: return lathe(cu, cv, P, m, n, True, 1, sh)
    V = []; F = []; s = random.random() * 99
    for q, h in P:
        for i in range(n): a = 2 * pi * i / n; d = Vector((q * math.cos(a), q * math.sin(a), h - z)); w = 1 + rough * noise.noise(d * (1.8 / r) + Vector((s, s, s))); V.append((cu + d.x * w, cv + d.y * w, z + d.z * w))
    for j in range(k):
        for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    add(V, F, m, rough < .3, sh)
def ring(cu, cv, z, R, r, m, n=40, a0=0, a1=2 * pi, sq=1):
    V = []; F = []; full = a1 - a0 > 6.28; k = n if full else n + 1
    for i in range(k):
        a = a0 + (a1 - a0) * i / n
        for j in range(6): b = 2 * pi * j / 6; V.append((cu + (R + r * math.cos(b)) * math.cos(a), cv + (R + r * math.cos(b)) * sq * math.sin(a), z + r * math.sin(b)))
    for i in range(n if full else n):
        for j in range(6): F.append((i * 6 + j, ((i + 1) % k) * 6 + j, ((i + 1) % k) * 6 + (j + 1) % 6, i * 6 + (j + 1) % 6))
    add(V, F, m, True)
def slab(pts, z0, z1, m, sh=None):
    n = len(pts); add([(u, v, z0) for u, v in pts] + [(u, v, z1) for u, v in pts], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, False, sh)
def rod(p, q, r, m, n=6, r1=None, sh=None):
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); s = d.cross(Vector((0, 0, 1))); s = s.normalized() if s.length > .01 else Vector((1, 0, 0)); t = d.cross(s); V = []
    for c, w in ((p, r), (q, r if r1 is None else r1)):
        for i in range(n): a = 2 * pi * i / n; V.append(tuple(c + s * w * math.cos(a) + t * w * math.sin(a)))
    add(V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))], m, n > 6, sh)
def beam(p, q, w, h, m, sh=None):  # a squared plank
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); s = d.cross(Vector((0, 0, 1))); s = (s.normalized() if s.length > .01 else Vector((1, 0, 0))); t = s.cross(d); V = []
    for c in (p, q):
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): V.append(tuple(c + s * w * x + t * h * y))
    add(V, HEX, m, False, sh)
def patch(cu, cv, a, b, m='earth', soft=.3, rnd=.5, seed=0, z=.003, n=64, wob=.22):
    """bare ground whose outline wanders and fades into whatever the game draws below"""
    A, B = a + soft * .6 + wob * .8 + .06, b + soft * .6 + wob * .8 + .06; V = []; F = []; AL = []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = -A + 2 * A * i / n, -B + 2 * B * j / n; r = min(a, b) * rnd; dx, dy = max(abs(x) - a + r, 0), max(abs(y) - b + r, 0); d = math.hypot(dx, dy) - r if dx or dy else max(abs(x) - a, abs(y) - b)
            d += wob * noise.noise(Vector((x * 2.2 + seed, y * 2.2 - seed, seed * 1.7))) + wob * .5 * noise.noise(Vector((x * 6 + seed, y * 6, seed))); V.append((cu + x, cv + y, z)); AL.append(max(0, min(1, .5 - d / soft)))
    for j in range(n):
        for i in range(n): F.append((j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i))
    PATCH.append((V, F, AL, m))
OBJ = []
def flush(sc):
    for m, (V, F, S, H) in ACC.items():
        me = bpy.data.meshes.new(m); me.from_pydata(V, [], F); me.polygons.foreach_set('use_smooth', S); at_ = me.attributes.new('sh', 'FLOAT', 'FACE'); at_.data.foreach_set('value', H); me.materials.append(M(m)); me.update()
        o = bpy.data.objects.new(m, me); sc.collection.objects.link(o); OBJ.append(o)
    for i, (V, F, A, m) in enumerate(PATCH):
        me = bpy.data.meshes.new('p'); me.from_pydata([(v, u, z + i * .0015) for u, v, z in V], [], F); at_ = me.attributes.new('al', 'FLOAT', 'POINT'); at_.data.foreach_set('value', A); a2 = me.attributes.new('sh', 'FLOAT', 'FACE'); a2.data.foreach_set('value', [.5] * len(F)); me.materials.append(patchmat(m))
        o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); OBJ.append(o); o.visible_shadow = False
def clear():
    for o in OBJ: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    OBJ.clear(); ACC.clear(); PATCH.clear(); XF.clear()

# ------------------------------------------------------------ colours
for a in (('stone', '#b9b09e', 'stone'), ('dstone', '#8d8677', 'stone'), ('ashlar', '#b5aa95', 'ashlar'), ('dashlar', '#978d7b', 'ashlar'), ('white', '#f7f1e3', 'plaster'), ('cream', '#f1d58c', 'plaster'), ('ochre', '#dba457', 'plaster'), ('pink', '#e2a58d', 'plaster'), ('clay', '#c9925c', 'plaster'),
          ('brick', '#bf5f3a', 'brick', .9, 0, None, '#d8b795'), ('dbrick', '#a04e30', 'brick', .9, 0, None, '#c9a583'), ('wood', '#7d5231', 'wood'), ('dwood', '#4f3521', 'wood'), ('lwood', '#b98a55', 'wood'), ('teak', '#96592f', 'wood'), ('bamboo', '#c9ac62', 'wood'),
          ('thatch', '#cfa54e', 'thatch'), ('cadjan', '#a8854c', 'thatch'), ('terra', '#c9592c', 'tile'), ('polr', '#ab4826', 'tile'), ('kanr', '#8d4227', 'tile'), ('colr', '#cc4c2b', 'tile'), ('copper', '#5f9482', 'tile', .5, .2), ('goldr', '#e0ab35', 'tile', .35, .6),
          ('conc', '#dde0de', 'plaster'), ('grey', '#9aa2a6', 'plain'), ('dark', '#454d53', 'plain'), ('steel', '#b4bec5', 'smooth', .35, .6), ('zinc', '#a9b3b8', 'smooth', .4, .5), ('fwhite', '#bccad4', 'smooth', .3), ('fgrey', '#7d93a3', 'smooth', .3), ('fdark', '#3a4a56', 'smooth', .25),
          ('gold', '#e8b63c', 'smooth', .28, .75), ('red', '#c3332a', 'plain'), ('blue', '#2f74b8', 'plain'), ('green', '#3c8f49', 'plain'), ('teal', '#2c8a86', 'plain'), ('yellow', '#ecb732', 'plain'), ('orange', '#e5822a', 'plain'), ('cloth', '#f2ead8', 'plain'), ('black', '#23211f', 'plain'), ('rope', '#b59a68', 'plain'),
          ('leaf', '#3d8f36', 'leaf', .7, 0, None, '#7cc04e'), ('leaf2', '#5fae41', 'leaf', .7, 0, None, '#a6d65f'), ('dleaf', '#2b6e36', 'leaf', .7, 0, None, '#57a048'), ('palm', '#3f8c30', 'leaf', .6, 0, None, '#86bb42'), ('tealeaf', '#2f8a37', 'leaf', .7, 0, None, '#8ccf55'), ('rice', '#6cc03c', 'leaf', .7, 0, None, '#b6e060'), ('ricey', '#d9b23c', 'leaf', .7, 0, None, '#f4d873'), ('straw', '#d9b660', 'thatch'), ('moss', '#6f9440', 'leaf', .9, 0, None, '#94b558'), ('flower', '#ef7fb4', 'plain'), ('petalw', '#fdeef4', 'plain'),
          ('earth', '#ac7a4c', 'dirt', .95), ('dearth', '#85603c', 'dirt', .95), ('sand', '#d9bf8c', 'dirt', .95), ('mud', '#70543a', 'dirt', .7), ('gravel', '#a8a293', 'dirt', .95), ('ash', '#4d423b', 'dirt', .95), ('lawn', '#6fae45', 'dirt', .95),
          ('pave', '#b9ae9b', 'pave'), ('paveg', '#a9aeb0', 'pave'), ('asphalt', '#62696d', 'stone'), ('rock', '#b97a4c', 'rock', .95), ('grock', '#8f8a80', 'rock', .95), ('vrock', '#5c443c', 'rock', .95), ('water', '#2f8499', 'water', .12), ('pwater', '#5c9290', 'water', .12), ('pool', '#39b3c9', 'water', .1),
          ('win', '#34271d', 'smooth', .35, 0, ('#ffb050', 4.5)), ('glass', '#5f9fc4', 'smooth', .08, .25, ('#ffd891', 2.8)), ('glassd', '#2c4a5c', 'smooth', .08, .25, ('#ffd891', 1.4)), ('hole', '#1d1712', 'smooth'), ('lamp', '#ffd98a', 'smooth', .5, 0, ('#ffae45', 15, .4)),
          ('cyan', '#47e3ff', 'smooth', .3, 0, ('#35dcff', 6, .8)), ('fire', '#e8702a', 'smooth', .5, 0, ('#ff6a1e', 13, 1.4)), ('lava', '#ff7a2a', 'smooth', .5, 0, ('#ff5a14', 9, 2.4)), ('redl', '#ff5a4a', 'smooth', .5, 0, ('#ff3322', 18, .6)), ('gemb', '#2d7be0', 'smooth', .1, 0, ('#4aa0ff', 2.5, .55)), ('gemr', '#d8325a', 'smooth', .1, 0, ('#ff4a7a', 2.2, .4)), ('petal', '#b45aa8', 'smooth', .35, 0, ('#ff70d8', 1.2)), ('petal2', '#79b04a', 'smooth', .35)): spec(*a)

# ------------------------------------------------------------ roofs
def rowtiles(A, B, C, D, m, w=.05, c=.07, lift=.011):
    """courses of half-round clay tiles on the slope A-B (eave) to D-C (top)"""
    A, B, C, D = map(Vector, (A, B, C, D)); e = (B - A).normalized(); L = (B - A).length; q = D - A; l1 = q.dot(e); s = q - e * l1; H = s.length; s.normalize(); r1 = (C - A).dot(e); nr = e.cross(s)
    if nr.z < 0: nr = -nr
    add([tuple(x - nr * .004) for x in (A, B, C, D)], [(0, 1, 2, 3)], m, False, .25); n = max(1, round(H / c)); c = H / n; V = []; F = []; S = []
    for i in range(n):
        h0, h1 = i * c, min(H, (i + 1.12) * c); hm = h0 + c * .35; lo, hi = l1 * hm / H, L + (r1 - L) * hm / H; k0 = math.floor(lo / w); k = k0
        while k * w < hi:
            x0, x1 = max(lo, k * w), min(hi, (k + 1) * w); k += 1
            if x1 - x0 < w * .18: continue
            o = len(V); sh = random.random(); j = random.uniform(-.004, .004)
            for h, up in ((h0 + j, lift), (h1, 0)):
                for t, b in ((0, 0), (.2, .62), (.5, 1), (.8, .62), (1, 0)): V.append(tuple(A + e * (x0 + (x1 - x0) * t) + s * h + nr * (up + .003 + b * w * .3)))
            F += [(o + t, o + t + 1, o + t + 6, o + t + 5) for t in range(4)] + [(o, o + 1, o + 2, o + 3, o + 4)]; S += [sh] * 4 + [sh * .5]
    add(V, F, m, False, S)
def rowthatch(A, B, C, D, m, c=.1, w=.014):
    A, B, C, D = map(Vector, (A, B, C, D)); e = (B - A).normalized(); L = (B - A).length; q = D - A; l1 = q.dot(e); s = q - e * l1; H = s.length; s.normalize(); r1 = (C - A).dot(e); nr = e.cross(s)
    if nr.z < 0: nr = -nr
    add([tuple(x - nr * .01) for x in (A, B, C, D)], [(0, 1, 2, 3)], m, False, .2); n = max(2, round(H / c)); c = H / n; V = []; F = []; S = []
    for i in range(n):
        h0 = i * c; hm = h0 + c * .3; lo, hi = l1 * hm / H, L + (r1 - L) * hm / H; x = lo
        while x < hi:
            o = len(V); ln = c * random.uniform(1.15, 1.6); dr = c * random.uniform(0, .35); sw = random.uniform(-.012, .012); up = random.uniform(.012, .03); ww = w * random.uniform(.7, 1.5); h1 = min(H, h0 + ln); l2, r2 = l1 * h1 / H, L + (r1 - L) * h1 / H; xa, xb = max(l2, min(r2, x)), max(l2, min(r2, x + ww))
            V += [tuple(A + e * (x + sw) + s * (h0 - dr) + nr * (up * .9)), tuple(A + e * (x + sw + ww * .7) + s * (h0 - dr) + nr * (up * .9)), tuple(A + e * xb + s * h1 + nr * .003), tuple(A + e * xa + s * h1 + nr * .003)]
            F.append((o, o + 1, o + 2, o + 3)); S.append(random.random() * .8 + (.2 if i % 2 else .05)); x += ww * .85
    add(V, F, m, False, S)
def slope(A, B, C, D, m):
    if m in ('thatch', 'cadjan', 'straw'): rowthatch(A, B, C, D, m)
    elif m in ('zinc', 'grey', 'steel'):  # corrugated sheet
        rowtiles(A, B, C, D, m, .04, 9, .004)
    else: rowtiles(A, B, C, D, m)
def caps(p, q, m, r=.024, st=.06):
    p, q = Vector(p), Vector(q); L = (q - p).length; n = max(1, round(L / st))
    for i in range(n): rod(p.lerp(q, i / n), p.lerp(q, min(1, (i + 1.15) / n)), r * 1.12, m, 7, r * .9, random.random())
def eave(cu, cv, A, B, z, m='dwood', step=.09):
    box(cu, cv, A - .012, B - .012, z - .03, z - .006, m)
    for i in range(int(2 * A / step)): u = cu - A + (i + .5) * step; beam((u, cv + B - .2, z - .022), (u, cv + B + .004, z - .022), .009, .012, m)
    for i in range(int(2 * B / step)): v = cv - B + (i + .5) * step; beam((cu + A - .2, v, z - .022), (cu + A + .004, v, z - .022), .009, .012, m)
def hip(cu, cv, a, b, z, h, m, over=.08, ridge=None, cap=True, fin=False):
    A, B = a + over, b + over; lg = A >= B; r = max(0, abs(A - B)) if ridge is None else ridge; ru, rv = (r, 0) if lg else (0, r); t = z + h
    c = [(cu - A, cv - B, z), (cu + A, cv - B, z), (cu + A, cv + B, z), (cu - A, cv + B, z)]; e0, e1 = (cu - ru, cv - rv, t), (cu + ru, cv + rv, t); eave(cu, cv, A, B, z)
    if lg: P = [(c[3], c[2], e1, e0), (c[1], c[0], e0, e1), (c[2], c[1], e1, e1), (c[0], c[3], e0, e0)]; E = [(c[0], e0), (c[3], e0), (c[1], e1), (c[2], e1)]
    else: P = [(c[2], c[1], e0, e1), (c[0], c[3], e1, e0), (c[3], c[2], e1, e1), (c[1], c[0], e0, e0)]; E = [(c[0], e0), (c[1], e0), (c[2], e1), (c[3], e1)]
    for p in P: slope(*p, m)
    if cap:
        cm = 'cadjan' if m == 'thatch' else m; [caps(p, q, cm, .02 if m != 'thatch' else .03) for p, q in E]; r and caps(e0, e1, cm, .028)
    if fin: [finial(p[0], p[1], t, .8) for p in ((e0, e1) if r > .05 else (e0,))]
    return t
def kandy(cu, cv, a, b, z, h, m='kanr', over=.12, fin=True):
    """the broken slope of a Kandyan roof: shallow skirt, steep crown"""
    A, B = a + over, b + over; k = min(A, B) * .4; z1 = z + h * .24; A1, B1 = A - k, B - k; eave(cu, cv, A, B, z)
    c = [(cu - A, cv - B, z), (cu + A, cv - B, z), (cu + A, cv + B, z), (cu - A, cv + B, z)]; d = [(cu - A1, cv - B1, z1), (cu + A1, cv - B1, z1), (cu + A1, cv + B1, z1), (cu - A1, cv + B1, z1)]
    for i, j in ((3, 2), (2, 1), (1, 0), (0, 3)): slope(c[i], c[j], d[j], d[i], m); caps(c[i], d[i], m, .02)
    lg = A1 >= B1; r = abs(A1 - B1) * .95 + .02; ru, rv = (r, 0) if lg else (0, r); t = z + h; e0, e1 = (cu - ru, cv - rv, t), (cu + ru, cv + rv, t)
    box(cu, cv, A1 + .012, B1 + .012, z1 - .012, z1 + .016, 'dwood')
    P = [(d[3], d[2], e1, e0), (d[1], d[0], e0, e1), (d[2], d[1], e1, e1), (d[0], d[3], e0, e0)] if lg else [(d[2], d[1], e0, e1), (d[0], d[3], e1, e0), (d[3], d[2], e1, e1), (d[1], d[0], e0, e0)]
    for p in P: slope(*p, m)
    for p, q in (((d[0], e0), (d[3], e0), (d[1], e1), (d[2], e1)) if lg else ((d[0], e0), (d[1], e0), (d[2], e1), (d[3], e1))): caps(p, q, m, .02)
    caps(e0, e1, m, .028)
    if fin: [finial(p[0], p[1], t, .9) for p in (e0, e1)]
    return t
def gable(cu, cv, a, b, z, h, m, wall, over=.07, along='u'):
    """ridge along u, or along v"""
    f = (lambda u, v, z_: (cu + u, cv + v, z_)) if along == 'u' else (lambda u, v, z_: (cu + v, cv + u, z_))
    add([f(-a, -b, z), f(a, -b, z), f(a, b, z), f(-a, b, z), f(-a, 0, z + h), f(a, 0, z + h)], [(0, 1, 2, 3), (0, 1, 5, 4), (3, 2, 5, 4), (0, 3, 4), (1, 2, 5)], wall); A, B = a + over, b + over; e = h * over / b; y = z - e + .012; t = z + h + .012
    slope(f(-A, B, y), f(A, B, y), f(A, 0, t), f(-A, 0, t), m); slope(f(A, -B, y), f(-A, -B, y), f(-A, 0, t), f(A, 0, t), m); caps(f(-A, 0, t), f(A, 0, t), m, .026)
    for s in (-1, 1):
        for q in (-1, 1): beam(f(s * (A - .006), q * B, y - .014), f(s * (A - .006), 0, t - .014), .009, .016, 'dwood' if wall not in ('conc', 'fwhite') else 'white')
    for i in range(int(2 * A / .1)): u = -A + (i + .5) * .1; beam(f(u, B - .08, y - .012), f(u, B + .003, y - .02), .008, .011, 'dwood')
    return t
def conehut(cu, cv, r, z, h, m='thatch', n=26):
    for i in range(n):
        a0, a1 = 2 * pi * i / n, 2 * pi * (i + 1) / n; p = lambda a, q, y: (cu + q * math.cos(a), cv + q * math.sin(a), y); rowthatch(p(a0, r, z), p(a1, r, z), p(a1, r * .06, z + h), p(a0, r * .06, z + h), m, .1, .018) if m in ('thatch', 'cadjan', 'straw') else rowtiles(p(a0, r, z), p(a1, r, z), p(a1, r * .05, z + h), p(a0, r * .05, z + h), m, .05)
def finial(u, v, z, s=1): lathe(u, v, [(.032 * s, z - .02), (.045 * s, z + .03 * s), (.018 * s, z + .06 * s), (.03 * s, z + .1 * s), (.01 * s, z + .15 * s), (.002, z + .24 * s)], 'gold', 12)

# ------------------------------------------------------------ walls, openings
def onwall(f, cu, cv, e):
    """(along, height, outward) on the front or right wall; e = distance of that wall from the centre"""
    return (lambda x, z, d: (cu + x, cv + e + d, z)) if f == 'F' else (lambda x, z, d: (cu + e + d, cv - x, z))
def wbox(W, x0, x1, z0, z1, d0, d1, m, sh=None): hexa([W(x0, z0, d0), W(x1, z0, d0), W(x1, z0, d1), W(x0, z0, d1), W(x0, z1, d0), W(x1, z1, d0), W(x1, z1, d1), W(x0, z1, d1)], m, sh)
def pane(W, P, d0, d1, m, sh=None):
    n = len(P); add([W(x, z, d0) for x, z in P] + [W(x, z, d1) for x, z in P], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, False, sh)
def outline(x, z, w, h, ar, k=1.0): return [(x - w * k, z), (x + w * k, z)] + ([(x + w * k * math.cos(a), z + h + w * k * math.sin(a)) for a in [pi * i / 10 for i in range(11)]] if ar else [(x + w * k, z + h + w * (k - 1)), (x - w * k, z + h + w * (k - 1))])
def window(W, x, z, w, h, st='wood', ar=False, glow='win', shut=None, bars=1):
    """w is the half width"""
    if random.random() < .12 and glow == 'win': glow = 'hole'
    pane(W, outline(x, z, w, h, ar, 1.28), -.01, .012, st); pane(W, outline(x, z, w, h, ar), -.01, .0135, glow); wbox(W, x - w * 1.5, x + w * 1.5, z - .02, z - .002, -.01, .026, st)
    for i in range(bars): q = x - w + (i + 1) * 2 * w / (bars + 1); wbox(W, q - .004, q + .004, z, z + h + (w * .8 if ar and bars == 1 else 0), .01, .018, st)
    if h > .09: wbox(W, x - w, x + w, z + h * .52, z + h * .52 + .007, .01, .018, st)
    if shut:
        for s in (-1, 1):
            xa = x + s * w * 1.3; xb = x + s * w * 2.15; wbox(W, min(xa, xb), max(xa, xb), z, z + h, 0, .016, shut)
            for k in range(int(h / .022)): wbox(W, min(xa, xb) + .006, max(xa, xb) - .006, z + .006 + k * .022, z + .014 + k * .022, .012, .021, shut, .25)
def door(W, x, w, h, z=0, m='teak', fr='dwood', ar=False, step=True, two=True):
    pane(W, outline(x, z, w, h, ar, 1.25), -.01, .016, fr); pane(W, outline(x, z, w, h, ar), -.01, .02, m)
    if two: wbox(W, x - .004, x + .004, z, z + h + (w * .9 if ar else 0), .015, .026, fr)
    for s in ((-1, 1) if two else (0,)):
        for k in range(2): c = x + s * w * .5; q = w * (.3 if two else .6); wbox(W, c - q, c + q, z + h * (.1 + k * .48), z + h * (.46 + k * .48), .018, .025, m, .72)
    ball(*W(x + (.018 if two else w * .6), z + h * .5, .028), .009, 'gold', 1, 8); step and wbox(W, x - w * 1.5, x + w * 1.5, z - .03, z + .006, 0, .06, 'stone')
def band(cu, cv, a, b, z0, z1, m, o=.015): box(cu, cv, a + o, b + o, z0, z1, m)
def column(u, v, z0, z1, m='stone', r=.03, k='round'):
    h = z1 - z0
    if k == 'round': lathe(u, v, [(r * 1.5, z0), (r * 1.5, z0 + .025), (r * 1.15, z0 + .04), (r, z0 + .06), (r * .88, z1 - .07), (r * 1.05, z1 - .06), (r * 1.1, z1 - .045), (r * 1.45, z1 - .03), (r * 1.5, z1)], m, 14)
    elif k == 'stone': box(u, v, r * 1.3, r * 1.3, z0, z0 + .04, m); cyl(u, v, r * .95, z0 + .04, z1 - .07, m, r * .85, 8); lathe(u, v, [(r * .9, z1 - .07), (r * 1.3, z1 - .05), (r, z1 - .04)], m, 8); box(u, v, r * 1.45, r * 1.45, z1 - .035, z1, m)
    else:  # Kandyan carved timber: square foot, waisted shaft, four-way bracket
        box(u, v, r * 1.35, r * 1.35, z0, z0 + .05, 'stone'); box(u, v, r, r, z0 + .05, z0 + h * .34, m); cyl(u, v, r * .8, z0 + h * .34, z0 + h * .42, m, r * .95, 8); box(u, v, r * .95, r * .95, z0 + h * .42, z0 + h * .56, m, .75); cyl(u, v, r * .95, z0 + h * .56, z0 + h * .64, m, r * .75, 8); box(u, v, r * .85, r * .85, z0 + h * .64, z1 - .05, m)
        frus(u, v, r * .9, r * .9, z1 - .06, r * 2.5, r * .8, z1 - .015, m); frus(u, v, r * .9, r * .9, z1 - .06, r * .8, r * 2.5, z1 - .015, m); box(u, v, r * 2.6, r * .7, z1 - .015, z1, m); box(u, v, r * .7, r * 2.6, z1 - .015, z1, m)
def colrow(cu, cv, a, b, z0, z1, n, nr, m, r=.03, k='round', back=False, skip=()):
    L = [(cu - a + 2 * a * i / (n - 1), cv + b) for i in range(n) if i not in skip] + [(cu + a, cv - b + 2 * b * i / (nr - 1)) for i in range(nr - 1)]
    if back: L += [(cu - a, cv - b + 2 * b * i / (nr - 1)) for i in range(nr - 1)] + [(cu - a + 2 * a * i / (n - 1), cv - b) for i in range(1, n - 1)]
    for u, v in L: column(u, v, z0, z1, m, r, k)
def rail(cu, cv, a, b, z, h=.09, m='white', n=0, sides='FR', gap=None, k='baluster'):
    """balustrade round the visible sides"""
    for f, A, e in (('F', a, b), ('R', b, a), ('B', a, -b), ('L', b, -a)):
        if f not in sides: continue
        W = onwall('F', cu, cv, e) if f in 'FB' else onwall('R', cu, cv, e); seg = [(-A, A)] if not (gap and f == gap[0]) else [(-A, gap[1] - gap[2]), (gap[1] + gap[2], A)]
        for x0, x1 in seg:
            wbox(W, x0, x1, z + h - .014, z + h, -.014, .014, m); wbox(W, x0, x1, z, z + .012, -.012, .012, m); q = max(2, round((x1 - x0) / (.045 if k == 'baluster' else .12)))
            for i in range(q + 1):
                x = x0 + (x1 - x0) * i / q; p = W(x, z, 0); lathe(p[0], p[1], [(.006, z), (.012, z + h * .3), (.005, z + h * .6), (.008, z + h)], m, 6) if k == 'baluster' else rod(p, W(x, z + h, 0), .006, m)
                if k == 'glass' and i < q: pane(W, [(x + .01, z + .02), (x + (x1 - x0) / q - .01, z + .02), (x + (x1 - x0) / q - .01, z + h - .02), (x + .01, z + h - .02)], -.002, .002, 'glass')
def steps(cu, cv, w, n, d, h, m='stone', side='F'):
    """cv (or cu) is the wall line the flight climbs to"""
    for i in range(n):
        if side == 'F': box(cu, cv + d * (n - i) * .5, w, d * (n - i) * .5, h * i, h * (i + 1), m)
        else: box(cu + d * (n - i) * .5, cv, d * (n - i) * .5, w, h * i, h * (i + 1), m)
def walls(cu, cv, a, b, z, h, m, nu, nv, st='wood', ar=False, w=.045, wh=.14, dr=None, shut=None, glow='win', zf=.36, bars=1):
    """four walls with windows on the two sides in view; dr = half width of the front door"""
    box(cu, cv, a, b, z, z + h, m)
    for f, A, e, n in (('F', a, b, nu), ('R', b, a, nv)):
        W = onwall(f, cu, cv, e)
        for i in range(n):
            x = -A + (i + .5) * 2 * A / n
            if dr and f == 'F' and abs(x) < dr * 2.2: continue
            window(W, x, z + h * zf, w, wh, st, ar, glow, shut, bars)
    if dr: door(onwall('F', cu, cv, b), 0, dr, min(h * .62, dr * 3.3), z, 'teak', 'dwood' if st != 'white' else 'white', ar)

# ------------------------------------------------------------ growing things and props
def leaves(u, v, z, r, m='leaf', n=150, s=.05, sq=.85, core=True):
    """a crown of real leaf blades over a dark heart"""
    core and ball(u, v, z, r * .8, m, sq, 12, .08, .3); V = []; F = []; S = []
    for i in range(n):
        a, h = random.uniform(0, 2 * pi), random.uniform(-.75, 1); q = math.sqrt(1 - h * h); d = Vector((q * math.cos(a), q * math.sin(a), h)); R = r * random.uniform(.8, 1.12); p = Vector((u, v, z)) + Vector((d.x * R, d.y * R, d.z * R * sq)); t = (d + Vector((random.uniform(-.8, .8), random.uniform(-.8, .8), random.uniform(-.9, .3)))).normalized(); w = t.cross(d); w = w.normalized() if w.length > .01 else Vector((1, 0, 0)); k = s * random.uniform(.7, 1.3); o = len(V)
        V += [tuple(p - t * k * .6), tuple(p + w * k * .38), tuple(p + t * k * .75), tuple(p - w * k * .38)]; F.append((o, o + 1, o + 2, o + 3)); S.append(max(0, min(1, .42 + h * .34 + random.uniform(-.2, .2))))
    add(V, F, m, False, S)
def tree(u, v, z=0, s=1, m='leaf', k=7, trunk='wood'):
    h = .42 * s; rod((u, v, z), (u + .02 * s, v, z + h * .6), .042 * s, trunk, 8, .03 * s); top = (u + .02 * s, v, z + h * .55)
    for i in range(k):
        a = i * 2 * pi / (k - 1) + random.uniform(-.25, .25); q = (.15 + .03 * random.random()) * s if i else 0; cu, cv, cz = u + q * math.cos(a), v + q * math.sin(a), z + (.5 + .09 * (i % 2) + (.17 if not i else 0)) * s; rod(top, (cu, cv, cz - .04 * s), .018 * s, trunk, 6, .01 * s); leaves(cu, cv, cz, (.16 if i else .2) * s, m, int(110 + 40 * s), .055 * max(.7, s))
def bush(u, v, r=.08, m='leaf', fl=None, z=0):
    leaves(u, v, z + r * .7, r, m, int(40 + 500 * r), .035)
    if fl: [ball(u + r * math.cos(a) * random.uniform(.5, 1), v + r * math.sin(a) * random.uniform(.5, 1), z + r * random.uniform(.8, 1.5), .014, fl, 1, 8) for a in [i * 1.1 for i in range(6)]]
def frond(p, a, L, dr, m='palm', w=.07):
    """one feathered leaf curving out from p"""
    d = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-d.y, d.x, 0)); V = []; F = []; S = []; n = 11; f = lambda t: Vector(p) + d * L * t * (1 - .12 * t) + Vector((0, 0, L * (dr[0] * t - dr[1] * t * t)))
    for i in range(n): rod(f(i / n), f((i + 1) / n), .006, m, 4, None, .7)
    for i in range(1, n * 2):
        t = i / (n * 2); c = f(t); nx = f(min(1, t + .05)); k = w * math.sin(pi * min(1, t * .85 + .14)) * 1.5
        for q in (-1, 1): o = len(V); tip = c + s * q * k + (nx - c).normalized() * k * .7 - Vector((0, 0, k * .42)); e = (nx - c).normalized() * .014; V += [tuple(c - e), tuple(c + e), tuple(tip)]; F.append((o, o + 1, o + 2)); S.append(random.uniform(.35, .95))
    add(V, F, m, False, S)
def palm(u, v, z=0, h=.95, s=1, lean=.1, nuts='orange', a0=0):
    P = [Vector((u + lean * t * t * math.cos(a0), v + lean * t * t * math.sin(a0), z + h * t)) for t in [i / 8 for i in range(9)]]
    for i in range(8): rod(P[i], P[i + 1], (.034 - .0015 * i) * s, 'lwood', 8, (.03 - .0015 * i) * s)
    for k in range(13): frond(P[-1], k * 2.4 + a0, .42 * s * random.uniform(.85, 1.1), (random.uniform(.15, .75), random.uniform(.65, 1.05)), 'palm', .075 * s)
    for k in range(5): a = k * 1.3; ball(P[-1].x + .04 * s * math.cos(a), P[-1].y + .04 * s * math.sin(a), P[-1].z - .03 * s, .028 * s, nuts, 1.15, 10)
def banana(u, v, h=.3, s=1, z=0, fruit=True):
    rod((u, v, z), (u, v, z + h), .032 * s, 'leaf2', 8, .022 * s)
    for q in range(7):
        a = q * 2.4 + h * 20; d = Vector((math.cos(a), math.sin(a), 0)); w = Vector((-d.y, d.x, 0)); V = []; F = []; S = []; L = .33 * s * random.uniform(.85, 1.1); up = random.uniform(.35, .8); n = 8
        for i in range(n + 1): t = i / n; c = Vector((u, v, z + h)) + d * L * t * (1 - .1 * t) + Vector((0, 0, L * (up * t * 1.6 - 1.35 * t * t))); k = .062 * s * math.sin(pi * min(1, .1 + t * .92)) ** .6 * (1 if i < n else .15); V += [tuple(c + w * k + Vector((0, 0, k * .5))), tuple(c), tuple(c - w * k + Vector((0, 0, k * .5)))]
        for i in range(n):
            for e in (0, 1): F.append((i * 3 + e, i * 3 + e + 1, i * 3 + e + 4, i * 3 + e + 3)); S.append(random.uniform(.35, .8))
        add(V, F, 'leaf2', False, S)
    if fruit:
        for i in range(3):
            for k in range(6): a = k * 1.05; ball(u + .05 * s + .022 * math.cos(a), v + .05 * s + .022 * math.sin(a), z + h - .03 - i * .035, .014 * s, 'yellow', 1.9, 8)
def grass(u, v, n=7, h=.07, m='leaf2', z=0):
    V = []; F = []; S = []
    for i in range(n): a = random.uniform(0, 6.28); x, y = u + random.uniform(-.03, .03), v + random.uniform(-.03, .03); k = h * random.uniform(.6, 1.2); o = len(V); V += [(x - .006 * math.sin(a), y + .006 * math.cos(a), z), (x + .006 * math.sin(a), y - .006 * math.cos(a), z), (x + math.cos(a) * k * .5, y + math.sin(a) * k * .5, z + k)]; F.append((o, o + 1, o + 2)); S.append(random.uniform(.3, .9))
    add(V, F, m, False, S)
def edge(cu, cv, a, b, n=26, stones=8, m='leaf2'):
    """tufts and pebbles along the worn edge of a yard"""
    for i in range(n):
        t = random.uniform(0, 2 * pi); k = 1 / max(abs(math.cos(t)), abs(math.sin(t))) ** .8; u, v = cu + a * k * math.cos(t) * random.uniform(.94, 1.1), cv + b * k * math.sin(t) * random.uniform(.94, 1.1); grass(u, v, random.randint(4, 9), random.uniform(.04, .085), m)
        if i < stones: rock(u + random.uniform(-.05, .05), v + random.uniform(-.05, .05), random.uniform(.012, .035))
def rock(u, v, r, m='stone', z=0): ball(u, v, z + r * .35, r, m, .75, 9, None, .55)
def pot(u, v, r=.04, m='brick', plant=None, z=0):
    lathe(u, v, [(r * .6, z), (r * 1.05, z + r * .8), (r * .95, z + r * 1.4), (r * .6, z + r * 1.8), (r * .75, z + r * 2)], 'polr' if m == 'brick' else m, 14)
    if plant: bush(u, v, r * 1.3, plant, None, z + r * 1.8)
def jar(u, v, r=.045, z=0): lathe(u, v, [(r * .5, z), (r, z + r * .9), (r * .9, z + r * 1.5), (r * .45, z + r * 1.9), (r * .6, z + r * 2.15)], 'clay', 14)
def sack(u, v, r=.05, m='cloth', z=0): lathe(u, v, [(r * .8, z), (r * 1.05, z + r * .7), (r * .8, z + r * 1.5), (r * .25, z + r * 1.8), (r * .4, z + r * 2.1)], m, 12, True, .85)
def crate(u, v, s=.06, z=0, m='lwood', r=0):
    with at(u, v, z, r):
        box(0, 0, s, s, 0, s * 1.5, m)
        for a, b in ((-1, -1), (-1, 1), (1, -1), (1, 1)): box(a * s, b * s, .008, .008, 0, s * 1.5, 'wood')
        for k in (.12, .75, 1.38): box(0, 0, s + .006, s + .006, s * k - .006, s * k + .006, 'wood')
def barrel(u, v, r=.05, h=.13, m='teak', z=0):
    lathe(u, v, [(r * .82, z), (r, z + h * .5), (r * .82, z + h)], m, 14); [ring(u, v, z + h * t, r * k, .004, 'dark', 14) for t, k in ((.2, .93), (.8, .93))]
def basket(u, v, r=.05, fill='orange', z=0):
    lathe(u, v, [(r * .7, z), (r, z + r * .8), (r * .85, z + r * .8)], 'lwood', 14); ring(u, v, z + r * .8, r, .006, 'wood', 14); [ball(u + r * .5 * math.cos(a), v + r * .5 * math.sin(a), z + r * .85, r * .34, fill, 1, 8) for a in [i * 1.05 for i in range(6)]]; ball(u, v, z + r * 1.05, r * .34, fill, 1, 8)
def logs(u, v, n=4, L=.2, r=.025, along='u', m='wood'):
    for j in range(n):
        for i in range(n - j): x = (i - (n - j - 1) / 2) * r * 2; z = r + j * r * 1.75; p, q = ((u - L, v + x, z), (u + L, v + x, z)) if along == 'u' else ((u + x, v - L, z), (u + x, v + L, z)); rod(p, q, r, m, 8); e = Vector(q); d = (Vector(q) - Vector(p)).normalized(); rod(q, e + d * .003, r * .85, 'lwood', 8)
def bench(u, v, w=.12, r=0, m='teak'):
    with at(u, v, 0, r): box(0, 0, w, .03, .06, .07, m); [box(s * w * .8, 0, .01, .025, 0, .06, m) for s in (-1, 1)]
def lamp(u, v, h=.38, st='anc'):
    if st in ('anc', 'pol'): column(u, v, 0, h * .6, 'stone', .022, 'stone'); lathe(u, v, [(.01, h * .6), (.045, h * .66), (.04, h * .7)], 'polr', 12); lathe(u, v, [(.022, h * .69), (.026, h * .75), (.002, h * .92)], 'lamp', 8)
    elif st == 'kan': lathe(u, v, [(.035, 0), (.04, .02), (.012, .05), (.018, h * .4), (.012, h * .6), (.016, h * .8)], 'gold', 10); lathe(u, v, [(.006, h * .78), (.04, h * .82), (.035, h * .84)], 'gold', 12); ball(u, v, h * .9, .02, 'lamp', 1.6, 8)
    elif st == 'col': lathe(u, v, [(.03, 0), (.028, .04), (.012, .07), (.009, h), (.02, h + .01)], 'dark', 8); frus(u, v, .022, .022, h + .01, .034, .034, h + .07, 'lamp'); frus(u, v, .042, .042, h + .07, .006, .006, h + .11, 'dark')
    elif st == 'mod': rod((u, v, 0), (u, v, h * 1.15), .009, 'steel'); rod((u, v, h * 1.15), (u + .07, v + .03, h * 1.2), .007, 'steel'); box(u + .07, v + .03, .03, .014, h * 1.19, h * 1.215, 'lamp')
    else: lathe(u, v, [(.03, 0), (.014, .05), (.01, h)], 'fwhite', 10); ball(u, v, h + .025, .026, 'cyan', 1, 10)
def well(u, v, r=.11):
    for i in range(14): a = i * 2 * pi / 14; [ball(u + r * math.cos(a + k * .22), v + r * math.sin(a + k * .22), .025 + k * .04, .03, 'stone', .8, 8, None, .35) for k in range(3)]
    cyl(u, v, r * .85, .05, .07, 'water'); [rod((u + s * r * 1.1, v, 0), (u + s * r * 1.1, v, .34), .013, 'wood') for s in (-1, 1)]; rod((u - r * 1.3, v, .32), (u + r * 1.3, v, .32), .016, 'wood'); rod((u, v, .32), (u, v, .16), .004, 'rope'); lathe(u, v, [(.02, .1), (.03, .16)], 'lwood', 10)
def cart(u, v, r=0, load='straw'):
    with at(u, v, 0, r):
        box(0, 0, .16, .08, .1, .115, 'lwood'); [rod((-.16, s * .08, .11), (.34, s * .03, .1), .01, 'wood') for s in (-1, 1)]; rod((.34, -.08, .1), (.34, .08, .1), .011, 'wood')
        for s in (-1, 1):
            for k in range(16): a, a1 = k * pi / 8, (k + 1) * pi / 8; rod((.09 * math.cos(a), s * .1, .09 + .09 * math.sin(a)), (.09 * math.cos(a1), s * .1, .09 + .09 * math.sin(a1)), .011, 'wood', 6); k % 2 or rod((0, s * .1, .09), (.085 * math.cos(a), s * .1, .09 + .085 * math.sin(a)), .006, 'wood', 4)
            ball(0, s * .1, .09, .02, 'dwood', 1, 8)
        if load == 'straw': leaves(0, 0, .17, .11, 'straw', 160, .06, .6)
        elif load: [sack(x, y, .042, load, .115) for x in (-.09, .0, .09) for y in (-.035, .035)]
def fence(P, h=.2, m='wood', rails=(.35, .8), step=.16, r=.014, close=False):
    for (u0, v0), (u1, v1) in zip(P, P[1:]):
        L = math.hypot(u1 - u0, v1 - v0); n = max(1, round(L / step))
        for i in range(n + 1): t = i / n; j = random.uniform(-.008, .008); rod((u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, 0), (u0 + (u1 - u0) * t + j, v0 + (v1 - v0) * t + j, h * random.uniform(.94, 1.06)), r, m, 6)
        for k in rails: beam((u0, v0, h * k), (u1, v1, h * k), r * .55, r * .95, m)
def moonstone(u, v, r, z=0):
    for i, (q, m) in enumerate(((1, 'stone'), (.82, 'dstone'), (.64, 'stone'), (.44, 'dstone'), (.26, 'stone'))): slab([(u + r * q * math.cos(a), v + r * q * math.sin(a)) for a in [pi * k / 20 for k in range(21)]], z, z + .012 + i * .006, m)
    for k in range(9): a = pi * (k + .5) / 9; ball(u + r * .9 * math.cos(a), v + r * .9 * math.sin(a), z + .016, .012, 'stone', .8, 6)
def guard(u, v, z=0, h=.2): slab([(u + .045 * math.cos(a), v + .012 * math.sin(a)) for a in [k * pi / 4 for k in range(8)]], z, z + h * .7, 'stone'); ball(u, v, z + h * .72, .045, 'stone', 1.1, 10)
def stupa(u, v, r, z=0, m='white'):
    box(u, v, r * 1.3, r * 1.3, z, z + r * .14, 'ashlar'); box(u, v, r * 1.22, r * 1.22, z + r * .14, z + r * .18, 'stone'); z += r * .18
    for i in range(3): lathe(u, v, [(r * (1.14 - i * .05), z + i * r * .07), (r * (1.15 - i * .05), z + (i + .7) * r * .07), (r * (1.1 - i * .05), z + (i + 1) * r * .07)], m, 48)
    z += r * .2; lathe(u, v, [(r * math.cos(a) * (1 + .07 * math.sin(a * 2)), z + r * .95 * math.sin(a)) for a in [pi / 2 * i / 18 for i in range(18)]] + [(.01, z + r * .95)], m, 56)
    t = z + r * .9; box(u, v, r * .22, r * .22, t, t + r * .22, m); [box(u, v, r * .25, r * .25, t + k, t + k + r * .03, 'stone') for k in (0, r * .2)]
    P = [(r * .15, t + r * .24)];
    for k in range(9): q = r * (.15 - .013 * k); P += [(q, t + r * (.26 + k * .07)), (q * .8, t + r * (.3 + k * .07))]
    lathe(u, v, P + [(r * .02, t + r * .95), (.003, t + r * 1.16)], 'gold', 20); return t + r * 1.16
