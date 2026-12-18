# Body, cloth, animal and machine parts used by art/units.py.
# Models are in metres. They face +X, +Y is their left side, +Z is up.
import bpy, math, random
from mathutils import Vector, Matrix, noise

V = Vector
PI = math.pi


def lin(h):
    h = h.lstrip('#')
    r = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        r.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return (*r, 1)


_M = {}


def mat(col, rough=.75, metal=0, glow=0, tex=0, scale=9, col2=None):
    """a colour, or 'team': pure magenta, which the packer turns into the team colour mask"""
    k = (col, rough, metal, glow, tex, scale, col2)
    if k in _M:
        return _M[k]
    m = bpy.data.materials.new('m' + str(len(_M)))
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    c = (1, 0, 1, 1) if col == 'team' else (.42, 0, .42, 1) if col == 'teamd' else lin(col)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if col in ('team', 'teamd'):
        b.inputs['Specular IOR Level'].default_value = 0
    if tex and col not in ('team', 'teamd'):
        tc, no, mx = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        no.inputs['Scale'].default_value = scale
        l.new(tc.outputs['Object'], no.inputs['Vector'])
        A = [i for i in mx.inputs if i.type == 'RGBA']
        A[0].default_value = tuple(x * (1 - tex) for x in c[:3]) + (1,)
        A[1].default_value = tuple(min(1, x * (1 + tex)) for x in c[:3]) + (1,)
        if col2:
            A[0].default_value, A[1].default_value = c, lin(col2)
            rp = n.new('ShaderNodeMapRange')
            rp.inputs[1].default_value, rp.inputs[2].default_value = .46, .54
            l.new(no.outputs[0], rp.inputs[0])
            l.new(rp.outputs[0], mx.inputs[0])
        else:
            l.new(no.outputs[0], mx.inputs[0])
        l.new([o for o in mx.outputs if o.type == 'RGBA'][0], b.inputs['Base Color'])
    if glow:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = glow
    _M[k] = m
    return m


SK = '#8a5230'  # skin
SKF = '#99603b'
HAIR = '#0f0c0b'
GOLD = ('#e0ac3a', .35, .6)
STEEL = ('#c3cad0', .3, .7)
IRON = ('#565c62', .45, .6)
BRONZE = ('#b57a35', .38, .7)
WOOD = ('#7d5430', .8, 0, 0, .25, 14)
DWOOD = ('#4e3320', .8, 0, 0, .2, 14)
CYAN = ('#3fe2ff', .3, 0, 1.6)
FW = ('#eef3f6', .3)
FG = ('#aebcc6', .35)


class B:
    """collects every part of one pose into one mesh"""

    def __init__(s):
        s.v, s.f, s.mi, s.ms, s.sm = [], [], [], [], []
        s.M = Matrix.Identity(4)
        s.stack = []

    def push(s, M):
        s.stack.append(s.M)
        s.M = s.M @ M

    def pop(s):
        s.M = s.stack.pop()

    def add(s, verts, faces, m, smooth=True):
        m = mat(*m) if isinstance(m, tuple) else mat(m)
        if m not in s.ms:
            s.ms.append(m)
        i, b = s.ms.index(m), len(s.v)
        s.v += [tuple(s.M @ V(p)) for p in verts]
        s.f += [tuple(q + b for q in f) for f in faces]
        s.mi += [i] * len(faces)
        s.sm += [smooth] * len(faces)

    def mesh(s):
        me = bpy.data.meshes.new('u')
        me.from_pydata(s.v, [], s.f)
        for m in s.ms:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', s.mi)
        me.polygons.foreach_set('use_smooth', s.sm)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        return me

    # ---- basic shapes
    def rings(s, R, m, smooth=True, cap=True):
        n = len(R[0])
        vs = [p for r in R for p in r]
        fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(R) - 1) for i in range(n)]
        if cap:
            fs += [tuple(range(n)), tuple(range((len(R) - 1) * n, len(R) * n))]
        s.add(vs, fs, m, smooth)

    def tube(s, P, r, m, n=10, cap=True, flat=1, up=None):
        P = [V(p) for p in P]
        if not isinstance(r, (list, tuple)):
            r = [r] * len(P)
        R = []
        u = V(up) if up else None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if u is None:
                u = V((0, 0, 1)) if abs(d.z) < .9 else V((1, 0, 0))
            a = (u - d * u.dot(d))
            a = a.normalized() if a.length > 1e-4 else d.orthogonal().normalized()
            b = d.cross(a)
            u = a
            R.append([p + a * math.cos(2 * PI * k / n) * r[i] * flat + b * math.sin(2 * PI * k / n) * r[i] for k in range(n)])
        s.rings(R, m, True, cap)

    def limb(s, a, b, r0, r1, m, bulge=.12, n=12):
        a, b = V(a), V(b)
        T = [-.0, .08, .3, .6, .92, 1]
        s.tube([a.lerp(b, t) for t in T], [(r0 + (r1 - r0) * t) * (1 + bulge * math.sin(PI * min(1, t * 1.25))) * (.8 if t in (0, 1) else 1) for t in T], m, n)
        s.ball(a, r0 * .93, m, n)
        s.ball(b, r1 * .985, m, n)

    def ball(s, c, r, m, n=14, R=None):
        c = V(c)
        r = V((r, r, r)) if not isinstance(r, (list, tuple)) else V(r)
        k = max(6, n // 2 + 1)
        L = []
        for j in range(k + 1):
            a = PI * max(.02, min(.98, j / k))
            ring = []
            for i in range(n):
                p = V((r.x * math.sin(a) * math.cos(2 * PI * i / n), r.y * math.sin(a) * math.sin(2 * PI * i / n), r.z * math.cos(a)))
                ring.append(c + (R @ p if R else p))
            L.append(ring)
        s.rings(L, m)

    def lathe(s, c, prof, m, n=24, sx=1, sy=1, R=None, smooth=True):
        c = V(c)
        L = []
        for r, z in prof:
            ring = []
            for i in range(n):
                p = V((r * sx * math.cos(2 * PI * i / n), r * sy * math.sin(2 * PI * i / n), z))
                ring.append(c + (R @ p if R else p))
            L.append(ring)
        s.rings(L, m, smooth)

    def box(s, c, h, m, R=None, top=1, bev=0):
        c = V(c)
        x, y, z = h
        if bev:
            # a box with rounded edges
            L = []
            for zz, k in ((-z, bev), (-z + bev, 0), (z - bev, 0), (z, bev)):
                t = 1 if zz < 0 else top
                X, Y, g = (x - k) * t, (y - k) * t, bev
                ring = [(X, -Y + g), (X, Y - g), (X - g, Y), (-X + g, Y), (-X, Y - g), (-X, -Y + g), (-X + g, -Y), (X - g, -Y)]
                L.append([c + (R @ V((a, b, zz)) if R else V((a, b, zz))) for a, b in ring])
            return s.rings(L, m, False)
        P = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * top, -y * top, z), (x * top, -y * top, z), (x * top, y * top, z), (-x * top, y * top, z)]
        s.add([c + (R @ V(p) if R else V(p)) for p in P], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, False)

    def prism(s, pts, y0, y1, m, smooth=False):
        """a side view (x, z) given thickness from y0 to y1"""
        n = len(pts)
        s.add([(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, smooth)

    def wheel(s, c, r, w, m, hub=None, n=22, spokes=0, ang=0, rim=None):
        c = V(c)
        R = Matrix.Rotation(PI / 2, 3, 'X')
        if spokes:
            L = []
            for i in range(n + 1):
                a = 2 * PI * i / n
                L.append(c + V((r * math.cos(a), 0, r * math.sin(a))))
            s.tube(L, [w] * len(L), m, 8, False)
            for k in range(spokes):
                a = ang + PI * k / spokes
                d = V((math.cos(a), 0, math.sin(a))) * r
                s.tube([c - d, c + d], w * .6, m, 6)
            s.lathe(c, [(r * .2, -w * 1.8), (r * .24, 0), (r * .2, w * 1.8)], hub or m, 12, R=R)
        else:
            s.lathe(c, [(r * .82, -w), (r, -w * .7), (r, w * .7), (r * .82, w)], m, n, R=R)
            s.lathe(c, [(r * .55, -w * 1.05), (r * .58, 0), (r * .55, w * 1.05)], hub or STEEL, n, R=R)


def ik(a, t, l1, l2, hint):
    a, t = V(a), V(t)
    d = t - a
    L = min(d.length, (l1 + l2) * .999)
    if L < 1e-4:
        L = 1e-4
    d = d.normalized()
    t = a + d * L
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0, l1 * l1 - x * x))
    e = V(hint)
    e = e - d * e.dot(d)
    e = e.normalized() if e.length > 1e-4 else V((0, 0, 1))
    return a + d * x + e * h, t


