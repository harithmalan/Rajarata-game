# Small pictures for buttons and the bronze mouse pointers.
# Run:  blender -b --factory-startup -P art/ui.py -- OUTDIR [names]      then: node art/icons.mjs
import bpy, math, sys, os, random, fnmatch, json
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
ONLY = args[1].split(',') if len(args) > 1 else None
argv0 = sys.argv[:]
sys.argv = ['x', '--', os.path.join(OUT, '_x'), '__none__']
US = {'__file__': os.path.join(HERE, 'units.py'), '__name__': 'units'}
exec(compile(open(os.path.join(HERE, 'units.py')).read().split('# ================================================================ rendering')[0], 'units.py', 'exec'), US)
import kit
BS = {'__file__': os.path.join(HERE, 'buildings.py'), '__name__': 'buildings'}
exec(compile(open(os.path.join(HERE, 'buildings.py')).read(), 'buildings.py', 'exec'), BS)
from bkit import *
sys.argv = argv0
pi = math.pi
sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
OBJ.clear()
V3 = Vector

BRONZE = ('#b06a45', .3, .92, 0, .12, 7)
BRONZED = ('#6f3d28', .42, .9, 0, .2, 7)
BRIGHT = ('#e0a27c', .22, .95)
STEEL_ = ('#d4dde4', .25, .9)
GOLD_ = ('#f0b93a', .25, .9)
RUBY = ('#c01622', .12, .1, .25)
WOODY = ('#8a5731', .7, 0, 0, .25, 9)
WHITE = ('#f6efe0', .6)
LEAF = ('#4c9a3a', .6, 0, 0, .25, 9)


def cut(P, m, d=.1, bev=.03, z=0, holes=(), smooth=False):
    """a flat shape cut from metal, with a soft edge"""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions, cu.fill_mode, cu.extrude, cu.bevel_depth, cu.bevel_resolution = '2D', 'BOTH', d / 2, bev, 3
    cu.offset = -bev
    for L in (P, *holes):
        if smooth:
            s = cu.splines.new('BEZIER')
            s.bezier_points.add(len(L) - 1)
            for b, p in zip(s.bezier_points, L):
                b.co = (p[0], p[1], 0)
                b.handle_left_type = b.handle_right_type = 'AUTO'
        else:
            s = cu.splines.new('POLY')
            s.points.add(len(L) - 1)
            for b, p in zip(s.points, L):
                b.co = (p[0], p[1], 0, 1)
        s.use_cyclic_u = True
    cu.materials.append(kit.mat(*m))
    o = bpy.data.objects.new('c', cu)
    o.location = (0, 0, z)
    sc.collection.objects.link(o)
    return o


class Kit(kit.B):
    def done(s, M=None):
        o = bpy.data.objects.new('k', s.mesh())
        sc.collection.objects.link(o)
        if M:
            o.matrix_world = M
        return o


def circ(x, y, r, n=32):
    return [(x + r * math.cos(2 * pi * i / n), y + r * math.sin(2 * pi * i / n)) for i in range(n)]


def rot(P, a, s=1, dx=0, dy=0):
    c, k = math.cos(a), math.sin(a)
    return [((x * c - y * k) * s + dx, (x * k + y * c) * s + dy) for x, y in P]


