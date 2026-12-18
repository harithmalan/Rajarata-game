# The film of the intro, made from the game's own models.
# Run:  blender -b --factory-startup -P art/cine.py -- OUTDIR shot [first last] [w h samples]
# Shots: sea rock stupa war demon kandy train lotus spire. Frames go to OUTDIR/shot/0001.jpg ...
# art/cine.sh then joins them into public/cine/*.mp4
import bpy, math, sys, os, random, json
from mathutils import Vector, Matrix, noise
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
args = sys.argv[sys.argv.index('--') + 1:]
OUT, SHOT = args[0], args[1]
A, Z = (int(args[2]), int(args[3])) if len(args) > 3 else (1, 100)
RW, RH, SPP = (int(args[4]), int(args[5]), int(args[6])) if len(args) > 6 else (1280, 720, 40)
TMP = os.path.join(OUT, '_x')
argv0 = sys.argv[:]
sys.argv = ['x', '--', TMP, '__none__']
# people, animals and vehicles
US = {'__file__': os.path.join(HERE, 'units.py'), '__name__': 'units'}
exec(compile(open(os.path.join(HERE, 'units.py')).read().split('# ================================================================ rendering')[0], 'units.py', 'exec'), US)
import kit
# buildings, trees and rocks
BS = {'__file__': os.path.join(HERE, 'buildings.py'), '__name__': 'buildings'}
src = open(os.path.join(HERE, 'buildings.py')).read()
exec(compile(src, 'buildings.py', 'exec'), BS)
import bkit
from bkit import *
sys.argv = argv0
pi = math.pi
sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
OBJ.clear()
random.seed(5)
R = random.Random(9)

# ---------------------------------------------------------------- scene building
def proto(name, fn):
    """a model made once and placed many times"""
    clear()
    fn()
    flush(sc)
    col = bpy.data.collections.new(name)
    for o in OBJ:
        sc.collection.objects.unlink(o)
        col.objects.link(o)
        o.visible_shadow = True
    OBJ.clear(); ACC.clear(); PATCH.clear()
    return col


def put(col, x, y, z=0, r=0, s=1):
    o = bpy.data.objects.new(col.name, None)
    o.instance_type = 'COLLECTION'
    o.instance_collection = col
    o.location, o.rotation_euler = (x, y, z), (0, 0, r)
    o.scale = s if isinstance(s, tuple) else (s, s, s)
    sc.collection.objects.link(o)
    return o


def bld(f, st='anc'):
    return proto(f + st, lambda: BS[f](st))


TEAMC = ['#8f1d1d']


class Actor:
    """something alive: a list of poses, shown one after another"""
    cache = {}

    def __init__(s, kind, x=0, y=0, z=0, r=0, k=.3, names=('walk',), rate=10, ph=0):
        if (kind, names) not in Actor.cache:
            L = []
            S, N, F = US['J'][kind]
            for n, f in F:
                if n in names:
                    b = kit.B()
                    f(b)
                    L.append(b.mesh())
            Actor.cache[(kind, names)] = L
        s.L = Actor.cache[(kind, names)]
        s.o = bpy.data.objects.new(kind, s.L[0])
        sc.collection.objects.link(s.o)
        s.o.location, s.o.rotation_euler, s.o.scale = (x, y, z), (0, 0, r), (k, k, k)
        s.p, s.rate, s.ph = Vector((x, y, z)), rate, ph

    def at(s, t, i=None, p=None, r=None):
        s.o.data = s.L[(int(t * s.rate + s.ph) if i is None else i) % len(s.L)]
        if p is not None:
            s.o.location = p
        if r is not None:
            s.o.rotation_euler = (0, 0, r)


def nodes(m):
    return m.node_tree.nodes, m.node_tree.links