# ---------------------------------------------------------------- people
HIP = .9


def walk(t, run=0):
    """t goes 0..1 through one step cycle"""
    a = 2 * PI * t
    q = .27 + .12 * run

    def foot(b):
        return (q * math.cos(b), max(0, math.sin(b)) * (.13 + .1 * run))
    return dict(fl=foot(a), fr=foot(a + PI), bob=-.035 + .03 * math.cos(2 * a), sw=math.cos(a), tw=.12 * math.cos(a))


def person(b, P, D):
    """P: the pose, D: how this person looks"""
    sk = D.get('skin', SK)
    fem = D.get('fem')
    k = D.get('k', 1)
    skm = (sk, .6, 0, 0, .1, 6)
    fl, fr = P.get('fl', (.02, 0)), P.get('fr', (-.02, 0))
    lw = D.get('low', ('none',))
    if lw[0] == 'skirt' and lw[2] < .4 and not P.get('seat') and not P.get('free'):  # a long cloth allows short steps only
        st = .62 + max(0, lw[2] - .1)
        fl, fr = (fl[0] * st, fl[1] * .8), (fr[0] * st, fr[1] * .8)
    hz = HIP + P.get('bob', 0) - P.get('crouch', 0)
    seat = P.get('seat')
    wid = .105 if fem else .115
    # legs
    legs = []
    low = D.get('low', ('none',))
    lm = low[1] if low[0] == 'trouser' else skm
    for side, f in ((1, fl), (-1, fr)):
        hip = V((0, side * wid, hz))
        if seat:
            an = V((seat[0], side * seat[1], hz + seat[2]))
        else:
            an = V((f[0], side * (wid + .015 + P.get('wide', 0)), .085 + f[1]))
        kn, an = ik(hip, an, .44, .42, (1, side * (.1 if not seat else 1.2), 0))
        legs.append((hip, kn, an))
        w = 1.16 if low[0] == 'trouser' else 1
        b.limb(hip, kn, .095 * w, .066 * w, lm)
        b.limb(kn, an, .066 * w, .045 * w, lm, .25)
        pit = max(-.5, min(.6, -f[1] * 2.2)) if not seat else .2
        R = Matrix.Rotation(-pit, 3, 'Y')
        sh = D.get('shoes')
        b.ball(an + V((.065, 0, -.045)), (.13, .058, .05), sh or skm, 10, R)
        if sh and D.get('boots'):
            b.limb(kn.lerp(an, .45), an, .06, .058, sh, 0)
    # cloth round the legs
    if low[0] in ('skirt', 'loin'):
        cloth(b, legs, hz, low, P.get('fold', 0))
    # upper body leans and turns at the hips
    M = Matrix.Translation((0, 0, hz)) @ Matrix.Rotation(P.get('tw', 0), 4, 'Z') @ Matrix.Rotation(P.get('lean', .03), 4, 'Y') @ Matrix.Translation((0, 0, -HIP))
    b.push(M)
    T = [(.6, 0, .13, .185), (.84, .0, .105, .16), (.95, 0, .105, .155), (1.06, .0, .084 if fem else .094, .118 if fem else .15), (1.2, .012, .112, .145 if fem else .186), (1.32, .012, .118 if fem else .13, .168 if fem else .232), (1.42, 0, .09 if fem else .1, .15 if fem else .21), (1.475, 0, .06, .08)]

    def torso(z0, z1, g, m, smooth=True):
        L = []
        zs = [z0] + [t[0] for t in T if z0 < t[0] < z1] + [z1]
        for z in zs:
            for i in range(len(T) - 1):
                if T[i][0] <= z <= T[i + 1][0]:
                    u = (z - T[i][0]) / (T[i + 1][0] - T[i][0])
                    x, rx, ry = [T[i][q] * (1 - u) + T[i + 1][q] * u for q in (1, 2, 3)]
                    break
            L.append([V((x + (rx + g) * math.cos(2 * PI * q / 20), (ry + g) * math.sin(2 * PI * q / 20), z)) for q in range(20)])
        b.rings(L, m, smooth)
    top = D.get('top', ('none',))
    torso(.84, 1.475, 0, skm)
    if fem:
        for s in (-1, 1):
            b.ball((.085, s * .075, 1.27), (.06, .068, .06), top[1] if top[0] != 'none' else skm, 10)
    b.tube([(0, 0, 1.44), (.012, 0, 1.56)], [.062, .056], skm, 10)
    if top[0] == 'band':
        torso(1.16, 1.36, .012, top[1])
    elif top[0] in ('shirt', 'coat'):
        torso(top[3] if len(top) > 3 else .88, 1.47, .016, top[1])
    if D.get('vest'):
        torso(1.0, 1.43, .032, D['vest'])
    if D.get('belt'):
        torso(.92, .985, .03, D['belt'])
    if D.get('sash'):  # a strip across the chest
        sashes = [1] if not D.get('cross') else [1, -1]
        for s in sashes:
            for fb in (1, -1):
                q = [V((fb * (.128 + .012 * math.sin(PI * t)), s * (.15 - .3 * t), 1.43 - .46 * t)) for t in [i / 6 for i in range(7)]]
                b.tube(q, D.get('sashw', .034), D['sash'], 8, True, .45, (1, 0, 0))
    if D.get('shawl'):  # cloth hung over the left shoulder
        c = D['shawl']
        for fb, z1 in ((1, 1.1), (-1, 1.04)):
            b.tube([(0, .13, 1.475), (fb * .1, .14, 1.43), (fb * .145, .13, 1.3), (fb * .14, .125, z1)], [.06, .07, .075, .085], c, 10, True, .3, (1, 0, 0))
    if D.get('drape'):  # saree: round the body and over the shoulder
        c = D['drape']
        for fb in (1, -1):
            q = [V((fb * (.135 + .01 * math.sin(PI * t)), -.17 + .32 * t, .98 + .49 * t)) for t in [i / 6 for i in range(7)]]
            b.tube(q, [.06, .075, .085, .085, .08, .07, .05], c, 10, True, .35, (1, 0, 0))
    if D.get('beads'):
        for rr, zz in ((.075, 1.35), (.1, 1.28)) if D['beads'] == 2 else ((.085, 1.33),):
            for i in range(11):
                a = -1.5 + 3 * i / 10
                b.ball((.05 + rr * math.cos(a), rr * 1.15 * math.sin(a), 1.45 - (1.45 - zz) * max(0, math.cos(a))), .014, ('#d9b46a', .5) if i % 2 else ('#6b3a22', .6), 6)
    # arms
    hands = {}
    for s, key, dft in ((-1, 'hr', (.06 - .24 * P.get('sw', 0), -.27, .9)), (1, 'hl', (.06 + .24 * P.get('sw', 0), .27, .9))):
        sh = V((0, s * (.178 if fem else .242), 1.395))
        mu = .88 if fem else 1.18
        h = V(P.get(key) or dft)
        el, h = ik(sh, h, .285, .27, P.get('e' + key[1], (-1, s * .32, -.15)))
        sleeve = top[2] if top[0] in ('shirt', 'coat') else 0
        armc = top[1] if sleeve >= 2 else skm
        b.limb(sh, el, .057 * mu, .045 * mu, top[1] if sleeve else skm, .15)
        if sleeve == 1:
            b.limb(sh, sh.lerp(el, .62), .068, .066, top[1], 0)
        if D.get('puff'):
            b.ball(sh + V((0, s * .03, .0)), (.11, .1, .12), D['puff'], 12)
        b.limb(el, h, .045 * mu, .034 * mu, armc, .15)
        b.ball(h, (.043, .036, .05), D.get('glove', skm), 10)
        if D.get('armband'):
            b.tube([sh.lerp(el, .45), sh.lerp(el, .62)], .06, D['armband'], 10)
        if D.get('bangle'):
            b.tube([el.lerp(h, .78), el.lerp(h, .93)], .045, D['bangle'], 8)
        if D.get('pad'):
            b.ball(sh + V((0, s * .015, .025)), (.09, .085, .07), D['pad'], 12)
        hands[key] = h
    if D.get('bag'):
        b.ball((-.03, .235, .93), (.1, .055, .105), D['bag'], 12)
        b.tube([(-.03, .24, 1.02), (.06, .15, 1.2), (.06, -.02, 1.42), (-.02, -.12, 1.47)], .016, D.get('strap', D['bag']), 6)
        b.tube([(-.03, .24, 1.02), (-.12, .13, 1.2), (-.11, -.02, 1.4), (-.02, -.12, 1.47)], .016, D.get('strap', D['bag']), 6)
    if D.get('pack'):
        b.box((-.19, 0, 1.22), (.075, .14, .17), D['pack'], None, .9, .03)
    if D.get('quiver'):
        R = Matrix.Rotation(.5, 3, 'X')
        b.lathe((-.16, .02, 1.22), [(.05, -.2), (.06, .2)], ('#7a4a28', .7), 12, R=R)
        for i in range(5):
            q = R @ V((.025 * math.cos(i * 1.26), .025 * math.sin(i * 1.26), .2))
            b.tube([V((-.16, .02, 1.22)) + q, V((-.16, .02, 1.22)) + q + R @ V((0, 0, .1))], .012, '#f2ead8' if i % 2 else 'team', 5)
    if D.get('tank'):
        for s in (-1, 1):
            b.lathe((-.17, s * .06, 1.2), [(.02, -.17), (.05, -.14), (.05, .14), (.02, .17)], FG, 12)
        b.ball((-.21, 0, 1.28), .03, CYAN, 8)
    head(b, P, D, skm)
    for it in D.get('items', ()) if 'items' not in P else P['items']:
        it(b, hands, P, D)
    b.pop()