def turn(objs, a, s=1, dx=0, dy=0, dz=0):
    M = Matrix.Translation((dx, dy, dz)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Scale(s, 4)
    for o in objs:
        o.matrix_world = M @ o.matrix_world


def newobjs(f, *a):
    old = set(sc.collection.objects)
    f(*a)
    bpy.context.view_layer.update()
    return [o for o in sc.collection.objects if o not in old]


# ================================================================ the pointers: y is up, seen from above
def palmette(x, y, a, r, m):
    b = Kit()
    for i in range(5):
        q = a + (i - 2) * .34
        d = V3((math.cos(q), math.sin(q), 0))
        p = V3((x, y, .09))
        b.tube([p, p + d * r * .55, p + d * r], [.018, .035, .006], m, 8)
    b.ball((x, y, .09), .05, GOLD_, 10)
    b.done()


def c_arrow(gem=False):
    P = [(0, 0), (1.12, -.5), (.62, -.66), (.43, -1.14)]
    cut(P, BRONZED, .1, .045)
    cut(rot(P, 0, .8, .075, -.075), BRONZE, .06, .03, .08)
    if gem:
        b = Kit()
        b.ball((.42, -.44, .14), (.13, .13, .07), RUBY, 24)
        b.tube([(.42 + .15 * math.cos(q), -.44 + .15 * math.sin(q), .13) for q in [2 * pi * i / 24 for i in range(25)]], .025, GOLD_, 8, False)
        b.done()
    else:
        palmette(.6, -.63, 2.36, .4, BRIGHT)


def c_hand():
    b = Kit()
    f = BRONZE
    b.tube([(0, 0, .05), (.06, -.42, .07), (.1, -.72, .06)], [.07, .095, .11], f, 14)
    for i, (x, l) in enumerate(((.3, .34), (.49, .4), (.66, .5))):
        b.tube([(x, -.5 - .03 * i, .06), (x + .02, -.42 - l * .2, .16), (x - .01, -.72, .16)], [.085, .098, .09], f, 12)
    b.tube([(-.13, -.56, .08), (-.09, -.78, .13), (.1, -1.02, .08)], [.075, .105, .13], f, 14)
    b.ball((.4, -.9, .03), (.42, .34, .17), f, 28)
    b.ball((.2, -.98, .03), (.24, .24, .15), f, 20)
    b.tube([(.18, -1.16, .02), (.6, -1.16, .02)], [.2, .2], BRONZED, 16)
    b.tube([(.12, -1.2, .06), (.66, -1.2, .06)], .17, GOLD_, 16)
    b.done()


def c_grab():
    b = Kit()
    for i in range(4):
        x = -.33 + .22 * i
        b.tube([(x, .1, .02), (x, .26, .16), (x, .06, .26), (x, -.12, .2)], [.1, .115, .115, .1], BRONZE, 12)
    b.ball((0, -.14, .0), (.44, .36, .18), BRONZE, 24)
    b.tube([(-.4, -.2, .14), (-.1, -.12, .3), (.16, -.14, .28)], [.1, .11, .09], BRONZE, 12)
    b.tube([(-.26, -.5, 0), (.26, -.5, 0)], .18, GOLD_, 16)
    b.done()


def chev(a, r, k=1, m=BRONZE):
    P = [(0, .26), (.24, -.16), (0, -.04), (-.24, -.16)]
    q = a - pi / 2
    cut(rot(P, q, k, r * math.cos(a), r * math.sin(a)), m, .09, .035)


def c_move():
    for i in range(4):
        chev(pi / 2 * i, .62)
    b = Kit()
    b.ball((0, 0, .04), (.1, .1, .07), GOLD_, 16)
    b.done()


def swordy(L=1.5, m=STEEL_):
    cut([(0, 0), (.12, -.17), (.1, -L), (-.1, -L), (-.12, -.17)], m, .05, .03)
    cut([(0, -.1), (.025, -.2), (.02, -L + .05), (-.02, -L + .05), (-.025, -.2)], BRONZED, .04, .008, .04)
    cut([(-.34, -L + .02), (0, -L + .08), (.34, -L + .02), (.28, -L - .12), (0, -L - .08), (-.28, -L - .12)], GOLD_, .1, .035)
    b = Kit()
    b.tube([(0, -L - .08, 0), (0, -L - .42, 0)], [.065, .075], ('#7a1d1a', .6), 12)
    b.ball((0, -L - .5, 0), .1, GOLD_, 14)
    b.done()


def c_attack():
    turn(newobjs(swordy), pi / 4)


def axey(m=STEEL_):
    b = Kit()
    b.tube([(0, 0, 0), (0, -1.5, 0)], [.06, .07], WOODY, 12)
    b.tube([(0, -1.2, 0), (0, -1.42, 0)], .082, BRONZED, 12)
    b.done()
    cut([(-.06, -.06), (-.5, .14), (-.62, -.12), (-.6, -.4), (-.46, -.62), (-.06, -.36)], m, .09, .035, 0)
    cut([(-.09, .02), (.15, 0), (.15, -.42), (-.09, -.42)], BRONZE, .16, .03, 0)


def c_wood():
    turn(newobjs(axey), pi / 5)


def picky():
    b = Kit()
    b.tube([(0, .08, 0), (0, -1.5, 0)], [.065, .07], WOODY, 12)
    b.tube([(-.78, -.3, 0), (-.4, -.04, 0), (0, .05, 0), (.4, -.04, 0), (.78, -.3, 0)], [.01, .08, .12, .08, .01], STEEL_, 12)
    b.tube([(0, .12, 0), (0, -.12, 0)], .13, BRONZE, 12)
    b.done()


def c_stone():
    turn(newobjs(picky), pi / 5)


def sickly():
    b = Kit()
    b.tube([(0, -1.0, 0), (0, -1.5, 0)], [.07, .08], WOODY, 12)
    b.tube([(0, -.94, 0), (0, -1.06, 0)], .09, GOLD_, 12)
    b.done()
    O = [(.04, -.98), (.3, -.7), (.36, -.36), (.18, -.05), (-.2, .1), (-.62, .04)]
    I = [(-.2, -.02), (.06, -.16), (.2, -.4), (.14, -.66), (-.05, -.98)]
    cut(O + I, STEEL_, .05, .028, 0, (), False)


def c_food():
    turn(newobjs(sickly), pi / 6)


def gear(r=.46, n=8, m=BRONZE):
    P = []
    for i in range(n):
        a = 2 * pi * i / n
        for da, k in ((-.2, 1), (-.13, 1.3), (.13, 1.3), (.2, 1)):
            P.append((r * k * math.cos(a + da), r * k * math.sin(a + da)))
    cut(P, m, .12, .035, 0, (circ(0, 0, r * .42)[::-1],))


def hammery():
    b = Kit()
    b.tube([(0, 0, 0), (0, -1.45, 0)], [.065, .075], WOODY, 12)
    b.tube([(0, -1.15, 0), (0, -1.4, 0)], .088, BRONZED, 12)
    b.done()
    cut([(-.42, .2), (.3, .2), (.48, .02), (.3, -.14), (-.42, -.14)], STEEL_, .22, .04)
    cut([(-.12, .24), (.12, .24), (.12, -.2), (-.12, -.2)], BRONZE, .28, .03)


def c_build():
    turn(newobjs(gear), 0, 1, .62, -.72, -.12)
    turn(newobjs(hammery), pi / 5)


def shieldy(k=1):
    P = [(-.5, .46), (0, .6), (.5, .46), (.46, -.1), (.26, -.46), (0, -.66), (-.26, -.46), (-.46, -.1)]
    cut(P, BRONZE, .1, .05, 0, (), True)
    cut(rot(P, 0, .8), ('#2b2422', .5, .4), .08, .03, .06, (), True)
    b = Kit()
    b.ball((0, 0, .12), (.15, .15, .08), GOLD_, 18)
    b.done()


def c_home():
    shieldy()


def flaggy():
    b = Kit()
    b.tube([(0, .1, 0), (0, -1.5, 0)], [.05, .055], BRONZE, 12)
    b.ball((0, .16, 0), .09, GOLD_, 14)
    b.done()
    P = [(.04, .02), (.4, .1), (.78, -.02), (1.1, .04), (.92, -.28), (1.1, -.62), (.78, -.66), (.4, -.54), (.04, -.62)]
    cut(P, ('#a3221c', .7), .05, .025)
    cut(rot(P, 0, .74, .1, -.08), GOLD_, .03, .012, .04)
    cut(rot(P, 0, .64, .14, -.11), ('#7a1512', .7), .03, .012, .06)


def c_rally():
    flaggy()


def c_no():
    cut(circ(0, 0, .6, 48), ('#b3261e', .35, .5), .1, .04, 0, (circ(0, 0, .42, 48)[::-1],))
    cut(rot([(-.48, .08), (.48, .08), (.48, -.08), (-.48, -.08)], -pi / 4), ('#b3261e', .35, .5), .1, .03)


def bowy():
    b = Kit()
    b.tube([(-.3, .95, 0), (.12, .7, 0), (.26, .3, 0), (.1, 0, 0), (.26, -.3, 0), (.12, -.7, 0), (-.3, -.95, 0)], [.02, .05, .065, .07, .065, .05, .02], BRONZE, 12)
    b.tube([(-.3, .95, 0), (-.3, -.95, 0)], .012, WHITE, 6)
    b.tube([(-.34, 0, .04), (.86, 0, .04)], .028, WOODY, 8)
    b.done()
    cut([(1.12, 0), (.8, .13), (.88, 0), (.8, -.13)], STEEL_, .05, .02, .04)
    cut([(-.34, 0), (-.5, .14), (-.24, .14), (-.1, 0), (-.24, -.14), (-.5, -.14)], ('#a3221c', .7), .04, .01, .04)


# ================================================================ button pictures
def unit(kind, name, hd=0, i=0):
    S, N, F = US['J'][kind]
    f = [q for n, q in F if n == name][i]
    b = kit.B()
    f(b)
    o = bpy.data.objects.new('u', b.mesh())
    sc.collection.objects.link(o)
    o.rotation_euler = (0, 0, hd)
    return o


def kitchen(fn):
    clear()
    fn()
    flush(sc)
    L = list(OBJ)
    OBJ.clear()
    return L


def i_food():
    b = Kit()
    b.lathe((0, 0, 0), [(.3, 0), (.52, .2), (.6, .36), (.55, .37), (.46, .24)], ('#b98444', .85, 0, 0, .35, 30), 28)
    b.tube([(.58 * math.cos(q), .58 * math.sin(q), .37) for q in [2 * pi * i / 28 for i in range(29)]], .05, ('#d6a45c', .8, 0, 0, .3, 30), 8, False)
    for x, y, z, r, c in ((.2, -.22, .42, .19, '#f08a24'), (-.2, -.26, .42, .18, '#e2472c'), (.0, .18, .44, .2, '#f5b52d'), (.34, .12, .42, .15, '#6fae3a'), (-.36, .06, .4, .15, '#f08a24'), (0, -.05, .58, .17, '#e2472c')):
        b.ball((x, y, z), r, (c, .35), 18)
    for i in range(4):
        q = -.5 + i * .34
        b.tube([(-.1 + .1 * i, .1, .5), (-.12 + .22 * q, .0, .86 + .04 * i), (-.05 + .62 * q, -.22, 1.02 - abs(q) * .16)], [.05, .1, .03], ('#f6d23c', .45), 10)
    b.done()


def i_wood():
    b = Kit()
    for x, z in ((-.36, .18), (0, .18), (.36, .18), (-.18, .49), (.18, .49), (0, .8)):
        b.tube([(x, -.7, z), (x, .7, z)], .178, ('#70472a', .9, 0, 0, .4, 14), 16)
        for k, c in ((.15, '#e3b779'), (.1, '#c98f55'), (.05, '#e3b779')):
            b.tube([(x, -.7 - .012 * (.2 - k) * 10, z), (x, -.69, z)], k, (c, .8), 16)
    b.done(Matrix.Rotation(-.5, 4, 'Z'))


def i_stone():
    b = Kit()
    for x, y, z, r in ((0, 0, .18, 0), (-.5, .12, .18, .3), (.48, .16, .18, -.2), (-.2, .1, .54, .15), (.28, .12, .54, -.1), (.04, .1, .9, .4)):
        R = Matrix.Rotation(r, 3, 'Z')
        b.box((x, y, z), (.24, .22, .17), ('#b9b4a8', .85, 0, 0, .25, 8), R, 1, .04)
    b.done()


def jewel(b, x, y, z, r, c, tilt=0):
    b.push(Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, 'X'))
    m = (c, .08, .15, .35)
    for a, d in (((r * .55, r * .32), (r, 0)), ((r, 0), (.004, -r * .95))):
        b.lathe((0, 0, 0), [(d[0], d[1]), (a[0], a[1])][::-1] if 0 else [a, d], m, 8, smooth=False) if 0 else None
    b.lathe((0, 0, 0), [(.004, -r * .95), (r, 0), (r * .56, r * .34), (.004, r * .34)], m, 8)
    b.pop()


