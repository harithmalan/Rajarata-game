# Every structure, tree and rock of Rajarata, modelled in code and rendered with Blender.
# Run:  blender -b --factory-startup -P art/buildings.py -- OUTDIR [name,name...]     (names may end in *)
# Each model is rendered twice: daylight, and "night" (only lamps and windows). Then run art/pack.mjs.
import bpy, math, sys, json, os, random, fnmatch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, noise
import bkit
from bkit import *

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
ONLY = args[1].split(',') if len(args) > 1 else None
K = 2.5                # rendered pixels for one game pixel
PPT = 45.2548          # game pixels along one tile
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'
try:
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = d.type != 'CPU'
            if any(d.use for d in p.devices): sc.cycles.device = 'GPU'; break
        except Exception: pass
except Exception as e: print('gpu', e)
sc.cycles.samples = 96; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 12
sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
BG = sc.world.node_tree.nodes['Background'] if 'Background' in sc.world.node_tree.nodes else sc.world.node_tree.nodes.new('ShaderNodeBackground')
cam_d = bpy.data.cameras.new('c'); cam_d.type = 'ORTHO'; cam = bpy.data.objects.new('c', cam_d); sc.collection.objects.link(cam); sc.camera = cam
el = math.radians(30); view = Vector((-math.cos(el) / math.sqrt(2), -math.cos(el) / math.sqrt(2), -math.sin(el))); cam.rotation_euler = view.to_track_quat('-Z', 'Y').to_euler()
sun_d = bpy.data.lights.new('s', 'SUN'); sun = bpy.data.objects.new('s', sun_d); sc.collection.objects.link(sun); sun_d.angle = .06; sun_d.color = (1, .94, .84)
sun.rotation_euler = Vector((-.95, .42, -1.45)).to_track_quat('-Z', 'Y').to_euler()

F = lambda cu, cv, e: onwall('F', cu, cv, e)
R = lambda cu, cv, e: onwall('R', cu, cv, e)
OLD = ('anc', 'pol', 'kan')
YARD = {'anc': 'earth', 'pol': 'earth', 'kan': 'sand', 'col': 'sand', 'mod': 'gravel', 'fut': 'gravel'}
# wall, roof, plinth, column, column kind, window frame, arched, shutters
ST = {'anc': ('white', 'terra', 'ashlar', 'stone', 'stone', 'teak', False, None), 'pol': ('brick', 'polr', 'dashlar', 'stone', 'stone', 'stone', True, None), 'kan': ('white', 'kanr', 'ashlar', 'teak', 'kan', 'teak', False, None), 'col': ('cream', 'colr', 'ashlar', 'white', 'round', 'white', True, 'green')}

def yard(st, a, b, n=26, stones=8, m=None, cu=0, cv=0, soft=.3):
    patch(cu, cv, a, b, m or YARD[st], soft, .5, random.random() * 50); edge(cu, cv, a + .02, b + .02, n, stones)
def roof(st, cu, cv, a, b, z, h, over=.1, fin=True):
    r = ST[st][1]
    if st == 'kan': return kandy(cu, cv, a, b, z, h * 1.2, r, over + .03, fin)
    return hip(cu, cv, a, b, z, h, r, over, None, True, fin and st != 'col')
def oldhall(st, cu, cv, a, b, h, rh, nu=4, nv=3, pl=.08, ver=.16, floors=1, over=.1, dr=.075, crown=False):
    """plinth, walls, pillared veranda and a tiled roof"""
    w, r, pb, cm, ck, fr, ar, sh = ST[st]; box(cu, cv, a + .05, b + .05, 0, pl * .6, pb); box(cu, cv, a + .02, b + .02, pl * .6, pl, 'stone'); z = pl; av, bv = a - (ver * .75 if ver else 0), b - ver * .5 if ver else b; cv2 = cv - ver * .5 if ver else cv; cu2 = cu - ver * .375 if ver else cu; av = a - ver * .375 if ver else a
    fh = h / floors
    for f in range(floors):
        walls(cu2, cv2, av, bv, z + f * fh, fh, w, nu, nv, fr, ar, min(.05, a / nu * .42), fh * (.28 if ar else .34), dr if f == 0 else None, sh); band(cu2, cv2, av, bv, z + f * fh, z + f * fh + .025, pb if f == 0 else cm, .012)
    band(cu2, cv2, av, bv, z + h - .03, z + h, cm if st != 'kan' else 'teak', .012)
    if ver:
        z1 = z + (h if floors == 1 else fh); colrow(cu, cv, a - .01, b - .01, z, z1, nu + 1, nv + 1, cm, .026, ck); beam((cu - a, cv + b - .01, z1), (cu + a, cv + b - .01, z1), .02, .016, 'teak' if st != 'col' else 'white'); beam((cu + a - .01, cv + b, z1), (cu + a - .01, cv - b, z1), .02, .016, 'teak' if st != 'col' else 'white')
        if floors > 1:
            box(cu, cv, a, b, z1, z1 + .025, 'teak' if st != 'col' else 'white'); rail(cu, cv, a - .02, b - .02, z1 + .025, .08, cm); colrow(cu, cv, a - .01, b - .01, z1 + .025, z + h, nu + 1, nv + 1, cm, .02, ck)
    steps(cu2, cv + b + .05, dr * 1.8, 3, .055, pl / 3)
    return roof(st, cu, cv, a, b, z + h + .02, rh, over)
def modblock(cu, cv, a, b, h, fl=2, nu=5, nv=3, w='conc', glass='glass', z=.03, top=True, acc=None):
    """slab-and-glass building: floors, mullions, balcony edges, roof plant"""
    box(cu, cv, a + .04, b + .04, 0, z, 'grey'); fh = h / fl; box(cu, cv, a - .02, b - .02, z, z + h, w)
    for f in range(fl):
        z0 = z + f * fh
        for q, A, e, n in (('F', a, b, nu), ('R', b, a, nv)):
            W = onwall(q, cu, cv, e - .02); pane(W, [(-A + .05, z0 + fh * .2), (A - .05, z0 + fh * .2), (A - .05, z0 + fh * .84), (-A + .05, z0 + fh * .84)], 0, .008, glass if random.random() < .85 else 'glassd')
            for i in range(n + 1): x = -A + .05 + (2 * A - .1) * i / n; wbox(W, x - .009, x + .009, z0 + fh * .16, z0 + fh * .88, 0, .022, 'white' if i % 2 else w)
            for i in range(n):
                if random.random() < .3: x = -A + .05 + (2 * A - .1) * (i + .5) / n; k = (A - .05) / n * .8; wbox(W, x - k, x + k, z0 + fh * .5, z0 + fh * .83, .008, .013, 'cloth')
            wbox(W, -A, A, z0 + fh * .88, z0 + fh, -.01, .05, 'white')
        acc and f == 0 and wbox(F(cu, cv, b), -a, a, z0 + fh * .9, z0 + fh * 1.0, .0, .075, acc)
    t = z + h; box(cu, cv, a + .02, b + .02, t, t + .03, w); box(cu, cv, a, b, t + .03, t + .075, 'white'); box(cu, cv, a - .03, b - .03, t + .07, t + .078, 'gravel', .5) if False else box(cu, cv, a - .025, b - .025, t + .074, t + .079, 'grey')
    if top:
        t += .078; solar(cu + a * .35, cv - b * .25, t, 2, 2 if b > .3 else 1); tank(cu - a * .55, cv - b * .45, t); ac(cu - a * .1, cv - b * .5, t); ac(cu - a * .1 + .14, cv - b * .5, t)
    return t
def solar(u, v, z, n=2, m=1):
    for i in range(n):
        for j in range(m): q, w = u + (i - (n - 1) / 2) * .15, v + (j - (m - 1) / 2) * .17; hexa([(q - .065, w - .07, z + .07), (q + .065, w - .07, z + .07), (q + .065, w + .07, z + .015), (q - .065, w + .07, z + .015), (q - .065, w - .07, z + .078), (q + .065, w - .07, z + .078), (q + .065, w + .07, z + .023), (q - .065, w + .07, z + .023)], 'steel'); [hexa([(q + x - .027, w + y0, z + .0785 - (y0 + .07) * .393), (q + x + .027, w + y0, z + .0785 - (y0 + .07) * .393), (q + x + .027, w + y0 + .04, z + .0785 - (y0 + .11) * .393), (q + x - .027, w + y0 + .04, z + .0785 - (y0 + .11) * .393), (q + x - .027, w + y0, z + .0805 - (y0 + .07) * .393), (q + x + .027, w + y0, z + .0805 - (y0 + .07) * .393), (q + x + .027, w + y0 + .04, z + .0805 - (y0 + .11) * .393), (q + x - .027, w + y0 + .04, z + .0805 - (y0 + .11) * .393)], 'blue', .3) for x in (-.031, .031) for y0 in (-.066, -.022, .022)]
def tank(u, v, z, r=.055): [rod((u + a * r * .7, v + b * r * .7, z), (u + a * r * .7, v + b * r * .7, z + .05), .006, 'steel') for a in (-1, 1) for b in (-1, 1)]; lathe(u, v, [(r, z + .05), (r * 1.02, z + .08), (r, z + .1), (r * 1.02, z + .13), (r, z + .16), (r * .4, z + .185), (r * .35, z + .2)], 'dark', 18)
def ac(u, v, z): box(u, v, .05, .035, z, z + .07, 'conc'); W = F(u, v, .035); pane(W, [(.026 * math.cos(k * pi / 6), z + .035 + .026 * math.sin(k * pi / 6)) for k in range(12)], 0, .004, 'dark')
def shell(cu, cv, a, b, z, h, n=12, glass=True, seams=8):
    """lotus-bud house of the far future: white petals over a band of glass"""
    k = b / a; lathe(cu, cv, [(a * 1.04, z), (a * 1.06, z + .03)], 'fgrey', 56, True, k); lathe(cu, cv, [(a * .95, z + .03), (a * .97, z + h * .34)], 'glass' if glass else 'fwhite', 56, True, k); ring(cu, cv, z + h * .05, a * 1.0, .011, 'cyan', 56, 0, 2 * pi, k)
    for i in range(n * 2): t = (i + .5) * pi / n; rod((cu + a * .97 * math.cos(t), cv + a * .97 * k * math.sin(t), z), (cu + a * .99 * math.cos(t), cv + a * .99 * k * math.sin(t), z + h * .36), .009, 'fwhite')
    for ly, (r0, r1, z0, z1, ph) in enumerate(((1.1, .62, .32, .72, 0), (.86, .0, .52, 1.0, .5))):
        for i in range(n):
            V = []; G = []; c = (i + ph) * 2 * pi / n; N = 8; Q = 6
            for j in range(N + 1):
                t = j / N; r = r0 + (r1 - r0) * (t ** 1.7); zz = z0 + (z1 - z0) * math.sin(t * pi / 2) ** .9
                for q in range(Q + 1): s = (q / Q - .5) * 2; wd = pi / n * 1.16 * (1 - .12 * t); V.append((cu + a * (r + .025 * (1 - s * s)) * math.cos(c + s * wd), cv + a * k * (r + .025 * (1 - s * s)) * math.sin(c + s * wd), z + h * (zz + .05 * (1 - s * s) - (.05 * s * s if j == 0 else 0))))
            for j in range(N):
                for q in range(Q): x = j * (Q + 1) + q; G.append((x, x + 1, x + Q + 2, x + Q + 1))
            add(V, G, 'fwhite', True, .5 + .25 * (i % 2)); e = V[:Q + 1]; [rod(e[q], e[q + 1], .006, 'cyan' if ly == 0 else 'fgrey', 4) for q in range(Q)]
    ball(cu, cv, z + h * 1.02, a * .06, 'cyan', 1.4, 12); return z + h * 1.06
def pod(u, v, r, h, z=0): lathe(u, v, [(r * 1.1, z), (r * 1.1, z + .02), (r * .9, z + .03), (r * .95, z + h * .35)], 'glass', 24); lathe(u, v, [(r * 1.06, z + h * .35), (r * 1.1, z + h * .5), (r * .85, z + h * .82), (r * .4, z + h), (.004, z + h * 1.04)], 'fwhite', 24); ring(u, v, z + h * .35, r * 1.04, .007, 'cyan', 24)
def fdisk(a, b=None, cu=0, cv=0): k = (b or a) / a; lathe(cu, cv, [(a * 1.04, 0), (a * 1.02, .025), (a, .035)], 'fwhite', 64, True, k); lathe(cu, cv, [(a * .96, .03), (a * .955, .038)], 'fgrey', 64, True, k); ring(cu, cv, .03, a * 1.0, .007, 'cyan', 64, 0, 2 * pi, k)
def planter(u, v, r=.09, m='leaf', fl=None): lathe(u, v, [(r, 0), (r * 1.15, .05), (r * 1.05, .055)], 'fwhite', 20); bush(u, v, r * .85, m, fl, .04)