def cloth(b, legs, hz, low, fold):
    kind, col, hem = low[0], low[1], low[2]
    bands = low[3] if len(low) > 3 else ()
    n = 28 if len(low) < 6 else 48

    def at(z):
        q = []
        for hip, kn, an in legs:
            if z >= kn.z:
                t = (hip.z - z) / max(.001, hip.z - kn.z)
                p = hip.lerp(kn, t)
                r = .098 - .03 * t
            else:
                t = min(1, (kn.z - z) / max(.001, kn.z - an.z))
                p = kn.lerp(an, t)
                r = .075
            q.append((p, r))
        x0, x1 = min(p.x - r for p, r in q), max(p.x + r for p, r in q)
        return (x0 + x1) / 2, (x1 - x0) / 2, max(abs(p.y) + r for p, r in q)
    zt, N = hz + .08, 14 if len(low) < 6 else 26
    flare = low[4] if len(low) > 4 else .03
    patt = low[5] if len(low) > 5 else None

    def sq(v, e):
        return math.copysign(abs(v) ** e, v)
    if kind == 'skirt':
        L = []
        for j in range(N + 1):
            t = j / N
            z = zt + (hem - zt) * t
            cx, rx, ry = at(min(z, hz - .02))
            rx, ry = max(rx + .045, .115 + flare * t), max(ry + .04, .17 + flare * t)
            rp = .035 * t
            ex = 1 - .38 * min(1, t * 2.5)
            L.append([V((cx + rx * sq(math.cos(2 * PI * i / n), ex) * (1 + rp * math.sin(i * 2.7 + 1)), ry * sq(math.sin(2 * PI * i / n), ex) * (1 + rp * math.cos(i * 3.4)), z)) for i in range(n)])
        # bands of other colours along the hem or down the cloth
        cuts = [(0, N, col)]
        for t0, t1, m in bands:
            cuts.append((round(t0 * N), max(round(t0 * N) + 1, round(t1 * N)), m))
        for j in range(N):
            m = [c[2] for c in cuts if c[0] <= j < c[1]][-1]
            b.rings(L[j:j + 2], m, True, j in (0, N - 1))
            if patt:
                for i in range(n):
                    pm = patt((i + .5) / n, (j + .5) / N)
                    if pm:
                        o = [V((cx + (p.x - cx) * 1.03, p.y * 1.03, p.z)) for p in (L[j][i], L[j][(i + 1) % n], L[j + 1][(i + 1) % n], L[j + 1][i])]
                        b.add(o, [(0, 1, 2, 3)], pm)
    else:  # loin cloth: a band with a cloth in front and behind
        b.rings([[V((.125 * math.cos(a), .18 * math.sin(a), z)) for a in [2 * PI * i / n for i in range(n)]] for z in (hz + .07, hz - .05)], col)
        for s in (1, -1):
            cx, rx, ry = at(hem + .1)
            fx = s * (max(.13, s * cx + rx + .02))
            b.tube([(s * .115, 0, hz + .03), (s * .13, 0, hz - .12), ((s * .13 + fx) / 2, 0, (hz + hem) / 2 - .04), (fx, 0, hem)], [.1, .125, .13, .135], col, 12, True, .12, (1, 0, 0))