def i_gem():
    b = Kit()
    jewel(b, 0, -.05, .62, .52, '#2a6fe8', .25)
    jewel(b, -.5, .1, .3, .28, '#e02a55', .3)
    jewel(b, .5, .12, .28, .26, '#3fbf6a', .3)
    o = b.done()
    for p in o.data.polygons:
        p.use_smooth = False


def i_pop():
    a, c = unit('worker_m1', 'idle', -.9), unit('worker_f1', 'idle', -.6)
    a.location, c.location = (-.1, .24, 0), (.2, -.3, -.02)


def i_hammer(): turn(newobjs(hammery), pi / 5)
def i_sword():
    turn(newobjs(swordy), pi / 5)
    turn(newobjs(swordy), -pi / 5, 1, 1.12, 0, -.12)
def i_bow(): turn(newobjs(bowy), pi / 4)
def i_shield(): shieldy()
def i_flag(): flaggy()


def i_axe():
    turn(newobjs(axey), pi / 5)


def i_bell():
    b = Kit()
    b.lathe((0, 0, 0), [(.62, 0), (.6, .06), (.46, .2), (.4, .55), (.34, .8), (.18, .95), (.004, .98)], GOLD_, 32)
    for z, r in ((.06, .61), (.3, .45), (.72, .37)):
        b.tube([(r * math.cos(q), r * math.sin(q), z) for q in [2 * pi * i / 32 for i in range(33)]], .025, BRONZE, 8, False)
    b.tube([(.14 * math.cos(q), 0, 1.06 + .14 * math.sin(q)) for q in [2 * pi * i / 16 for i in range(17)]], .04, BRONZE, 8, False)
    b.ball((0, -.1, -.04), .12, BRONZED, 14)
    b.done()