def flat(name, col, rough=.9, glow=0, alpha=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Alpha'].default_value = alpha
    if glow:
        b.inputs['Emission Color'].default_value = lin(col)
        b.inputs['Emission Strength'].default_value = glow
    return m


def terrain(h, size, n, c1, c2, c3=None, cx=0, cy=0):
    """rolling land: c1 and c2 mixed by noise, c3 on steep ground"""
    V, F = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = cx - size + 2 * size * i / n, cy - size + 2 * size * j / n
            V.append((x, y, h(x, y)))
    for j in range(n):
        for i in range(n):
            F.append((j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i))
    me = bpy.data.meshes.new('land')
    me.from_pydata(V, [], F)
    me.polygons.foreach_set('use_smooth', [True] * len(F))
    m = bpy.data.materials.new('land')
    m.use_nodes = True
    N, L = nodes(m)
    b = N['Principled BSDF']
    b.inputs['Roughness'].default_value = .95
    g = N.new('ShaderNodeNewGeometry')
    no = N.new('ShaderNodeTexNoise')
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 1.6, 10
    L.new(g.outputs['Position'], no.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value = .38, .62
    L.new(no.outputs[0], mr.inputs[0])
    mx = N.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    I = [i for i in mx.inputs if i.type == 'RGBA']
    I[0].default_value, I[1].default_value = lin(c1), lin(c2)
    L.new(mr.outputs[0], mx.inputs[0])
    out = [o for o in mx.outputs if o.type == 'RGBA'][0]
    if c3:
        sp = N.new('ShaderNodeSeparateXYZ')
        L.new(g.outputs['Normal'], sp.inputs[0])
        r2 = N.new('ShaderNodeMapRange')
        r2.inputs[1].default_value, r2.inputs[2].default_value = .84, .66
        L.new(sp.outputs[2], r2.inputs[0])
        m2 = N.new('ShaderNodeMix')
        m2.data_type = 'RGBA'
        J = [i for i in m2.inputs if i.type == 'RGBA']
        L.new(out, J[0])
        J[1].default_value = lin(c3)
        L.new(r2.outputs[0], m2.inputs[0])
        out = [o for o in m2.outputs if o.type == 'RGBA'][0]
    L.new(out, b.inputs['Base Color'])
    n2 = N.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = 14, 8
    L.new(g.outputs['Position'], n2.inputs['Vector'])
    bp = N.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .05
    L.new(n2.outputs[0], bp.inputs['Height'])
    L.new(bp.outputs[0], b.inputs['Normal'])
    me.materials.append(m)
    o = bpy.data.objects.new('land', me)
    sc.collection.objects.link(o)
    return o


WAVE = []


def water(z=0, size=200, col='#0d4454', bump=.25, scale=2.2, rough=.06):
    me = bpy.data.meshes.new('sea')
    me.from_pydata([(-size, -size, z), (size, -size, z), (size, size, z), (-size, size, z)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('sea')
    m.use_nodes = True
    N, L = nodes(m)
    b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .8
    g = N.new('ShaderNodeNewGeometry')
    mp = N.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1, 2.2, 1)
    L.new(g.outputs['Position'], mp.inputs[0])
    h = None
    for k, w in ((scale, 1), (scale * 3.4, .35), (scale * .3, 1.6)):
        no = N.new('ShaderNodeTexNoise')
        no.noise_dimensions = '4D'
        no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = k, 3
        L.new(mp.outputs[0], no.inputs['Vector'])
        WAVE.append(no)
        q = N.new('ShaderNodeMath')
        q.operation = 'MULTIPLY_ADD'
        L.new(no.outputs[0], q.inputs[0])
        q.inputs[1].default_value = w
        if h:
            L.new(h, q.inputs[2])
        else:
            q.inputs[2].default_value = 0
        h = q.outputs[0]
    bp = N.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = bump, .2
    L.new(h, bp.inputs['Height'])
    L.new(bp.outputs[0], b.inputs['Normal'])
    me.materials.append(m)
    o = bpy.data.objects.new('sea', me)
    sc.collection.objects.link(o)
    return o


def sky(sun, horizon, mid, zenith, glow, gk=1.0, power=1.0, clouds=.5, cloudc='#ffffff', stars=False):
    """a painted sky: three bands, the glow of the sun and thin clouds"""
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    N.clear()
    bg, out = N.new('ShaderNodeBackground'), N.new('ShaderNodeOutputWorld')
    L.new(bg.outputs[0], out.inputs[0])
    tc = N.new('ShaderNodeTexCoord')
    sp = N.new('ShaderNodeSeparateXYZ')
    L.new(tc.outputs['Generated'], sp.inputs[0])
    cr = N.new('ShaderNodeValToRGB')
    e = cr.color_ramp.elements
    e[0].position, e[0].color = 0, lin(horizon)
    e[1].position, e[1].color = .62, lin(zenith)
    q = e.new(.16)
    q.color = lin(mid)
    L.new(sp.outputs[2], cr.inputs[0])
    d = N.new('ShaderNodeVectorMath')
    d.operation = 'DOT_PRODUCT'
    L.new(tc.outputs['Generated'], d.inputs[0])
    d.inputs[1].default_value = Vector(sun).normalized()
    c = cr.outputs[0]
    # clouds, stretched towards the horizon
    dv = N.new('ShaderNodeMath')
    dv.operation = 'ADD'
    L.new(sp.outputs[2], dv.inputs[0])
    dv.inputs[1].default_value = .16
    vd = N.new('ShaderNodeVectorMath')
    vd.operation = 'DIVIDE'
    L.new(tc.outputs['Generated'], vd.inputs[0])
    L.new(dv.outputs[0], vd.inputs[1])
    no = N.new('ShaderNodeTexNoise')
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value, no.inputs['Roughness'].default_value = 1.1, 9, .6
    L.new(vd.outputs[0], no.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[4].default_value = .5, .78, clouds
    L.new(no.outputs[0], mr.inputs[0])
    mx = N.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    I = [i for i in mx.inputs if i.type == 'RGBA']
    L.new(mr.outputs[0], mx.inputs[0])
    L.new(c, I[0])
    I[1].default_value = lin(cloudc)
    c = [o for o in mx.outputs if o.type == 'RGBA'][0]
    for p, k in ((6, .55), (60, .9), (2600, 26)):
        pw = N.new('ShaderNodeMath')
        pw.operation = 'POWER'
        cl = N.new('ShaderNodeClamp')
        L.new(d.outputs['Value'], cl.inputs[0])
        L.new(cl.outputs[0], pw.inputs[0])
        pw.inputs[1].default_value = p
        a = N.new('ShaderNodeMix')
        a.data_type, a.blend_type = 'RGBA', 'ADD'
        J = [i for i in a.inputs if i.type == 'RGBA']
        s = N.new('ShaderNodeMath')
        s.operation = 'MULTIPLY'
        L.new(pw.outputs[0], s.inputs[0])
        s.inputs[1].default_value = k * gk
        a.clamp_factor = False
        L.new(s.outputs[0], a.inputs[0])
        L.new(c, J[0])
        J[1].default_value = lin(glow)
        c = [o for o in a.outputs if o.type == 'RGBA'][0]
    if stars:
        vo = N.new('ShaderNodeTexVoronoi')
        vo.inputs['Scale'].default_value = 190
        L.new(tc.outputs['Generated'], vo.inputs['Vector'])
        lt = N.new('ShaderNodeMapRange')
        lt.inputs[1].default_value, lt.inputs[2].default_value, lt.inputs[3].default_value, lt.inputs[4].default_value = .0, .09, 2.2, 0
        L.new(vo.outputs['Distance'], lt.inputs[0])
        a = N.new('ShaderNodeMix')
        a.data_type, a.blend_type, a.clamp_factor = 'RGBA', 'ADD', False
        J = [i for i in a.inputs if i.type == 'RGBA']
        L.new(lt.outputs[0], a.inputs[0])
        L.new(c, J[0])
        J[1].default_value = (.8, .9, 1, 1)
        c = [o for o in a.outputs if o.type == 'RGBA'][0]
    L.new(c, bg.inputs[0])
    bg.inputs[1].default_value = power


def sunlight(d, e, col, ang=.03):
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = e, lin(col)[:3], ang
    o = bpy.data.objects.new('sun', l)
    sc.collection.objects.link(o)
    o.rotation_euler = (-Vector(d)).to_track_quat('-Z', 'Y').to_euler()


def lampat(p, e, col, r=.3):
    l = bpy.data.lights.new('l', 'POINT')
    l.energy, l.color, l.shadow_soft_size = e, lin(col)[:3], r
    o = bpy.data.objects.new('l', l)
    sc.collection.objects.link(o)
    o.location = p
    return o


def mist(col, dens, fall=.0, lo=0, k=1.0):
    """air: everything melts into this colour with distance, sooner in the valleys"""
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        N, L = nodes(m)
        out = next((n for n in N if n.type == 'OUTPUT_MATERIAL'), None)
        if not out or not out.inputs[0].links or m.get('air') or m.name.startswith('puff'):
            continue
        m['air'] = 1
        s = out.inputs[0].links[0].from_socket
        cd, lp, g = N.new('ShaderNodeCameraData'), N.new('ShaderNodeLightPath'), N.new('ShaderNodeNewGeometry')
        sp = N.new('ShaderNodeSeparateXYZ')
        L.new(g.outputs['Position'], sp.inputs[0])

        def ma(op, a, b=None):
            q = N.new('ShaderNodeMath')
            q.operation = op
            for i, x in enumerate((a, b)):
                if x is None:
                    continue
                if isinstance(x, (int, float)):
                    q.inputs[i].default_value = x
                else:
                    L.new(x, q.inputs[i])
            return q.outputs[0]
        h = ma('EXPONENT', ma('MULTIPLY', ma('MAXIMUM', ma('SUBTRACT', sp.outputs[2], lo), 0), -fall))
        f = ma('SUBTRACT', 1, ma('EXPONENT', ma('MULTIPLY', ma('MULTIPLY', cd.outputs['View Distance'], -dens), h)))
        f = ma('MULTIPLY', ma('MULTIPLY', f, lp.outputs['Is Camera Ray']), k)
        em, mx = N.new('ShaderNodeEmission'), N.new('ShaderNodeMixShader')
        em.inputs[0].default_value = lin(col)
        L.new(f, mx.inputs[0])
        L.new(s, mx.inputs[1])
        L.new(em.outputs[0], mx.inputs[2])
        L.new(mx.outputs[0], out.inputs[0])


def night(on=1.0):
    for b, e, d in GLOW:
        b.inputs['Emission Strength'].default_value = d + (e - d) * on


def scatter(cols, n, where, s0=.8, s1=1.3, h=None, rr=None):
    rr = rr or R
    k = 0
    for _ in range(n * 12):
        if k >= n:
            break
        p = where()
        if p is None:
            continue
        x, y = p[:2]
        put(rr.choice(cols), x, y, (h(x, y) if h else 0) - .03, rr.uniform(0, 6.28), rr.uniform(s0, s1) * (p[2] if len(p) > 2 else 1))
        k += 1


def trees():
    L = []
    for i, (m, k) in enumerate((('leaf', 7), ('leaf2', 7), ('dleaf', 8), ('dleaf', 7))):
        def f(i=i, m=m, k=k):
            random.seed(100 + i)
            tree(0, 0, 0, 1.15, m, k)
        L.append(proto('tree%d' % i, f))
    return L


def palms():
    L = []
    for i in range(3):
        def f(i=i):
            random.seed(200 + i)
            palm(0, 0, 0, 1 + .18 * i, 1, (.14, .05, .2)[i], 'orange', i)
        L.append(proto('palm%d' % i, f))
    return L


def birds(n, c, spread, rr):
    """a flock: two bent wings that beat"""
    m = flat('bird', '#f4f1ea', .8)
    L = []
    for q in (-.5, 0, .5, .2):
        me = bpy.data.meshes.new('bird')
        me.from_pydata([(0, 0, 0), (.12, 0, 0), (.02, .16, .1 * q * 2), (.1, .16, .1 * q * 2), (.03, .34, .16 * q), (.02, -.16, .1 * q * 2), (.1, -.16, .1 * q * 2), (.03, -.34, .16 * q), (-.1, 0, 0), (.2, 0, .01)], [], [(0, 1, 3, 2), (2, 3, 4), (0, 5, 6, 1), (5, 7, 6), (8, 0, 1, 9)])
        me.materials.append(m)
        L.append(me)
    out = []
    for i in range(n):
        o = bpy.data.objects.new('bird', L[0])
        sc.collection.objects.link(o)
        out.append((o, Vector(c) + Vector((rr.uniform(-1, 1) * spread, rr.uniform(-1, 1) * spread, rr.uniform(-.4, .4) * spread * .5)), rr.uniform(0, 4), rr.uniform(.85, 1.15)))

    def fly(t, v, s=.5):
        for o, p, ph, k in out:
            o.data = L[int(t * 9 * k + ph) % 4]
            o.location = p + Vector(v) * t * k
            o.rotation_euler = (0, 0, math.atan2(v[1], v[0]))
            o.scale = (s, s, s)
    return fly


def puffs(n, col, alpha=.5):
    """dust or smoke: soft balls that grow and thin out"""
    m = bpy.data.materials.new('puff')
    m.use_nodes = True
    N, L = nodes(m)
    b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = 1
    lw = N.new('ShaderNodeLayerWeight')
    lw.inputs[0].default_value = .5
    oi = N.new('ShaderNodeObjectInfo')
    g = N.new('ShaderNodeNewGeometry')
    no = N.new('ShaderNodeTexNoise')
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 5, 4
    L.new(g.outputs['Position'], no.inputs['Vector'])

    def ma(op, a, c=None):
        q = N.new('ShaderNodeMath')
        q.operation = op
        for i, x in enumerate((a, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                q.inputs[i].default_value = x
            else:
                L.new(x, q.inputs[i])
        return q.outputs[0]
    f = ma('POWER', ma('SUBTRACT', 1, lw.outputs['Facing']), 2.2)
    L.new(ma('MULTIPLY', ma('MULTIPLY', f, oi.outputs['Alpha']), ma('MULTIPLY', no.outputs[0], alpha * 2)), b.inputs['Alpha'])
    me = bpy.data.meshes.new('puff')
    V, F = [], []
    for j in range(13):
        for i in range(20):
            a, c = 2 * pi * i / 20, pi * j / 12
            V.append((math.sin(c) * math.cos(a), math.sin(c) * math.sin(a), math.cos(c)))
    for j in range(12):
        for i in range(20):
            F.append((j * 20 + i, (j + 1) * 20 + i, (j + 1) * 20 + (i + 1) % 20, j * 20 + (i + 1) % 20))
    me.from_pydata(V, [], F)
    me.polygons.foreach_set('use_smooth', [True] * len(F))
    me.materials.append(m)
    L2 = []
    for i in range(n):
        o = bpy.data.objects.new('puff', me)
        o.visible_shadow = False
        sc.collection.objects.link(o)
        L2.append(o)
    return L2


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


cd = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cd)
sc.collection.objects.link(cam)
sc.camera = cam
cd.clip_end, cd.clip_start = 900, .01


def look(p, q, lens=35, focus=None, f=2.8, roll=0):
    p, q = Vector(p), Vector(q)
    cam.location = p
    cam.rotation_euler = ((q - p).to_track_quat('-Z', 'Y').to_matrix() @ Matrix.Rotation(roll, 3, 'Z')).to_euler()
    cd.lens = lens
    cd.dof.use_dof = focus is not None
    if focus is not None:
        cd.dof.focus_distance, cd.dof.aperture_fstop = focus, f


def mixv(a, b, t):
    return Vector(a).lerp(Vector(b), t)


def land(amp, sc_, flat_r=0, base=0, seed=0):
    def h(x, y):
        v = noise.noise(Vector((x * sc_ + seed, y * sc_, seed))) + .45 * noise.noise(Vector((x * sc_ * 2.3, y * sc_ * 2.3 + seed, 4))) + .16 * noise.noise(Vector((x * sc_ * 6, y * sc_ * 6, 9)))
        d = math.hypot(x, y)
        k = 1 if not flat_r else smooth((d - flat_r) / (flat_r * 1.2))
        return base + amp * v * k
    return h


FR = 24.0
tick = None

# ================================================================ the shots
if SHOT == 'sea':
    sun = (-.16, 1, .1)
    sky(sun, '#ffb27a', '#f2a17c', '#4c6f9e', '#ffd08a', 1.0, .9, .55, '#ffd9c0')
    sunlight(sun, 3.2, '#ffb070')
    water(0, 260, '#0c3d4c', .34, 1.5, .08)

    def h(x, y):
        d = math.hypot((x + 14) / 3.2, (y - 62) / 1.0)
        return 6.5 * math.exp(-(d / 12) ** 2) * (1 + .5 * noise.noise(Vector((x * .12, y * .12, 3)))) + 10 * math.exp(-((x + 30) / 9) ** 2 - ((y - 74) / 8) ** 2) + 7.5 * math.exp(-((x - 8) / 10) ** 2 - ((y - 80) / 8) ** 2) - .7 + .12 * noise.noise(Vector((x * .5, y * .5, 1)))
    terrain(h, 60, 160, '#2d5a2c', '#4b7a35', '#75624a', -14, 66)
    P, T = palms(), trees()

    def w():
        x, y = R.uniform(-54, 30), R.uniform(44, 62)
        return (x, y, R.uniform(.9, 1.4)) if .05 < h(x, y) < 1.2 else None
    scatter(P, 150, w, 1.1, 1.8, h)

    def w2():
        x, y = R.uniform(-54, 30), R.uniform(46, 74)
        return (x, y) if h(x, y) > .9 else None
    scatter(T, 420, w2, 1, 1.9, h)
    B_ = [Actor('boat1', x, y, 0, r, k, ('idle', 'fish'), 2, i) for i, (x, y, r, k) in enumerate(((1.6, 9, 2.5, .62), (-4.5, 17, 2.9, .62), (5.5, 22, 2.4, .62), (-10, 30, 2.8, .62)))]
    S_ = [Actor('stilt', x, y, -.25, r, .62, ('idle',), 2, i) for i, (x, y, r) in enumerate(((-1.9, 5.2, -.5), (-2.7, 6.6, .4), (-1.15, 6.9, -1.0)))]
    fly = birds(16, (-4, 26, 4.6), 4, R)
    mist('#f6b184', .0115, .1)

    def tick(t, T_):
        for i, b in enumerate(B_):
            b.at(t, None, b.p + Vector((-.16 * t, .05 * t, .04 * math.sin(t * 1.6 + i * 2))))
        for s in S_:
            s.at(t)
        fly(t, (1.6, .5, .12), .7)
        look(mixv((.9, 0, 1.0), (-.1, 1.5, 1.35), T_), mixv((-.9, 12, 1.2), (-1.6, 22, 2.2), T_), 32, 7, 4)

elif SHOT in ('rock', 'poster'):
    sun = (-1, .35, .24)
    sky(sun, '#ffd3a0', '#e9b48c', '#5f8fc0', '#ffcf8f', .9, .85, .6, '#ffe6cf')
    sunlight(sun, 4.6, '#ffc68a')
    h0 = land(2.4, .06, 7, 0, 3)

    def h(x, y):
        d = math.hypot(x, y)
        return h0(x, y) + 9 * smooth((d - 46) / 40) * (1 + .6 * noise.noise(Vector((x * .05, y * .05, 7))))
    terrain(h, 110, 220, '#24521f', '#467a28', '#6b5a40')
    g = put(bld('sigiriya'), 0, 0, .05, 0, 4)
    T, P = trees(), palms()

    def w():
        a, d = R.uniform(0, 6.28), 5.6 + 62 * R.random() ** 1.5
        return (d * math.cos(a), d * math.sin(a), 1 + d * .011)
    scatter(T, 2600, w, .75, 1.25, h)
    scatter(P, 160, lambda: (lambda a, d: (d * math.cos(a), d * math.sin(a)))(R.uniform(0, 6.28), R.uniform(5.2, 18)), .9, 1.5, h)
    fly = birds(22, (9, 6, 7.4), 4, R)
    mist('#f0c3a0', .0105, .2)

    def tick(t, T_):
        a = .42 + .34 * T_
        d = 26 - 5 * T_
        if SHOT == 'poster':
            a, d = .62, 22
        look((d * math.cos(a), d * math.sin(a), 4.4 + 5.2 * (T_ if SHOT == 'rock' else .55)), (0, 0, 5.4 - .5 * T_), 34)
        fly(t, (-1.5, -.9, .1), .8)

elif SHOT == 'stupa':
    sun = (-.8, .75, .42)
    sky(sun, '#ffe9c8', '#bcd9ea', '#3f86c9', '#fff0cc', .6, .95, .75, '#ffffff')
    sunlight(sun, 4.4, '#ffe2b4')

    def h(x, y):  # a lake in front of the city
        return -.5 * smooth((-y - 1) / 1.6) + (.25 + .5 * noise.noise(Vector((x * .07, y * .07, 2)))) * smooth((y - 9) / 14) * 3 + .05 * noise.noise(Vector((x, y, 0)))
    terrain(h, 80, 200, '#6d9a3c', '#8fae4c', '#a98a5a', 0, 40)
    water(-.16, 90, '#1c5a63', .07, 2.6, .035)
    st = bld('d_stupa')
    put(st, 0, 7, .0, 0, 3.4)
    put(st, -13, 17, .1, .3, 2.2)
    put(st, 15, 24, .4, .3, 2.6)
    for f, x, y, s, r in (('palace', 7.5, 5.4, 1.15, pi), ('school', -7.2, 4.6, 1.0, pi), ('heal', -4.6, 1.5, 1, pi), ('house', 5.0, 1.6, 1, pi), ('house', 10.6, 2.4, 1, pi), ('store', -9.8, 2.2, 1, pi)):
        put(bld(f), x, y, .0, r, s)
    T, P = trees(), palms()
    scatter(T, 420, lambda: (lambda x, y: (x, y, 1.1) if abs(x) > 5.2 + (y > 10) * -2 or y > 13 else None)(R.uniform(-40, 40), R.uniform(2.6, 50)), .9, 1.6, h)
    scatter(P, 46, lambda: (lambda x: (x, R.uniform(.15, 1.4)) if abs(x) > 3 else None)(R.uniform(-22, 22)), 1, 1.5, h)
    W_ = [Actor('worker_%s%d' % ('mf'[i % 2], 1 + (i // 2) % 2), -4 + i * .86, .05 + .12 * (i % 3), -.02, 0, .33, ('carry',), 9, i * 1.7) for i in range(9)]
    fly = birds(14, (-6, 8, 4.6), 3, R)
    mist('#dfe6e2', .0062, .05)

    def tick(t, T_):
        for w_ in W_:
            w_.at(t, None, w_.p + Vector((.42 * t, 0, 0)), 0)
        fly(t, (1.4, -.3, .1), .6)
        look(mixv((-3.4, -7.4, .42), (-1.1, -6.2, .95), T_), mixv((-.8, 4, 1.5), (.2, 6, 2.5), T_), 30, 8.4, 5.6)

elif SHOT == 'war':
    sun = (-.5, 1, .13)
    sky(sun, '#ff9a4a', '#e0714a', '#3f3f6a', '#ffbf5f', 1.5, .8, .75, '#ffb080')
    sunlight(sun, 5.2, '#ff9a50'); sunlight((.4, -1, .6), .9, '#ffb48a', .3)
    h = land(1.1, .09, 9, 0, 11)
    terrain(h, 90, 180, '#7d6a38', '#a58747', '#6d5537', 0, 30)
    T = trees()
    scatter(T, 320, lambda: (R.uniform(-60, 60), R.uniform(26, 70), 1.3), 1, 1.9, h)
    L = []
    for i, (x, y, k) in enumerate(((0, 4.5, .62), (-2.3, 6.4, .62), (2.5, 6.8, .62), (-4.6, 9.4, .62), (4.8, 9.8, .62), (.3, 10.6, .62))):
        L.append((Actor('elephant1', x, y, 0, -pi / 2, k, ('walk',), 7, i * 1.3), .55))
    for i in range(54):
        kd = ('soldier1', 'soldier2', 'archer2', 'soldier2')[i % 4]
        x = (i % 9 - 4) * 1.12 + R.uniform(-.2, .2)
        y = 3.3 + (i // 9) * 1.25 + R.uniform(-.25, .25)
        if any(abs(x - a.p.x) < .62 and abs(y - a.p.y) < 1.1 for a, _ in L[:6]):
            continue
        L.append((Actor(kd, x, y, 0, -pi / 2, .42, ('walk',), 10, R.uniform(0, 6)), .58))
    for i in range(0):
        L.append((Actor('rider2', (-6.4, 6.4, -7.4, 7.3, -6.8, 7.0)[i], 4 + i * 1.1, 0, -pi / 2, .42, ('walk',), 12, i), .6))
    D = puffs(60, '#d99a5e', .2)
    DP = [(R.uniform(-8, 8), R.uniform(2.5, 14), R.uniform(0, 3), R.uniform(.5, 1.3)) for _ in D]
    mist('#e98a50', .022, .12)

    def tick(t, T_):
        for a, v in L:
            a.at(t, None, a.p + Vector((0, -v * t * 1.15, 0)))
        for o, (x, y, ph, s) in zip(D, DP):
            q = ((t + ph) % 3) / 3
            o.location = (x, y - .6 * t, .1 + q * .9)
            z = s * (.35 + q)
            o.scale = (z, z, z * .7)
            o.color = (1, 1, 1, math.sin(pi * q))
        look(mixv((1.9, -3.8, .34), (-.9, -2.9, .62), T_), mixv((0, 4, .95), (-.1, 4, 1.0), T_), 30, 6.6, 4)

elif SHOT == 'demon':
    sky((.4, 1, .5), '#16304a', '#0e1f38', '#050a18', '#9fc0ff', .16, .55, .35, '#2a3d5c', True)
    sunlight((.5, 1, .7), .5, '#8fb4ff', .02)
    h = land(.5, .16, 3.4, 0, 5)
    terrain(h, 40, 130, '#243a1e', '#3b3a22', '#3d3226')
    T = trees()
    scatter(T, 190, lambda: (lambda a, d: (d * math.cos(a), d * math.sin(a), 1.35) if not (a > 4.1 and a < 5.5 and d < 9) else None)(R.uniform(0, 6.28), R.uniform(3.4, 20)), 1, 1.8, h)
    put(proto('fire', lambda: ([rod((.3 * math.cos(a), .3 * math.sin(a), .02), (.04 * math.cos(a), .04 * math.sin(a), .3), .045, 'dwood') for a in [k * pi / 4 for k in range(8)]], [rock(.4 * math.cos(a), .4 * math.sin(a), .09, 'grock') for a in [k * pi / 6 for k in range(12)]])), 1.35, .5)
    put(bld('shrine'), -2.9, 2.4, 0, .5, 1.1)
    FL = [bpy.data.objects.new('f', me) for me in [None]]
    fm, fy = flat('fl1', '#ff3c00', .5, .8), flat('fl2', '#ff8a08', .5, 1.5)
    flames = []
    for i in range(13):
        b_ = []
        V, F = [], []
        for j in range(7):
            rr = .085 * math.sin(pi * (j / 6) ** .7) + .002
            for k in range(8):
                V.append((rr * math.cos(k * pi / 4), rr * math.sin(k * pi / 4), j / 6))
        for j in range(6):
            for k in range(8):
                F.append((j * 8 + k, j * 8 + (k + 1) % 8, j * 8 + 8 + (k + 1) % 8, j * 8 + 8 + k))
        me = bpy.data.meshes.new('fl')
        me.from_pydata(V, [], F)
        me.polygons.foreach_set('use_smooth', [True] * len(F))
        me.materials.append(fy if i % 3 == 0 else fm)
        o = bpy.data.objects.new('fl', me)
        o.visible_shadow = False
        sc.collection.objects.link(o)
        flames.append(o)
    fire = lampat((1.35, .5, .8), 120, '#ff7a2a', .25)
    glow2 = lampat((0, -.6, 1.2), 0, '#ff8a3a', .3)
    D_ = Actor('demon', 0, .1, 0, -pi / 2, .92, ('idle', 'walk', 'atk', 'atk2', 'atk3'))
    em = flat('ember', '#ff8a30', .5, 20)
    me = bpy.data.meshes.new('em')
    me.from_pydata([(0, 0, 1), (1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, -1)], [], [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)])
    me.materials.append(em)
    EM = []
    for i in range(70):
        o = bpy.data.objects.new('em', me)
        sc.collection.objects.link(o)
        EM.append((o, R.uniform(0, 6.28), R.uniform(.1, 1.8), R.uniform(0, 3), R.uniform(.5, 1.2)))
    night(1)
    mist('#14283c', .035, .1)
    # idle 0-3, walk 4-9, atk 10-15, atk2 16-22, atk3 23-28
    KEY = [(0, 4, 8), (1.15, 10, 7), (1.85, 14, 6), (2.1, 0, 4), (2.35, 23, 5), (2.6, 24, 0), (3.5, 25, 8), (3.7, 26, 5)]

    def tick(t, T_):
        k = [q for q in KEY if q[0] <= t][-1]
        nx = [q for q in KEY if q[0] > t]
        i = k[1] + int((t - k[0]) * k[2])
        if k[1] == 4:
            i = 4 + int((t - k[0]) * 8) % 6
        elif k[1] == 10:
            i = min(13, i)
        elif k[1] in (0, 23, 24, 14):
            i = {0: 0, 23: 23, 24: 24, 14: min(15, i)}[k[1]]
        elif k[1] == 16:
            i = min(22, i)
        elif k[1] == 25:
            i = min(27, i)
        elif k[1] == 26:
            i = 26 + int(t * 12) % 2
        D_.at(t, i, (0, 1.5 - 1.4 * smooth(t / 1.15), 0))
        fire.data.energy = 130 + 45 * math.sin(t * 23) * math.sin(t * 11)
        hot = i in (12, 13, 14, 24, 25, 26, 27)
        glow2.data.energy = 60 if hot else 8
        glow2.location = (0, -1.0, 1.0)
        for j, o in enumerate(flames):
            a = j * 2.4
            q = .5 + .5 * math.sin(t * (9 + j % 5) + j * 1.9)
            o.location = (1.35 + .13 * math.cos(a) * (j % 4) / 2, .5 + .13 * math.sin(a) * (j % 4) / 2, .05)
            o.scale = (1.4, 1.4, .45 + .5 * q * (1 - (j % 4) * .12))
            o.rotation_euler = (.12 * math.sin(t * 7 + j), .12 * math.cos(t * 6 + j), 0)
        for o, a, r, ph, s in EM:
            q = ((t * .55 * s + ph) % 3) / 3
            o.location = (1.1 + r * math.cos(a + t * .5) * (.3 + q), .3 + r * math.sin(a + t * .6) * (.3 + q), .2 + 3.2 * q)
            z = .012 * (1 - q) + .003
            o.scale = (z, z, z)
        look(mixv((-1.5, -4.1, .52), (.35, -3.2, .62), smooth(t / 4.2)), mixv((.1, .4, 1.05), (0, .2, 1.05), T_), 30, 3.6, 3.2, .02 * math.sin(t * 2))

elif SHOT == 'kandy':
    sky((-.5, 1, .35), '#3a4c78', '#22355f', '#0a1330', '#c9d8ff', .22, .8, .4, '#5a6a94', True)
    sunlight((-.6, .5, .8), .55, '#9db8ff', .02)

    def h(x, y):
        return -.5 * smooth((-y - .9) / 1.2) + 9 * smooth((y - 8) / 20) * (1 + .5 * noise.noise(Vector((x * .07, y * .07, 5)))) + .04 * noise.noise(Vector((x, y, 0)))
    terrain(h, 70, 180, '#2f5a30', '#46703a', '#5a4a34', 0, 36)
    water(-.14, 90, '#12283a', .06, 3, .03)
    put(bld('kpalace', 'kan'), .2, 3.0, .0, pi, 1.9)
    for f, x, y, r in (('palace', 6.6, 3.2, pi), ('house', 4.4, 1.2, pi), ('house', 9.2, 1.8, pi), ('market', -6.4, 2.8, pi), ('house', -4.4, 1.1, pi), ('school', -10, 3.6, pi), ('house', 12, 3.4, pi)):
        put(bld(f, 'kan'), x, y, 0, r, 1.1)
    T, P = trees(), palms()
    scatter(T, 560, lambda: (lambda x, y: (x, y, 1.3))(R.uniform(-40, 40), R.uniform(6.6, 34)), 1, 1.7, h)
    scatter(P, 30, lambda: (lambda x: (x, R.uniform(.3, 1.2)) if abs(x) > 4.8 else None)(R.uniform(-18, 18)), 1, 1.4, h)
    L = []
    for i in range(5):
        L.append(Actor('elephant1', 5.6 - i * 2.6, -.18, 0, pi, .44, ('walk',), 6, i * 1.4))
        for j in range(3):
            L.append(Actor('dancer', 6.5 - i * 2.6 + .28 * (j - 1), -.18 + .42 * (j - 1) + (.0 if j != 1 else .0), 0, pi, .3, ('idle',), 9, i + j * 2))
        lampat((6.5 - i * 2.6, -.5, .62), 5, '#ff9a40', .1)
    for x in range(-12, 13, 2):
        lampat((x, .55, .5), 3.2, '#ffb45a', .08)
        put(proto('lampk', lambda: lamp(0, 0, .5, 'kan')) if x == -12 else bpy.data.collections['lampk'], x, .55)
    night(1)
    mist('#26365c', .014, .06)

    def tick(t, T_):
        for a in L:
            a.at(t, None, a.p + Vector((-.34 * t, 0, 0)))
        look(mixv((4.4, -5.4, .5), (1.2, -5.0, .95), T_), mixv((1.6, 1.4, 1.0), (-.2, 2.2, 1.35), T_), 30, 5.6, 4)

elif SHOT == 'train':
    sun = (-.9, -.5, .5)
    sky(sun, '#f4efe0', '#c9dde6', '#5d9ad0', '#fff2d0', .5, 1, .8, '#ffffff')
    sunlight(sun, 4.2, '#ffe9c4')
    s = BS['ninearch']
    nb = src[src.index('def ninearch(st):'):src.index('def lotus(st):')]
    i0 = nb.index('    with at(-.35, 0, H + .088')
    i1 = nb.index('    [tree(u, v, 0, s, m) for', i0)
    tr = nb[i0:i1]
    ns = dict(BS)
    exec(nb[:i0] + '    bush(0, 1.6, .05)\n', ns)
    exec('def train(st):\n    H = -.088\n' + tr.replace('with at(-.35, 0,', 'with at(0, 0,'), ns)
    br = proto('bridge', lambda: ns['ninearch']('col'))
    trn = proto('train', lambda: ns['train']('col'))
    S = 3.0

    def h(x, y):  # valley below the bridge; the line runs along the x axis
        w = 1.15 * S
        a = smooth((abs(x) - w + .5) / 3.4) ** .6 * 1.12 * S * 1.02
        hill = 7 * smooth((abs(x) - 6) / 16) + 7 * smooth((y - 9) / 22)
        return a * smooth(1.15 - abs(y) / 7) + hill * (1 + .5 * noise.noise(Vector((x * .09, y * .09, 8)))) + .3 * noise.noise(Vector((x * .5, y * .5, 2))) * smooth((abs(y) - .7) / 1.5) - .1
    terrain(h, 70, 260, '#356f28', '#5f9433', '#5d7a3a', 0, 20)
    put(br, 0, 0, 0, pi / 2, S)
    tro = put(trn, 0, 0, 1.12 * S + .088 * S, pi / 2, S * .9)
    rail_ = proto('rail', lambda: (box(0, 0, 4, .16, -.03, .0, 'gravelb'), [box(0, sd * .065, 4, .007, .012, .028, 'dark') for sd in (-1, 1)], [box(-4 + i * .075, 0, .016, .13, 0, .012, 'dwood') for i in range(107)]))
    for x in (-1, 1):
        put(rail_, x * (1.45 + 4) * S, 0, 1.12 * S + .06 * S, pi / 2, S)
    T = trees()
    tb = proto('teab', lambda: [leaves(i * .15 - 1.2, 0, .05, .075, 'tealeaf', 40, .04) for i in range(17)])
    scatter(T, 620, lambda: (lambda x, y: (x, y, 1.2) if (abs(y) > 2.6 and (y > 0 or abs(x) > 3.4) and (y < 16 or R.random() < .5)) else None)(R.uniform(-34, 34), R.uniform(-9, 40)), 1, 1.7, h)
    for j in range(16):
        for i in range(9):
            x, y = -10 - i * 2.4, 3.5 + j * .42
            put(tb, x, y, h(x, y) - .02, pi / 2 + .06 * math.sin(i), 1)
    SM = puffs(26, '#f4f2ee', .5)
    mist('#dfe9ea', .0105, .2)

    def tick(t, T_):
        x = 6.6 - 3.1 * t
        tro.location = (x, 0, 1.12 * S + .088 * S)
        tro.rotation_euler = (0, 0, -pi / 2)
        for i, o in enumerate(SM):
            b0 = (i / len(SM)) * 2.6
            q = ((t + b0) % 2.6) / 2.6
            born = t - q * 2.6
            o.location = (6.6 - 3.1 * born - .62 * S * .9, .05 * math.sin(i) + q * .7, 1.2 * S + .34 * S + q * 1.5)
            z = .12 + .62 * q
            o.scale = (z, z, z)
            o.color = (1, 1, 1, (1 - q) ** 1.3)
        look(mixv((3.6, -9.2, 2.4), (1.2, -8.2, 3.4), T_), mixv((.8, 0, 3.0), (-.6, 0, 3.5), T_), 30)

elif SHOT == 'lotus':
    sky((.5, 1, .12), '#e07a6a', '#5d4a86', '#131a44', '#ff9a7a', .6, .7, .7, '#8a5a8a', True)
    sunlight((-.6, -.4, .8), .5, '#a8b8ff', .03)
    h = lambda x, y: -.5 * smooth((-y - .6) / .8)
    terrain(h, 60, 120, '#34423a', '#4b5750', None, 0, 44)
    water(-.12, 90, '#0f2236', .06, 3, .03)
    put(bld('lotus', 'mod'), 0, 4.2, 0, pi, 1.9)
    C = [bld(f, 'mod') for f in ('palace', 'house', 'hospital', 'market', 'school', 'house', 'store')]

    def tower_(i):
        def f():
            random.seed(i)
            a, b, hh = random.uniform(.4, .62), random.uniform(.35, .55), random.uniform(1.6, 4.6)
            box(0, 0, a, b, 0, hh, ('fdark', 'dark', 'fgrey')[i % 3])
            n = int(hh / .17)
            for k in range(n):
                box(0, 0, a + .012, b + .012, k * .17, k * .17 + .035, 'fgrey')
                for q in range(8):
                    if random.random() < .3:
                        u = -a + (q + .5) * a / 4
                        for W in (F_, R_):
                            pass
                        box(u, b + .003, a / 10, .004, k * .17 + .055, k * .17 + .14, 'lampw')
                        box(u, -b - .003, a / 10, .004, k * .17 + .055, k * .17 + .14, 'lampw')
                        box(a + .003, -b + (q + .5) * b / 4, .004, b / 10, k * .17 + .055, k * .17 + .14, 'lampw')
                        box(-a - .003, -b + (q + .5) * b / 4, .004, b / 10, k * .17 + .055, k * .17 + .14, 'lampw')
            box(0, 0, a * .4, b * .4, hh, hh + .2, 'grey')
            rod((0, 0, hh), (0, 0, hh + .6), .012, 'steel')
            ball(0, 0, hh + .62, .025, 'redl', 1, 8)
        return f
    F_ = R_ = None
    spec('lampw', '#ffdf9a', 'smooth', .5, 0, ('#ffb45a', .9, .2))
    TW = [proto('tw%d' % i, tower_(i)) for i in range(7)]
    for i in range(70):
        x, y = R.uniform(-26, 26), R.uniform(5, 34)
        if abs(x) < 2.4 and y < 8:
            continue
        put(TW[i % 7], x, y, 0, R.choice((0, pi / 2)), R.uniform(.7, 1.25) * (1 if y > 9 else .55))
    for i, (x, y) in enumerate(((-3.6, 1.6), (3.6, 1.5), (-6.2, 1.8), (6.4, 1.7), (-9, 1.8), (9.2, 1.9))):
        put(C[i], x, y, 0, pi, 1)
    P = palms()
    scatter(P, 34, lambda: (R.uniform(-16, 16), R.uniform(-.2, .25)), .7, 1.0)
    for x in range(-14, 15, 1):
        put(proto('lm', lambda: lamp(0, 0, .42, 'mod')) if x == -14 else bpy.data.collections['lm'], x, -.3)
        if x % 2 == 0:
            lampat((x, -.35, .45), 2.2, '#ffc47a', .06)
    lampat((0, 1.5, .6), 60, '#ff5ab0', .6)
    lampat((0, 6.5, 9), 14, '#7ab0ff', .6)
    HE = [Actor('heli5', 4.6 + i * 4.2, 2.6 + i * 2.4, 3.0 + i * 1.5, pi * .95, .34, ('idle',), 22, i) for i in range(2)]
    cars = [(Actor('truck5', R.uniform(-9, 9), .55 + .3 * (i % 2), .0, 0 if i % 2 else pi, .2, ('walk', 'idle'), 8, i), (1 if i % 2 else -1) * R.uniform(.8, 1.2)) for i in range(5)]
    night(1)
    mist('#8a5a88', .02, .06)

    def tick(t, T_):
        for i, a in enumerate(HE):
            a.at(t, None, a.p + Vector((-1.9 * t, .1 * t, .1 * math.sin(t * 2 + i))))
        for a, v in cars:
            a.at(t, None, a.p + Vector((v * t, 0, 0)))
        look(mixv((-3.8, -6.6, .45), (-2.0, -6.2, 1.4), T_), mixv((-.4, 3, 2.6), (0, 4, 4.2), T_), 24)

elif SHOT == 'spire':
    sun = (.35, 1, .16)
    sky(sun, '#ffd9a8', '#8fc0d8', '#2d5fa8', '#ffe2b0', 1.0, .9, .7, '#fff2e4')
    sunlight(sun, 3.6, '#ffd9a0')
    sunlight((-.8, -.6, .7), 1.2, '#bcdcff', .2)

    def h(x, y):
        return -.5 * smooth((-y - 1.4) / 1.0) + 8 * smooth((y - 24) / 26) * (1 + .5 * noise.noise(Vector((x * .06, y * .06, 1))))
    terrain(h, 80, 160, '#4f8f3c', '#7fb050', '#8a8f86', 0, 46)
    water(-.12, 120, '#1a6a7c', .08, 2.6, .04)
    put(bld('spire', 'fut'), 0, 5, 0, pi, 2.1)
    C = [bld(f, 'fut') for f in ('palace', 'house', 'hospital', 'market', 'school', 'stable', 'store', 'airfield', 'heal', 'barracks')]
    for i in range(64):
        x, y = R.uniform(-24, 24), R.uniform(1, 26)
        if abs(x) < 3.6 and y < 9 or abs(x) < 1.6:
            continue
        put(C[i % 10], x, y, 0, R.choice((0, pi / 2, pi)), 1.1 + (y > 8) * .6)
    T, P = trees(), palms()
    scatter(T, 340, lambda: (lambda x, y: (x, y) if abs(x) > 3.4 or y > 12 else None)(R.uniform(-34, 34), R.uniform(.2, 40)), .8, 1.3, h)
    scatter(P, 26, lambda: (R.uniform(-15, 15), R.uniform(-.9, -.2)), .9, 1.3)
    HE = [Actor('heli6', R.uniform(-9, 9), R.uniform(1, 7), R.uniform(2.2, 6.5), 0 if i % 2 else pi, .36, ('idle',), 22, i) for i in range(9)]
    TR_ = [Actor('truck6', -8 + i * 2.9, -.55 + .35 * (i % 2), 0, 0 if i % 2 else pi, .26, ('walk', 'idle'), 8, i) for i in range(6)]
    night(.4)
    mist('#e9d6c0', .009, .05)

    def tick(t, T_):
        for i, a in enumerate(HE):
            a.at(t, None, a.p + Vector(((1 if i % 2 else -1) * 1.3 * t, 0, .12 * math.sin(t * 2 + i))))
        for i, a in enumerate(TR_):
            a.at(t, None, a.p + Vector(((1 if i % 2 else -1) * 1.1 * t, 0, 0)))
        look(mixv((-2.2, -6.2, .5), (0, -8.8, 2.2), T_), mixv((0, 4, 2.6), (0, 5, 6.2), T_), mixv((24, 0, 0), (22, 0, 0), T_).x)

# the armies of the film wear a deep royal red
for k, m in list(kit._M.items()):
    if k[0] in ('team', 'teamd'):
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = lin('#a3221c' if k[0] == 'team' else '#6d1512')

# ================================================================ render
sc.render.engine = 'CYCLES'
sc.cycles.samples = SPP
sc.cycles.use_denoising = True
try:
    sc.cycles.denoiser = 'OPTIX'
except Exception:
    pass
sc.cycles.max_bounces, sc.cycles.transparent_max_bounces = 4, 48
sc.cycles.sample_clamp_indirect = 4
sc.render.use_persistent_data = True
sc.render.film_transparent = False
sc.view_settings.view_transform = 'Filmic' if SHOT == 'demon' else 'AgX'
try:
    sc.view_settings.look = 'High Contrast' if SHOT == 'demon' else 'AgX - Medium High Contrast'
except Exception:
    pass
sc.view_settings.exposure = {'demon': .9, 'kandy': 1.35, 'lotus': .6, 'spire': .1}.get(SHOT, .25)
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.image_settings.quality = 94
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RW, RH, 100
sc.render.use_motion_blur = False
FOLD = os.path.join(OUT, SHOT)
os.makedirs(FOLD, exist_ok=True)
STEP = int(args[7]) if len(args) > 7 else 1
import time
for f in range(A, Z + 1, STEP):
    p = os.path.join(FOLD, '%04d.jpg' % f)
    if STEP == 1 and os.path.exists(p) and os.path.getsize(p) > 5000:
        continue
    t = (f - 1) / FR
    for w_ in WAVE:
        w_.inputs['W'].default_value = t * .5
    tick(t, (f - 1) / 99)
    sc.render.filepath = p
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('DONE', SHOT, f, round(time.time() - t0, 1), flush=True)