def head(b, P, D, skm):
    hs = D.get('hs', 1.32)
    fem = D.get('fem')
    b.push(Matrix.Translation((.012, 0, 1.53)) @ Matrix.Rotation(P.get('yaw', 0), 4, 'Z') @ Matrix.Rotation(P.get('nod', 0), 4, 'Y') @ Matrix.Scale(hs, 4))
    if D.get('mask'):
        D['mask'](b)
        b.pop()
        return
    helm = D.get('helm')
    if helm == 'visor':
        b.ball((0, 0, .1), (.118, .102, .128), FW, 18)
        b.ball((.03, 0, .105), (.1, .09, .06), CYAN, 16)
        b.tube([(-.11, 0, .12), (-.03, 0, .225), (.07, 0, .205)], .018, 'team', 8)
        b.pop()
        return
    b.ball((-.005, 0, .115), (.1, .082, .112), skm, 18)
    b.ball((.03, 0, .055), (.068, .062, .062), skm, 14)
    b.tube([(.088, 0, .125), (.112, 0, .085), (.092, 0, .076)], [.009, .019, .013], skm, 8)
    for s in (-1, 1):
        b.ball((.085, s * .037, .118), (.013, .019, .012), '#f6f1e8', 8)
        b.ball((.0955, s * .036, .117), (.006, .0095, .0105), '#1c120c', 8)
        b.tube([(.088, s * .015, .142), (.093, s * .038, .149), (.08, s * .06, .139)], [.005, .008, .004], HAIR, 6)
        b.ball((-.005, s * .086, .1), (.018, .01, .03), skm, 8)
    b.tube([(.083, -.022, .046), (.093, 0, .043), (.083, .022, .046)], [.005, .009, .005], '#7a352a' if not fem else '#a3423a', 6)
    if D.get('beard'):
        b.ball((.032, 0, .038), (.074, .07, .058), HAIR, 14)
        b.tube([(.085, -.034, .05), (.1, 0, .064), (.085, .034, .05)], [.007, .011, .007], HAIR, 6)
        b.ball((.093, 0, .045), (.012, .02, .007), '#7a352a', 8)
    elif D.get('mous'):
        b.tube([(.08, -.04, .05), (.1, 0, .065), (.08, .04, .05)], [.006, .011, .006], HAIR, 6)
        if D['mous'] == 2:
            b.ball((.075, 0, .012), (.022, .022, .026), HAIR, 8)
    h = D.get('hair', 'short')
    hc = (D.get('hairc', HAIR), .5, 0, 0, .25, 20)
    if h != 'none':
        b.ball((-.022, 0, .135), (.1, .093, .105), hc, 16)
        b.ball((.045, 0, .198), (.055, .066, .03), hc, 12)
    if h == 'long':
        rnd = random.Random(D.get('seed', 1))
        for i in range(34):
            a = PI * (.32 + 1.36 * i / 33)
            c, s_ = math.cos(a), math.sin(a)
            L = rnd.uniform(.19, .27)
            w = rnd.uniform(-.02, .02)
            b.tube([(c * .05 - .01, s_ * .05, .23), (c * .1 - .012, s_ * .098, .16), (c * .118 - .012 + w, s_ * .115, .06), (c * .122 - .014 - w, s_ * .128 + w, .18 - L), (c * .112 - .01 + w, s_ * .13 - w, .13 - L)], [.016, .026, .025, .02, .005], hc, 6)
    elif h == 'mane':  # a man's hair: swept back, ending at the nape
        rnd = random.Random(D.get('seed', 1))
        for i in range(22):
            a = PI * (.52 + .96 * i / 21)
            c, s_ = math.cos(a), math.sin(a)
            w = rnd.uniform(-.012, .012)
            b.tube([(c * .04, s_ * .05, .232), (c * .108 - .012, s_ * .096, .15), (c * .122 - .014 + w, s_ * .1, .06), (c * .128 - .02, s_ * .098 + w, .005 + w)], [.016, .026, .024, .005], hc, 6)
    elif h == 'bun':
        b.ball((-.125, 0, .1), (.052, .058, .055), hc, 12)
        if D.get('flower'):
            for q in range(5):
                b.ball((-.13, .05 + .0 * q, .13), (.02, .025, .025), D['flower'], 7)
    elif h == 'top':
        b.ball((-.02, 0, .262), (.042, .042, .05), hc, 12)
        b.tube([(-.02, 0, .225), (-.02, 0, .238)], .04, GOLD, 10)
        for i in range(12):
            a = PI * (.45 + 1.1 * i / 11)
            b.tube([(math.cos(a) * .09, math.sin(a) * .09, .14), (math.cos(a) * .112, math.sin(a) * .108, .03)], [.028, .01], hc, 6)
    elif h == 'tail':
        b.tube([(-.1, 0, .16), (-.16, 0, .1), (-.15, 0, -.04)], [.03, .034, .01], hc, 8)
    t = D.get('hat')
    if t:
        hat(b, t, D.get('hatc', 'team'))
    b.pop()