# ------------------------------------------------------------ the capital
def palace(st):
    random.seed(3)
    if st == 'fut':
        patch(0, 0, .85, .85, 'gravel', .3, .9, 4); fdisk(.94); fdisk(.8); z = shell(0, 0, .6, .6, .05, .92, 12); lathe(0, 0, [(.05, z - .04), (.022, z + .3), (.006, z + .62)], 'fwhite', 14); ring(0, 0, z + .18, .14, .012, 'cyan'); ring(0, 0, z + .34, .09, .009, 'cyan')
        for k in range(6): a = pi * (-.32 + k * .27); u, v = .8 * math.cos(a), .8 * math.sin(a); pod(u, v, .1, .24, .03) if k % 2 == 0 else planter(u, v, .075, 'leaf2', 'flower')
        steps(0, .62, .12, 2, .06, .03, 'fwhite'); lamp(-.3, .88, .3, st); lamp(.3, .9, .3, st); return (0, 0, z + .62)
    yard(st, .86, .84, 34, 10)
    if st == 'anc':  # Anuradhapura: white walls, stone pillars, a raised middle storey
        box(0, 0, .86, .78, 0, .07, 'ashlar'); box(0, 0, .82, .74, .07, .12, 'stone'); walls(-.05, -.08, .68, .52, .12, .4, 'white', 7, 5, 'teak', False, .045, .15, .085); band(-.05, -.08, .68, .52, .12, .15, 'ashlar')
        colrow(0, 0, .79, .69, .12, .52, 9, 7, 'stone', .025, 'stone', False, (4,)); hip(0, 0, .78, .68, .54, .24, 'terra', .08, .42, True); box(-.02, -.03, .44, .34, .66, 1.02, 'white'); walls(-.02, -.03, .44, .34, .72, .3, 'white', 5, 4, 'teak', False, .035, .12); band(-.02, -.03, .44, .34, .72, .75, 'teak'); hip(-.02, -.03, .44, .34, 1.04, .3, 'terra', .1, None, True, True)
        frus(-.02, -.03, .12, .06, 1.3, .04, .02, 1.4, 'gold'); steps(0, .78, .15, 4, .05, .03); moonstone(0, 1.0, .2); [(guard(u, .94, 0, .22), box(u, .86, .02, .09, 0, .1, 'stone')) for u in (-.21, .21)]
        lamp(-.45, .92, .4, st); lamp(.5, .94, .4, st); pot(-.72, .86, .04, 'brick', 'leaf'); pot(.74, .86, .04, 'brick', 'leaf'); return (-.02, -.03, 1.6)
    if st == 'pol':  # Vejayantapasada: brick storeys stepping back
        box(0, 0, .86, .8, 0, .06, 'dashlar'); box(0, 0, .82, .76, .06, .13, 'stone'); [ball(-.78 + i * .13, .775, .095, .03, 'dstone', .8, 8, None, .3) for i in range(13) if abs(i - 6) > 1]; z = .13
        for i, (a, b, h) in enumerate(((.7, .58, .42), (.54, .44, .32), (.38, .3, .26))):
            walls(0, -.05, a, b, z, h, 'brick', 7 - i * 2, 5 - i, 'stone', True, .04, h * .34, .085 if i == 0 else None, None, 'win', .34, 1 if i == 0 else 0); band(0, -.05, a, b, z, z + .03, 'stone', .025); band(0, -.05, a, b, z + h - .02, z + h + .02, 'stone', .035); band(0, -.05, a, b, z + h + .02, z + h + .045, 'stone', .055); z += h + .045
            if i < 2: rail(0, -.05, a + .03, b + .03, z, .07, 'stone')
            for s in (-1, 1): [box(s * (a - .03), -.05 + t * (b - .03), .035, .035, z - h - .045, z - .02, 'stone') for t in (1,)]
        colrow(0, 0, .78, .7, .13, .46, 9, 7, 'stone', .022, 'stone', False, (4,)); hip(0, -.05, .38, .3, z, .3, 'polr', .08, None, True, True); steps(0, .8, .16, 4, .05, .033, 'stone'); moonstone(0, 1.02, .18); [guard(u, .98, 0, .24) for u in (-.22, .22)]
        lamp(-.5, .95, .42, st); lamp(.52, .95, .42, st); return (0, -.05, z + .5)
    if st == 'kan':  # Kandy: white hall, carved posts, the octagon and the cloud wall
        oldhall(st, -.1, -.14, .7, .52, .46, .44, 7, 4, .12, .17); box(-.1, -.17, .34, .22, .8, 1.1, 'white'); walls(-.1, -.17, .34, .22, .86, .26, 'white', 4, 3, 'teak', False, .035, .11); band(-.1, -.17, .34, .22, .86, .88, 'teak'); kandy(-.1, -.17, .34, .22, 1.12, .4)
        lathe(.66, .5, [(.23, 0), (.23, .05), (.2, .06), (.2, .52)], 'white', 8, False, 1, None, pi / 8); [window(onwall(q, .66, .5, .186), 0, .26, .04, .13, 'teak', True) for q in 'FR']; lathe(.66, .5, [(.215, .2), (.215, .23)], 'teak', 8, False, 1, None, pi / 8); conehut(.66, .5, .31, .5, .4, 'kanr', 8); finial(.66, .5, .88, .9)
        for i in range(14):  # cloud wall
            u = -.86 + i * .095
            if u < .4 and abs(u + .1) > .11: box(u, .88, .048, .024, 0, .13, 'white'); ball(u, .88, .13, .05, 'white', .9, 12); box(u, .905, .014, .004, .06, .1, 'hole')
        lamp(-.3, .76, .4, st); lamp(.14, .76, .4, st); pot(-.6, .74, .035, 'brick', 'leaf'); return (-.1, -.17, 1.7)
    if st == 'col':  # the governor's house
        oldhall(st, 0, -.12, .8, .54, .74, .36, 9, 5, .1, .16, 2); box(0, .42, .25, .2, .1, .86, 'cream'); walls(0, .42, .25, .2, .1, .4, 'cream', 1, 1, 'white', True, .05, .14, .085); walls(0, .42, .25, .2, .5, .36, 'cream', 3, 1, 'white', True, .04, .13); band(0, .42, .25, .2, .5, .52, 'white', .02); band(0, .42, .25, .2, .85, .89, 'white', .03)
        [column(u, .64, .1, .5, 'white', .026) for u in (-.23, -.12, .12, .23)]; box(0, .63, .27, .05, .5, .53, 'white'); rail(0, .63, .25, .04, .53, .08, 'white', 0, 'F'); hexa([(-.29, .2, .89), (.29, .2, .89), (.29, .64, .89), (-.29, .64, .89), (-.002, .2, 1.06), (.002, .2, 1.06), (.002, .64, 1.06), (-.002, .64, 1.06)], 'white'); rowtiles((.31, .66, .88), (.31, .18, .88), (0, .18, 1.08), (0, .66, 1.08), 'colr'); rowtiles((-.31, .18, .88), (-.31, .66, .88), (0, .66, 1.08), (0, .18, 1.08), 'colr')
        box(.46, -.2, .13, .13, .9, 1.42, 'cream'); band(.46, -.2, .13, .13, 1.1, 1.13, 'white', .02); [(pane(onwall(q, .46, -.2, .13), [(.06 * math.cos(k * pi / 8), 1.22 + .06 * math.sin(k * pi / 8)) for k in range(16)], 0, .012, 'lamp'), wbox(onwall(q, .46, -.2, .13), -.004, .004, 1.22, 1.265, .01, .016, 'black'), wbox(onwall(q, .46, -.2, .13), -.004, .03, 1.216, 1.224, .01, .016, 'black')) for q in 'FR']; hip(.46, -.2, .13, .13, 1.43, .24, 'colr', .05, None, True, True)
        steps(0, .68, .16, 3, .05, .033, 'white'); lamp(-.55, .82, .42, st); lamp(.55, .82, .42, st); [bush(u, .74, .075, 'leaf', 'flower') for u in (-.75, -.42, .42, .75)]; palm(-.86, .62, 0, .8, .75, .08); return (.46, -.2, 1.85)
    # modern: pavilions with copper roofs standing in water, after the parliament at Kotte
    patch(0, .1, .8, .75, 'paveg', .25, .4, 9); box(0, 0, .86, .82, 0, .04, 'conc'); box(0, 0, .82, .78, .04, .045, 'pwater'); box(-.1, -.15, .6, .48, .04, .07, 'paveg')
    for u, v, a, b, h in ((-.12, -.2, .56, .42, .62), (.56, .38, .24, .26, .36), (-.54, .5, .25, .22, .32)):
        z = .07; box(u, v, a, b, 0, z, 'conc'); modblock(u, v, a - .05, b - .05, h, 2 if h > .5 else 1, 8 if a > .4 else 4, 6 if a > .4 else 4, 'conc', 'glass', z, False); colrow(u, v, a + .02, b + .02, z, z + h, 8 if a > .4 else 4, 6 if a > .4 else 4, 'conc', .015, 'round', True); A, B = a + .14, b + .14; t = z + h + .02; box(u, v, A, B, t, t + .025, 'dwood'); k = .56
        c0 = [(u + x * A, v + y * B, t + .03) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; c1 = [(u + x * A * k, v + y * B * k, t + .14) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; e0, e1 = (u - A * .4, v, t + (.46 if h > .5 else .34)), (u + A * .4, v, t + (.46 if h > .5 else .34))
        for i, j in ((3, 2), (2, 1), (1, 0), (0, 3)): slope(c0[i], c0[j], c1[j], c1[i], 'copper')
        for p in ((c1[3], c1[2], e1, e0), (c1[1], c1[0], e0, e1), (c1[2], c1[1], e1, e1), (c1[0], c1[3], e0, e0)): slope(*p, 'copper')
        caps(e0, e1, 'copper', .025); [caps(p, q, 'copper', .016) for p, q in ((c1[0], e0), (c1[3], e0), (c1[1], e1), (c1[2], e1))]
    steps(0, .78, .13, 2, .07, .022, 'conc'); box(0, .5, .1, .3, .04, .06, 'paveg'); lamp(-.2, .88, .42, st); lamp(.22, .88, .42, st); [bush(u, v, .07, 'leaf') for u, v in ((-.84, .8), (.82, .78), (.86, -.1))]; [ball(u, v, .05, .03, 'leaf2', .25, 10) for u, v in ((.2, .66), (.28, .6), (-.18, .7))]; return (-.12, -.2, 1.24)

# ------------------------------------------------------------ homes and stores
def house(st):
    random.seed(5)
    if st in ('anc', 'pol'):
        yard(st, .4, .38, 16, 5); w = 'clay' if st == 'anc' else 'brick'; box(0, -.03, .34, .28, 0, .045, 'dearth' if st == 'anc' else 'dashlar'); walls(0, -.07, .29, .2, .045, .33, w, 3, 1, 'wood', st == 'pol', .042, .1, .06); band(0, -.07, .29, .2, .045, .075, 'polr' if st == 'anc' else 'stone', .008)
        [rod((u, .2, .04), (u, .2, .34), .015, 'wood') for u in (-.3, -.1, .1, .3)]; rod((-.32, .2, .34), (.32, .2, .34), .013, 'wood'); hip(0, -.03, .31, .25, .37, .4 if st == 'anc' else .34, 'thatch' if st == 'anc' else 'polr', .1, None, True, st == 'pol')
        jar(.4, .3, .045); jar(.34, .37, .035); logs(-.42, .12, 3, .1, .02, 'v'); basket(-.22, .36, .045, 'orange'); bench(-.05, .34, .07); banana(.43, -.22, .34, .9) if st == 'anc' else pot(.22, .37, .035, 'brick', 'leaf'); return (0, 0, .85)
    if st == 'kan':
        yard(st, .4, .38, 16, 5); box(0, 0, .38, .32, 0, .07, 'ashlar'); walls(0, -.06, .31, .21, .07, .33, 'white', 3, 1, 'teak', False, .042, .12, .06); band(0, -.06, .31, .21, .07, .1, 'polr', .006); colrow(0, 0, .33, .27, .07, .39, 4, 2, 'teak', .016, 'kan'); beam((-.34, .27, .39), (.34, .27, .39), .016, .012, 'teak'); kandy(0, 0, .31, .25, .41, .4, 'kanr', .12); steps(0, .32, .08, 2, .05, .035); pot(-.28, .42, .035, 'brick', 'leaf'); jar(.38, .36, .04); bush(.44, .0, .06, 'leaf', 'flower'); return (0, 0, .85)
    if st == 'col':
        yard(st, .4, .38, 14, 4); box(0, 0, .4, .33, 0, .06, 'ashlar'); walls(0, -.06, .34, .21, .06, .34, 'cream', 3, 2, 'white', False, .04, .13, .055, 'green'); band(0, -.06, .34, .21, .06, .09, 'ashlar', .01); gable(0, -.06, .34, .21, .4, .27, 'colr', 'cream', .07); window(R(0, -.06, .34), 0, .46, .03, .06, 'white', True)
        rowtiles((-.4, .36, .29), (.4, .36, .29), (.4, .14, .38), (-.4, .14, .38), 'colr'); colrow(0, 0, .35, .31, .06, .29, 4, 1, 'white', .017); beam((-.38, .32, .29), (.38, .32, .29), .012, .01, 'white'); rail(0, 0, .35, .31, .06, .08, 'white', 0, 'F', ('F', 0, .09)); box(-.2, -.15, .045, .04, .5, .78, 'dbrick'); box(-.2, -.15, .055, .05, .77, .8, 'stone'); steps(0, .33, .08, 2, .045, .03, 'white'); [bush(u, .41, .05, 'leaf', 'flower') for u in (-.3, .28)]; return (-.2, -.15, .84)
    if st == 'mod':
        patch(0, 0, .38, .36, 'gravel', .24, .4, 7); edge(0, 0, .42, .4, 10, 2); modblock(-.05, -.05, .3, .25, .32, 1, 3, 2, 'conc', 'glass', .03, False); box(.02, -.02, .32, .27, .35, .68, 'white'); [window(F(.02, -.02, .27), x, .44, .055, .15, 'dark', False, 'glass') for x in (-.16, .16)]; [window(R(.02, -.02, .32), x, .44, .05, .13, 'dark', False, 'glass') for x in (-.12, .1)]; box(.02, -.02, .34, .29, .67, .71, 'grey'); wbox(F(.02, -.02, .27), -.05, .05, .36, .67, .0, .012, 'teak')
        box(.02, .29, .3, .06, .35, .372, 'white'); rail(.02, .29, .29, .055, .372, .09, 'steel', 0, 'FRL', None, 'glass'); wbox(F(-.05, -.05, .25), .12, .22, .03, .27, 0, .02, 'teak'); solar(.1, -.08, .71, 2, 1); tank(-.2, -.16, .71); box(.3, .33, .1, .06, 0, .02, 'paveg'); [bush(u, v, .05, 'leaf') for u, v in ((-.36, .33), (-.24, .36), (.42, .1))]; palm(.42, -.28, 0, .62, .55, .05); return (.02, -.1, .95)
    patch(0, 0, .36, .36, 'gravel', .24, .9, 3); fdisk(.42); z = shell(0, -.02, .28, .28, .035, .55, 9); pod(.27, .26, .085, .17, .03); planter(-.28, .28, .055, 'leaf2', 'flower'); lamp(.02, .4, .24, st); return (0, -.02, z)
def store(st):
    random.seed(8)
    if st in OLD:
        yard(st, .4, .38, 14, 5); w = {'anc': 'clay', 'pol': 'brick', 'kan': 'white'}[st]; [lathe(u, v, [(.045, 0), (.04, .1), (.025, .14), (.055, .17), (.055, .19)], 'stone', 10) for u in (-.24, .24) for v in (-.24, .24)]; box(0, 0, .34, .34, .19, .225, 'wood'); [beam((-.34, v, .2), (.36, v, .2), .012, .018, 'dwood') for v in (-.2, 0, .2, .33)]
        if st == 'kan': walls(0, 0, .26, .26, .225, .34, w, 1, 1, 'teak', False, .04, .07, .07); kandy(0, 0, .26, .26, .58, .42)
        else:
            lathe(0, 0, [(.23, .225), (.29, .34), (.3, .46), (.27, .56)], w, 32); [ring(0, 0, z, r, .011, 'bamboo', 32) for z, r in ((.3, .275), (.42, .3), (.53, .285))]; W = F(0, 0, .285); wbox(W, -.065, .065, .32, .47, -.02, .02, 'dwood'); wbox(W, -.052, .052, .33, .46, .0, .026, 'teak'); conehut(0, 0, .42, .5, .46, 'thatch' if st == 'anc' else 'cadjan'); ball(0, 0, .95, .035, 'cadjan', 1.3, 10)
        [rod((x, .52, 0), (x, .32, .22), .012, 'wood') for x in (-.06, .06)]; [rod((-.06, .5 - i * .05, .03 + i * .052), (.06, .5 - i * .05, .03 + i * .052), .009, 'wood') for i in range(4)]; sack(.32, .4, .05); sack(.42, .34, .05); sack(.38, .38, .045, 'cloth', .09); basket(-.34, .36, .05, 'yellow'); jar(-.42, .22, .05); return (0, 0, 1.05)
    if st == 'col':
        yard(st, .42, .38, 14, 4); box(0, 0, .4, .33, 0, .05, 'ashlar'); walls(0, 0, .37, .29, .05, .44, 'brick', 3, 2, 'white', True, .04, .1, .085); band(0, 0, .37, .29, .05, .08, 'ashlar'); [box(s * .36, .29, .03, .02, .05, .49, 'ashlar') for s in (-1, 1)]; gable(0, 0, .37, .29, .49, .26, 'colr', 'brick', .06); W = R(0, 0, .37); window(W, 0, .52, .04, .06, 'white', True); beam((.37, 0, .7), (.52, 0, .7), .014, .014, 'wood'); rod((.5, 0, .69), (.5, 0, .4), .004, 'rope'); sack(.5, 0, .04, 'cloth', .33)
        crate(-.34, .42, .055); crate(-.24, .44, .045, 0, 'lwood', .4); crate(-.32, .42, .045, .085); barrel(.32, .4); barrel(.42, .36); return (0, 0, .82)
    if st == 'mod':
        patch(0, 0, .42, .4, 'paveg', .22, .35, 7); edge(0, 0, .46, .44, 8, 2); box(-.04, -.06, .36, .29, 0, .42, 'zinc'); [wbox(F(-.04, -.06, .29), -.36 + i * .04, -.345 + i * .04, .03, .42, 0, .008, 'steel') for i in range(18)]; [wbox(R(-.04, -.06, .36), -.28 + i * .04, -.265 + i * .04, .03, .42, 0, .008, 'steel') for i in range(14)]
        gable(-.04, -.06, .36, .29, .42, .12, 'zinc', 'zinc', .05); W = F(-.04, -.06, .29); wbox(W, -.2, .1, .02, .3, .005, .02, 'dark'); [wbox(W, -.19, .09, .04 + i * .035, .065 + i * .035, .01, .026, 'grey') for i in range(7)]; wbox(W, -.24, .14, .31, .34, .0, .09, 'blue'); cyl(.36, .26, .09, .02, .4, 'conc', None, 24); [ring(.36, .26, z, .091, .006, 'steel', 24) for z in (.1, .2, .3)]; lathe(.36, .26, [(.095, .4), (.05, .47), (.01, .48)], 'steel', 24)
        [box(-.34 + i * .09, .38, .035, .035, .0, .012, 'lwood') for i in range(2)]; crate(-.34, .37, .04, .012, 'lwood'); crate(-.25, .38, .04, .012, 'orange'); barrel(-.1, .4, .04, .1, 'blue'); barrel(-.02, .41, .04, .1, 'blue'); lamp(.16, .42, .34, st); return (-.04, -.06, .62)
    patch(0, 0, .36, .36, 'gravel', .24, .9, 3); fdisk(.44)
    for u, v, r, h in ((-.12, -.12, .22, .6), (.22, .12, .15, .42), (-.14, .26, .11, .3)): lathe(u, v, [(r, .035), (r * 1.02, h * .5), (r, h * .86), (r * .7, h), (.01, h * 1.06)], 'fwhite', 32); [ring(u, v, h * t, r * 1.02, .009, 'cyan', 32) for t in (.22, .78)]; lathe(u, v, [(r * 1.005, h * .34), (r * 1.025, h * .5), (r * 1.005, h * .66)], 'glass', 32)
    [box(.3 + i * .09, .34 - i * .08, .035, .035, .035, .1, 'fgrey') for i in range(2)]; return (-.12, -.12, .66)

# ------------------------------------------------------------ soldiers
def target(u, v):
    for s in (-1, 1): rod((u + s * .05, v + .02, 0), (u, v - .02, .24), .011, 'wood')
    rod((u, v - .1, 0), (u, v - .03, .22), .011, 'wood'); W = F(u, v, 0)
    for i, (r, m) in enumerate(((.1, 'straw'), (.085, 'cloth'), (.06, 'red'), (.035, 'cloth'), (.015, 'red'))): pane(W, [(r * math.cos(k * pi / 10), .2 + r * math.sin(k * pi / 10)) for k in range(20)], -.03 if i == 0 else 0, .008 + i * .003, m)
    rod((u + .02, v + .02, .22), (u + .05, v + .16, .27), .005, 'wood')
def rack(u, v, n=6, m='steel', L=.36):
    rod((u - .05, v, 0), (u - .05, v, .2), .012, 'wood'); rod((u + n * .07, v, 0), (u + n * .07, v, .2), .012, 'wood'); rod((u - .07, v, .18), (u + n * .07 + .02, v, .18), .011, 'wood')
    for i in range(n): x = u + i * .07; rod((x, v + .07, 0), (x, v - .03, L), .007, 'lwood'); rod((x, v - .03, L), (x, v - .05, L + .07), .015, m, 6, .001)
def shieldp(u, v, m='red', z=.1, r=.06): W = F(u, v, 0); pane(W, [(r * math.cos(k * pi / 10), z + r * math.sin(k * pi / 10)) for k in range(20)], -.005, .008, m); pane(W, [(r * .7 * math.cos(k * pi / 10), z + r * .7 * math.sin(k * pi / 10)) for k in range(20)], 0, .011, 'yellow'); ball(u, v + .015, z, r * .3, 'steel', 1, 10)
def barracks(st):
    random.seed(11)
    if st == 'fut':
        patch(0, 0, .82, .82, 'gravel', .3, .5, 3); fdisk(.9, .9); z = shell(-.12, -.2, .62, .5, .035, .68, 12); pod(.62, .3, .13, .3, .03); pod(-.55, .58, .12, .26, .03)
        for i in range(3): u = .05 + i * .18; box(u, .66, .06, .012, .035, .24, 'cyan'); [rod((u + s * .065, .66, .035), (u + s * .065, .66, .27), .009, 'fwhite') for s in (-1, 1)]
        lamp(.8, .0, .34, st); lamp(-.2, .85, .34, st); return (-.12, -.2, z)
    yard(st, .86, .84, 34, 10)
    if st == 'mod':
        z = modblock(-.16, -.28, .64, .42, .62, 2, 8, 5, 'conc', 'glass', .04, True, 'green'); door(F(-.16, -.28, .42), 0, .08, .24, .04, 'glass', 'dark', False, False); patch(0, .55, .7, .22, 'asphalt', .2, .3, 2)
        for i in range(4): u = -.6 + i * .06; [sack(u + .02 * (j % 2), .52, .035, 'sand', j * .035) for j in range(3)] if False else None
        for j in range(3): [lathe(-.72 + i * .085 + (j % 2) * .04, .78, [(.03, j * .035), (.045, j * .035 + .018), (.03, j * .035 + .036)], 'sand', 10, True, .6) for i in range(6 - j)]
        rod((.45, .6, 0), (.45, .6, .95), .012, 'steel'); target(.3, .66); target(.58, .68); [cyl(-.1 + k * .08, .72, .03, 0, .09, 'green') for k in range(2)]; lamp(.8, .2, .46, st); lamp(-.84, .5, .46, st); return (-.16, -.28, z + .2)
    z = oldhall(st, -.14, -.26, .66, .46, .42, .38, 7, 4, .09, .16); rack(-.74, .55, 6); target(.3, .62); target(.58, .66)
    [shieldp(-.2 + i * .13, .52, m, .075, .065) for i, m in enumerate(('red', 'teal'))] if st != 'col' else None
    if st == 'col':
        box(.62, -.34, .18, .18, 0, 1.0, 'ashlar'); band(.62, -.34, .18, .18, .98, 1.04, 'stone', .03); [box(.62 + a * .17, -.34 + b * .17, .045, .045, 1.04, 1.12, 'stone') for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]; [window(onwall(q, .62, -.34, .18), 0, z0, .035, .13, 'stone', True) for q in 'FR' for z0 in (.35, .7)]; barrel(-.1, .66); barrel(-.0, .7); [ball(-.28 + i * .07, .74 + (i % 2) * .05, .03, .03, 'dark', 1, 10) for i in range(4)]; lamp(.82, .3, .44, st); lamp(-.86, .7, .44, st); return (.62, -.34, 1.06)
    if st == 'pol': box(.66, -.02, .1, .1, 0, .1, 'dashlar'); lathe(.66, -.02, [(.03, .1), (.08, .16), (.09, .2)], 'dark', 14); [ball(.66 + random.uniform(-.03, .03), -.02 + random.uniform(-.03, .03), .22 + i * .03, .035 - i * .006, 'fire', 1.4, 8) for i in range(4)]
    logs(-.2, .76, 3, .12, .025); lamp(.82, .34, .42, st); lamp(-.86, .72, .42, st); pot(.78, .74, .035, 'brick', 'leaf') if st == 'kan' else None; return (-.14, -.26, z + .15)
def stable(st):
    random.seed(13); old = st in OLD; f = 'wood' if old else 'white' if st == 'col' else 'steel' if st == 'mod' else 'fwhite'; patch(0, 0, .84, .84, 'dearth' if st != 'fut' else 'sand', .28, .35, 5); edge(0, 0, .9, .9, 34, 8)
    cu, cv, a, b = -.08, -.46, .72, .33; w, r = {'anc': ('clay', 'thatch'), 'pol': ('brick', 'polr'), 'kan': ('white', 'kanr'), 'col': ('cream', 'colr'), 'mod': ('conc', 'zinc'), 'fut': ('fwhite', 'fwhite')}[st]
    P = ((-.3, .86), (-.86, .86), (-.86, -.1)); Q = ((.86, -.5), (.86, .86), (.3, .86)); [fence(p, .34, f, (.35, .78), .24, .024 if old else .016) for p in (P, Q)]; [rod((u, .86, 0), (u, .86, .56), .03 if old else .02, f) for u in (-.3, .3)]; beam((-.36, .86, .55), (.36, .86, .55), .02, .026, f); shieldp(0, .88, 'red', .55, .065) if old else None
    box(cu, cv - b, a, .022, 0, .5, w); box(cu - a, cv, .022, b, 0, .5, w)
    if st == 'fut': [rod((cu + x * a, cv + b, 0), (cu + x * a, cv + b, .52), .02, f) for x in (-1, -.33, .33, 1)]; z = shell(cu, cv, .8, .42, .36, .42, 12, False)
    else:
        colrow(cu, cv, a, b, 0, .5, 4, 2, {'pol': 'stone', 'kan': 'teak', 'col': 'white'}.get(st, 'wood' if old else 'steel'), .032, {'pol': 'stone', 'kan': 'kan'}.get(st, 'round')); beam((cu - a, cv + b, .5), (cu + a, cv + b, .5), .018, .02, 'wood' if old else 'white')
        z = kandy(cu, cv, a, b, .53, .44, 'kanr') if st == 'kan' else gable(cu, cv, a, b, .52, .22, 'zinc', 'conc', .09) if st == 'mod' else hip(cu, cv, a, b, .53, .38, r, .11, None, True, st == 'pol')
    [leaves(cu + x, cv + .04, .07, .13, 'straw', 150, .06, .6) for x in (-.48, 0, .46)]; [box(cu + x, cv, .012, b - .02, 0, .22, 'wood' if old else 'steel') for x in (-.24, .24)]
    box(.5, .46, .2, .09, 0, .11, 'ashlar' if st != 'fut' else 'fgrey'); box(.5, .46, .17, .06, .08, .115, 'water'); leaves(-.52, .4, .05, .17, 'straw', 220, .06, .7); leaves(.2, .62, .03, .08, 'leaf2', 70, .06, .5); [rod((.02 + i * .03, .3 + i * .02, .02), (.3 + i * .02, .36 + i * .05, .03), .022, 'wood') for i in range(2)] if old else None
    lamp(-.46, .95, .42, st); lamp(.46, .95, .42, st); tree(-.74, -.2, 0, .62) if st != 'fut' else None; return (cu, cv, z + .1)

# ------------------------------------------------------------ town
def heal(st):
    random.seed(17)
    if st == 'fut': patch(0, 0, .36, .36, 'gravel', .24, .9, 3); fdisk(.43); z = shell(0, -.04, .3, .28, .035, .5, 9); W = F(0, -.04, .3); [planter(u, v, .055, m, 'flower') for u, v, m in ((-.3, .26, 'leaf2'), (.32, .22, 'leaf'), (.02, .4, 'leaf2'))]; return (0, -.04, z)
    yard(st, .4, .4, 14, 4)
    if st == 'mod': z = modblock(-.02, -.08, .34, .28, .5, 2, 3, 2, 'conc', 'glass', .03, True, 'green'); W = F(-.02, -.08, .28); wbox(W, .12, .28, .33, .49, 0, .05, 'white'); wbox(W, .185, .215, .35, .47, .04, .058, 'green'); wbox(W, .14, .26, .395, .425, .04, .058, 'green'); z += .1
    else: z = oldhall(st, -.02, -.08, .35, .29, .34, .32, 3, 2, .07, .12, 1, .08, .055)
    for i, (u, v) in enumerate(((-.42, .34), (-.3, .4), (-.18, .42), (.24, .4), (.36, .36), (.44, .24))): pot(u, v, .032, 'brick' if st != 'mod' else 'white', ('leaf2', 'leaf', 'dleaf')[i % 3])
    if st != 'mod': box(.4, .02, .05, .07, 0, .08, 'stone'); lathe(.4, .02, [(.03, .08), (.045, .12), (.035, .12)], 'dstone', 12); rod((.4, .02, .1), (.43, .04, .19), .009, 'wood'); rod((-.42, -.05, .24), (-.42, .25, .24), .006, 'rope'); [(rod((-.42, v, 0), (-.42, v, .25), .009, 'wood')) for v in (-.05, .25)]; [leaves(-.42, -.02 + i * .06, .2, .03, 'leaf2', 18, .04, 1.5, False) for i in range(5)]
    return (-.02, -.08, z + .1)
def stall(u, v, c, kind, w='wood', r=0):
    with at(u, v, 0, r):
        [rod((a, b, 0), (a, b, h), .012, w) for a in (-.2, .2) for b, h in ((-.12, .42), (.14, .34))]; n = 8
        for i in range(n):
            x0 = -.23 + i * .0575; V = []; G = []
            for j in range(6): t = j / 5; V += [(x0, -.17 + t * .38, .45 - .1 * t - .025 * math.sin(pi * t)), (x0 + .0575, -.17 + t * .38, .45 - .1 * t - .025 * math.sin(pi * t))]; j and G.append((j * 2 - 2, j * 2 - 1, j * 2 + 1, j * 2))
            V += [(x0, .212, .31), (x0 + .029, .212, .295), (x0 + .0575, .212, .31)]; G.append((10, 11, 14, 13, 12)); add(V, G, c if i % 2 else 'cloth')
        box(0, .04, .19, .09, 0, .14, 'lwood' if w == 'wood' else 'conc'); box(0, .05, .2, .11, .14, .155, 'lwood' if w == 'wood' else 'white')
        if kind == 'fruit':
            for i in range(4): x = -.14 + i * .093; box(x, .07, .04, .06, .155, .175, 'wood'); [ball(x + random.uniform(-.025, .025), .07 + random.uniform(-.045, .045), .18 + random.uniform(0, .012), .017, ('orange', 'red', 'leaf2', 'yellow')[i], 1, 8) for _ in range(11)]
        elif kind == 'cloth': [rod((-.14 + i * .045, -.02, .17 + (i % 2) * .03), (-.14 + i * .045, .13, .17 + (i % 2) * .03), .02, ('red', 'teal', 'yellow', 'orange', 'blue', 'green', 'cloth')[i], 8) for i in range(7)]
        elif kind == 'pots': [jar(-.14 + i * .07, .04 + (i % 2) * .05, .03, .155) for i in range(5)]
        elif kind == 'spice': [(lathe(-.14 + i * .07, .04 + (i % 2) * .06, [(.034, .155), (.038, .175)], 'cloth', 10), lathe(-.14 + i * .07, .04 + (i % 2) * .06, [(.033, .175), (.004, .205)], ('orange', 'red', 'yellow', 'dwood', 'green')[i], 10)) for i in range(5)]
        elif kind == 'fish': [ball(-.14 + i * .04, .06 + (i % 2) * .05, .17, .014, 'steel', 1.0, 8) for i in range(8)]; box(0, .06, .17, .07, .155, .162, 'fwhite')
        rod((.17, .13, .35), (.17, .13, .31), .003, 'dark'); ball(.17, .13, .295, .018, 'lamp', 1.2, 8)
def market(st):
    random.seed(19); old = st in OLD; patch(0, .08, .86, .8, 'sand' if st not in ('mod', 'fut') else 'paveg', .28, .4, 6); edge(0, .06, .9, .86, 30, 7); w = 'wood' if old or st == 'col' else 'steel'
    if st == 'fut': fdisk(.66, .34, -.08, -.5); z = shell(-.08, -.5, .58, .27, .035, .52, 12)
    elif st == 'mod': z = modblock(-.08, -.52, .68, .3, .56, 2, 8, 3, 'conc', 'glass', .04, True, 'red') + .1
    else: z = oldhall(st, -.08, -.5, .7, .33, .38, .32, 6, 2, .06, .13, 1, .09, .07)
    for (u, v, k, c) in ((-.62, .22, 'fruit', 'red'), (-.06, .2, 'cloth', 'yellow'), (.52, .14, 'pots', 'teal'), (-.36, .7, 'spice', 'green'), (.26, .68, 'fruit', 'orange')): stall(u, v, c, k, w, random.uniform(-.1, .1))
    if old or st == 'col': cart(.68, .6, -.5, 'cloth')
    [basket(u, v, .045, m) for u, v, m in ((-.04, .82, 'red'), (.06, .88, 'yellow'), (-.72, .56, 'leaf2'))]; crate(-.82, .02, .05); sack(.84, .3, .045); sack(.88, .2, .045); return (-.08, -.5, z + .1)
def school(st):
    random.seed(23)
    if st in OLD:  # open teaching hall under a great tree
        yard(st, .86, .82, 32, 9); S = ST[st]; box(.06, -.06, .74, .58, 0, .05, S[2]); box(.06, -.06, .7, .54, .05, .1, 'stone'); box(.06, -.56, .66, .03, .1, .5, S[0]); box(-.58, -.06, .03, .5, .1, .5, S[0]); colrow(.06, -.06, .66, .5, .1, .52, 6, 5, S[3], .028, S[4]); beam((-.62, .44, .52), (.74, .44, .52), .018, .018, 'teak'); beam((.72, .46, .52), (.72, -.58, .52), .018, .018, 'teak'); z = roof(st, .06, -.06, .68, .52, .55, .46)
        box(.06, -.34, .16, .1, .1, .24, 'lwood'); ball(.06, -.4, .34, .09, 'gold', 1.2, 14); [(ball(-.36 + i * .2, .06 + (i % 2) * .18, .13, .05, 'orange' if i % 3 == 1 else 'cloth', .9, 10), ball(-.36 + i * .2, .05 + (i % 2) * .18, .2, .026, 'wood', 1, 8)) for i in range(5)]
        box(-.72, .62, .16, .16, 0, .09, 'ashlar'); tree(-.72, .62, .06, 1.15, 'leaf', 8); steps(.1, .52, .13, 2, .07, .05); moonstone(.1, .72, .13); lamp(.72, .7, .42, st); lamp(-.3, .78, .42, st); bench(.45, .72, .12, .2); return (.06, -.06, z + .15)
    if st == 'fut': patch(0, 0, .84, .84, 'gravel', .3, .6, 3); fdisk(.92); z = shell(0, -.16, .62, .5, .035, .7, 12); [box(.36 + i * .2, .56 - i * .12, .08, .008, .2, .38, 'cyan') for i in range(2)]; [planter(u, v, .085, 'leaf', 'flower') for u, v in ((-.64, .5), (-.4, .68), (.78, .1))]; tree(-.72, .1, 0, .6); lamp(0, .8, .34, st); return (0, -.16, z)
    yard(st, .88, .84, 30, 7)
    if st == 'col':
        z = oldhall(st, 0, -.2, .78, .48, .66, .34, 7, 4, .09, .15, 2); box(0, -.1, .12, .12, .94, 1.28, 'cream'); band(0, -.1, .12, .12, 1.22, 1.26, 'white', .02); [(window(onwall(q, 0, -.1, .12), 0, 1.06, .045, .1, 'white', True, 'hole'), None) for q in 'FR']; lathe(0, -.1, [(.02, 1.12), (.045, 1.1), (.05, 1.08)], 'gold', 10); hip(0, -.1, .12, .12, 1.28, .2, 'colr', .05, None, True, True); z = 1.62
    else: z = modblock(0, -.22, .78, .42, .62, 2, 9, 5, 'conc', 'glass', .04, True, 'orange') + .12; door(F(0, -.22, .42), 0, .1, .24, .04, 'glass', 'dark', False, False); patch(.4, .55, .3, .18, 'asphalt', .08, .2, 2, .006); rod((.72, .55, 0), (.72, .55, .42), .014, 'dark'); box(.68, .55, .008, .08, .32, .46, 'white'); ring(.63, .55, .34, .035, .006, 'orange', 14)
    tree(-.72, .62, 0, .85); bench(-.42, .66, .1); lamp(.8, .4, .44, st); lamp(-.2, .8, .44, st); [bush(u, .4 if st == 'col' else .28, .055, 'leaf', 'flower') for u in (-.6, -.35, .35, .6)]; return (0, -.1 if st == 'col' else -.22, z)
def builder(st):
    random.seed(27)
    if st == 'fut':
        patch(0, 0, .36, .36, 'gravel', .24, .9, 3); fdisk(.43); pod(-.14, -.12, .2, .42, .03); cyl(.16, .16, .15, .035, .05, 'fgrey', None, 28); ring(.16, .16, .055, .12, .008, 'cyan', 28); box(.16, .16, .05, .05, .16, .19, 'fwhite'); [(rod((.16, .16, .18), (.16 + a * .1, .16 + b * .1, .2), .007, 'fdark'), cyl(.16 + a * .1, .16 + b * .1, .045, .2, .207, 'cyan', None, 14)) for a in (-1, 1) for b in (-1, 1)]; [box(-.34 + i * .07, .28 + i * .05, .03, .03, .035, .1, 'fgrey') for i in range(3)]; return (-.14, -.12, .5)
    yard(st, .4, .4, 14, 5); old = st in OLD
    if st == 'mod':
        box(-.1, -.1, .27, .24, .02, .34, 'yellow'); [wbox(F(-.1, -.1, .24), -.26 + i * .05, -.24 + i * .05, .03, .33, 0, .008, 'orange') for i in range(11)]; window(F(-.1, -.1, .24), -.12, .14, .07, .11, 'white', False, 'glass'); door(F(-.1, -.1, .24), .12, .05, .22, .03, 'conc', 'white', False, True, False); window(R(-.1, -.1, .27), 0, .14, .08, .11, 'white', False, 'glass'); box(-.1, -.1, .29, .26, .34, .37, 'grey')
        for z in range(8): [rod((.3 + a * .035, -.26 + b * .035, z * .13), (.3 + a * .035, -.26 + b * .035, z * .13 + .13), .006, 'yellow') for a in (-1, 1) for b in (-1, 1)]; rod((.265, -.225, z * .13), (.335, -.225, z * .13 + .13), .005, 'yellow'); rod((.335, -.225, z * .13), (.335, -.295, z * .13 + .13), .005, 'yellow')
        [rod((.3, -.5, 1.04 + s), (.3, .45, 1.04 + s), .008, 'yellow') for s in (0, .05)]; [rod((.3, -.5 + i * .1, 1.04), (.3, -.45 + i * .1, 1.09), .005, 'yellow') for i in range(9)]; box(.3, -.46, .04, .05, .96, 1.05, 'conc'); rod((.3, .36, 1.04), (.3, .36, .4), .003, 'dark'); beam((.2, .36, .4), (.4, .36, .4), .015, .015, 'steel')
        [box(-.2, .34 + j * .04, .12 - j * .01, .016, 0, .05, 'lwood') for j in range(3)]; [cyl(.12 + i * .07, .4, .03, 0, .1, 'orange') for i in range(2)]; return (-.1, -.1, .5)
    r = {'anc': 'thatch', 'pol': 'polr', 'kan': 'kanr', 'col': 'colr'}[st]; box(-.04, -.06, .34, .3, 0, .04, ST[st][2]); colrow(-.04, -.06, .29, .25, .04, .42, 3, 3, ST[st][3] if st != 'anc' else 'wood', .022, ST[st][4] if st != 'anc' else 'round', True); box(-.04, -.31, .29, .016, .04, .4, ST[st][0] if st != 'anc' else 'clay'); z = kandy(-.04, -.06, .29, .25, .44, .36) if st == 'kan' else hip(-.04, -.06, .29, .25, .44, .32, r, .09, None, True, st == 'pol')
    box(-.04, .02, .18, .08, .12, .145, 'teak'); [rod((-.04 + a * .15, .02 + b * .06, .04), (-.04 + a * .15, .02 + b * .06, .13), .012, 'wood') for a in (-1, 1) for b in (-1, 1)]; beam((-.18, .02, .155), (.1, .05, .155), .03, .01, 'lwood'); rod((.06, 0, .16), (.12, .06, .16), .007, 'wood'); box(.06, .0, .02, .012, .155, .18, 'dark')
    logs(-.3, .38, 4, .13, .024); [beam((.2, .3 + i * .035, .012 + (i % 2) * .02), (.44, .3 + i * .035, .012 + (i % 2) * .02), .014, .009, 'lwood') for i in range(4)]; [box(.36 + (i % 2) * .07, .08 + (i // 2) * .09, .032, .04, 0, .05, 'ashlar') for i in range(4)]; [rod((.34 + s * .03, -.2, 0), (.28 + s * .03, -.2, .5), .008, 'bamboo') for s in (-1, 1)]; return (-.04, -.06, z)

# ------------------------------------------------------------ works, hospitals, machines
def foundry(st):
    random.seed(31); w = {'kan': 'brick', 'col': 'brick', 'mod': 'conc', 'fut': 'fwhite'}[st]
    if st == 'fut': patch(0, 0, .84, .84, 'gravel', .3, .6, 3); fdisk(.92); z = shell(-.2, -.12, .52, .5, .035, .6, 12); [(lathe(u, v, [(.15, .035), (.1, .4), (.07, h), (.085, h + .04)], 'fwhite', 24), ring(u, v, h * .6, .092, .01, 'cyan', 24), cyl(u, v, .06, h + .03, h + .05, 'cyan')) for u, v, h in ((.6, -.35, 1.1), (.64, .12, .8))]; box(.2, .68, .14, .1, .035, .15, 'fgrey'); [ball(.12 + i * .08, .68, .17, .03, 'cyan', 1, 10) for i in range(3)]; return (-.2, -.12, z)
    patch(0, 0, .84, .84, 'ash' if st != 'mod' else 'gravel', .28, .4, 6); edge(0, 0, .9, .88, 26, 9)
    if st == 'mod': box(-.2, -.12, .58, .54, 0, .04, 'grey'); walls(-.2, -.12, .56, .52, .04, .42, 'conc', 5, 4, 'dark', False, .07, .16, None, None, 'glass'); [(hexa([(-.76, -.64 + i * .35, .46), (.36, -.64 + i * .35, .46), (.36, -.3 + i * .35, .46), (-.76, -.3 + i * .35, .46), (-.76, -.32 + i * .35, .64), (.36, -.32 + i * .35, .64), (.36, -.3 + i * .35, .64), (-.76, -.3 + i * .35, .64)], 'zinc'), wbox(F(-.2, -.3 + i * .35, 0), -.54, .54, .49, .62, 0, .008, 'glass')) for i in range(3)]; z = .7
    else:
        box(-.2, -.12, .58, .54, 0, .05, 'dashlar'); walls(-.2, -.12, .55, .5, .05, .42, w, 5, 4, 'stone' if st == 'kan' else 'white', True, .045, .12, .12); z = roof(st, -.2, -.12, .55, .5, .49, .36) if st == 'kan' else gable(-.2, -.12, .55, .5, .47, .32, 'colr', 'brick', .07); st == 'col' and box(-.2, -.12, .3, .06, .76, .86, 'dwood'); st == 'col' and gable(-.2, -.12, .32, .08, .86, .06, 'colr', 'dwood', .04)
    box(.6, -.32, .21, .21, 0, .1, 'dashlar'); frus(.6, -.32, .19, .19, .1, .13, .13, .56, w if st != 'mod' else 'brick'); lathe(.6, -.32, [(.115, .56), (.085, 1.3), (.105, 1.33), (.105, 1.38), (.07, 1.38)], 'brick' if st != 'mod' else 'conc', 20); [ring(.6, -.32, z_, r, .009, 'dark' if st != 'mod' else 'red', 20) for z_, r in ((.75, .112), (1.0, .102), (1.2, .094))]; W = F(.6, -.32, .2); pane(W, outline(0, .1, .075, .1, True, 1.3), -.04, .0, 'stone'); pane(W, outline(0, .1, .075, .1, True), -.03, .006, 'fire')
    pane(F(-.2, -.12, .5 if st != 'mod' else .52), outline(.0, .05, .11, .2, st != 'mod', 1), 0, .022, 'fire'); [lathe(.2 + i * .13, .6 + (i % 2) * .06, [(.05, 0), (.04, .05), (.045, .06)], 'dwood', 10) and None for i in range(2)]
    [(rod((.1 + i * .2, .74, .09), (.3 + i * .2, .56, .13), .034, 'dark', 12, .028), box(.2 + i * .2, .65, .05, .04, 0, .08, 'wood')) for i in range(3)]; [ball(-.72 + (i % 4) * .06 + (i // 4) * .03, .62, .03 + (i // 4) * .05, .03, 'dark', 1, 10) for i in range(7)]; [rock(-.4 + random.uniform(-.12, .12), .68 + random.uniform(-.08, .08), random.uniform(.03, .06), 'dark') for _ in range(9)]; box(.82, .3, .06, .04, .04, .1, 'dark'); rod((.82, .3, 0), (.82, .3, .05), .04, 'wood', 10); lamp(-.86, .4, .42, st); lamp(.86, .6, .42, st); return (-.2, -.12, z + .1)
def hospital(st):
    random.seed(37)
    if st == 'fut': patch(0, 0, .84, .84, 'gravel', .3, .6, 3); fdisk(.92); z = shell(-.05, -.15, .66, .54, .035, .74, 14); pod(.6, .5, .13, .26, .03); u, v = -.45, .62; cyl(u, v, .2, .035, .05, 'fwhite', None, 32); box(u, v, .11, .03, .05, .055, 'red'); box(u, v, .03, .11, .05, .056, 'red')
    else:
        yard(st, .88, .84, 30, 6); z = oldhall(st, -.04, -.18, .8, .5, .7, .34, 8, 4, .09, .15, 2) if st == 'col' else modblock(-.04, -.2, .8, .46, .84, 3, 9, 5, 'white', 'glass', .04, True, 'green') + .12; e = .34 if st == 'col' else .28; W = F(-.04, 0, e)
        if st == 'mod': box(-.04, .44, .2, .16, .28, .31, 'white'); [rod((-.04 + s * .18, .57, 0), (-.04 + s * .18, .57, .28), .012, 'steel') for s in (-1, 1)]; patch(-.04, .6, .3, .15, 'asphalt', .08, .2, 2, .006)
        wbox(W, .34, .56, .5, .72, 0, .04, 'white'); wbox(W, .43, .47, .53, .69, .03, .048, 'red'); wbox(W, .37, .53, .59, .63, .03, .048, 'red')
        with at(.42, .66, 0, .15):  # ambulance
            box(0, 0, .17, .07, .035, .17, 'white'); box(.2, 0, .04, .068, .035, .12, 'white'); wbox(R(0, 0, .172), -.06, .06, .11, .16, 0, .006, 'glassd'); wbox(F(0, 0, .07), -.16, .16, .075, .095, 0, .004, 'red'); box(.1, 0, .02, .05, .17, .185, 'redl'); [rod((x, y - .012, .035), (x, y + .012, .035), .035, 'black', 12) for x in (-.1, .15) for y in (-.07, .07)]
        [tree(u, .72, 0, .6) for u in (-.76,)]; [bush(u, .36, .05, 'leaf', 'flower') for u in (-.62, -.46, -.3)]
    lamp(-.24, .82, .42, st); lamp(.82, .4, .42, st); return (-.05, -.18, z)
def garage(st):
    random.seed(41); md = st == 'mod'; patch(0, 0, .86, .86, 'asphalt' if md else 'gravel', .24, .3, 6); edge(0, 0, .92, .92, 22, 5); w = 'conc' if md else 'fwhite'; box(-.05, -.28, .8, .5, 0, .5, w); n = 18; P = [(-.28 + .56 * math.cos(pi * i / n), .48 + .28 * math.sin(pi * i / n)) for i in range(n + 1)]; V = [(-.89, v, z) for v, z in P] + [(.79, v, z) for v, z in P]; add(V, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], 'zinc' if md else 'fwhite', True); [add([(u, v, z) for v, z in P], [tuple(range(n + 1))], w) for u in (-.87, .77)]
    for k in range(13): u = -.86 + k * .135; [rod((u, P[i][0], P[i][1] + .004), (u, P[i + 1][0], P[i + 1][1] + .004), .007, 'steel' if md else 'fgrey', 4) for i in range(n)]
    for i, u in enumerate((-.52, 0, .52)):
        W = F(-.05 + u, -.28, .5); wbox(W, -.21, .21, .0, .4, 0, .02, 'yellow' if md else 'cyan'); wbox(W, -.185, .185, .0, .375, .0, .024, 'hole' if i == 1 else 'grey'); i == 1 or [wbox(W, -.18, .18, .02 + j * .045, .052 + j * .045, .02, .03, 'steel' if md else 'fgrey') for j in range(8)]
    with at(-.05, .24, 0, pi / 2):  # a half-built lorry in the open bay
        box(0, 0, .2, .07, .05, .075, 'dark'); box(.14, 0, .07, .075, .075, .19, 'green' if md else 'fwhite'); wbox(R(.14, 0, .07), -.055, .055, .13, .18, 0, .005, 'glassd'); [rod((x, y - .015, .045), (x, y + .015, .045), .045, 'black', 14) for x in (-.12, .13) for y in (-.08, .08)]
    W = R(-.05, -.28, .8); [window(W, x, .2, .08, .12, 'dark' if md else 'fgrey', False, 'glass') for x in (-.25, .05, .32)]; wbox(F(-.05, -.28, .5), -.78, .78, .43, .47, 0, .03, 'dark')
    [barrel(.7 + (i % 2) * .09, .56 + (i // 2) * .1, .042, .12, ('blue', 'orange', 'red', 'blue')[i]) for i in range(4)]; [ring(-.74, .62, .025 + i * .045, .06, .024, 'black', 18) for i in range(3)]; ring(-.6, .72, .025, .06, .024, 'black', 18); crate(-.35, .74, .05); box(.35, .74, .12, .05, 0, .09, 'red'); lamp(.2, .86, .46, st); lamp(-.86, .4, .46, st); return (-.05, -.28, .8)
def airfield(st):
    random.seed(43); md = st == 'mod'; patch(0, 0, .88, .88, 'asphalt' if md else 'gravel', .22, .3, 6); edge(0, 0, .94, .94, 20, 4); u, v = .24, .24; cyl(u, v, .58, 0, .022, 'grey' if md else 'fwhite', None, 56); cyl(u, v, .55, .022, .028, 'asphalt' if md else 'fgrey', None, 56); ring(u, v, .028, .47, .012, 'yellow' if md else 'cyan', 56); [box(u + d, v, .03, .17, .028, .032, 'white' if md else 'cyan') for d in (-.12, .12)]; box(u, v, .12, .028, .028, .0325, 'white' if md else 'cyan')
    for k in range(10): a = k * pi / 5; lathe(u + .56 * math.cos(a), v + .56 * math.sin(a), [(.02, .02), (.016, .045), (.003, .05)], 'redl' if md else 'cyan', 8)
    if md:
        modblock(-.56, -.56, .34, .3, .36, 1, 4, 3, 'conc', 'glass', .03, False); frus(-.62, -.62, .12, .12, .42, .09, .09, .95, 'conc'); [window(onwall(q, -.62, -.62, .1), 0, .6, .03, .12, 'grey', False, 'glass') for q in 'FR']; box(-.62, -.62, .17, .17, .95, .99, 'white'); frus(-.62, -.62, .13, .13, .99, .18, .18, 1.16, 'glass'); [rod((-.62 + a * .13, -.62 + b * .13, .99), (-.62 + a * .18, -.62 + b * .18, 1.16), .012, 'white') for a in (-1, 1) for b in (-1, 1)]; box(-.62, -.62, .2, .2, 1.16, 1.2, 'red'); rod((-.62, -.62, 1.2), (-.62, -.62, 1.5), .009, 'steel'); ball(-.62, -.62, 1.51, .02, 'redl', 1, 10); rod((-.52, -.7, 1.2), (-.52, -.7, 1.3), .01, 'steel'); lathe(-.52, -.7, [(.01, 1.28), (.05, 1.33), (.055, 1.35)], 'white', 14)
        with at(-.2, -.62, 0, .2): [rod((s * .14, -.2, .02), (s * .14, .2, .02), .01, 'dark') for s in (-1, 1)]
    else: pod(-.52, -.52, .3, .4, 0); lathe(-.58, -.58, [(.12, .36), (.07, .7), (.06, 1.05)], 'fwhite', 24); lathe(-.58, -.58, [(.06, 1.05), (.2, 1.16), (.21, 1.22)], 'glass', 28); lathe(-.58, -.58, [(.23, 1.22), (.2, 1.28), (.02, 1.34)], 'fwhite', 28); ring(-.58, -.58, 1.22, .225, .01, 'cyan', 28); rod((-.58, -.58, 1.3), (-.58, -.58, 1.6), .008, 'fwhite')
    rod((.82, -.56, 0), (.82, -.56, .48), .01, 'steel'); rod((.82, -.56, .46), (.94, -.5, .42), .035, 'orange', 8, .018); barrel(-.78, .4, .045, .12, 'red'); barrel(-.7, .5, .045, .12, 'red'); crate(-.8, .62, .05); lamp(-.8, .84, .42, st); return (-.42, -.78, .5)
bkit.spec('deep', '#22687c', 'water', .12); bkit.spec('sack', '#b89f6f', 'plain')
def aa(st):
    random.seed(44)
    if st == 'fut': patch(0, 0, .34, .34, 'gravel', .24, .9, 3); lathe(0, 0, [(.42, 0), (.42, .05), (.34, .1), (.3, .16), (.2, .18)], 'fwhite', 40); ring(0, 0, .1, .345, .011, 'cyan', 40); [pod(.36 * math.cos(a), .36 * math.sin(a), .05, .12, 0) for a in (.2, 1.4, 2.6, 4.0, 5.2)]; return None
    patch(0, 0, .38, .38, 'dearth', .24, .7, 3); edge(0, 0, .46, .46, 12, 4); cyl(0, 0, .26, 0, .05, 'conc', None, 32)
    for j in range(3):
        for i in range(18):
            a = (i + (j % 2) * .5) * pi / 9
            if not 1.2 < a < 1.75: lathe(0, 0, [(.001, 0)] * 0 + [(.0, 0), (.0, .001)], 'sand', 3) if False else sandbag(.4 * math.cos(a), .4 * math.sin(a), j * .045, a)
    crate(.1, .44, .04, 0, 'green'); [rod((-.12 + i * .03, .47, .02), (-.12 + i * .03, .38, .02), .012, 'gold', 8, .006) for i in range(3)]; return None
def sandbag(u, v, z, a):
    with at(u, v, z, a + pi / 2, 1): lathe(0, 0, [(.03, 0), (.044, .008), (.05, .024), (.044, .04), (.03, .048)], 'sack', 4, True, .62, None, pi / 4); box(0, 0, .058, .026, .006, .044, 'sack')
def tower(st):
    random.seed(29)
    if st == 'fut': patch(0, 0, .34, .34, 'gravel', .24, .9, 3); fdisk(.38); lathe(0, 0, [(.26, .03), (.15, .45), (.1, 1.1), (.17, 1.22), (.19, 1.26)], 'fwhite', 36); [ring(0, 0, z, r, .009, 'cyan', 30) for z, r in ((.3, .192), (.65, .137), (.95, .114))]; lathe(0, 0, [(.18, 1.26), (.2, 1.38)], 'glass', 32); lathe(0, 0, [(.24, 1.38), (.22, 1.43), (.08, 1.52), (.02, 1.54)], 'fwhite', 32); ring(0, 0, 1.385, .235, .009, 'cyan', 32); ball(0, 0, 1.6, .055, 'cyan', 1.2, 14); planter(.28, .28, .05, 'leaf2'); return (0, 0, 1.6)
    yard(st, .36, .36, 14, 6)
    if st == 'anc':
        frus(0, 0, .31, .31, 0, .27, .27, .34, 'ashlar'); box(0, 0, .3, .3, .34, .37, 'stone'); [beam((a * .23, b * .23, .37), (a * .21, b * .21, 1.06), .026, .026, 'wood') for a in (-1, 1) for b in (-1, 1)]; [(beam((-.22, .22, z), (.22, .22, z + .3), .011, .016, 'wood'), beam((.22, .22, z), (-.22, .22, z + .3), .011, .016, 'wood'), beam((.22, .22, z), (.22, -.22, z + .3), .011, .016, 'wood'), beam((.22, -.22, z), (.22, .22, z + .3), .011, .016, 'wood')) for z in (.4, .7)]
        box(0, 0, .32, .32, 1.04, 1.08, 'lwood'); [beam((-.34, x, 1.03), (.34, x, 1.03), .014, .018, 'dwood') for x in (-.28, 0, .28)]; fence(((-.3, .3), (.3, .3), (.3, -.3)), 0, 'wood') if False else None
        for s in range(3): [rod((-.3 + i * .05, .3, 1.08), (-.3 + i * .05, .3, 1.24), .008, 'bamboo') for i in range(13)] if s == 0 else [rod((.3, -.3 + i * .05, 1.08), (.3, -.3 + i * .05, 1.24), .008, 'bamboo') for i in range(13)] if s == 1 else None
        rod((-.31, .3, 1.24), (.31, .3, 1.24), .012, 'wood'); rod((.3, .31, 1.24), (.3, -.31, 1.24), .012, 'wood'); [rod((a * .27, b * .27, 1.08), (a * .27, b * .27, 1.46), .018, 'wood') for a in (-1, 1) for b in (-1, 1)]; hip(0, 0, .27, .27, 1.46, .34, 'thatch', .1); ball(.1, .1, 1.3, .03, 'lamp', 1.2, 8); [rod((.1 + s * .04, .46, 0), (.1 + s * .04, .3, 1.08), .009, 'wood') for s in (-1, 1)]; [rod((.06, .455 - i * .0135, .03 + i * .09), (.14, .455 - i * .0135, .03 + i * .09), .007, 'wood') for i in range(12)]; rock(-.34, .36, .05); return (0, 0, 1.9)
    if st == 'pol':
        box(0, 0, .34, .34, 0, .08, 'dashlar'); frus(0, 0, .31, .31, .08, .26, .26, 1.0, 'brick'); [band(0, 0, .3 - i * .017, .3 - i * .017, .34 + i * .3, .375 + i * .3, 'stone', .018) for i in range(3)]; [window(onwall(q, 0, 0, .285 - i * .015), 0, .45 + i * .3, .04, .1, 'stone', True) for q in 'FR' for i in range(2)]; door(F(0, 0, .31), 0, .06, .16, .08, 'teak', 'stone', True); box(0, 0, .33, .33, 1.0, 1.06, 'stone'); rail(0, 0, .31, .31, 1.06, .08, 'stone'); colrow(0, 0, .24, .24, 1.06, 1.36, 3, 3, 'stone', .022, 'stone', True); ball(0, 0, 1.2, .04, 'lamp', 1.2, 8); hip(0, 0, .25, .25, 1.38, .3, 'polr', .09, None, True, True); return (0, 0, 1.9)
    if st == 'kan':
        box(0, 0, .34, .34, 0, .16, 'ashlar'); box(0, 0, .27, .27, .16, 1.02, 'white'); [window(onwall(q, 0, 0, .27), x, z, .04, .12, 'teak') for q in 'FR' for x, z in ((0, .42), (-.12, .78), (.12, .78))]; band(0, 0, .27, .27, .66, .69, 'teak'); door(F(0, 0, .27), 0, .05, .18, .16, 'teak'); box(0, 0, .33, .33, 1.02, 1.05, 'teak'); rail(0, 0, .31, .31, 1.05, .1, 'teak'); colrow(0, 0, .29, .29, 1.05, 1.36, 3, 3, 'teak', .017, 'kan', True); ball(0, 0, 1.22, .035, 'lamp', 1.2, 8); kandy(0, 0, .28, .28, 1.38, .46, 'kanr', .12); steps(0, .34, .09, 3, .04, .05); return (0, 0, 2.05)
    if st == 'col':
        frus(0, 0, .35, .35, 0, .3, .3, 1.05, 'ashlar'); band(0, 0, .3, .3, 1.02, 1.1, 'stone', .04); [box(a * .29, b * .29, .06, .06, 1.1, 1.2, 'stone') for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]; [window(onwall(q, 0, 0, .33 - z * .05), 0, z, .035, .11, 'stone', True) for q in 'FR' for z in (.38, .74)]; door(F(0, 0, .345), 0, .055, .16, .0, 'teak', 'stone', True); lathe(-.12, -.12, [(.12, 1.1), (.12, 1.42)], 'white', 20); [ring(-.12, -.12, z, .122, .008, 'stone', 20) for z in (1.14, 1.4)]; conehut(-.12, -.12, .17, 1.42, .2, 'colr', 14); finial(-.12, -.12, 1.6, .7)
        rod((.08, .02, 1.16), (.12, .42, 1.22), .035, 'dark', 12, .028); box(.08, .06, .05, .08, 1.1, 1.15, 'wood'); barrel(.38, .3); lamp(.44, .0, .42, st); [ball(-.36 + i * .06, .42, .027, .027, 'dark', 1, 8) for i in range(3)]; return (-.12, -.12, 1.75)
    frus(0, 0, .24, .24, 0, .17, .17, 1.05, 'conc'); [wbox(onwall(q, 0, 0, .2 - z * .06), -.04, .04, z, z + .1, .0, .03, 'glass') for q in 'FR' for z in (.25, .5, .75)]; box(0, 0, .28, .28, 1.05, 1.1, 'white'); frus(0, 0, .2, .2, 1.1, .26, .26, 1.32, 'glass'); [rod((a * .2, b * .2, 1.1), (a * .26, b * .26, 1.32), .012, 'white') for a in (-1, 1) for b in (-1, 1)]; [rod((x * .23, .23, 1.1), (x * .26, .26, 1.32), .006, 'white') for x in (-.3, .3)]; rail(0, 0, .27, .27, 1.1, .08, 'steel', 0, 'FR', None, 'plain'); box(0, 0, .3, .3, 1.32, 1.37, 'dark'); rod((-.1, -.1, 1.37), (-.1, -.1, 1.72), .01, 'steel'); ball(-.1, -.1, 1.73, .022, 'redl', 1, 8); lathe(.12, .08, [(.02, 1.37), (.02, 1.42), (.06, 1.46), (.065, 1.5)], 'steel', 14); ac(.12, -.14, 1.37); box(.3, .34, .08, .05, 0, .12, 'green'); lamp(-.36, .38, .4, st); return (.1, -.1, 1.5)

# ------------------------------------------------------------ farms and water
def bund(a, b, m='dearth', h=.035, w=.05):
    """a hand-made earth ridge round a field"""
    for (u0, v0), (u1, v1) in (((-a, -b), (a, -b)), ((a, -b), (a, b)), ((a, b), (-a, b)), ((-a, b), (-a, -b))):
        n = int(math.hypot(u1 - u0, v1 - v0) / .05)
        for i in range(n + 1): t = i / n; ball(u0 + (u1 - u0) * t + random.uniform(-.01, .01), v0 + (v1 - v0) * t + random.uniform(-.01, .01), 0, w * random.uniform(.85, 1.2), m, h / w * random.uniform(.8, 1.2), 10, .5)
def rice(u, v, h, m, n=9):
    V = []; G = []; S = []
    for i in range(n): a = random.uniform(0, 6.28); x, y = u + random.uniform(-.018, .018), v + random.uniform(-.018, .018); k = h * random.uniform(.75, 1.15); w = .006; t1 = (x + math.cos(a) * k * .22, y + math.sin(a) * k * .22, k * .7); t2 = (x + math.cos(a) * k * .5, y + math.sin(a) * k * .5, k * (.86 if m != 'ricey' else .74)); o = len(V); V += [(x - w, y + w, 0), (x + w, y - w, 0), (t1[0] + w, t1[1] - w, t1[2]), (t1[0] - w, t1[1] + w, t1[2]), t2]; G += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 4)]; s = random.uniform(.35, .95); S += [s * .8, s]
    add(V, G, m, False, S)
def paddy(i):  # 0 seedlings in water, 1 full green, 2 golden
    random.seed(50); patch(0, 0, .44, .44, 'mud', .14, .2, 2); bund(.44, .44); slab([(-.42, -.42), (.42, -.42), (.42, .42), (-.42, .42)], .004, .012, 'pwater' if i < 2 else 'mud'); beam((-.42, .0, .012), (.42, .02, .012), .03, .014, 'dearth')
    for r in range(8):
        for k in range(8):
            u, v = -.365 + k * .104 + random.uniform(-.012, .012), -.365 + r * .104 + random.uniform(-.012, .012)
            if abs(v - .01) > .035: rice(u, v, (.07, .13, .15)[i], ('rice', 'rice', 'ricey')[i], (6, 12, 13)[i])
    edge(0, 0, .48, .48, 12, 2); i == 2 and [rod((.36, .36, 0), (.36, .36, .26), .01, 'wood'), rod((.28, .36, .2), (.44, .36, .2), .008, 'wood'), ball(.36, .36, .3, .035, 'straw', 1, 10), box(.36, .36, .045, .02, .12, .22, 'red')]; return None
def reservoir(a, seed=1):
    """a village tank: a lake held by a curved earth bund faced with stone"""
    random.seed(seed); n = 72; P = []
    for i in range(n):
        t = 2 * pi * i / n; c, s = math.cos(t), math.sin(t); r = (a - .12) / (abs(c) ** 3.4 + abs(s) ** 3.4) ** (1 / 3.4) * (1 + .13 * noise.noise(Vector((c * 1.5 + seed, s * 1.5, 2)))) * .97; P.append((r * c, r * s, c + s))
    patch(0, 0, a * .9, a * .9, 'dearth', .26, .6, 4, .003, 80, .12); slab([(u, v) for u, v, _ in P], .004, .014, 'water'); slab([(u * .8, v * .8) for u, v, _ in P], .006, .0145, 'deep')
    for i, (u, v, f) in enumerate(P):
        for k in range(3):
            e = random.uniform(.97, 1.1); x, y = u * e + random.uniform(-.03, .03), v * e + random.uniform(-.03, .03)
            if f > -.25: ball(x * 1.015, y * 1.015, 0, random.uniform(.045, .075) * (1.1 if a > 1 else 1), 'dearth' if k else 'mossr', .95, 8, None, .5); k == 0 and rock(u * 1.0 + random.uniform(-.02, .02), v + random.uniform(-.02, .02), random.uniform(.03, .05), 'grock', .02)
            elif random.random() < .75: grass(x, y, 9, random.uniform(.08, .15), 'leaf2' if k else 'rice')
    for _ in range(int(15 * a * a)): t, q = random.uniform(0, 2 * pi), random.uniform(.25, .72) * a; lily(q * math.cos(t), q * math.sin(t), random.uniform(.045, .075), random.random() < .55)
    edge(0, 0, a, a, int(26 * a), int(6 * a))
def lily(u, v, r, fl):
    a0 = random.uniform(0, 6); slab([(u, v)] + [(u + r * math.cos(a0 + .3 + t * 5.7 / 12), v + r * math.sin(a0 + .3 + t * 5.7 / 12)) for t in range(13)], .014, .019, 'moss')
    if fl:
        for ly, (n, k, up) in enumerate(((8, .75, .5), (6, .5, 1.1))):
            for i in range(n): t = i * 2 * pi / n + ly; c, s = math.cos(t), math.sin(t); w = r * .22; add([(u, v, .02), (u + c * r * k * .6 - s * w, v + s * r * k * .6 + c * w, .02 + r * k * up * .6), (u + c * r * k, v + s * r * k, .02 + r * k * up), (u + c * r * k * .6 + s * w, v + s * r * k * .6 - c * w, .02 + r * k * up * .6)], [(0, 1, 2, 3)], 'flower' if ly == 0 else 'petalw')
        ball(u, v, .03, r * .16, 'yellow', 1, 8)
def wewa(st): reservoir(.92, 60); box(.0, .86, .13, .07, 0, .2, 'ashlar'); wbox(F(0, .86, .07), -.06, .06, .0, .13, 0, .006, 'hole'); box(0, .86, .15, .085, .2, .23, 'stone'); [rod((s * .05, .82, .23), (s * .05, .82, .36), .01, 'wood') for s in (-1, 1)]; rod((-.07, .82, .35), (.07, .82, .35), .011, 'wood'); slab([(-.05, .94), (.05, .94), (.07, 1.06), (-.06, 1.05)], .004, .012, 'water'); tree(-.86, -.62, 0, .6); bush(-.6, -.9, .07); bush(.8, .62, .06); return None
def samudra(st):
    reservoir(1.42, 61); box(0, 1.36, .2, .09, 0, .28, 'ashlar'); box(0, 1.36, .23, .11, .28, .32, 'stone'); [wbox(F(0, 1.36, .09), x - .05, x + .05, 0, .2, 0, .008, 'hole') for x in (-.1, .1)]; rail(0, 1.36, .2, .09, .32, .07, 'stone'); slab([(-.16, 1.46), (.16, 1.46), (.2, 1.6), (-.18, 1.58)], .004, .012, 'water')
    box(1.36, -1.0, .14, .14, 0, .16, 'ashlar'); box(1.36, -1.0, .09, .09, .16, .2, 'stone')  # King Parakramabahu with his book of palm leaf
    with at(1.36, -1.0, .2, -.6, 1.15): lathe(0, 0, [(.06, 0), (.05, .12), (.045, .2), (.062, .3), (.058, .35), (.02, .37)], 'dstone', 14, True, .75); ball(0, 0, .42, .038, 'dstone', 1.15, 12); lathe(0, 0, [(.04, .44), (.038, .47), (.015, .5), (.004, .53)], 'dstone', 12); beam((-.06, .04, .26), (.06, .06, .26), .018, .012, 'stone'); [rod((s * .058, 0, .34), (s * .075, .03, .25), .016, 'dstone') or rod((s * .075, .03, .25), (s * .04, .055, .26), .014, 'dstone') for s in (-1, 1)]
    box(-.55, -.3, .16, .14, 0, .03, 'ashlar'); patch(-.55, -.3, .16, .14, 'lawn', .08, .5, 4, .031); tree(-.55, -.32, .03, .6); tree(-1.34, -.9, 0, .75); tree(-1.1, -1.28, 0, .6); tree(1.34, .7, .02, .5); palm(-1.4, .2, 0, .8, .7, .1); return (1.4, 1.4, .1)
def cinnamon(st):
    random.seed(63); patch(0, 0, .84, .84, 'earth', .26, .3, 4)
    for r in range(5):
        patch(0, -.66 + r * .28, .74, .03, 'dearth', .08, .5, r, .005)
        for k in range(6):
            u, v = -.68 + k * .27 + random.uniform(-.03, .03), -.66 + r * .28
            if u > .38 and v > .2: continue
            [rod((u, v, 0), (u + random.uniform(-.06, .06), v + random.uniform(-.06, .06), .22), .009, 'orange' if False else 'teak') for _ in range(4)]; leaves(u, v, .27, .105, 'leaf' if (r + k) % 3 else 'leaf2', 85, .05, 1.05)
    [rod((.46 + s * .3 * .9, .62, 0), (.46 + s * .3 * .9, .62, .26), .011, 'wood') for s in (-1, 1)]; rod((.18, .62, .25), (.74, .62, .25), .01, 'wood'); rod((.18, .74, .16), (.74, .74, .16), .009, 'wood'); [rod((.22 + i * .045, .6, .262), (.22 + i * .045, .76, .165), .013, 'teak' if i % 3 else 'lwood', 7) for i in range(12)]; [(rod((.45, .38 + i * .035, .02 + (i % 2) * .02), (.72, .4 + i * .035, .02 + (i % 2) * .02), .015, 'teak')) for i in range(4)]; basket(.8, .42, .05, 'teak'); edge(0, 0, .9, .9, 30, 6); return None
def tea(st):
    random.seed(64); patch(0, 0, .84, .84, 'earth', .26, .3, 4)
    for r in range(6):
        for k in range(13):
            u, v = -.78 + k * .13 + random.uniform(-.015, .015), -.76 + r * .27 + .05 * math.sin(k * .6)
            if u < -.2 and v < -.1: continue
            leaves(u, v, .07, .085, 'tealeaf', 46, .035, .72)
    box(-.54, -.48, .26, .24, 0, .05, 'ashlar'); walls(-.54, -.48, .22, .2, .05, .28, 'white', 3, 2, 'teak', False, .03, .09, .045, 'green'); gable(-.54, -.48, .22, .2, .33, .18, 'zinc', 'white', .05); [basket(-.2 + i * .1, -.3 + i * .05, .045, 'leaf2') for i in range(2)]; tree(.34, -.4, 0, .75, 'leaf2'); tree(.1, .56, 0, .6, 'leaf2'); edge(0, 0, .9, .9, 26, 5); return None
def buffalo(u, v, r, k=1, head=0, lying=False):
    with at(u, v, -.07 if lying else 0, r, k):
        ball(0, 0, .2, .1, 'black', 1, 14, .9) if False else lathe(0, 0, [(.001, 0)] * 0 + [(.001, .1), (.001, .101)], 'black', 3) if False else None
        N = 14; V = []; pr = [(-.225, .012, .2), (-.215, .05, .2), (-.18, .082, .2), (-.12, .096, .195), (-.04, .104, .19), (.05, .1, .195), (.12, .09, .21), (.17, .062, .215), (.195, .03, .21), (.2, .004, .21)]
        for x, rr, z in pr: V += [(x, rr * .82 * math.cos(2 * pi * i / N), z + rr * math.sin(2 * pi * i / N)) for i in range(N)]
        add(V, [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(len(pr) - 1) for i in range(N)], 'dark', True, .25)
        [rod((x, y, .14), (x + .005, y, 0), .024, 'dark', 8, .018, .15) for x in (-.14, .11) for y in (-.05, .05)] if not lying else None
        rod((.15, 0, .22), (.24, 0, .2 + head), .052, 'dark', 10, .04, .2); ball(.26, 0, .19 + head, .042, 'dark', .95, 12, .25); rod((.27, 0, .18 + head), (.32, 0, .155 + head), .032, 'dark', 10, .026, .3); [ball(.262, s * .036, .205 + head, .008, 'black', 1, 6) for s in (-1, 1)]
        for s in (-1, 1): P = [(.235, s * .025, .225 + head), (.21, s * .085, .25 + head), (.18, s * .12, .265 + head), (.14, s * .125, .28 + head)]; [rod(P[i], P[i + 1], .014 - i * .0035, 'stone', 7, .0105 - i * .0035) for i in range(3)]; rod((.23, s * .035, .2 + head), (.2, s * .08, .19 + head), .014, 'dark', 6, .008)
        rod((-.2, 0, .24), (-.225, 0, .1), .008, 'dark', 6, .005)
def pen(st):
    random.seed(65); f = 'wood' if st in OLD else 'white' if st == 'col' else 'steel' if st == 'mod' else 'fwhite'; patch(0, 0, .82, .82, 'mud', .28, .35, 4); patch(-.3, .34, .22, .18, 'dearth', .15, .6, 8); fence(((-.84, -.84), (.84, -.84), (.84, .84), (.24, .84)), .26, f, (.34, .78), .24, .02); fence(((-.2, .84), (-.84, .84), (-.84, -.84)), .26, f, (.34, .78), .24, .02)
    buffalo(-.28, .02, .4, 1.15); buffalo(.34, .26, 2.6, 1.1, -.06); buffalo(.1, .5, -.5, 1.0, 0, True); buffalo(.42, -.28, 1.4, .7); r = {'anc': 'thatch', 'pol': 'polr', 'kan': 'kanr', 'col': 'colr', 'mod': 'zinc', 'fut': 'zinc'}[st]; [rod((-.5 + x * .26, -.56 + y * .18, 0), (-.5 + x * .26, -.56 + y * .18, .4), .02, f) for x in (-1, 1) for y in (-1, 1)]; gable(-.5, -.56, .26, .18, .41, .16, r, 'white', .07) if st in ('mod', 'fut') else hip(-.5, -.56, .26, .18, .41, .24, r, .08); leaves(-.5, -.54, .06, .14, 'straw', 160, .06, .65); box(.12, -.52, .2, .07, 0, .1, 'lwood'); leaves(.12, -.52, .08, .07, 'leaf2', 70, .05, .5, False); leaves(.2, -.52, .08, .06, 'leaf2', 50, .05, .5, False)
    [jar(u, v, .045) for u, v in ((-.66, .95), (-.55, .97), (-.6, .88))]; [cyl(u, v, .03, .086, .09, 'cloth') for u, v in ((-.66, .95), (-.55, .97), (-.6, .88))]; edge(0, 0, .92, .92, 30, 7); return None
def fishhut(st):
    random.seed(66); patch(0, 0, .38, .38, 'sand', .26, .6, 4); w = {'anc': 'cadjan', 'pol': 'clay', 'kan': 'white', 'col': 'teal', 'mod': 'conc', 'fut': 'fwhite'}[st]; r = {'anc': 'cadjan', 'pol': 'polr', 'kan': 'kanr', 'col': 'colr', 'mod': 'zinc', 'fut': 'zinc'}[st]; f = 'wood' if st not in ('mod', 'fut') else 'steel'
    [rod((x * .3, y * .27 - .04, 0), (x * .3, y * .27 - .04, .2), .02, f) for x in (-1, 0, 1) for y in (-1, 1)]; box(0, 0, .37, .34, .17, .2, 'lwood' if f == 'wood' else 'grey'); [beam((-.37, -.3 + i * .085, .201), (.37, -.3 + i * .085, .201), .036, .004, 'lwood') for i in range(8)] if f == 'wood' else None
    if st == 'fut': pod(-.02, -.08, .24, .44, .2); z = .66
    else:
        if w == 'cadjan': box(-.02, -.09, .26, .2, .2, .5, 'lwood'); [rowthatch(*q, 'cadjan') for q in (((-.28, .115, .2), (.24, .115, .2), (.24, .112, .5), (-.28, .112, .5)), ((.245, .11, .2), (.245, -.29, .2), (.242, -.29, .5), (.242, .11, .5)))]; door(F(-.02, -.09, .23), 0, .05, .2, .2, 'dwood')
        else: walls(-.02, -.09, .26, .2, .2, .32, w, 3, 1, 'white' if st != 'kan' else 'teak', False, .035, .1, .055)
        z = hip(-.02, -.07, .27, .22, .52, .3, r, .1, None, True, False) if st not in ('mod', 'col') else gable(-.02, -.07, .27, .22, .52, .2, r, w, .08)
    [rod((x, .5, 0), (x, .34, .19), .012, f) for x in (-.08, .08)]; [rod((-.08, .49 - i * .05, .03 + i * .055), (.08, .49 - i * .05, .03 + i * .055), .009, f) for i in range(3)]
    [rod((.45, v, 0), (.45, v, .4), .012, 'wood') for v in (-.34, .3)]; rod((.45, -.36, .38), (.45, .32, .38), .009, 'wood')  # nets drying
    for i in range(13): v = -.32 + i * .05; rod((.45, v, .37 - .02 * math.sin(i)), (.46, v + .01, .08 + .05 * math.sin(i * .9)), .0035, 'rope', 4)
    for j in range(6): z0 = .34 - j * .045; [rod((.452, -.32 + i * .1, z0 - .015 * (i % 2)), (.452, -.22 + i * .1, z0 - .015 * ((i + 1) % 2)), .0032, 'rope', 4) for i in range(6)]
    basket(-.32, .36, .05, 'steel'); basket(-.42, .28, .045, 'steel'); ring(.26, .4, .02, .05, .014, 'orange' if st in ('mod', 'fut', 'col') else 'rope', 16); rod((-.44, -.1, .02), (-.34, .2, .34), .008, 'bamboo'); lamp(.3, .3, .5, 'anc') if False else ball(.3, .3, .27, .025, 'lamp', 1.2, 8); edge(0, 0, .44, .44, 10, 5); return (-.1, -.07, z)

# ------------------------------------------------------------ walls: one picture for each way the pieces can join (1 = -u, 2 = +u, 4 = -v, 8 = +v)
WT = {'anc': ('brick', .34, .15), 'pol': ('dbrick', .38, .15), 'kan': ('white', .34, .13), 'col': ('ashlar', .42, .17), 'mod': ('conc', .44, .09), 'fut': ('fwhite', .3, .08)}
def wseg(st, along, x0, x1):
    m, h, t = WT[st]; L = (x1 - x0) / 2; c = (x0 + x1) / 2; B = (lambda l, w, z0, z1, mm, o=0, s=0: box(c + o, s, l, w, z0, z1, mm)) if along == 'u' else (lambda l, w, z0, z1, mm, o=0, s=0: box(s, c + o, w, l, z0, z1, mm)); n = max(1, round(2 * L / .1)); xs = [-L + (i + .5) * 2 * L / n for i in range(n)]
    if st in ('anc', 'pol'): B(L, t * 1.25, 0, .07, 'dashlar'); B(L, t, .07, h, m); B(L, t * 1.12, h, h + .035, 'stone'); [B(.03, t * .9, h + .035, h + .085, m, o) for o in xs]; [B(.03, t * .9, h + .085, h + .1, 'stone', o) for o in xs]
    elif st == 'kan':
        B(L, t * 1.2, 0, .06, 'ashlar'); B(L, t, .06, h * .8, m); B(L, t * 1.06, h * .42, h * .46, 'polr')
        for o in xs: (ball(c + o, 0, h * .8, .056, m, 1.1, 14) if along == 'u' else ball(0, c + o, h * .8, .056, m, 1.1, 14)); B(.013, t + .004, h * .56, h * .7, 'hole', o)
    elif st == 'col': B(L, t * 1.2, 0, .08, 'stone'); B(L, t, .08, h, m); B(L, t * 1.15, h, h + .04, 'stone'); [B(.032, t * .95, h + .04, h + .1, 'stone', o) for i, o in enumerate(xs) if i % 2 == 0 or n == 1]
    elif st == 'mod':
        B(L, t * 1.7, 0, .07, 'conc'); B(L, t, .07, h, 'conc'); [B(.006, t + .006, .07, h, 'grey', o + L / n) for o in xs]; B(L, t + .004, .12, .155, 'yellow'); B(L, .012, h + .1, h + .104, 'steel'); B(L, .012, h + .06, h + .064, 'steel'); [B(.006, .01, h, h + .12, 'dark', o) for i, o in enumerate(xs) if i % 3 == 1]
        p = [((c - L + i * 2 * L / (n * 4), .02 * math.sin(i * 1.6), h + .11 + .02 * math.cos(i * 1.6)) if along == 'u' else (.02 * math.sin(i * 1.6), c - L + i * 2 * L / (n * 4), h + .11 + .02 * math.cos(i * 1.6))) for i in range(n * 4 + 1)]; [rod(a, b, .0035, 'steel', 4) for a, b in zip(p, p[1:])]
    else: B(L, t * 1.3, 0, .05, 'fgrey'); B(L, t * .8, .05, .1, 'fwhite'); B(L, .02, .1, h, 'cyan'); B(L, t * .6, h, h + .03, 'fwhite')
def wpost(st):
    m, h, t = WT[st]; k = t * 1.45
    if st in ('anc', 'pol', 'col'): box(0, 0, k * 1.15, k * 1.15, 0, .08, 'dashlar' if st != 'col' else 'stone'); box(0, 0, k, k, .08, h + .1, m); box(0, 0, k * 1.15, k * 1.15, h + .1, h + .14, 'stone'); [box(a * k * .85, b * k * .85, k * .25, k * .25, h + .14, h + .2, 'stone' if st == 'col' else m) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
    elif st == 'kan': box(0, 0, k * 1.1, k * 1.1, 0, .07, 'ashlar'); box(0, 0, k * .95, k * .95, .07, h + .06, m); hip(0, 0, k * .95, k * .95, h + .07, .16, 'kanr', .05, None, True, True)
    elif st == 'mod': box(0, 0, t * 1.9, t * 1.9, 0, h + .05, 'conc'); box(0, 0, t * 2.1, t * 2.1, h + .05, h + .08, 'grey'); rod((0, 0, h + .08), (0, 0, h + .26), .008, 'steel'); box(.03, .03, .035, .02, h + .25, h + .28, 'lamp')
    else: lathe(0, 0, [(.16, 0), (.14, .06), (.09, .14), (.08, h + .06), (.11, h + .1)], 'fwhite', 24); ball(0, 0, h + .16, .06, 'cyan', 1, 14); ring(0, 0, .1, .12, .008, 'cyan', 24)
def wall(a):
    st, mask = a; random.seed(mask * 7 + 1); patch(0, 0, .3 if mask & 12 == 0 else .3, .3, YARD[st], .22, .5, mask + 3); L, Rr, Up, Dn = mask & 1, mask & 2, mask & 4, mask & 8
    if mask in (3, 1, 2): wseg(st, 'u', -.5 if L else -.3, .5 if Rr else .3)
    elif mask in (12, 4, 8): wseg(st, 'v', -.5 if Up else -.3, .5 if Dn else .3)
    else: (L or Rr) and wseg(st, 'u', -.5 if L else 0, .5 if Rr else 0); (Up or Dn) and wseg(st, 'v', -.5 if Up else 0, .5 if Dn else 0); wpost(st)
    for _ in range(5): u, v = random.uniform(-.45, .45), random.uniform(-.45, .45); grass(u, v, 6, .06)
    return None
def gate(a):
    st, ax = a; random.seed(9); m, h, t = WT[st]; patch(0, 0, .42, .42, YARD[st], .22, .5, 5)
    with at(0, 0, 0, 0 if ax == 'u' else pi / 2):  # modelled along u; turned for walls that run along v
        s = 1 if ax == 'u' else -1; W = onwall('F', 0, 0, 0) if ax == 'u' else (lambda x, z, d: (x, -d, z)); k = t * 1.3
        if st == 'fut':
            [(lathe(x * .4, 0, [(.13, 0), (.1, .1), (.07, .6), (.09, .66)], 'fwhite', 24), ball(x * .4, 0, .72, .06, 'cyan', 1, 14)) for x in (-1, 1)]; box(0, 0, .3, .014, .06, .5, 'cyan'); [box(0, 0, .33, .03, z, z + .03, 'fwhite') for z in (.03, .5)]
        elif st == 'mod':
            [box(x * .41, 0, .09, .13, 0, .58, 'conc') for x in (-1, 1)]; box(0, 0, .5, .15, .58, .64, 'grey'); [wbox(W, -.31 + i * .062, -.29 + i * .062, .03, .56, -.01, .012, 'steel') for i in range(11)]; [wbox(W, -.32, .32, z, z + .03, -.014, .016, 'yellow' if z == .24 else 'steel') for z in (.06, .24, .5)]; [box(x * .41, s * .135, .04, .01, .4, .44, 'lamp') for x in (-1, 1)]
        else:
            H = .66 if st != 'kan' else .58; [(box(x * .39, 0, .11, k * 1.1, 0, .08, 'dashlar'), box(x * .39, 0, .1, k, .08, H, m)) for x in (-1, 1)]; box(0, 0, .49, k, H - .14, H, m); box(0, 0, .5, k * 1.1, H, H + .04, 'stone' if st != 'kan' else 'teak')
            pane(W, outline(0, 0, .3, H - .4 if st != 'kan' else H - .2, st != 'kan' and True, 1), -k * .2, k * .55, 'teak'); wbox(W, -.005, .005, .01, H - .2, 0, k * .6, 'dwood'); [wbox(W, x0, x0 + .25, z, z + .022, 0, k * .62, 'dark') for x0 in (-.27, .02) for z in (.1, .3)]; [ball(*W(x, z, k * .6), .009, 'gold', 1, 6) for x in (-.22, -.15, -.08, .08, .15, .22) for z in (.2, .38)]
            if st == 'kan': kandy(0, 0, .42, k * .8, H + .05, .34, 'kanr', .09)
            elif st == 'col': [box(x * .4 + y * .06, 0, .03, k, H + .04, H + .12, 'stone') for x in (-1, 1) for y in (-1, 1)]; box(0, 0, .16, k * .9, H + .04, H + .16, 'ashlar')
            else: hip(0, 0, .32, k * .7, H + .05, .2, ST[st][1], .08, None, True, True)
            [(rod(W(x * .4, .42, k), W(x * .4, .42, k + .05), .006, 'dark'), ball(*W(x * .4, .42, k + .06), .026, 'lamp', 1.3, 8)) for x in (-1, 1)]
    return (.4 if ax == 'u' else -.0, -.0 if ax == 'u' else .4, 1.0)

# ------------------------------------------------------------ wonders
def sigiriya(st):
    random.seed(47); patch(0, .02, 1.16, 1.14, 'earth', .42, .6, 3, .003, 90); patch(-.1, 1.05, .3, .28, 'sand', .25, .5, 5, .006); n = 96; J = 46; V = []; G = []; L = [(1.06, 0), (.99, .16), (.93, .45), (.84, .95), (.8, 1.4), (.85, 1.85), (.88, 2.1), (.83, 2.26), (.7, 2.31)]
    for j in range(J):
        t = j / (J - 1) * (len(L) - 1); i0 = min(int(t), len(L) - 2); f = t - i0; r = L[i0][0] * (1 - f) + L[i0 + 1][0] * f; z = L[i0][1] * (1 - f) + L[i0 + 1][1] * f
        for i in range(n):
            a = 2 * pi * i / n; c, s = math.cos(a), math.sin(a); k = 1 + .17 * noise.noise(Vector((c * 1.5, s * 1.5, z * .45))) + .09 * noise.noise(Vector((c * 4, s * 4, z * .8))) + .05 * abs(noise.noise(Vector((c * 11, s * 11, z * .7)))) + .025 * noise.noise(Vector((c * 18, s * 18, z * 9))); V.append((r * k * c, r * k * s * .88 - .1, z + .03 * noise.noise(Vector((c * 3, s * 3, 7)))))
    G = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(J - 1) for i in range(n)]; G.append(tuple(range((J - 1) * n, J * n))); add(V, G, 'rock', True, .5); patch(0, -.1, .52, .44, 'lawn', .2, .8, 7, 2.335, 50, .1); lathe(0, -.1, [(.66, 2.28), (.62, 2.33)], 'moss', 40, True, .86)
    box(-.06, -.16, .46, .34, 2.3, 2.38, 'brick'); box(-.1, -.2, .34, .24, 2.38, 2.45, 'brick'); walls(-.12, -.22, .24, .16, 2.45, .2, 'white', 4, 2, 'teak', False, .025, .08, .04); hip(-.12, -.22, .24, .16, 2.66, .2, 'terra', .07, None, True, True); steps(-.1, .04, .07, 3, .04, .025, 'brick') if False else None; box(.26, .06, .13, .1, 2.33, 2.39, 'ashlar'); box(.26, .06, .1, .07, 2.35, 2.395, 'pool'); [bush(u, v, .06, 'leaf', None, 2.31) for u, v in ((.5, -.14), (-.52, .02), (-.02, .3), (-.36, .24))]; tree(.44, -.3, 2.3, .3); tree(-.48, -.22, 2.3, .28)
    # lion gate: paws, stairs, gallery with the mirror wall
    box(-.1, .84, .26, .14, 0, .3, 'brick'); box(-.1, .84, .28, .16, .3, .34, 'stone'); steps(-.1, .98, .09, 7, .035, .045, 'stone'); wbox(F(-.1, .84, .14), -.07, .07, .3, .5, -.02, -.01, 'hole')
    for s in (-1, 1):
        u = -.1 + s * .25; ball(u, 1.0, .12, .16, 'drockp', .9, 18, .6, .12); ball(u, 1.14, .07, .12, 'drockp', .7, 16, .6, .12); [(ball(u + d, 1.24, .045, .048, 'drockp', .95, 12, .65), rod((u + d, 1.27, .045), (u + d, 1.335, .012), .018, 'stone', 8, .004)) for d in (-.085, -.028, .028, .085)]
    P = [(-.05, .86, .34), (.18, .86, .62), (.42, .74, .9), (.24, .74, 1.3), (-.06, .74, 1.62), (.18, .68, 1.95), (.1, .62, 2.3)]
    for a, b in zip(P, P[1:]):
        a, b = Vector(a), Vector(b); m = 12
        for i in range(m): q = a.lerp(b, (i + .5) / m); box(q.x, q.y, .026, .04, q.z - .012, q.z, 'stone')
        [rod((a.x, a.y + s, a.z + .07), (b.x, b.y + s, b.z + .07), .006, 'dark', 5) for s in (.045,)]; [rod(a.lerp(b, i / 5) + Vector((0, .045, 0)), a.lerp(b, i / 5) + Vector((0, .045, .07)), .005, 'dark', 4) for i in range(6)]
    add([(.3, .76, .92), (.78, .42, .96), (.78, .42, 1.1), (.3, .76, 1.08)], [(0, 1, 2, 3)], 'ochre'); add([(.3, .79, .92), (.8, .45, .96), (.8, .45, 1.09), (.3, .79, 1.07)], [(0, 1, 2, 3)], 'ochre')
    # water gardens, with boulders and trees
    for s in (-1, 1): box(-.1 + s * .52, 1.12, .14, .16, 0, .03, 'ashlar'); box(-.1 + s * .52, 1.12, .115, .135, .02, .035, 'pool'); ball(-.1 + s * .52, 1.12, .04, .02, 'petalw', 1.2, 8)
    [tree(u, v, 0, s) for u, v, s in ((1.14, .3, .85), (1.22, -.1, .65), (1.0, .82, .7), (-1.12, .5, .85), (-1.2, .06, .65), (-.98, .95, .6), (.78, 1.16, .55))]; [rock(u, v, r, 'rock') for u, v, r in ((.94, .55, .14), (-.9, .7, .16), (-1.22, .78, .09), (1.26, .62, .1), (.64, .92, .09), (-.66, .86, .08))]; [bush(u, v, .07) for u, v in ((.9, 1.02), (-.75, 1.2), (1.3, .2), (-1.32, .3))]; [lamp(u, 1.36, .34, 'anc') for u in (-.34, .14)]; edge(0, .04, 1.3, 1.26, 46, 16); return (-.12, -.22, 3.05)
bkit.spec('drockp', '#c08a5a', 'rock', .95)
def kpalace(st):  # Temple of the Tooth
    random.seed(53); patch(0, 0, 1.3, 1.28, 'sand', .34, .35, 3, .003, 90); box(0, -.02, 1.3, 1.18, 0, .06, 'ashlar'); box(0, -.02, 1.27, 1.15, .06, .1, 'pave')
    with at(0, 0, .1): oldhall('kan', -.26, -.36, .94, .7, .54, .52, 10, 7, .08, .18); box(-.26, -.4, .52, .34, .92, 1.36, 'white'); walls(-.26, -.4, .52, .34, 1.0, .32, 'white', 6, 4, 'teak', False, .04, .13); band(-.26, -.4, .52, .34, 1.0, 1.03, 'teak'); box(-.26, -.4, .58, .4, 1.0, 1.02, 'teak'); rail(-.26, -.4, .57, .39, 1.02, .09, 'teak'); kandy(-.26, -.4, .52, .34, 1.34, .34, 'kanr', .12, False); kandy(-.26, -.4, .3, .16, 1.62, .34, 'goldr', .08)
    # the octagon (Pattirippuwa)
    cu, cv = .9, .74; lathe(cu, cv, [(.42, .0), (.4, .2), (.36, .2)], 'ashlar', 8, False, 1, None, pi / 8); lathe(cu, cv, [(.34, .2), (.34, .86)], 'white', 8, False, 1, None, pi / 8); [lathe(cu, cv, [(.37, z), (.37, z + .03)], m, 8, False, 1, None, pi / 8) for z, m in ((.5, 'stone'), (.84, 'teak'))]
    for k in range(8):
        a = k * pi / 4
        with at(cu, cv, 0, a): W = lambda x, z, d: (x, .314 + d, z); window(W, 0, .28, .045, .12, 'teak', True); window(W, 0, .6, .045, .12, 'teak', True)
    conehut(cu, cv, .5, .88, .22, 'kanr', 16); lathe(cu, cv, [(.24, 1.02), (.24, 1.14)], 'white', 8, False, 1, None, pi / 8); conehut(cu, cv, .32, 1.14, .4, 'kanr', 16); finial(cu, cv, 1.54, 1.2)
    for i in range(22):  # cloud wall and moat
        u = -1.3 + i * .095
        if u < .46 and abs(u + .28) > .16: box(u, 1.12, .048, .028, .1, .25, 'white'); ball(u, 1.12, .25, .052, 'white', .95, 14); box(u, 1.15, .014, .003, .17, .22, 'lamp')
    slab([(-1.3, 1.2), (.5, 1.2), (.5, 1.36), (-1.3, 1.36)], .0, .03, 'pwater'); box(-.4, 1.38, .92, .025, 0, .06, 'stone'); [lily(-1.2 + i * .25, 1.28 + (i % 2) * .03, .035, i % 2) for i in range(6)]; box(-.28, 1.28, .14, .13, 0, .1, 'stone'); steps(-.28, 1.4, .13, 2, .05, .05); box(-.28, 1.12, .17, .05, .1, .14, 'stone'); [(box(-.28 + s * .16, 1.12, .035, .04, .1, .48, 'white'), hip(-.28 + s * .16, 1.12, .035, .04, .48, .08, 'kanr', .03, None, False)) for s in (-1, 1)]; gable(-.28, 1.12, .16, .05, .5, .1, 'kanr', 'white', .04)
    [lamp(u, .92, .5, 'kan') for u in (-.9, -.5, .0, .34)]; tree(-1.14, .9, .1, .6); bush(1.2, 1.12, .07, 'leaf', 'flower', .1); bush(.5, 1.0, .06, 'leaf', 'flower', .1); edge(0, 0, 1.4, 1.38, 40, 8); return (-.26, -.4, 2.3)
def ninearch(st):
    random.seed(59); L = 1.45; H = 1.12; n = 7; w = 2 * L / n; patch(0, .02, 1.24, .62, 'lawn', .4, .6, 3, .003, 90, .3); patch(0, .1, 1.1, .2, 'dearth', .25, .5, 5, .006)
    for i in range(n + 1):
        u = -L + i * w; box(u, 0, w * .19, .23, 0, .1, 'dashlar'); frus(u, 0, w * .165, .2, .1, w * .14, .18, .74, 'ashlar'); box(u, 0, w * .175, .205, .72, .76, 'stone')
    for i in range(n):
        c = -L + (i + .5) * w; r = w * .36; k = 12; A = [(c + r * math.cos(pi * j / k), .76 + r * math.sin(pi * j / k)) for j in range(k + 1)]
        for j in range(k): (x0, z0), (x1, z1) = A[j], A[j + 1]; add([(x0, -.18, z0), (x1, -.18, z1), (x1, -.18, H), (x0, -.18, H), (x0, .18, z0), (x1, .18, z1), (x1, .18, H), (x0, .18, H)], HEX, 'ashlar'); q = 1.18; hexa([(x0, .18, z0), (x1, .18, z1), (c + (x1 - c) * q, .18, .76 + (z1 - .76) * q), (c + (x0 - c) * q, .18, .76 + (z0 - .76) * q), (x0, .192, z0), (x1, .192, z1), (c + (x1 - c) * q, .192, .76 + (z1 - .76) * q), (c + (x0 - c) * q, .192, .76 + (z0 - .76) * q)], 'dstone', .25 + .5 * (j % 2))
        [box(c + s * (r + (w / 2 - r) / 2), 0, (w / 2 - r) / 2 + .002, .18, .74, H, 'ashlar') for s in (-1, 1)]
    box(0, 0, L + .03, .21, H, H + .045, 'stone'); [box(0, s * .19, L + .03, .022, H + .045, H + .13, 'ashlar') for s in (-1, 1)]; [box(0, s * .19, L + .03, .03, H + .13, H + .15, 'stone') for s in (-1, 1)]; box(0, 0, L + .02, .16, H + .045, H + .06, 'gravelb'); [box(-L + .05 + i * .075, 0, .016, .13, H + .06, H + .072, 'dwood') for i in range(39)]; [box(0, s * .065, L + .03, .007, H + .072, H + .088, 'dark') for s in (-1, 1)]
    for s, x in ((-1, -1.5), (1, 1.5)):  # green banks the bridge leaps between
        ball(x * .99, 0, .1, .34, 'mossr', 1.6, 24, .5, .25) if s < 0 else ball(x, -.1, .02, .3, 'mossr', 1.2, 24, .5, .25)
    with at(-.35, 0, H + .088, 0, .9):  # the blue train
        for i, u in enumerate((-.46, -.12, .22)):
            box(u, 0, .155, .085, .03, .2, 'blue'); box(u, 0, .157, .087, .05, .075, 'cloth'); box(u, 0, .15, .08, .2, .22, 'steel'); [wbox(F(u, 0, .085), x - .022, x + .022, .11, .165, 0, .004, 'win') for x in (-.11, -.04, .04, .11)]
        box(.56, 0, .16, .085, .03, .17, 'red'); box(.5, 0, .09, .087, .17, .24, 'red'); box(.5, 0, .1, .095, .24, .26, 'dark'); rod((.56, 0, .17), (.73, 0, .17), .06, 'red', 14); box(.735, 0, .012, .085, .03, .11, 'yellow'); ball(.745, 0, .17, .022, 'lamp', 1, 8); wbox(R(.5, 0, .09), -.06, .06, .185, .23, 0, .005, 'glassd')
    [tree(u, v, 0, s, m) for u, v, s, m in ((-1.2, .5, .95, 'leaf'), (-.78, .62, .7, 'leaf2'), (-.3, .6, .55, 'leaf'), (.42, .62, .7, 'leaf'), (.95, .55, .9, 'leaf'), (1.3, .6, .6, 'leaf2'), (-.95, -.55, 1.1, 'leaf'), (.7, -.55, 1.15, 'leaf'), (1.25, -.5, .95, 'leaf'))]; [bush(random.uniform(-1.2, 1.3), random.uniform(.4, .8), random.uniform(.05, .09), random.choice(('leaf', 'leaf2', 'tealeaf'))) for _ in range(12)]; [leaves(-1.0 + i * .09, .74 + .03 * math.sin(i), .045, .06, 'tealeaf', 34, .035, .7) for i in range(24)]; palm(.12, .72, 0, .62, .6, .06); edge(0, .1, 1.36, .78, 44, 12); return (1.4, 0, H + .15)
bkit.spec('gravelb', '#8f897c', 'dirt', .95); bkit.spec('mossr', '#6e9a44', 'stone', .95)
def lotus(st):
    random.seed(61); patch(0, 0, .8, .8, 'paveg', .28, .7, 4); cyl(0, 0, .8, 0, .03, 'grey', None, 64); cyl(0, 0, .77, .03, .035, 'pave', None, 64); lathe(0, 0, [(.52, .035), (.5, .12), (.48, .24)], 'glass', 48); [rod((.5 * math.cos(a), .5 * math.sin(a), .035), (.48 * math.cos(a), .48 * math.sin(a), .25), .012, 'white') for a in [k * pi / 16 for k in range(32)]]; lathe(0, 0, [(.58, .24), (.57, .28), (.3, .36), (.14, .5), (.095, 1.0), (.082, 2.2), (.085, 2.9), (.13, 3.04)], 'conc', 48)
    [rod((.098 * math.cos(a), .098 * math.sin(a), .9), (.086 * math.cos(a), .086 * math.sin(a), 2.95), .006, 'cyan', 4) for a in [k * pi / 4 for k in range(8)]]; lathe(0, 0, [(.13, 3.02), (.22, 3.08), (.3, 3.18), (.3, 3.24)], 'petal2', 48)
    for ly, (n, r0, r1, z0, z1, w, m) in enumerate(((10, .2, .43, 3.1, 3.5, .13, 'petal2'), (10, .22, .46, 3.2, 3.72, .14, 'petal'), (10, .2, .36, 3.3, 3.84, .12, 'petal'))):
        for i in range(n):
            a = (i + ly * .5) * 2 * pi / n; ca, sa = math.cos(a), math.sin(a); V = []; G = []; N = 8
            for j in range(N + 1):
                t = j / N; r = r0 + (r1 - r0) * math.sin(t * pi * .62) / math.sin(pi * .62); z = z0 + (z1 - z0) * t; k = w * math.sin(pi * (.22 + .78 * t)) ** .8
                for s in (-1, -.5, 0, .5, 1): x, y = r + .05 * s * s, s * k; V.append((x * ca - y * sa, x * sa + y * ca, z))
            G = [(j * 5 + q, j * 5 + q + 1, j * 5 + q + 6, j * 5 + q + 5) for j in range(N) for q in range(4)]; add(V, G, m, True, .35 + .3 * (i % 2))
    lathe(0, 0, [(.22, 3.4), (.25, 3.6), (.24, 3.72)], 'glass', 36); lathe(0, 0, [(.26, 3.72), (.2, 3.78), (.05, 3.84)], 'white', 36); rod((0, 0, 3.8), (0, 0, 4.3), .028, 'white', 12, .02); rod((0, 0, 4.3), (0, 0, 4.75), .014, 'red', 10, .004); [ball(0, 0, z, .022, 'redl', 1, 8) for z in (4.3, 4.75)]
    box(.0, .66, .12, .16, .03, .05, 'white'); slab([(.28 + .16 * math.cos(a), .52 + .1 * math.sin(a)) for a in [k * pi / 12 for k in range(24)]], .036, .045, 'pool'); slab([(-.28 + .16 * math.cos(a), .52 + .1 * math.sin(a)) for a in [k * pi / 12 for k in range(24)]], .036, .045, 'pool'); [tree(u, v, .03, .42) for u, v in ((-.66, .34), (.7, .2), (-.5, .62), (.56, .56))]; [lamp(.74 * math.cos(a), .74 * math.sin(a), .3, 'mod') for a in (.3, 1.2, 1.95, 2.9)]; edge(0, 0, .84, .84, 18, 4); return (.4, .72, .1)
def lighthouse(st):
    random.seed(67); patch(0, 0, .86, .84, 'sand', .34, .6, 4); [rock(u, v, r, 'grock') for u, v, r in ((.8, .5, .16), (.92, .2, .12), (-.82, .62, .14), (.5, .88, .12), (-.4, .9, .1), (.95, -.3, .13), (.1, .96, .08), (-.94, .2, .1))]
    frus(0, -.05, .82, .78, 0, .76, .72, .16, 'ashlar'); box(0, -.05, .75, .71, .16, .18, 'pave'); rail(0, -.05, .73, .69, .18, .1, 'white'); cv = -.14; lathe(0, cv, [(.32, .18), (.32, .24), (.27, .26), (.235, .7), (.2, 1.5), (.185, 2.28)], 'white', 48); [lathe(0, cv, [(r, z), (r - .006, z + .2)], 'red', 48) for z, r in ((.72, .237), (1.4, .208), (2.0, .194))]; lathe(0, cv, [(.19, 2.26), (.27, 2.34), (.28, 2.38), (.28, 2.4)], 'white', 40); [(ring(0, cv, 2.4 + h, .265, .006, 'dark', 40)) for h in (.05, .1)]; [rod((.265 * math.cos(a), cv + .265 * math.sin(a), 2.4), (.265 * math.cos(a), cv + .265 * math.sin(a), 2.5), .006, 'dark', 4) for a in [k * pi / 12 for k in range(24)]]
    lathe(0, cv, [(.14, 2.4), (.14, 2.68)], 'lamp', 24); [rod((.145 * math.cos(a), cv + .145 * math.sin(a), 2.4), (.145 * math.cos(a), cv + .145 * math.sin(a), 2.69), .008, 'dark') for a in [k * pi / 6 for k in range(12)]]; lathe(0, cv, [(.19, 2.68), (.17, 2.74), (.1, 2.84), (.02, 2.9)], 'red', 32); ball(0, cv, 2.92, .025, 'gold', 1, 10); rod((0, cv, 2.94), (0, cv, 3.08), .005, 'dark')
    with at(0, cv, 0): [window(F(0, 0, .262 - (z - .3) * .042), 0, z, .035, .1, 'stone', True) for z in (.48, 1.0, 1.65)]; door(F(0, 0, .28), 0, .06, .16, .18, 'teak', 'stone', True)
    walls(.48, .36, .2, .16, .18, .22, 'white', 3, 2, 'green', False, .032, .09, .045); gable(.48, .36, .2, .16, .4, .16, 'colr', 'white', .05); [(rod((u - .05, .44, .25), (u - .08, .72, .28), .035, 'dark', 12, .028), box(u - .05, .5, .045, .08, .18, .23, 'wood')) for u in (-.5, -.22)]; steps(0, .73, .14, 4, .05, .045, 'ashlar'); palm(-.78, -.3, 0, .85, .75, .12, 'orange', 2.4); edge(0, 0, .95, .95, 20, 14); return (-.62, -.62, .2)
def indhall(st):
    random.seed(71); patch(0, .06, 1.26, 1.14, 'sand', .34, .35, 3, .003, 90); box(0, -.06, 1.24, .98, 0, .07, 'ashlar'); box(0, -.06, 1.18, .92, .07, .14, 'stone'); box(0, -.06, 1.12, .86, .14, .21, 'ashlar'); box(0, -.06, 1.1, .84, .205, .212, 'pave'); colrow(0, -.06, 1.02, .76, .212, .84, 10, 8, 'stone', .038, 'kan', True); colrow(0, -.06, .62, .4, .212, .84, 5, 4, 'stone', .034, 'kan', True); box(0, -.06, 1.08, .82, .84, .9, 'stone'); box(0, -.06, 1.06, .8, .9, .93, 'teak'); z = kandy(0, -.06, 1.02, .76, .94, .62, 'kanr', .14); box(0, -.3, .3, .16, .212, .3, 'white'); box(0, -.3, .02, .02, .3, .5, 'gold'); [rod((-.9, .82 - .06, .88), (.9, .82 - .06, .88), .004, 'lamp')]
    [ball(-.9 + i * .18, .84, .86, .018, 'lamp', 1, 6) for i in range(11)]; steps(0, .92, .3, 4, .055, .052)
    for s in (-1, 1):  # seated lions
        with at(s * .46, 1.12, 0, pi / 2): box(0, 0, .12, .07, 0, .13, 'ashlar'); ball(-.04, 0, .2, .07, 'stone', 1.1, 14); rod((-.02, 0, .2), (.05, 0, .32), .055, 'stone', 12, .045); ball(.06, 0, .36, .065, 'stone', 1.05, 14, .4, .25); ball(.1, 0, .36, .04, 'stone', .9, 12); [rod((.07, y, .28), (.09, y, .14), .02, 'stone') for y in (-.035, .035)]
    box(.86, 1.12, .14, .1, 0, .1, 'ashlar'); box(.86, 1.12, .11, .07, .1, .16, 'stone'); lathe(.86, 1.12, [(.05, .16), (.042, .28), (.05, .36), (.055, .42), (.02, .45)], 'dark', 14, True, .75); ball(.86, 1.12, .49, .034, 'dark', 1.15, 12)  # statue
    [lamp(u, 1.22, .52, 'col') for u in (-1.04, -.2, .2, 1.12)]; [(box(u, v, .12, .05, 0, .04, 'ashlar'), bush(u, v, .06, 'leaf', 'flower', .02)) for u, v in ((-.86, 1.1), (-.72, 1.1))]; tree(-1.28, .7, 0, .55); edge(0, 0, 1.34, 1.28, 36, 6); return (0, -.06, z + .12)
def spire(st):
    random.seed(73); patch(0, 0, 1.2, 1.2, 'gravel', .34, .9, 3, .003, 90); fdisk(1.3); fdisk(1.12); slab([(.94 * math.cos(a), .94 * math.sin(a)) for a in [k * pi / 32 for k in range(64)]], .03, .045, 'pool'); cyl(0, 0, .74, .03, .055, 'fwhite', None, 64); [box(.84 * math.cos(a), .84 * math.sin(a), .06, .06, .03, .057, 'fwhite') for a in (pi / 4, pi / 2, 0, 3 * pi / 4)]
    for ly, (n, r0, r1, h) in enumerate(((14, .7, .9, .4), (12, .56, .66, .75))):  # lotus foot
        for i in range(n):
            a = (i + ly * .5) * 2 * pi / n; ca, sa = math.cos(a), math.sin(a); V = []; N = 8
            for j in range(N + 1): t = j / N; r = r0 + (r1 - r0) * math.sin(t * pi * .6) - .1 * t * t; z = .05 + h * t; k = .19 * (1 - ly * .12) * math.sin(pi * (.25 + .75 * t)); V += [((r + .04 * s * s) * ca - s * k * sa, (r + .04 * s * s) * sa + s * k * ca, z) for s in (-1, -.5, 0, .5, 1)]
            add(V, [(j * 5 + q, j * 5 + q + 1, j * 5 + q + 6, j * 5 + q + 5) for j in range(N) for q in range(4)], 'fwhite', True, .4 + .3 * (i % 2)); [rod(V[j * 5], V[j * 5 + 5], .006, 'cyan', 4) for j in range(N)] if ly == 0 else None
    P = [(.52, .05), (.4, .5), (.26, 1.1), (.17, 2.2), (.115, 3.6), (.07, 4.8), (.012, 5.7)]; lathe(0, 0, P, 'fwhite', 48)
    def rad(z):
        for (r0, z0), (r1, z1) in zip(P, P[1:]):
            if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    for k in range(3): Q = [Vector((rad(z) * 1.03 * math.cos(z * 1.5 + k * 2.094), rad(z) * 1.03 * math.sin(z * 1.5 + k * 2.094), z)) for z in [.6 + i * .06 for i in range(80)]]; [rod(a, b, .012, 'cyan', 5) for a, b in zip(Q, Q[1:])]
    for z, r in ((1.75, .44), (2.75, .36), (3.7, .27)): lathe(0, 0, [(r * .45, z - .1), (r * .9, z - .02)], 'glass', 40); lathe(0, 0, [(r * .95, z - .02), (r, z), (r * .9, z + .02), (r * .4, z + .05)], 'fwhite', 40); ring(0, 0, z, r, .011, 'cyan', 40); [leaves(r * .66 * math.cos(a), r * .66 * math.sin(a), z + .05, .05, 'leaf2', 30, .04, .8) for a in [i * pi / 4 for i in range(8)]]
    ball(0, 0, 5.74, .06, 'cyan', 1.3, 14); [pod(1.08 * math.cos(a), 1.08 * math.sin(a), .11, .25, .03) for a in (.1, .9, 2.3, 3.1)]; [planter(1.12 * math.cos(a), 1.12 * math.sin(a), .07, 'leaf', 'flower') for a in (.5, 1.25, 1.9, 2.7, 5.9)]; return (.95, .95, .1)
def shrine(st):  # the thovil ground: a fire, torches, masks and woven coconut leaf
    random.seed(75); patch(0, 0, .82, .82, 'earth', .32, .7, 3); patch(0, 0, .5, .5, 'sand', .25, .9, 6, .005); A = .8
    for u, v in ((-A, -A), (A, -A), (A, A), (-A, A)): rod((u, v, 0), (u, v, .62), .024, 'lwood', 8); [frond((u, v, .6), k * 1.57 + .4, .26, (.6, 1.1), 'palm', .05) for k in range(4)]; banana(u * .93, v * .93, .22, .55, 0, False)
    for (u0, v0), (u1, v1) in (((-A, A), (A, A)), ((A, A), (A, -A)), ((-A, -A), (A, -A)), ((-A, A), (-A, -A))):
        Q = [(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, .56 - .28 * t * (1 - t)) for t in [i / 16 for i in range(17)]]; [rod(a, b, .009, 'rope', 5) for a, b in zip(Q, Q[1:])]
        for i in range(1, 32): t = i / 32; u, v, z = u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, .56 - .28 * t * (1 - t); d = .016 * (u1 - u0) / 1.6, .016 * (v1 - v0) / 1.6; add([(u - d[0], v - d[1], z), (u + d[0], v + d[1], z), (u, v, z - random.uniform(.08, .15))], [(0, 1, 2)], 'palm', False, random.uniform(.5, 1))
    cyl(0, 0, .17, 0, .02, 'ash', None, 20); [rock(.17 * math.cos(a), .17 * math.sin(a), .04, 'grock') for a in [k * pi / 6 for k in range(12)]]; [rod((.12 * math.cos(a), .12 * math.sin(a), .02), (.02 * math.cos(a), .02 * math.sin(a), .16), .02, 'dwood') for a in [k * pi / 4 for k in range(8)]]; [ball(.05 * math.cos(a), .05 * math.sin(a), .07, .05, 'fire', 1, 10) for a in (0, 2, 4)]
    # altar of woven leaf with the masks
    box(0, -.62, .46, .1, 0, .1, 'earth'); [rod((x, -.64, 0), (x, -.64, .62), .016, 'lwood') for x in (-.44, -.15, .15, .44)]; rowthatch((-.46, -.6, .1), (.46, -.6, .1), (.46, -.62, .62), (-.46, -.62, .62), 'cadjan'); hexa([(-.5, -.72, .62), (.5, -.72, .62), (.5, -.5, .62), (-.5, -.5, .62), (-.5, -.72, .65), (.5, -.72, .65), (.5, -.5, .65), (-.5, -.5, .65)], 'lwood'); [mask(x, -.57, .38, s, c) for x, s, c in ((-.3, .95, 'green'), (0, 1.25, 'red'), (.3, .95, 'blue'))]; [(ball(-.36 + i * .12, -.53, .12, .022, ('flower', 'yellow', 'petalw')[i % 3], 1, 8)) for i in range(7)]
    for u, v in ((-.5, .5), (.5, .5), (.52, -.3), (-.52, -.3)): rod((u, v, 0), (u, v, .36), .012, 'wood'); lathe(u, v, [(.014, .34), (.03, .38), (.026, .4)], 'dwood', 10); ball(u, v, .43, .026, 'fire', 1.6, 10)
    [(lathe(u, v, [(.045, 0), (.06, .06), (.045, .12)], 'teak', 14), cyl(u, v, .043, .12, .124, 'cloth', None, 14)) for u, v in ((-.3, .72), (-.16, .78))]; basket(.3, .7, .045, 'flower'); edge(0, 0, .92, .92, 28, 8); return None
def mask(u, v, z, s, c):
    W = F(u, v, 0); k = .1 * s; ball(u, v, z, k, c, 1.2, 18); [(ball(u + x * k * .42, v + k * .86, z + k * .25, k * .26, 'cloth', 1, 10), ball(u + x * k * .42, v + k * 1.08, z + k * .22, k * .12, 'black', 1, 8), ball(u + x * k * 1.0, v + k * .1, z + k * .1, k * .34, 'yellow', 1.3, 8)) for x in (-1, 1)]; ball(u, v + k * .98, z - k * .1, k * .2, c, 1.2, 8, .9); wbox(W, -k * .5, k * .5, z - k * .62, z - k * .4, k * .6, k * .96, 'black'); [wbox(W, x * k - k * .07, x * k + k * .07, z - k * .56, z - k * .4, k * .8, k * 1.0, 'cloth') for x in (-.36, -.18, 0, .18, .36)]; [rod(W(x * k * 1.0, z + k * .95, 0), W(x * k * 1.5, z + k * 1.75, 0), k * .2, ('orange', 'green', 'yellow', 'red', 'orange')[i], 8, k * .03) for i, x in enumerate((-.7, -.35, 0, .35, .7))]
def volcano(st):
    random.seed(79); n = 110; J = 60; V = []; R0, RC, H = 2.1, .5, 2.9
    for j in range(J):
        t = j / (J - 1); up = t < .86; q = t / .86 if up else 1; r = R0 + (RC - R0) * q ** .62 if up else RC * (1 - (t - .86) / .14 * .5); z = H * q ** 1.22 if up else H - (t - .86) / .14 * .5
        for i in range(n):
            a = 2 * pi * i / n; c, s = math.cos(a), math.sin(a); rd = abs(noise.noise(Vector((c * 3.6, s * 3.6, q * .7)))) * .28 * (1 - q * .55) + .1 * noise.noise(Vector((c * 7, s * 7, z * 2.4))) + .03 * noise.noise(Vector((c * 20, s * 20, z * 9))); k = 1 + (rd if up else .1 * noise.noise(Vector((c * 7, s * 7, H * 2.4)))); V.append((r * k * c, r * k * s, z + (.12 * noise.noise(Vector((c * 2.5, s * 2.5, 3))) * q if up else .12 * noise.noise(Vector((c * 2.5, s * 2.5, 3))))))
    add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(J - 1) for i in range(n)], 'vrock', True, .5); cyl(0, 0, .42, H - .38, H - .3, 'lava', None, 40); patch(0, 0, 1.95, 1.95, 'ash', .5, .95, 5, .004, 90)
    for a0, l in ((.5, 1.0), (1.25, .8), (2.15, .62), (.0, .5)):  # lava running down
        p = None
        for i in range(60):
            q = 1 - l * i / 60; a = a0 + .16 * math.sin(i * .16 + a0 * 3); c, s = math.cos(a), math.sin(a); r = R0 + (RC - R0) * max(0, q) ** .62; z = H * max(0, q) ** 1.22; k = 1 + abs(noise.noise(Vector((c * 3.6, s * 3.6, q * .7)))) * .28 * (1 - q * .55) + .1 * noise.noise(Vector((c * 7, s * 7, z * 2.4))); e = Vector((r * k * c, r * k * s, z + .12 * noise.noise(Vector((c * 2.5, s * 2.5, 3))) * q + .012)); p and rod(p, e, .05 * (1 - .4 * i / 60) + .012, 'lava', 8); p = e
    for i in range(26): a = random.uniform(0, 6.28); r = random.uniform(1.95, 2.4); rock(r * math.cos(a), r * math.sin(a), random.uniform(.05, .16), 'vrock')
    return None
def d_stupa(st):
    random.seed(1); patch(0, 0, .84, .84, 'sand', .3, .6, 3); box(0, 0, .9, .9, 0, .05, 'ashlar'); box(0, 0, .88, .88, .05, .055, 'pave')
    with at(0, 0, .05, 0, 1): t = stupa(0, 0, .66)
    [column(u, v, .05, .34, 'stone', .022, 'stone') for u, v in ((-.84, .84), (-.42, .84), (.42, .84), (.84, .84), (.84, .42), (.84, 0), (.84, -.42), (.84, -.84))]; steps(0, .9, .12, 2, .05, .025); moonstone(0, 1.0, .13); box(0, .74, .12, .05, .05, .16, 'stone'); [ball(-.08 + i * .04, .74, .17, .016, ('flower', 'petalw', 'yellow')[i % 3], 1, 8) for i in range(5)]; lamp(-.28, 1.0, .26, 'anc'); lamp(.28, 1.0, .26, 'anc'); tree(-.95, .55, 0, .5); edge(0, 0, .96, .96, 24, 6); return None
def d_ruin(st):
    random.seed(2); patch(0, 0, .8, .8, 'earth', .34, .6, 3); box(0, 0, .8, .8, 0, .05, 'ashlar'); box(0, 0, .77, .77, .05, .055, 'moss')
    for i in range(5):
        for j in range(5):
            if random.random() < .2: continue
            h = random.choice((.2, .46, .6, .62)); u, v = -.66 + i * .33, -.66 + j * .33
            with at(u, v, .05, random.uniform(-.1, .1)): column(0, 0, 0, h, 'stone', .03, 'stone') if h > .5 else frus(0, 0, .034, .034, 0, .028, .028, h, 'stone')
    rod((-.3, .94, .035), (.16, .9, .035), .034, 'stone', 8); rod((.5, .5, .09), (.28, .7, .09), .03, 'stone', 8); steps(0, .8, .12, 2, .05, .025); moonstone(0, .92, .15) ; guard(-.2, .9, 0, .16); bush(.72, .8, .07); bush(-.7, .84, .06); [grass(random.uniform(-.7, .7), random.uniform(-.7, .7), 6, .08, 'leaf2', .05) for _ in range(16)]; edge(0, 0, .92, .92, 26, 12); return None

def bodhi(st):  # the sacred Bo tree on its terraces, with a golden fence and prayer flags
    random.seed(91); patch(0, 0, .84, .84, 'sand', .28, .6, 4); box(0, 0, .8, .8, 0, .06, 'ashlar'); box(0, 0, .78, .78, .06, .066, 'pave'); box(0, -.04, .5, .5, .066, .2, 'white'); band(0, -.04, .5, .5, .18, .21, 'stone', .025); box(0, -.04, .47, .47, .2, .215, 'dearth')
    with at(0, -.04, .2, 0, 1): tree(0, -.06, .02, 1.5, 'leaf2', 11); tree(.26, .06, -.04, 1.2, 'leaf2', 8); tree(-.27, .02, -.06, 1.2, 'leaf', 8); [rod((a * .26, c * .24, .12), (a * .3, c * .28, 0), .02, 'wood') for a, c in ((1, .4), (-1, .5), (.3, 1), (-.4, 1))]
    for i in range(11):
        t = -.47 + i * .094
        for u, v in ((t, .43), (.47, t - .04)): rod((u, v, .21), (u, v, .31), .007, 'gold', 6, .003)
    for z in (.24, .285): rod((-.47, .43, z), (.47, .43, z), .006, 'gold'); rod((.47, -.5, z), (.47, .43, z), .006, 'gold')
    P = [(-.76, .76), (.76, .76), (.76, -.76)]
    for u, v in P: rod((u, v, .06), (u, v, .66), .016, 'dwood', 8); finial(u, v, .66, .6)
    for (a, c), (d, e) in zip(P, P[1:]):
        Q = [(a + (d - a) * t, c + (e - c) * t, .62 - .4 * t * (1 - t)) for t in [i / 14 for i in range(15)]]; [rod(p, q, .005, 'rope', 5) for p, q in zip(Q, Q[1:])]
        for i in range(1, 14): p = Vector(Q[i]); g = Vector((d - a, e - c, 0)).normalized() * .035; add([p - g, p + g, p + g - Vector((0, 0, .11)), p - g - Vector((0, 0, .11))], [(0, 1, 2, 3)], ('blue', 'yellow', 'red', 'petalw', 'orange')[i % 5])
    steps(0, .8, .15, 2, .05, .03); moonstone(0, .93, .14); guard(-.2, .84, .0, .16); guard(.2, .84, .0, .16); box(0, .56, .16, .05, .066, .16, 'stone'); [ball(-.12 + i * .048, .56, .175, .02, ('flower', 'petalw', 'yellow')[i % 3], 1, 8) for i in range(6)]
    [(lathe(u, v, [(.03, .066), (.02, .09), (.022, .2), (.035, .21), (.03, .23)], 'gold', 10), ball(u, v, .25, .018, 'fire', 1.6, 8)) for u, v in ((-.4, .6), (.4, .6), (.62, .3), (.62, -.2))]; lamp(-.3, .95, .28, 'anc'); lamp(.3, .95, .28, 'anc'); edge(0, 0, .9, .9, 26, 6); return None
def angam(st):  # the hall of Angampora: an open hall and a ring of sand
    random.seed(92); patch(0, 0, .84, .84, 'earth', .3, .6, 4); box(-.1, -.48, .68, .3, 0, .09, 'stone'); box(-.1, -.48, .66, .28, .09, .096, 'teak'); colrow(-.1, -.48, .62, .25, .09, .5, 6, 3, 'teak', .03, 'kan'); box(-.1, -.75, .64, .02, .09, .5, 'white'); box(-.75, -.48, .02, .26, .09, .5, 'white')
    [mask(u, -.72, .36, .8, c) for u, c in ((-.45, 'red'), (.2, 'blue'))]; z = kandy(-.1, -.48, .68, .3, .5, .46, 'kanr'); steps(-.1, -.18, .16, 2, .05, .045)
    cyl(0, .34, .46, 0, .012, 'sand', None, 48)
    for i in range(26):
        a = i * 2 * pi / 26; ball(.48 * math.cos(a), .34 + .48 * math.sin(a), .02, .034, 'cloth' if i % 2 else 'red', .8, 8)
    rack(.62, -.3, 5); shieldp(.62, -.42, 'red', .3, .07); target(.7, .1)
    for u, v, h in ((-.2, .4, .42), (.2, .28, .42)): rod((u, v, 0), (u, v, h), .03, 'wood', 8); [rod((u - .08, v, q), (u + .08, v, q + .02), .014, 'lwood') for q in (.2, .32)]; ball(u, v, h + .02, .04, 'straw', 1, 10)
    for u, v in ((-.68, .82), (.68, .82)): rod((u, v, 0), (u, v, .72), .016, 'dwood', 8); add([(u, v, .7), (u + .17, v, .67), (u + .13, v, .56), (u + .17, v, .45), (u, v, .42)], [(0, 1, 2, 3, 4)], 'red'); finial(u, v, .72, .6)
    lathe(-.66, .34, [(.06, 0), (.08, .08), (.06, .16)], 'teak', 16); cyl(-.66, .34, .058, .16, .164, 'cloth', None, 16); lamp(.84, .5, .42, 'kan'); lamp(-.86, .0, .42, 'kan'); edge(0, 0, .92, .92, 30, 8); return (-.1, -.48, z)
def d_relic(st):  # a forgotten treasure under broken columns
    random.seed(93); patch(0, 0, .3, .3, 'earth', .24, .8, 3); box(0, 0, .25, .25, 0, .05, 'ashlar'); box(0, 0, .18, .18, .05, .12, 'stone'); [column(a * .2, c * .2, .05, (.42, .5, .5, .2)[i], 'stone', .022, 'stone') for i, (a, c) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1)))]
    lathe(0, 0, [(.1, .12), (.1, .14), (.075, .15), (.09, .17), (.088, .2), (.07, .24), (.035, .27), (.022, .28), (.026, .3), (.012, .33), (.002, .37)], 'gold', 24); [ball(.088 * math.cos(a), .088 * math.sin(a), .185, .011, 'gemr' if i % 2 else 'gemb', 1, 7) for i, a in enumerate(k * pi / 4 for k in range(8))]
    [grass(random.uniform(-.3, .3), random.uniform(-.3, .3), 6, .08, 'leaf2') for _ in range(7)]; rock(.28, .16, .05, 'grock'); rock(-.26, .22, .04, 'grock'); [ball(.05 + .05 * i, .2 + .03 * (i % 2), .055, .016, 'gold', .5, 8) for i in range(4)]; return None

# ------------------------------------------------------------ things to gather
def t_tree(i):
    random.seed(100 + i); grass(.1, .1, 6, .06); grass(-.12, .06, 6, .06); tree(0, 0, 0, (1.02, 1.16, 1.28)[i], ('leaf', 'leaf2', 'dleaf')[i] if i < 2 else 'leaf', (7, 7, 9)[i])
def t_palm(i): random.seed(200 + i); palm(0, 0, 0, .92 + .1 * i, 1, (.08, .0, .14)[i], 'orange', (2.2, 0, .8)[i]); grass(.06, .06, 8, .07); grass(-.08, .04, 6, .06)
def t_rock(i):
    random.seed(300 + i); patch(0, 0, .2, .18, 'gravel', .16, .9, i)
    for u, v, r in ((-.1, -.04, .2), (.14, .06, .16), (.0, .18, .11), (.06, -.16, .14), (-.2, .13, .07), (.24, .18, .05)): ball(u, v, r * .5, r * random.uniform(.9, 1.15), 'grockl', random.uniform(.8, 1.05), 11, random.uniform(.3, .7), .5)
    [grass(u, v, 6, .06) for u, v in ((-.25, .2), (.28, .05), (.1, .3))]
bkit.spec('grockl', '#b5aea1', 'rock', .95)
def t_gem(i):
    random.seed(400 + i); patch(0, 0, .28, .28, 'dearth', .2, .8, i); [ball(.24 * math.cos(a), .24 * math.sin(a), 0, .075, 'dearth', .6, 10, None, .4) for a in [k * .7 + i for k in range(9)] if not 1.2 < a % 6.28 < 2.0]; box(0, 0, .15, .15, 0, .06, 'dwood'); box(0, 0, .12, .12, .055, .063, 'hole'); [rod((a * .17, b * .17, 0), (a * .14, b * .14, .46), .015, 'wood') for a in (-1, 1) for b in (-1, 1)]; hip(0, 0, .15, .15, .45, .18, 'cadjan', .08); rod((-.17, 0, .36), (.17, 0, .36), .016, 'wood'); rod((0, 0, .36), (0, 0, .1), .004, 'rope'); basket(0, 0, .035, 'gemb', .1)
    for k, a in enumerate((.6 + i * .4, 1.5, 2.5 + i * .3, .1)): u, v = .27 * math.cos(a), .27 * math.sin(a); lathe(u, v, [(.004, .0), (.034, .04), (.022, .07), (.001, .072)], 'gemb' if k % 2 == 0 else 'gemr', 6, False); lathe(u + .05, v + .02, [(.004, .0), (.02, .03), (.012, .045)], 'gemb', 6, False)
def t_banana(i): random.seed(500 + i); [banana(.13 * math.cos(k * 2.1 + i), .13 * math.sin(k * 2.1 + i), .3 + .07 * k, .95) for k in range(3)]; grass(.16, .12, 6, .06); patch(0, 0, .12, .12, 'dearth', .16, .9, i)

# ------------------------------------------------------------ render everything
JOBS = []; ALL = 'anc pol kan col mod fut'
for f, sts, W, U in ((palace, ALL, 100, 104), (house, ALL, 54, 58), (store, ALL, 56, 58), (barracks, ALL, 100, 84), (stable, ALL, 100, 70), (heal, ALL, 54, 56), (market, ALL, 100, 70), (school, ALL, 100, 88), (tower, ALL, 80, 98), (builder, ALL, 74, 60), (fishhut, ALL, 54, 52), (pen, ALL, 100, 56), (foundry, 'kan col mod fut', 100, 80), (hospital, 'col mod fut', 100, 84), (garage, 'mod fut', 100, 70), (airfield, 'mod fut', 100, 92), (aa, 'mod fut', 52, 36)):
    for s in sts.split(): JOBS.append((f.__name__ + '_' + s, f, s, W, U, 50 if W > 60 else 30))
for s in ALL.split():
    for q in range(16): JOBS.append((f'wall_{s}{q}', wall, (s, q), 50, 42, 26))
    for q in 'uv': JOBS.append((f'gate_{s}_{q}', gate, (s, q), 52, 56, 28))
for f, W, U, D in ((sigiriya, 124, 160, 72), (kpalace, 130, 120, 72), (ninearch, 136, 92, 62), (lotus, 100, 204, 46), (lighthouse, 104, 146, 50), (indhall, 128, 106, 70), (spire, 140, 254, 64), (shrine, 92, 64, 48), (volcano, 160, 170, 92), (samudra, 124, 66, 74), (wewa, 84, 62, 50), (cinnamon, 88, 48, 50), (tea, 88, 56, 50)): JOBS.append((f.__name__, f, None, W, U, D))
JOBS += [(f'paddy{i}', paddy, i, 46, 30, 26) for i in range(3)] + [('d_stupa', d_stupa, None, 94, 96, 46), ('d_ruin', d_ruin, None, 94, 60, 46), ('bodhi', bodhi, None, 92, 96, 50), ('angam', angam, None, 96, 66, 52), ('d_relic', d_relic, None, 40, 40, 24)]
for i in range(3): JOBS += [(f'j{i}', t_tree, i, 44, 52, 18), (f'p{i}', t_palm, i, 46, 68, 18), (f'r{i}', t_rock, i, 42, 28, 18), (f'm{i}', t_gem, i, 42, 38, 20), (f'b{i}', t_banana, i, 42, 42, 18)]

gm = bpy.data.meshes.new('g'); gm.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); ground = bpy.data.objects.new('g', gm); sc.collection.objects.link(ground)
gmat = bpy.data.materials.new('gm'); gmat.use_nodes = True; gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .3, .12, 1); gm.materials.append(gmat)
up = cam.rotation_euler.to_matrix() @ Vector((0, 1, 0)); meta = {}; mp = os.path.join(OUT, 'meta.json')
if os.path.exists(mp): meta = json.load(open(mp))
for name, f, arg, W, U, D in JOBS:
    if ONLY and not any(fnmatch.fnmatch(name, o) for o in ONLY): continue
    clear(); fl = f(arg); flush(sc); k = K
    sc.render.resolution_x = int(W * 2 * k); sc.render.resolution_y = int((U + D) * k); sc.render.resolution_percentage = 100; cam_d.ortho_scale = max(W * 2, U + D) / PPT; cam.location = -view * 20 + up * ((U - D) / 2 / PPT)
    ground.is_shadow_catcher = True; sun_d.energy = 3.7; BG.inputs[0].default_value = (.6, .77, 1, 1); BG.inputs[1].default_value = .78
    for b, e, d in GLOW: b.inputs['Emission Strength'].default_value = d
    sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
    # night: only what glows, on black, so the game can add it over the dark scene
    if not (len(name) == 2 and name[0] in 'jprb') and name not in ('d_ruin', 'samudra', 'wewa', 'cinnamon') and not name.startswith(('paddy', 'pen')) and not (name.startswith('wall') and not name.startswith(('wall_fut', 'wall_mod'))):
        ground.is_shadow_catcher = False; sun_d.energy = 0; BG.inputs[1].default_value = 0
        for b, e, d in GLOW: b.inputs['Emission Strength'].default_value = e
        sc.render.film_transparent = False; sc.render.image_settings.color_mode = 'RGB'; sc.render.filepath = os.path.join(OUT, name + '.n.png'); bpy.ops.render.render(write_still=True)
    meta[name] = dict(w=W, u=U, d=D, k=k, f=[(fl[0] - fl[1]) * 32, (fl[0] + fl[1]) * 16 - fl[2] * 39.19] if fl else None)
    json.dump(meta, open(mp, 'w')); print('DONE', name, flush=True)