def i_crown():
    b = Kit()
    b.lathe((0, 0, 0), [(.5, 0), (.54, .05), (.52, .22), (.5, .24)], GOLD_, 40)
    for i in range(8):
        q = 2 * pi * i / 8
        d = V3((math.cos(q), math.sin(q), 0))
        h = .62 if i % 2 == 0 else .46
        b.tube([d * .5 + V3((0, 0, .18)), d * .56 + V3((0, 0, .36)), d * .54 + V3((0, 0, h))], [.15, .12, .01], GOLD_, 10)
        b.ball(d * .54 + V3((0, 0, h + .03)), .055, ('#e02a55', .1, 0, .3) if i % 2 == 0 else WHITE, 12)
        b.ball(d * .54 + V3((0, 0, .13)), .06, ('#2a6fe8', .1, 0, .3) if i % 2 else ('#e02a55', .1, 0, .3), 12)
    b.lathe((0, 0, .12), [(.44, 0), (.4, .3), (.2, .55), (.07, .72), (.004, .8)], ('#7a1830', .8), 28)
    b.ball((0, 0, .96), .09, GOLD_, 14)
    b.done()


def heartP():
    return [(.0, -.62), (.5, -.14), (.62, .22), (.44, .5), (.18, .5), (0, .3), (-.18, .5), (-.44, .5), (-.62, .22), (-.5, -.14)]