def hat(b, t, c):
    if t == 'turban':
        for i in range(4):
            a = i * .8
            L = [(-.01 + .1 * math.cos(q), .094 * math.sin(q), .165 + .02 * i + .018 * math.sin(q + a)) for q in [2 * PI * j / 14 for j in range(15)]]
            b.tube(L, .027, c, 8, False)
        b.ball((-.01, 0, .205), (.088, .084, .055), c, 14)
    elif t == 'band':
        b.tube([(-.01 + .105 * math.cos(q), .098 * math.sin(q), .165) for q in [2 * PI * j / 16 for j in range(17)]], .015, c, 6, False)
    elif t == 'straw':
        b.lathe((0, 0, .155), [(.235, .0), (.2, .02), (.105, .04), (.085, .1), (.03, .13), (.002, .135)], ('#dcbf74', .85, 0, 0, .25, 30), 26)
        b.tube([(.108 * math.cos(q), .108 * math.sin(q), .2) for q in [2 * PI * j / 16 for j in range(17)]], .012, c, 6, False)
    elif t == 'hard':
        b.lathe((0, 0, .13), [(.118, 0), (.112, .05), (.085, .1), (.04, .125), (.002, .13)], c, 22)
        b.ball((.08, 0, .135), (.085, .08, .012), c, 14)
        b.tube([(-.1, 0, .17), (0, 0, .27), (.09, 0, .18)], .014, c, 8)
    elif t == 'helmet':
        b.lathe((-.005, 0, .1), [(.13, 0), (.128, .05), (.108, .11), (.06, .15), (.002, .16)], c, 22)
    elif t == 'beret':
        b.ball((-.02, .012, .215), (.125, .125, .04), c, 16, Matrix.Rotation(.2, 3, 'X'))
        b.tube([(.098 * math.cos(q), .092 * math.sin(q), .185) for q in [2 * PI * j / 16 for j in range(17)]], .013, '#22201c', 6, False)
        b.ball((.09, .03, .205), (.012, .02, .02), GOLD, 8)
    elif t == 'kepi':
        b.lathe((0, 0, .15), [(.108, 0), (.104, .08), (.1, .105), (.002, .11)], c, 20)
        b.ball((.1, 0, .155), (.06, .065, .009), '#17130f', 12)
        b.tube([(.11 * math.cos(q), .11 * math.sin(q), .168) for q in [2 * PI * j / 16 for j in range(17)]], .01, GOLD, 6, False)
    elif t == 'shako':  # the tall cap of the Kandyan guard
        b.lathe((0, 0, .14), [(.112, 0), (.1, .03), (.092, .15), (.11, .2), (.002, .215)], c, 20)
        b.tube([(.112 * math.cos(q), .112 * math.sin(q), .16) for q in [2 * PI * j / 16 for j in range(17)]], .018, GOLD, 8, False)
        b.ball((0, 0, .365), .022, GOLD, 8)
    elif t == 'cone':  # bronze helmet
        b.lathe((-.005, 0, .12), [(.118, 0), (.115, .05), (.085, .11), (.03, .16), (.012, .22), (.002, .25)], c, 20)
        b.tube([(.118 * math.cos(q), .112 * math.sin(q), .13) for q in [2 * PI * j / 16 for j in range(17)]], .013, GOLD, 6, False)
    elif t == 'crown':  # a king's crown: rings of gold, points and stones
        b.lathe((-.005, 0, .14), [(.112, 0), (.12, .015), (.112, .05), (.104, .06)], GOLD, 24)
        b.lathe((-.005, 0, .18), [(.098, 0), (.085, .07), (.066, .12), (.06, .13), (.05, .18), (.022, .22), (.012, .28), (.002, .31)], GOLD, 24)
        for z, r in ((.255, .084), (.305, .06)):
            b.tube([(-.005 + r * math.cos(q), r * math.sin(q), z) for q in [2 * PI * j / 16 for j in range(17)]], .011, ('#c01f2e', .35), 7, False)
        for j in range(9):
            q = j * 2 * PI / 9
            d = V((math.cos(q), math.sin(q), 0))
            b.tube([d * .112 + V((0, 0, .17)), d * .13 + V((0, 0, .22)), d * .122 + V((0, 0, .285))], [.03, .026, .002], GOLD, 7)
            b.ball(d * .12 + V((0, 0, .165)), .014, ('#e02a55', .15, 0, .3) if j % 2 else ('#2a6fe8', .15, 0, .3), 7)
    elif t == 'four':  # the four-cornered cap of a Kandyan chief
        L = []
        for r, z in ((.1, .13), (.11, .17), (.15, .2), (.155, .225), (.09, .27), (.004, .285)):
            L.append([V((r * (1 + .16 * math.cos(4 * q)) * math.cos(q), r * (1 + .16 * math.cos(4 * q)) * math.sin(q), z)) for q in [2 * PI * j / 32 for j in range(32)]])
        b.rings(L[:2], GOLD, True, True)
        b.rings(L[1:4], c, True, False)
        b.rings(L[3:], ('#7a1f2a', .6), True, True)
        for j in range(8):
            q = j * PI / 4
            b.ball((.152 * (1 + .1 * math.cos(4 * q)) * math.cos(q), .152 * (1 + .1 * math.cos(4 * q)) * math.sin(q), .212), .016, GOLD, 7)
        b.tube([(0, 0, .28), (0, 0, .35)], .008, GOLD, 6)
        b.ball((0, 0, .36), .024, ('#e05a3a', .3), 8)
        for j in range(6):
            q = j * PI / 3
            b.ball((.034 * math.cos(q), .034 * math.sin(q), .36), .012, GOLD, 6)


# ---------------------------------------------------------------- things people hold
def stick(b, a, c, r, m):
    b.tube([a, c], r, m, 8)


def along(h, d, t):
    return V(h) + V(d).normalized() * t


def axe(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.2, 0, 1))).normalized()
    a, t = along(h, d, -.22), along(h, d, .5)
    stick(b, a, t, .019, WOOD)
    f = V(P.get('tf', (1, 0, 0)))
    f = (f - d * f.dot(d)).normalized()
    s = d.cross(f)
    p = along(h, d, .43)
    pts = [(-.04, -.045), (.06, -.05), (.17, -.1), (.2, 0), (.17, .1), (.06, .05), (-.04, .045)]
    vs = [p + f * x + d * y + s * e * (.028 if x < .1 else .004) for e in (-1, 1) for x, y in pts]
    n = len(pts)
    b.add(vs, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], STEEL if D.get('era', 1) > 1 else IRON, False)


def pick(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.2, 0, 1))).normalized()
    stick(b, along(h, d, -.2), along(h, d, .5), .019, WOOD)
    f = V(P.get('tf', (1, 0, 0)))
    f = (f - d * f.dot(d)).normalized()
    p = along(h, d, .48)
    b.tube([p - f * .24 - d * .07, p - f * .1, p + f * .1, p + f * .24 - d * .07], [.006, .03, .03, .006], IRON, 8)


def sickle(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.5, 0, -.6))).normalized()
    f = V(P.get('tf', (1, 0, 0)))
    f = (f - d * f.dot(d)).normalized()
    stick(b, along(h, d, -.08), along(h, d, .1), .02, WOOD)
    p = along(h, d, .1)
    b.tube([p, p + d * .12 + f * .07, p + d * .24 + f * .06, p + d * .33 - f * .04], [.012, .026, .022, .003], STEEL, 8, True, .3)


def laser_tool(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.2, 0, 1))).normalized()
    b.tube([along(h, d, -.15), along(h, d, .38)], .026, FW, 10)
    b.ball(along(h, d, .42), .05, CYAN, 10)


def spear(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.05, 0, 1))).normalized()
    stick(b, along(h, d, -.85), along(h, d, .95), .018, WOOD)
    t = along(h, d, .93)
    b.tube([t, t + d * .07, t + d * .28], [.018, .05, .002], STEEL, 8, True, .35)
    b.tube([t - d * .06, t], .026, 'team', 8)


def blade(b, h, d, f, L, curve, m=STEEL, w=.03):
    d = V(d).normalized()
    f = V(f)
    f = (f - d * f.dot(d)).normalized()
    b.tube([along(h, d, -.07), along(h, d, .07)], .02, GOLD, 8)
    b.tube([V(h) + d * .075 - f * .07, V(h) + d * .075 + f * .07], .016, GOLD, 8)
    P = [V(h) + d * (.08 + L * t) + f * curve * (t * t) for t in (0, .25, .5, .75, .92, 1)]
    b.tube(P, [w * .8, w, w * 1.1, w * 1.15, w * .8, .003], m, 8, True, .28, d.cross(f))


def sword(b, H, P, D):
    blade(b, H['hr'], P.get('td', (.5, 0, .85)), P.get('tf', (-1, 0, 0)), D.get('swl', .62), D.get('swc', .1), STEEL, D.get('sww', .034))


def shield(r, rim, big=1):
    def f(b, H, P, D):
        h = H['hl'] + V((.05, .03, .02))
        R = Matrix.Rotation(P.get('shy', .55), 3, 'Z') @ Matrix.Rotation(PI / 2, 3, 'Y')
        b.lathe(h, [(r, 0), (r * .96, .03), (r * .6, .065), (.002, .085)], 'team', 26, 1 if big == 1 else 1.35, R=R)
        n = 24
        b.tube([h + R @ V(((1 if big == 1 else 1.35) * r * math.cos(q), r * math.sin(q), .012)) for q in [2 * PI * j / n for j in range(n + 1)]], .022, rim, 8, False)
        b.ball(h + R @ V((0, 0, .09)), .05, rim, 10)
        for q in range(8):
            b.ball(h + R @ V((r * .68 * (1 if big == 1 else 1.35) * math.cos(q * PI / 4), r * .68 * math.sin(q * PI / 4), .06)), .02, rim, 6)
    return f


def bow(b, H, P, D):
    h = H['hl']
    u = V(P.get('bu', (0, 0, 1))).normalized()
    f = V(P.get('bf', (1, 0, 0))).normalized()
    pull = P.get('pull', 0)
    L = [h + u * (t * .52) + f * (.0 - .17 * t * t - pull * .25 * t * t) for t in (-1, -.75, -.4, 0, .4, .75, 1)]
    b.tube(L, [.009, .016, .022, .026, .022, .016, .009], ('#8a4e24', .5), 8)
    k = H['hr'] if pull else (L[0] + L[-1]) / 2
    for e in (L[0], L[-1]):
        b.tube([e, k], .005, '#efe8d8', 5)
    if pull:
        b.tube([k, h + f * .16], .009, WOOD, 6)
        b.tube([h + f * .16, h + f * .25], [.02, .002], STEEL, 6)


def gun(kind):
    def f(b, H, P, D):
        a = V(H['hr'])
        d = V(P['gd']).normalized() if 'gd' in P else (V(H['hl']) - a).normalized()
        side = V((0, 1, 0))
        up = side.cross(d) * -1
        if up.z < 0:
            up = -up
        R = Matrix((d, d.cross(up) * -1, up)).transposed()

        def bx(x0, x1, z0, z1, w, m):
            c = a + d * (x0 + x1) / 2 + up * (z0 + z1) / 2
            b.box(c, (abs(x1 - x0) / 2, w, abs(z1 - z0) / 2), m, R)
        if kind == 'musket':
            bx(-.32, -.02, -.09, .03, .022, WOOD)
            bx(-.06, .5, -.02, .035, .02, WOOD)
            b.tube([a + up * .045 - d * .02, a + up * .045 + d * .86], .015, IRON, 8)
            b.tube([a + up * .03 + d * .86, a + up * .03 + d * 1.1], [.011, .002], STEEL, 6)
        elif kind == 'rifle':
            bx(-.3, -.04, -.08, .03, .022, '#23262a')
            bx(-.05, .3, -.03, .05, .026, '#2d3136')
            bx(.06, .13, -.2, -.02, .018, '#23262a')
            b.tube([a + up * .02 + d * .3, a + up * .02 + d * .68], .013, '#1c1e21', 8)
        elif kind == 'sniper':
            bx(-.32, -.02, -.09, .03, .024, ('#5b6242', .8))
            bx(-.05, .36, -.03, .045, .025, ('#5b6242', .8))
            b.tube([a + up * .02 + d * .36, a + up * .02 + d * 1.0], .013, '#1c1e21', 8)
            b.tube([a + up * .1 + d * -.02, a + up * .1 + d * .24], .026, '#16181a', 10)
        else:
            bx(-.28, .02, -.07, .05, .03, FW)
            bx(0, .42, -.04, .06, .034, FW)
            b.tube([a + up * .01 + d * .42, a + up * .01 + d * .78], .022, FG, 8)
            b.tube([a + up * .065 + d * .0, a + up * .065 + d * .4], .014, CYAN, 8)
            b.ball(a + up * .01 + d * .8, .036, CYAN, 8)
        if P.get('flash'):
            e = a + up * .03 + d * {'musket': 1.0, 'rifle': .82, 'sniper': 1.14, 'laser': .95}[kind]
            flash(b, e, d, .3, kind == 'laser')
    return f


def flash(b, e, d, L, blue=False):
    """fire from a barrel: a burst of spikes"""
    e, d = V(e), V(d).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    C = (('#1fb6ff', .5, 0, 1.2), ('#b9f7ff', .5, 0, 1.6)) if blue else (('#ff8a1c', .5, 0, 1.3), ('#ffe27a', .5, 0, 1.7))
    for c, k in zip(C, (1, .62)):
        b.tube([e - d * L * .1, e + d * L * .12 * k, e + d * L * .5 * k, e + d * L * 1.15 * k], [L * .1, L * .3 * k, L * .22 * k, .003], c, 9)
        for i in range(6):
            q = i * PI / 3
            r = u * math.cos(q) + w * math.sin(q)
            b.tube([e + d * L * .05, e + d * L * .3 * k + r * L * .55 * k], [L * .13 * k, .003], c, 6)


def lance(b, H, P, D):
    h, d = H['hr'], V(P.get('td', (.05, 0, 1))).normalized()
    b.tube([along(h, d, -.8), along(h, d, .8)], .02, FW, 10)
    b.tube([along(h, d, .8), along(h, d, .9), along(h, d, 1.2)], [.03, .045, .002], CYAN, 8)
    b.tube([along(h, d, .68), along(h, d, .78)], .034, 'team', 8)


def glassshield(b, H, P, D):
    h = H['hl'] + V((.09, .03, .02))
    R = Matrix.Rotation(P.get('shy', .55), 3, 'Z')
    b.box(h, (.018, .2, .34), ('#9fefff', .15, 0, .55), R, .92, .012)
    for z in (-.35, .35):
        b.box(h + V((0, 0, z)), (.026, .2, .02), FW, R)
    b.box(h + R @ V((.03, 0, 0)), (.012, .07, .07), 'team', R)


def basket(c, r=.15, load=True):
    def f(b, H, P, D):
        fut = D.get('era', 1) >= 6
        at = V(c)
        if fut:
            b.box(at + V((0, 0, .06)), (.17, .14, .1), FW, None, 1, .03)
            b.box(at + V((0, 0, .08)), (.175, .145, .02), CYAN)
            return
        b.lathe(at, [(r * .7, 0), (r * .95, r * .4), (r * 1.08, r * .85), (r * 1.0, r * .86), (r * .85, r * .5)], ('#b98a45', .85, 0, 0, .3, 34), 18)
        b.tube([at + V((r * 1.06 * math.cos(q), r * 1.06 * math.sin(q), r * .86)) for q in [2 * PI * j / 16 for j in range(17)]], .014, ('#8c6229', .85), 6, False)
    return f