def i_heart():
    cut(heartP(), ('#d62839', .22, 0, .12), .2, .13, 0, (), True)


def starP(n=5, r=.66, k=.45):
    return [((r if i % 2 == 0 else r * k) * math.sin(pi * i / n), (r if i % 2 == 0 else r * k) * math.cos(pi * i / n)) for i in range(2 * n)]


def i_star(): cut(starP(), GOLD_, .14, .07)
def i_bolt(): cut([(.12, .7), (-.42, -.1), (-.06, -.1), (-.18, -.72), (.42, .14), (.05, .14)], ('#ffc930', .25, .3, .25), .14, .05)
def i_up():
    cut([(0, .66), (.56, .04), (.24, .04), (.24, -.2), (-.24, -.2), (-.24, .04), (-.56, .04)], GOLD_, .16, .06)
    cut([(-.24, -.32), (.24, -.32), (.24, -.48), (-.24, -.48)], BRONZE, .16, .05)


def i_trophy():
    b = Kit()
    b.lathe((0, 0, 0), [(.34, 0), (.34, .12), (.16, .18), (.08, .34), (.1, .44), (.4, .62), (.5, 1.1), (.46, 1.12), (.36, .7)], GOLD_, 32)
    for s in (-1, 1):
        b.tube([(s * .46, 0, 1.0), (s * .78, 0, 1.0), (s * .74, 0, .72), (s * .36, 0, .6)], .05, GOLD_, 10)
    b.lathe((0, 0, -.16), [(.42, 0), (.42, .16)], ('#4a2818', .5), 28)
    b.ball((0, -.49, .9), .1, RUBY, 14)
    b.done()


def i_skull():
    b = Kit()
    m, k = ('#ece3cf', .6), ('#1c1512', .9)
    b.ball((0, .06, .62), (.5, .54, .46), m, 28)
    b.ball((0, -.12, .3), (.34, .36, .26), m, 22)
    for s in (-1, 1):
        b.ball((s * .2, -.42, .58), (.15, .12, .16), k, 16)
        b.ball((s * .38, -.14, .4), (.14, .24, .12), m, 14)
    b.ball((0, -.5, .37), (.06, .08, .09), k, 10)
    for i in range(5):
        b.box((-.18 + .09 * i, -.42, .12), (.036, .05, .07), m, None, 1, .01)
    b.done()


def i_clock():
    b = Kit()
    g = ('#bfe4ee', .05, 0, .1)
    b.lathe((0, 0, 0), [(.34, .1), (.34, .34), (.05, .62), (.34, .9), (.34, 1.14)], g, 28)
    b.lathe((0, 0, 0), [(.3, .12), (.22, .3), (.01, .44)], ('#f0c060', .8), 24)
    for z in (0, 1.12):
        b.lathe((0, 0, z), [(.46, 0), (.46, .12)], GOLD_, 28)
    for q in (.6, 2.4, 3.9, 5.5):
        b.tube([(.4 * math.cos(q), .4 * math.sin(q), .1), (.4 * math.cos(q), .4 * math.sin(q), 1.14)], .04, BRONZE, 8)
    b.done()


def i_mask():
    b = Kit()
    US['mask'](b)
    b.done(Matrix.Rotation(-pi / 2 - .12, 4, 'Z'))


def i_fire():
    b = Kit()
    for i in range(9):
        a = i * 2.4
        r = .13 * (i % 4)
        h = 1.25 - r * 1.6
        x, y = r * math.cos(a), r * math.sin(a)
        b.tube([(x, y, .05), (x * 1.4, y * 1.4, h * .34), (x * 1.1 + .05, y, h * .7), (x * .7, y, h)], [.1, .2, .12, .004], (('#ff4a12', .5, 0, .55), ('#ff8a1c', .5, 0, .7), ('#ffcf4a', .5, 0, .9))[i % 3], 10)
    for i in range(5):
        q = i * 2 * pi / 5 + .3
        b.tube([(.6 * math.cos(q), .6 * math.sin(q), .05), (-.1 * math.cos(q), -.1 * math.sin(q), .2)], .085, ('#5a3620', .9, 0, 0, .3, 12), 10)
    b.done()