# ---------------------------------------------------------------- animals
def horse(b, t, col, mane, cloth_=True, idle=False, reins=True):
    """t: gallop phase 0..1"""
    sk = (col, .55, 0, 0, .12, 5)
    a = 2 * PI * t
    bob = 0 if idle else .05 * math.sin(a * 2)
    z = 1.02 + bob
    pitch = 0 if idle else .06 * math.sin(a)
    b.push(Matrix.Translation((0, 0, z)) @ Matrix.Rotation(pitch, 4, 'Y'))
    b.tube([(-.62, 0, .03), (-.5, 0, .06), (-.25, 0, .02), (.1, 0, 0), (.4, 0, .05), (.58, 0, .1)], [.1, .235, .235, .23, .235, .14], sk, 16, up=(0, 0, 1))
    b.tube([(.42, 0, .08), (.62, 0, .3), (.8, 0, .55), (.88, 0, .68)], [.19, .145, .11, .09], sk, 12, True, 1.25, (0, 1, 0))
    b.tube([(.8, 0, .69), (.93, 0, .64), (1.1, 0, .49), (1.18, 0, .42)], [.085, .105, .07, .055], sk, 12)
    for s in (-1, 1):
        b.tube([(.83, s * .045, .75), (.84, s * .06, .87)], [.032, .004], sk, 6)
        b.ball((.97, s * .082, .64), .017, '#120c08', 6)
    for i in range(9):
        q = i / 8
        p = V((.84 - .42 * q, 0, .8 - .58 * q))
        b.tube([p, p + V((-.07, .06, -.1)), p + V((-.06, .1, -.22))], [.035, .04, .006], mane, 6)
    b.tube([(-.62, 0, .1), (-.76, 0, .05), (-.82 - .06 * math.sin(a), 0, -.2), (-.8 - .1 * math.sin(a), 0, -.48)], [.035, .06, .065, .01], mane, 8)
    if cloth_:
        L = []
        for x in (-.34, .24):
            L.append([V((x, .255 * math.sin(q), .02 + .255 * math.cos(q))) for q in [-1.9 + 3.8 * j / 12 for j in range(13)]])
        n = 13
        b.add(L[0] + L[1], [(j, j + 1, n + j + 1, n + j) for j in range(n - 1)], 'team')
        for x in (-.34, .24):
            b.tube([V((x, .262 * math.sin(q), .02 + .262 * math.cos(q))) for q in [-1.9 + 3.8 * j / 12 for j in range(13)]], .018, GOLD, 6)
        b.ball((-.05, 0, .27), (.2, .15, .05), ('#6b3a20', .6), 10)
    if reins:
        for s in (-1, 1):
            b.tube([(1.1, s * .07, .5), (.75, s * .13, .5), (.3, s * .08, .5)], .009, '#3a2416', 5)
        b.tube([(1.08, -.06, .53), (1.1, 0, .56), (1.08, .06, .53)], .012, 'team', 5)
    b.pop()
    for x, s, ph in ((.4, 1, 0), (.4, -1, .35), (-.46, 1, PI + .25), (-.46, -1, PI + .6)):
        q = a + ph
        fx, fz = (x + .02 * s, 0) if idle else (x + .36 * math.cos(q), max(0, math.sin(q)) * .28)
        top = V((x, s * .13, z - .08))
        kn, f = ik(top, (fx, s * .12, fz + .09), .44, .43, (1 if x > 0 else -1, 0, .1))
        b.limb(top, kn, .1, .055, sk, .1)
        b.limb(kn, f, .052, .036, sk, .05)
        b.lathe(f + V((.01, 0, -.09)), [(.058, 0), (.045, .09)], '#241a12', 10)


def elephant(b, t, mode='war', idle=False, trunk=0, small=0):
    mech = mode == 'mech'
    col = ('#c6d0d7', .35, .2) if mech else ('#7f8084', .85, 0, 0, .14, 5)
    dk = ('#8e9aa4', .4, .3) if mech else ('#6b6c70', .85, 0, 0, .12, 5)
    a = 2 * PI * t
    z = 1.35 + (0 if idle else .03 * math.sin(2 * a))
    for x, s, ph in ((.55, 1, 0), (.55, -1, PI), (-.55, 1, PI * 1.5), (-.55, -1, PI * .5)):
        q = a + ph
        fx, fz = (x, 0) if idle else (x + .26 * math.cos(q), max(0, math.sin(q)) * .16)
        top = V((x, s * .32, z - .15))
        kn, f = ik(top, (fx, s * .33, fz + .12), .56, .545, (1 if x > 0 else -1, 0, 0))
        b.limb(top, kn, .25, .18, col, .05, 14)
        b.limb(kn, f, .18, .17, col, 0, 14)
        b.lathe(f + V((.02, 0, -.12)), [(.2, 0), (.185, .12)], dk, 14)
        if mech:
            b.ball(kn, .13, CYAN, 10)
        else:
            for i in range(4):
                b.ball(f + V((.18 * math.cos(-.7 + i * .46), .18 * math.sin(-.7 + i * .46), -.08)), .035, '#cfc6b2', 6)
    b.push(Matrix.Translation((0, 0, z)))
    b.tube([(-1.02, 0, .12), (-.9, 0, .2), (-.5, 0, .3), (0, 0, .32), (.5, 0, .3), (.82, 0, .3)], [.22, .5, .64, .67, .6, .4], col, 22, up=(0, 0, 1))
    b.tube([(-1.1, 0, .35), (-1.22, 0, .05), (-1.2, 0, -.4)], [.04, .03, .015], dk, 8)
    b.ball((-1.2, 0, -.45), (.03, .04, .09), '#22201e', 8)
    # head
    b.ball((1.1, 0, .52), (.4, .37, .44), col, 20)
    b.ball((1.08, .13, .84), (.2, .17, .14), col, 12)
    b.ball((1.08, -.13, .84), (.2, .17, .14), col, 12)
    w = .05 * math.sin(a)
    u = trunk
    b.tube([(1.36, 0, .45), (1.6, 0, .18 + u * .2), (1.7 + .1 * u, w, -.25 + u * .75), (1.74 + .3 * u, w * 1.5, -.7 + u * 1.5), (1.9 + .1 * u, w * 2, -.92 + u * 1.9)], [.2, .165, .125, .09, .06], col, 14, up=(0, 1, 0))
    for s in (-1, 1):
        b.tube([(1.36, s * .2, .22), (1.6, s * .25, .06), (1.86, s * .23, .14)], [.055, .05, .008], '#f3ead6' if not mech else CYAN, 10)
        b.ball((1.36, s * .28, .6), .035, '#15100c' if not mech else CYAN, 8)
        fl = .18 * math.sin(a + 1) + .25
        R = Matrix.Rotation(s * (PI / 2 - fl - .55), 3, 'Z')
        b.ball(V((.92, s * .42, .48)) + R @ V((-.02, 0, -.03)), (.3, .035, .4), dk, 18, R @ Matrix.Rotation(0, 3, 'X'))
        if mode != 'wild' and not mech:
            b.ball(V((.92, s * .42, .3)), (.0, .0, .0), dk, 6)
    if mode == 'wild':
        b.pop()
        return
    # cloth over the back and forehead
    def arc(x, r, q0, n=17):
        return [V((x, r * .98 * math.sin(q), .3 + r * math.cos(q))) for q in [-q0 + 2 * q0 * j / (n - 1) for j in range(n)]]
    rr = lambda x: .69 if abs(x) < .4 else .66
    if not mech:
        pl = mode == 'arm'
        X = [-.6, -.3, 0, .3, .55]
        A = [arc(x, rr(x) + .02, 1.95) for x in X]
        n = 17
        b.add([p for r in A for p in r], [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(4) for j in range(n - 1)], 'team' if not pl else ('#59645c', .5, .4))
        for x in (-.6, .55):
            b.tube(arc(x, rr(x) + .03, 1.95), .03, GOLD if not pl else 'team', 6)
        for s in (0, n - 1):
            b.tube([A[i][s] for i in range(5)], .032, GOLD if not pl else 'team', 6)
        for i in range(9):
            for s in (-1, 1):
                q = s * 1.95
                x = -.6 + 1.15 * i / 8
                b.ball((x, .7 * math.sin(q), .3 + .7 * math.cos(q) - .06), .035, GOLD if not pl else IRON, 6)
        b.ball((1.28, 0, .74), (.22, .22, .26), 'team' if not pl else ('#59645c', .5, .4), 14)
        b.ball((1.47, 0, .74), .05, GOLD, 8)
    else:
        for x in (-.45, .05):
            b.tube(arc(x, .7, 2.0), .05, 'team', 8)
        b.box((-.2, 0, 1.0), (.5, .3, .07), FW, None, .85, .03)
        b.ball((1.35, 0, .75), (.16, .2, .1), CYAN, 12)
    b.pop()


def seated(b, at, D, P, k=1):
    b.push(Matrix.Translation(at) @ Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -HIP)))
    person(b, P, D)
    b.pop()


def peacock(b, t, fan=False):
    bl = ('#1f55c4', .35, .2)
    gr = ('#1f8a5a', .45, .2, 0, .3, 20)
    s = math.sin(2 * PI * t)
    for q in (-1, 1):
        b.tube([(.0, q * .05, .26), (.03 + q * s * .07, q * .05, .13), (.0 + q * s * .12, q * .05, 0), (.06 + q * s * .12, q * .05, 0)], .012, '#8a7a5a', 6)
    b.ball((0, 0, .34), (.19, .11, .12), bl, 14)
    b.tube([(.12, 0, .38), (.2, 0, .52), (.21, 0, .66)], [.075, .045, .035], bl, 10)
    b.ball((.225, 0, .7), (.05, .038, .042), bl, 10)
    b.tube([(.265, 0, .7), (.31, 0, .685)], [.013, .003], '#d8c9a0', 6)
    for i in range(4):
        b.tube([(.21, 0, .735), (.18 - i * .012, 0, .81)], .006, ('#39c2c9', .4), 5)
    if fan:
        for row, (L, n) in enumerate(((.78, 19), (.58, 15), (.38, 11))):
            for i in range(n):
                q = -1.45 + 2.9 * i / (n - 1)
                d = V((-.12, math.sin(q), math.cos(q)))
                b.tube([V((-.1, 0, .34)), V((-.14 + row * .015, 0, .34)) + d * L * .6, V((-.14 + row * .015, 0, .34)) + d * L], [.015, .05, .055], gr, 6, True, .25, (1, 0, 0))
                p = V((-.11 + row * .015, 0, .34)) + d * L * .97
                b.ball(p, (.016, .038, .038), ('#d6a83a', .4), 8)
                b.ball(p + V((.012, 0, 0)), (.012, .022, .022), ('#173fa8', .3), 7)
    else:
        for i in range(9):
            y = -.09 + .0225 * i
            b.tube([(-.1, y * .6, .36), (-.5, y * 1.2, .28), (-1.0, y * 1.9, .12 + .01 * (i % 2))], [.05, .05, .02], gr, 6, True, .5)
            b.ball((-.85, y * 1.8, .19), (.045, .03, .02), ('#d6a83a', .4), 7)
            b.ball((-.85, y * 1.8, .2), (.025, .017, .02), ('#173fa8', .3), 6)


def dog(b, t):
    c = ('#b98246', .75, 0, 0, .12, 8)
    s = 2 * PI * t
    for x, y, ph in ((.17, .06, 0), (.17, -.06, PI), (-.17, .06, PI), (-.17, -.06, 0)):
        b.tube([(x, y, .3), (x + .02, y, .16), (x + .09 * math.cos(s + ph), y, .02 + .05 * max(0, math.sin(s + ph)))], [.045, .028, .024], c, 8)
    b.tube([(-.24, 0, .34), (-.1, 0, .33), (.1, 0, .34), (.24, 0, .38)], [.07, .09, .105, .08], c, 12)
    b.tube([(.22, 0, .4), (.3, 0, .5)], [.07, .06], c, 10)
    b.ball((.33, 0, .52), (.085, .07, .07), c, 12)
    b.tube([(.38, 0, .5), (.48, 0, .48)], [.045, .03], c, 8)
    b.ball((.49, 0, .49), .016, '#16100c', 6)
    for q in (-1, 1):
        b.tube([(.3, q * .05, .57), (.29, q * .07, .65)], [.03, .004], ('#7a4e26', .8), 6)
        b.ball((.395, q * .035, .54), .01, '#16100c', 5)
    b.tube([(-.26, 0, .37), (-.36, 0, .48), (-.34, 0 + .03 * math.sin(s * 2), .6)], [.025, .022, .008], c, 8)


def buffalo(b, t):
    c = ('#3b3735', .75, 0, 0, .15, 6)
    s = 2 * PI * t
    for x, y, ph in ((.42, .17, 0), (.42, -.17, PI), (-.45, .17, PI), (-.45, -.17, 0)):
        b.limb((x, y, .72), (x + .02 + .08 * math.cos(s + ph), y, .38), .12, .075, c)
        b.limb((x + .02 + .08 * math.cos(s + ph), y, .38), (x + .14 * math.cos(s + ph), y, .05), .07, .06, c, 0)
    b.tube([(-.72, 0, .82), (-.55, 0, .86), (0, 0, .83), (.45, 0, .9), (.68, 0, .92)], [.12, .28, .33, .3, .17], c, 16)
    b.tube([(.62, 0, .95), (.85, 0, .92), (1.08, 0, .74)], [.17, .15, .09], c, 12)
    b.ball((1.11, 0, .72), (.05, .075, .06), '#1c1816', 8)
    for q in (-1, 1):
        b.tube([(.8, q * .1, 1.04), (.74, q * .34, 1.1), (.58, q * .46, 1.2), (.46, q * .42, 1.28)], [.05, .042, .028, .006], '#b9ab94', 8)
        b.tube([(.82, q * .14, .97), (.78, q * .28, .9)], [.035, .05], c, 8, True, .4)
        b.ball((.95, q * .105, .92), .018, '#0e0a08', 6)
    b.tube([(-.75, 0, .88), (-.82, 0, .6), (-.8, 0, .4)], [.03, .018, .03], c, 8)