def i_sun():
    b = Kit()
    b.ball((0, 0, 0), .4, ('#ffc62e', .4, 0, .5), 28)
    for i in range(12):
        q = 2 * pi * i / 12
        d = V3((math.cos(q), math.sin(q), 0))
        b.tube([d * .46, d * .6, d * (.82 if i % 2 else .7)], [.1, .07, .004], ('#ff9a1c', .5, 0, .5), 8)
    b.done()


def i_moon():
    P = [(.5 * math.cos(a) - .0, .5 * math.sin(a)) for a in [pi * (.28 + 1.44 * i / 24) for i in range(25)]]
    Q = [(.36 * math.cos(a) + .2, .38 * math.sin(a)) for a in [pi * (.3 + 1.4 * i / 20) for i in range(21)]][::-1]
    cut(P[1:-1] + Q, ('#dfe6ff', .35, 0, .3), .14, .012)
    turn(newobjs(i_star), 0, .26, .3, .1)


def i_rain():
    b = Kit()
    for x, y, r in ((-.36, 0, .26), (0, .12, .36), (.36, .0, .28), (.05, -.04, .28)):
        b.ball((x, y, 0), r, ('#dfe8ee', .9), 22)
    for x, y in ((-.36, -.5), (0, -.62), (.34, -.48)):
        b.tube([(x + .05, y + .16, 0), (x, y - .02, 0), (x - .02, y - .12, 0)], [.004, .07, .05], ('#3f9be8', .1, 0, .3), 10)
    b.done()


def i_wave():
    for i, c in enumerate(('#1f7fa8', '#38a8c8', '#7fd4e0')):
        P = [(-.8 + 1.6 * k / 60, .1 * math.sin(k * .3 + i) + .3 - i * .3) for k in range(61)] + [(.8 - 1.6 * k / 60, .1 * math.sin((60 - k) * .3 + i) + .04 - i * .3) for k in range(61)]
        cut(P, (c, .2), .1, .04, i * .08)


def i_landmark():  # a dagoba
    b = Kit()
    m, st = ('#f4efe2', .7, 0, 0, .08, 6), ('#cbbf9f', .85, 0, 0, .2, 12)
    for i, (r, z) in enumerate(((.98, 0), (.9, .1), (.82, .2))):
        b.lathe((0, 0, z), [(r, 0), (r, .08), (r - .04, .1), (.004, .1)], st if i % 2 == 0 else m, 48)
    b.lathe((0, 0, .3), [(.72, 0), (.74, .12), (.7, .34), (.56, .56), (.34, .7), (.004, .74)], m, 48)
    b.box((0, 0, 1.08), (.2, .2, .11), m, None, 1, .015)
    b.box((0, 0, 1.2), (.24, .24, .03), GOLD_, None, 1, .015)
    b.lathe((0, 0, 1.22), [(.15, 0), (.16, .06), (.12, .1), (.13, .16), (.09, .2), (.1, .26), (.06, .3), (.07, .36), (.03, .5), (.004, .72)], GOLD_, 24)
    for i in range(16):
        q = 2 * pi * i / 16
        b.ball((.94 * math.cos(q), .94 * math.sin(q), .12), .035, ('#f59ac4', .5), 8)
    b.done()
def i_fish():
    b = Kit()
    for k, (x, y, s) in enumerate(((0, .1, 1), (.1, -.34, .8))):
        m = (('#6fb3c9', .25, .3), ('#e88a4a', .3, .2))[k]
        b.ball((x, y, k * .1), (.55 * s, .2 * s, .12 * s), m, 24)
        b.tube([(x + .46 * s, y, k * .1), (x + .7 * s, y + .22 * s, k * .1)], [.1 * s, .03], m, 8, True, .3, (0, 0, 1))
        b.tube([(x + .46 * s, y, k * .1), (x + .7 * s, y - .22 * s, k * .1)], [.1 * s, .03], m, 8, True, .3, (0, 0, 1))
        b.ball((x - .36 * s, y + .05 * s, k * .1 + .1 * s), .035 * s, ('#14110f', .3), 10)
    b.done()


def i_buffalo(): kitchen(lambda: BS['buffalo'](0, 0, -2.5, 1.6))
def i_boat(): unit('boat1', 'idle', -.6)
def i_army():
    for i, (x, y) in enumerate(((0, -.3), (-.36, .24), (.36, .24))):
        unit(('soldier2', 'archer2', 'soldier1')[i], 'idle', -pi / 2 + .3).location = (x, y, 0)


def i_palm(): kitchen(lambda: palm(0, 0, 0, 1.1, 1.1, .12, 'orange', 1))
def i_lotus():
    b = Kit()
    for ring_, (n, r, h, c) in enumerate(((9, .62, .2, '#f07ab0'), (8, .46, .42, '#f59ac4'), (6, .28, .58, '#fbc6dc'))):
        for i in range(n):
            q = 2 * pi * i / n + ring_ * .3
            d = V3((math.cos(q), math.sin(q), 0))
            b.tube([d * .08, d * r * .7 + V3((0, 0, h * .5)), d * r + V3((0, 0, h))], [.07, .16, .006], (c, .5), 10, True, .35, (0, 0, 1))
    b.ball((0, 0, .2), (.15, .15, .12), ('#f6c93c', .5), 14)
    b.done()


def i_scroll():
    b = Kit()
    m = ('#ecd9a8', .8, 0, 0, .12, 8)
    for i in range(6):
        b.box((0, 0, .09 + i * .075), (.8, .17, .032), m if i % 2 else ('#dcc088', .8, 0, 0, .12, 8), None, 1, .01)
    for z in (.02, .56):
        b.box((0, 0, z), (.86, .2, .045), ('#7a3a20', .5), None, 1, .02)
    for x in (-.4, .4):
        b.tube([(x, -.21, .02), (x, -.21, .58)], .025, ('#b3261e', .7), 8)
        b.ball((x, 0, .62), .05, GOLD_, 10)
    b.done()


def i_relic():  # the golden casket
    b = Kit()
    b.lathe((0, 0, 0), [(.5, 0), (.5, .08), (.4, .12), (.46, .2), (.44, .34), (.36, .52), (.2, .64), (.12, .68), (.14, .76), (.09, .84), (.05, 1.0), (.004, 1.16)], GOLD_, 36)
    for i in range(10):
        q = 2 * pi * i / 10
        b.ball((.46 * math.cos(q), .46 * math.sin(q), .26), .05, (('#e02a55', .1, 0, .3), ('#2a6fe8', .1, 0, .3))[i % 2], 12)
    b.done()


def i_drum():
    b = Kit()
    b.tube([(-.62, 0, 0), (-.3, 0, 0), (0, 0, 0), (.3, 0, 0), (.62, 0, 0)], [.3, .38, .42, .38, .3], ('#8a3a1e', .45, 0, 0, .3, 6), 28)
    for s in (-1, 1):
        b.tube([(s * .62, 0, 0), (s * .66, 0, 0)], .31, ('#efe3c8', .7), 28)
        b.tube([(s * .6, .33 * math.cos(q), .33 * math.sin(q)) for q in [2 * pi * i / 28 for i in range(29)]], .035, GOLD_, 8, False)
    for i in range(14):
        q = 2 * pi * i / 14
        for s in (-1, 1):
            b.tube([(s * .6, .33 * math.cos(q), .33 * math.sin(q)), (0, .43 * math.cos(q + s * .2), .43 * math.sin(q + s * .2))], .012, WHITE, 5)
    b.done(Matrix.Rotation(-.5, 4, 'Z') @ Matrix.Rotation(.25, 4, 'Y'))


def i_conch():
    b = Kit()
    m = ('#f7ead8', .3, 0, 0, .08, 6)
    P, R_ = [], []
    for i in range(60):
        t = i / 59
        q = t * 5 * 2 * pi
        r = .34 * t ** 1.4
        P.append((-.7 + 1.0 * t, r * math.cos(q) * .8, r * math.sin(q) * .8))
        R_.append(.03 + .28 * t ** 1.3)
    b.tube(P, R_, m, 14)
    b.tube([(.3, -.1, 0), (.62, -.28, -.1), (.95, -.3, -.12)], [.3, .16, .04], m, 14)
    b.ball((.42, -.34, .02), (.26, .1, .16), ('#f0a08a', .35), 14)
    b.tube([(-.72, 0, 0), (-.95, 0, 0)], [.06, .09], GOLD_, 12)
    b.done()


def i_leaf():  # a leaf of the sacred Bo tree
    P = [(0, .9), (.06, .52), (.34, .3), (.56, -.02), (.5, -.36), (.2, -.52), (0, -.44), (-.2, -.52), (-.5, -.36), (-.56, -.02), (-.34, .3), (-.06, .52)]
    cut([(x, -y) for x, y in P], ('#e0b43a', .3, .6), .05, .03, 0, (), True)
    b = Kit()
    b.tube([(0, .72, .03), (0, 0, .06), (0, -.82, .03)], [.035, .022, .006], BRONZE, 8)
    for i in range(4):
        for s in (-1, 1):
            b.tube([(0, .34 - i * .2, .05), (s * .34 * (1 - i * .2), .22 - i * .24, .04)], [.014, .005], BRONZE, 6)
    b.done()


def i_hero():
    unit('hero1', 'idle', -pi / 2 + .45)


def i_festival():
    unit('elephant1', 'idle', -.7)


JOBS = {k: v for k, v in list(globals().items()) if k[:2] in ('c_', 'i_') and callable(v)}
TOP = {'i_hammer', 'i_sword', 'i_bow', 'i_shield', 'i_flag', 'i_axe', 'i_heart', 'i_star', 'i_bolt', 'i_up', 'i_sun', 'i_moon', 'i_rain', 'i_wave', 'i_fish', 'i_leaf'}

# ================================================================ light and camera
sc.render.engine = 'CYCLES'
sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 96, True, 6
sc.render.film_transparent = True
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = 'PNG', 'RGBA'
sc.view_settings.view_transform, sc.view_settings.look = 'Standard', 'None'
w = bpy.data.worlds.new('studio')
sc.world = w
w.use_nodes = True
N, L = w.node_tree.nodes, w.node_tree.links
bg = N.get('Background') or N.new('ShaderNodeBackground')
tc, gr, cr = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeValToRGB')
L.new(tc.outputs['Generated'], gr.inputs[0])
L.new(gr.outputs[2], cr.inputs[0])
e = cr.color_ramp.elements
e[0].position, e[0].color = .0, (.16, .12, .1, 1)
e[1].position, e[1].color = .9, (1.0, .97, .92, 1)
q = e.new(.45)
q.color = (.42, .4, .42, 1)
L.new(cr.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = .95
for v, en, col, an in (((-.6, .5, 1), 3.4, (1, .95, .86), .2), ((.8, -.2, .5), 1.1, (.8, .88, 1), .5)):
    l = bpy.data.lights.new('s', 'SUN')
    l.energy, l.color, l.angle = en, col, an
    o = bpy.data.objects.new('s', l)
    sc.collection.objects.link(o)
    o.rotation_euler = (-V3(v)).to_track_quat('-Z', 'Y').to_euler()
cam_d = bpy.data.cameras.new('c')
cam_d.type, cam_d.clip_end = 'ORTHO', 500
cam = bpy.data.objects.new('c', cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
keep = set(sc.collection.objects)
os.makedirs(OUT, exist_ok=True)
hot = {}
for k, m in list(kit._M.items()):
    pass
for name, f in JOBS.items():
    if ONLY and not any(fnmatch.fnmatch(name, o) for o in ONLY):
        continue
    if name == 'i_hero' and 'hero1' not in US['J']:
        continue
    for o in list(sc.collection.objects):
        if o not in keep:
            bpy.data.objects.remove(o)
    random.seed(3)
    f()
    bpy.context.view_layer.update()
    for k, m in kit._M.items():  # what wears a team colour is blue here
        if k[0] in ('team', 'teamd'):
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = lin('#2f6fd0')
    top = name[0] == 'c' or name in TOP
    view = V3((.0, .22, -1)).normalized() if top else V3((-.12, 1, -.5)).normalized()
    cam.rotation_euler = view.to_track_quat('-Z', 'Y').to_euler()
    R3 = cam.rotation_euler.to_matrix()
    X, Y = R3 @ V3((1, 0, 0)), R3 @ V3((0, 1, 0))
    P = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in sc.collection.objects:
        if o in keep or o.type not in ('MESH', 'CURVE'):
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        P += [(lambda p: (p.dot(X), p.dot(Y)))(ev.matrix_world @ v.co) for v in me.vertices]
        ev.to_mesh_clear()
    x0, x1, y0, y1 = min(p[0] for p in P), max(p[0] for p in P), min(p[1] for p in P), max(p[1] for p in P)
    if name == 'i_pop' or name == 'i_army':  # only the upper part of the people
        y0 = y0 + (y1 - y0) * .36
    S = max(x1 - x0, y1 - y0) * 1.06
    cam_d.ortho_scale = S
    cam.location = X * (x0 + x1) / 2 + Y * (y0 + y1) / 2 - view * 60
    sc.render.resolution_x = sc.render.resolution_y = 256
    sc.render.resolution_percentage = 100
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    # where the tip of the pointer is, as a part of the picture
    hot[name] = [(0 - ((x0 + x1) / 2 - S / 2)) / S, 1 - (0 - ((y0 + y1) / 2 - S / 2)) / S]
    print('DONE', name, flush=True)
if ONLY is None or any(o[0] == 'c' for o in ONLY):
    json.dump(hot, open(os.path.join(OUT, 'hot.json'), 'w'))
