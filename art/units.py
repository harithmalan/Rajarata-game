# Rajarata people, animals and vehicles.
# Run:  blender -b --factory-startup -P art/units.py -- OUTDIR [name,name...]
# Each kind gives one sheet: one column for each direction, one row for each frame.
# The looks follow the character sheets in the Characters folder.
import bpy, math, sys, json, os, random
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import *

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
ONLY = args[1].split(',') if len(args) > 1 else None
K = 2.2
PPT = 45.2548
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'
try:
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t
            p.get_devices()
            for d in p.devices:
                d.use = d.type != 'CPU'
            if any(d.use for d in p.devices):
                sc.cycles.device = 'GPU'
                break
        except Exception:
            pass
except Exception as e:
    print('gpu', e)
sc.cycles.samples = 96
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
nt = sc.world.node_tree
BG = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
BG.inputs[0].default_value = (.74, .84, 1, 1)
BG.inputs[1].default_value = .72
cam_d = bpy.data.cameras.new('c')
cam_d.type = 'ORTHO'
cam_d.clip_end = 9000
cam = bpy.data.objects.new('c', cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
el = math.radians(30)
view = Vector((-math.cos(el) / math.sqrt(2), -math.cos(el) / math.sqrt(2), -math.sin(el)))
cam.rotation_euler = view.to_track_quat('-Z', 'Y').to_euler()
rot = cam.rotation_euler.to_matrix()
RIGHT, UP = rot @ Vector((1, 0, 0)), rot @ Vector((0, 1, 0))
for e, ang, v, col in ((4.3, .15, (-.95, .42, -1.45), (1, .95, .86)), (.7, 1, (-.2, -1, -.35), (.8, .9, 1))):
    sd = bpy.data.lights.new('s', 'SUN')
    s = bpy.data.objects.new('s', sd)
    sc.collection.objects.link(s)
    sd.energy, sd.angle, sd.color = e, ang, col
    s.rotation_euler = Vector(v).to_track_quat('-Z', 'Y').to_euler()

# ================================================================ poses
CREAM, IVORY, BEIGE = ('#e9dfc6', .85, 0, 0, .1, 16), ('#f3ede0', .8), ('#c9b899', .9, 0, 0, .16, 22)
RED, RUST = ('#b5281f', .85, 0, 0, .14, 12), ('#9c4630', .9, 0, 0, .16, 16)
BROWN, TAN = ('#8d6238', .9, 0, 0, .22, 20), ('#a98355', .9, 0, 0, .2, 20)
MAROON = ('#5a1220', .7, 0, 0, .15, 14)
NAVY = ('#20283f', .85, 0, 0, .1, 14)
BLACK = ('#1b1b1d', .85)
OLIVE, CAMO = ('#66754a', .9, 0, 0, .2, 9), ('#7c8a57', .9, 0, 0, .4, 11, '#47532f')
KHAKI = ('#b79b66', .9, 0, 0, .12, 14)
JEANS = ('#3b4f74', .9, 0, 0, .18, 16)
LEATHER = ('#5d3a20', .6, 0, 0, .15, 12)
YEL = ('#f0b51f', .45)


def W6(f):
    return [f(i / 6) for i in range(6)]


def working(o):
    """frames for a villager: still, walking, walking with a load, chopping, gathering"""
    rest = dict(hr=(.17, -.17, 1.3), er=(.2, -1, -.6), td=(-1, -.12, .42), tf=(0, 0, 1))
    if o['era'] >= 3 and o['era'] < 6 or o.get('low_tool'):
        rest = dict(hr=(.08, -.3, .88), td=(.75, -.1, -.45), tf=(0, 0, 1))
    if o['era'] >= 6:
        rest = dict(hr=(.14, -.28, 1.0), td=(.8, 0, .3), tf=(0, 0, 1))
    tool, gath = o['tool'], o['gath']
    F = [('idle', dict(rest, fl=(.04, 0), fr=(-.05, 0), hl=(.04, .29, .9), items=[tool]))]
    F += [('walk', dict(walk(t), **rest, items=[tool])) for t in [i / 6 for i in range(6)]]
    bz = o.get('load', 1.86)
    F += [('carry', dict(walk(t), hr=(.03, -.2, bz + .06), er=(0, -1, .2), items=[basket((0, 0, bz), .17)])) for t in [i / 6 for i in range(6)]]
    st = dict(fl=(.2, 0), fr=(-.2, 0), bob=-.05)
    F += [('chop', dict(st, items=[tool], **q)) for q in (
        dict(hr=(.2, -.06, 1.5), hl=(.2, .04, 1.36), td=(-.15, 0, 1), tf=(1, 0, 0), lean=-.02, tw=-.1),
        dict(hr=(.02, -.1, 1.74), hl=(.1, .04, 1.66), td=(-.9, -.1, .35), tf=(.2, 0, 1), lean=-.16, tw=-.2),
        dict(hr=(.42, -.04, 1.36), hl=(.3, .05, 1.24), td=(.85, 0, .55), tf=(.5, 0, -1), lean=.2, tw=.05),
        dict(hr=(.42, -.02, 1.08), hl=(.3, .05, 1.02), td=(.95, 0, .12), tf=(0, 0, -1), lean=.42, tw=.15))]
    st = dict(fl=(.16, 0), fr=(-.18, 0), crouch=.17)
    F += [('pick', dict(st, items=gath, **q)) for q in (
        dict(hr=(.4, -.16, 1.22), hl=(.44, .16, 1.2), lean=.62, td=(.8, .3, -.5), tf=(0, 1, 0), nod=.2),
        dict(hr=(.46, -.06, 1.12), hl=(.5, .1, 1.18), lean=.74, td=(.8, .6, -.5), tf=(0, 1, 0), nod=.25),
        dict(hr=(.42, .02, 1.1), hl=(.42, .14, 1.12), lean=.78, td=(.5, .9, -.4), tf=(0, 1, 0), nod=.25),
        dict(hr=(.3, -.14, 1.1), hl=(.22, .16, 1.04), lean=.55, td=(.7, .2, -.5), tf=(0, 1, 0), nod=.1))]
    return [(n, (lambda b, q=q: person(b, q, o))) for n, q in F]


def fighter(o, kind):
    it = o['items']
    sh = dict(hl=(.27, .2, 1.14))
    if kind == 'spear':
        base = dict(sh, hr=(.2, -.3, 1.12), td=(.04, 0, 1))
        atk = [dict(sh, hr=(-.15, -.28, 1.3), td=(1, .05, .1), tw=-.45, lean=-.02), dict(sh, hr=(.5, -.12, 1.28), td=(1, .05, -.06), tw=.4, lean=.28),
               dict(sh, hr=(.44, -.13, 1.28), td=(1, .05, -.04), tw=.35, lean=.22), dict(sh, hr=(.1, -.28, 1.22), td=(.8, 0, .6), tw=0, lean=.05)]
    elif kind == 'sword':
        base = dict(sh, hr=(.2, -.28, 1.02), td=(.55, -.12, .85), tf=(-1, 0, .3))
        atk = [dict(sh, hr=(.02, -.26, 1.68), td=(-.55, -.1, .8), tf=(-.8, 0, -.6), tw=-.35, lean=-.06), dict(sh, hr=(.42, -.14, 1.46), td=(.9, .1, .45), tf=(-.4, 0, .9), tw=.1, lean=.15),
               dict(sh, hr=(.42, .06, 1.06), td=(.85, .45, -.35), tf=(0, 0, 1), tw=.4, lean=.3), dict(sh, hr=(.28, -.2, 1.02), td=(.6, .1, .5), tf=(-1, 0, .3), tw=.1, lean=.1)]
    elif kind == 'gun':
        base = dict(hr=(.16, -.17, 1.04), hl=(.23, .12, 1.22), gd=(.2, .8, .52), el=(-.2, .9, -.6))
        aim = dict(hr=(.2, -.12, 1.42), hl=(.5, .03, 1.42), gd=(1, 0, 0), lean=.08, er=(-.2, -1, -.3), el=(.2, .5, -1), nod=.05)
        fire = dict(aim, hr=(.14, -.12, 1.44), hl=(.44, .03, 1.46), gd=(1, 0, .08), lean=0)
        atk = [dict(fire, flash=1), fire, aim, aim]
    elif kind == 'bayonet':
        base = dict(hr=(.16, -.17, 1.04), hl=(.23, .12, 1.22), gd=(.2, .8, .52), el=(-.2, .9, -.6))
        atk = [dict(hr=(-.06, -.2, 1.16), hl=(.26, -.02, 1.2), gd=(1, .1, .06), tw=-.35), dict(hr=(.34, -.14, 1.24), hl=(.62, .0, 1.26), gd=(1, 0, 0), tw=.25, lean=.28),
               dict(hr=(.3, -.14, 1.24), hl=(.58, .0, 1.26), gd=(1, 0, 0), tw=.2, lean=.22), dict(hr=(.1, -.18, 1.12), hl=(.34, .05, 1.22), gd=(.8, .4, .3))]
    elif kind == 'bow':
        base = dict(hl=(.2, .28, 1.02), bu=(.35, 0, .93), bf=(.93, 0, -.35))
        aim = dict(hl=(.54, .08, 1.43), hr=(.06, -.13, 1.46), pull=1, er=(-.4, -1, .25), tw=.12)
        atk = [dict(aim, pull=0, hr=(-.04, -.2, 1.5)), dict(aim, pull=0, hr=(-.02, -.22, 1.42)), dict(aim, hr=(.26, -.06, 1.44), pull=.4), aim]
    elif kind == 'heal':
        # the healer: a pot or bag in the left hand, both hands go forward to treat a wound
        base = dict(hl=(.26, .2, 1.02), hr=(.18, -.24, .98), td=(.1, 0, 1))
        atk = [dict(hr=(.46, -.1, 1.22), hl=(.4, .16, 1.12), lean=.26, nod=.18, crouch=.06),
               dict(hr=(.54, -.04, 1.08), hl=(.44, .14, 1.06), lean=.36, nod=.24, crouch=.1),
               dict(hr=(.5, -.14, 1.18), hl=(.42, .16, 1.1), lean=.3, nod=.2, crouch=.08),
               dict(hr=(.3, -.2, 1.06), hl=(.32, .18, 1.04), lean=.14, nod=.08)]
    stand = dict(fl=(.16, 0), fr=(-.16, 0), bob=-.03)
    F = [('idle', dict(base, fl=(.05, 0), fr=(-.06, 0)))]
    F += [('walk', dict(walk(t), **base)) for t in [i / 6 for i in range(6)]]
    F += [('atk', dict(stand, **q)) for q in atk]

    def go(b, q):
        person(b, q, o)
    return [(n, (lambda b, q=q: go(b, q))) for n, q in F]


def riding(o, beast, kind, seat, seatp=(.12, .34, -.62), k=1.0):
    """a rider on something: beast(b, t, idle) draws it"""
    S = dict(seat=seatp, lean=.06)
    if kind == 'spear':
        base, atk = dict(S, hr=(.2, -.3, 1.2), hl=(.3, .12, 1.14), td=(.5, 0, .75)), [dict(S, hr=(-.05, -.3, 1.45), hl=(.3, .12, 1.14), td=(1, 0, -.05), tw=-.3), dict(S, hr=(.45, -.24, 1.3), hl=(.3, .12, 1.14), td=(1, 0, -.25), tw=.3, lean=.25), dict(S, hr=(.25, -.3, 1.25), hl=(.3, .12, 1.14), td=(.9, 0, .2))]
    elif kind == 'sword':
        base, atk = dict(S, hr=(.14, -.34, 1.16), hl=(.3, .12, 1.14), td=(.2, -.1, 1), tf=(-1, 0, 0)), [dict(S, hr=(0, -.3, 1.7), hl=(.3, .12, 1.14), td=(-.4, 0, .9), tf=(-1, 0, 0), tw=-.3), dict(S, hr=(.4, -.36, 1.15), hl=(.3, .12, 1.14), td=(.9, -.2, -.2), tf=(0, 0, 1), tw=.3, lean=.2), dict(S, hr=(.2, -.4, 1.0), hl=(.3, .12, 1.14), td=(.3, -.3, .5), tf=(-1, 0, 0))]
    else:
        base, atk = dict(S, hr=(.4, -.24, 1.2), hl=(.4, .24, 1.2)), [dict(S, hr=(.4, -.24, 1.2), hl=(.4, .24, 1.2), lean=-.04)] * 3

    def go(b, t, idle, q, fl=0):
        dy = beast(b, t, idle, fl)
        seated(b, V(seat) + V((0, 0, dy or 0)), o, q, k)
    F = [('idle', lambda b: go(b, 0, True, base))]
    F += [('walk', lambda b, t=i / 6: go(b, t, False, base)) for i in range(6)]
    F += [('atk', lambda b, q=q, i=i: go(b, 0, True, q, 1 if i == 0 else 0)) for i, q in enumerate(atk)]
    return F


# ================================================================ machines
def mg(b, at, L=.7, r=.03):
    b.tube([at, V(at) + V((L, 0, .02))], r, IRON, 8)
    b.box(V(at) + V((.05, 0, 0)), (.16, .06, .07), '#2a2e31')


def motorbike(b, t, idle, fl):
    a = t * 6.28
    dy = 0 if idle else .015 * math.sin(a * 2)
    for x in (-.62, .68):
        b.wheel((x, 0, .34), .34, .075, '#17181a', STEEL, 24)
    b.push(Matrix.Translation((0, 0, dy)))
    b.tube([(.68, .08, .34), (.5, .08, .86), (.44, .0, 1.04)], .03, STEEL, 8)
    b.tube([(.68, -.08, .34), (.5, -.08, .86), (.44, .0, 1.04)], .03, STEEL, 8)
    b.tube([(.36, -.34, 1.12), (.46, -.14, 1.08), (.46, .14, 1.08), (.36, .34, 1.12)], .024, '#202326', 8)
    b.ball((.54, 0, .92), (.09, .1, .1), '#e9eef1', 12)
    b.ball((.6, 0, .92), (.05, .08, .08), ('#fff0b0', .3, 0, 1), 10)
    b.ball((.14, 0, .84), (.3, .15, .15), 'team', 16)
    b.box((.0, 0, .5), (.24, .12, .18), IRON, None, .9, .03)
    b.ball((-.34, 0, .82), (.34, .15, .07), '#1d1c1c', 14)
    b.tube([(-.2, 0, .74), (-.72, 0, .84), (-.94, 0, .74)], [.1, .1, .05], 'team', 10, True, .5)
    b.tube([(.1, -.16, .36), (-.4, -.18, .32), (-.82, -.18, .4)], [.04, .05, .06], STEEL, 8)
    for s in (-1, 1):
        b.box((-.64, s * .2, .62), (.17, .07, .14), LEATHER, None, 1, .03)
    b.pop()
    return dy


def hoverbike(b, t, idle, fl):
    dy = .34 + .03 * math.sin(t * 12.56)
    b.push(Matrix.Translation((0, 0, dy)))
    b.tube([(-1.0, 0, .44), (-.6, 0, .5), (0, 0, .48), (.6, 0, .46), (1.12, 0, .34)], [.07, .2, .2, .17, .03], FW, 16)
    b.tube([(-.7, 0, .66), (-.2, 0, .68), (.35, 0, .66), (.62, 0, .56)], [.07, .1, .12, .04], 'team', 12, True, .6)
    for s in (-1, 1):
        b.tube([(-.72, s * .22, .3), (-.3, s * .27, .26), (.5, s * .24, .28), (.86, s * .16, .34)], [.05, .09, .08, .02], FG, 10)
        b.tube([(-.6, s * .28, .2), (.5, s * .26, .22)], .025, CYAN, 8)
        b.tube([(.42, s * .05, .66), (.4, s * .3, .84)], .02, FG, 6)
    b.ball((-1.02, 0, .44), (.05, .1, .1), CYAN, 10)
    b.pop()
    return dy


def cannon_gun(b, kind, rec, ang):
    x = -.22 * rec
    if kind == 'bronze':
        for s in (-1, 1):
            b.wheel((0, s * .44, .48), .46, .05, WOOD, DWOOD, 26, 4, ang)
            b.tube([(.3, s * .14, .56), (-.5, s * .13, .42), (-1.25, s * .08, .1)], [.08, .085, .06], WOOD, 8)
        b.tube([(0, -.44, .48), (0, .44, .48)], .05, DWOOD, 8)
        o = V((x, 0, .7))
        b.tube([o + V((-.55, 0, -.04)), o + V((-.5, 0, -.04)), o + V((-.1, 0, .03)), o + V((.5, 0, .13)), o + V((.9, 0, .2)), o + V((1.0, 0, .22)), o + V((1.02, 0, .22))], [.1, .185, .175, .14, .125, .165, .14], BRONZE, 18)
        b.ball(o + V((-.63, 0, -.05)), .07, BRONZE, 10)
        b.ball(o + V((1.02, 0, .22)), .085, '#0d0b09', 12)
        for q in (-.3, .25):
            b.tube([o + V((q, 0, .0 + .17 * q + .0)), o + V((q + .05, 0, .01 + .17 * q))], .195 - .08 * (q + .3), BRONZE, 18)
        b.box((-.6, 0, .52), (.1, .18, .03), 'team')
        mz = o + V((1.2, 0, .25))
    elif kind == 'field':
        for s in (-1, 1):
            b.wheel((0, s * .46, .48), .47, .045, ('#3f5236', .8), IRON, 26, 5, ang)
            b.tube([(.1, s * .1, .5), (-.6, s * .16, .3), (-1.3, s * .2, .06)], [.06, .06, .05], ('#4b5f40', .8), 8)
        b.tube([(0, -.46, .48), (0, .46, .48)], .045, IRON, 8)
        b.box((.16, 0, .78), (.02, .42, .28), ('#4b5f40', .7), Matrix.Rotation(-.12, 3, 'Y'), 1, .01)
        o = V((x, 0, .72))
        b.tube([o + V((-.5, 0, -.03)), o + V((0, 0, .02)), o + V((.2, 0, .04)), o + V((1.25, 0, .15)), o + V((1.3, 0, .155)), o + V((1.36, 0, .16))], [.1, .12, .08, .06, .085, .085], IRON, 14)
        b.tube([o + V((-.3, 0, -.13)), o + V((.5, 0, -.04))], .055, STEEL, 10)
        b.box((.17, 0, .99), (.03, .16, .04), 'team')
        mz = o + V((1.55, 0, .18))
    elif kind == 'art':
        for s in (-1, 1):
            b.wheel((.05, s * .44, .36), .36, .11, '#1b1c1e', ('#59684a', .6), 24)
            b.tube([(-.05, s * .14, .42), (-.8, s * .3, .24), (-1.5, s * .5, .08)], [.08, .075, .06], ('#59684a', .7), 8)
            b.box((-1.52, s * .5, .1), (.04, .12, .12), IRON)
        b.box((0, 0, .5), (.3, .3, .14), ('#59684a', .7), None, .85, .03)
        for s in (-1, 1):
            b.box((.22, s * .28, .86), (.02, .2, .26), ('#66754f', .7), Matrix.Rotation(-.2, 3, 'Y'), .8, .01)
        o = V((x, 0, .78))
        d = V((.94, 0, .34))
        b.tube([o - d * .5, o, o + d * .3, o + d * 1.5, o + d * 1.52, o + d * 1.7], [.12, .13, .085, .06, .1, .1], ('#4c5a3e', .6), 14)
        b.tube([o - d * .3 + V((0, 0, .13)), o + d * .6 + V((0, 0, .11))], .05, IRON, 10)
        b.box((-.1, 0, .64), (.2, .31, .035), 'team')
        mz = o + d * 1.9
    else:
        b.ball((0, 0, .34), (.62, .46, .16), FW, 22)
        b.tube([(.62 * math.cos(q), .47 * math.sin(q), .3) for q in [6.283 * i / 24 for i in range(25)]], .035, CYAN, 6, False)
        b.ball((-.1, 0, .6), (.32, .3, .22), FG, 18)
        b.tube([(-.3, 0, .5), (-.3, 0, .84)], .1, 'team', 12)
        o = V((x, 0, .74))
        for s in (-1, 1):
            b.tube([o + V((-.3, s * .1, 0)), o + V((1.1, s * .07, .2))], [.07, .05], FW, 12)
        b.tube([o + V((-.25, 0, 0)), o + V((1.0, 0, .18))], .05, CYAN, 10)
        for q in (.1, .45, .8):
            b.tube([o + V((q, 0, .05 + .14 * q)), o + V((q + .06, 0, .06 + .14 * q))], .16, FG, 14)
        mz = o + V((1.25, 0, .23))
    if rec:
        flash(b, mz - V((.12, 0, .02)), (1, 0, .2), .62, kind == 'plasma')


def gunners(kind, o1, o2):
    S = 1
    def go(b, rec, ang, w):
        cannon_gun(b, kind, rec, ang)
        for at, o, q in (((-1.15, .52, 0), o1, dict(hr=(.42, -.2, 1.0), hl=(.42, .16, 1.0), lean=.28)), ((-.95, -.62, 0), o2, dict(hr=(.3, -.1, 1.3), hl=(.3, .14, 1.16), lean=.08) if not rec else dict(hr=(.06, -.2, 1.62), hl=(.06, .2, 1.62), er=(-.5, -1, .2), el=(-.5, 1, .2), nod=.25))):
            b.push(Matrix.Translation(at) @ Matrix.Rotation(.0 if at[1] > 0 else .45, 4, 'Z') @ Matrix.Scale(.92, 4))
            person(b, dict(walk(w) if w is not None else dict(fl=(.12, 0), fr=(-.12, 0)), **q), o)
            b.pop()
    F = [('idle', lambda b: go(b, 0, .3, None))]
    F += [('walk', lambda b, i=i: go(b, 0, .3 - i * .16, i / 6)) for i in range(6)]
    F += [('atk', lambda b: go(b, 1, .3, None)), ('atk', lambda b: go(b, .45 if False else 0, .3, None))]
    return F


def truck5(b, fire):
    G1, G2 = ('#66744f', .65, 0, 0, .1, 7), ('#525e40', .65)
    for x in (-1.75, -.75, 1.65):
        for s in (-1, 1):
            b.wheel((x, s * .95, .5), .5, .17, '#17181a', ('#4c5740', .6), 24)
    b.box((0, 0, .72), (2.45, .78, .2), '#2c3029', None, 1, .05)
    b.prism([(2.55, .72), (2.6, 1.1), (1.75, 1.38), (1.3, 2.05), (-2.45, 2.15), (-2.6, 1.3), (-2.45, .72)], -.98, .98, G1)
    b.box((-.55, 0, 2.14), (1.9, .88, .05), G2, None, .96, .02)
    for s in (-1, 1):
        b.box((1.42, s * .985, 1.7), (.26, .02, .16), ('#20303c', .15), Matrix.Rotation(-.06, 3, 'Y'))
        for x in (-1.9, -1.1, -.3):
            b.box((x, s * .985, 1.72), (.2, .02, .09), ('#20303c', .15))
        b.box((-.75, s * .995, 1.32), (1.5, .015, .09), 'team')
        b.box((1.65, s * .98, 1.06), (.62, .1, .05), G2, None, 1, .02)
        for x in (-1.75, -.75):
            b.box((x, s * 1.0, 1.06), (.55, .1, .05), G2, None, 1, .02)
        b.ball((2.6, s * .62, 1.0), (.05, .11, .09), ('#fff2c4', .3, 0, 1.2), 10)
        b.box((2.2, s * .3, 1.26), (.2, .06, .02), G2, Matrix.Rotation(.32, 3, 'Y'))
    b.box((1.56, 0, 1.74), (.03, .76, .18), ('#1d2c38', .15), Matrix.Rotation(-.58, 3, 'Y'))
    b.box((2.68, 0, .84), (.08, .85, .1), G2, None, 1, .02)
    b.lathe((-.5, 0, 2.18), [(.55, 0), (.5, .22), (.3, .34), (.002, .35)], G2, 20)
    b.box((-.5, 0, 2.5), (.3, .3, .05), 'team', None, .9, .02)
    for s in (-1, 1):
        mg(b, (-.1, s * .16, 2.38), 1.0, .05)
    if fire:
        for s in (-1, 1):
            flash(b, (.92, s * .16, 2.42), (1, 0, 0), .55)
    b.tube([(-2.2, .7, 2.1), (-2.35, .7, 3.3)], .02, '#20221f', 6)
    b.box((-2.0, -.3, 2.28), (.3, .35, .11), TAN, None, 1, .04)


def tank5(b, fire):
    G1, G2 = ('#687650', .6, 0, 0, .12, 6), ('#4f5b3d', .6, 0, 0, .12, 6)
    for s in (-1, 1):
        pts = [(2.35, .78), (2.05, .3), (1.6, .06), (-1.7, .06), (-2.15, .3), (-2.4, .8), (-2.1, 1.12), (2.05, 1.12)]
        b.prism(pts, s * .98 - .26, s * .98 + .26, ('#26282a', .8))
        for i in range(6):
            b.wheel((-1.6 + i * .64, s * 1.2, .42), .3, .07, '#3b4133', ('#59664a', .6), 18)
        for i in range(17):
            b.box((-1.75 + i * .21, s * .98, .05), (.06, .28, .03), '#17181a')
        b.box((0, s * 1.02, 1.18), (2.2, .33, .05), G1, None, 1, .02)
        b.box((-.3, s * 1.34, .98), (1.6, .03, .16), G2, None, 1, .01)
        b.box((-.6, s * 1.375, 1.0), (.7, .01, .07), 'team')
    b.prism([(2.45, .72), (2.3, 1.02), (1.3, 1.42), (-2.2, 1.42), (-2.45, 1.0), (-2.2, .5), (2.0, .4)], -.82, .82, G1)
    b.push(Matrix.Translation((-.15, 0, 1.42)))
    L = []
    for z, k in ((0, 1), (.28, 1.0), (.58, .74)):
        L.append([V((x * k, y * k, z)) for x, y in ((1.2, -.35), (1.2, .35), (.55, .84), (-.85, .84), (-1.3, .5), (-1.3, -.5), (-.85, -.84), (.55, -.84))])
    b.rings(L, G1, False)
    rec = .3 if fire else 0
    b.tube([(1.05, 0, .3), (1.3, 0, .31)], [.24, .17], G2, 14)
    b.tube([(1.1 - rec, 0, .31), (2.1 - rec, 0, .34), (2.15 - rec, 0, .34), (2.45 - rec, 0, .35), (2.5 - rec, 0, .35), (3.2 - rec, 0, .37), (3.22 - rec, 0, .37), (3.45 - rec, 0, .38)], [.1, .09, .14, .14, .085, .08, .125, .125], G2, 14)
    b.lathe((-.3, .32, .56), [(.28, 0), (.27, .12), (.002, .14)], G2, 18)
    mg(b, (-.2, .32, .82), .8, .035)
    b.box((-.75, -.1, .6), (.34, .42, .035), 'team', None, 1, .01)
    b.box((-1.5, 0, .22), (.2, .62, .16), TAN, None, 1, .05)
    b.tube([(-1.0, -.5, .5), (-1.15, -.5, 1.7)], .018, '#20221f', 6)
    if fire:
        flash(b, (3.2, 0, .37), (1, 0, .02), 1.15)
    b.pop()


def hull6(b, L, Wd, z):
    b.lathe((0, 0, z), [(.5, -.26), (.92, -.16), (1, 0), (.9, .16), (.6, .3), (.002, .34)], FW, 36, L, Wd)
    b.tube([(L * 1.0 * math.cos(q), Wd * 1.0 * math.sin(q), z) for q in [6.283 * i / 40 for i in range(41)]], .06, CYAN, 8, False)
    for x in (-.6, .6):
        for s in (-1, 1):
            b.lathe((x * L, s * Wd * .72, z - .34), [(.34, -.08), (.4, 0), (.34, .1)], FG, 18)
            b.ball((x * L, s * Wd * .72, z - .42), (.28, .28, .05), CYAN, 12)


def truck6(b, fire):
    hull6(b, 2.4, 1.1, .9)
    b.ball((1.0, 0, 1.22), (.8, .62, .34), ('#123446', .1), 20)
    b.box((-.85, 0, 1.36), (1.0, .7, .3), FW, None, .9, .1)
    b.box((-.85, 0, 1.62), (.75, .52, .05), 'team', None, .95, .02)
    for s in (-1, 1):
        b.tube([(-.3, s * .78, 1.35), (.9, s * .78, 1.38)], [.12, .07], FG, 12)
        b.tube([(.9, s * .78, 1.38), (1.15, s * .78, 1.385)], .06, CYAN, 10)
        if fire:
            flash(b, (1.15, s * .78, 1.385), (1, 0, 0), .6, True)


def tank6(b, fire):
    hull6(b, 2.5, 1.35, .85)
    b.lathe((-.2, 0, 1.12), [(1.0, 0), (1.02, .2), (.7, .48), (.3, .56), (.002, .57)], FW, 30, 1.15, .95)
    b.tube([(-.2 + 1.17 * math.cos(q), .97 * math.sin(q), 1.32) for q in [6.283 * i / 30 for i in range(31)]], .05, 'team', 8, False)
    r = .3 if fire else 0
    b.tube([(.7, 0, 1.42), (1.1, 0, 1.43)], [.28, .2], FG, 14)
    for s in (-1, 1):
        b.tube([(.9 - r, s * .12, 1.43), (2.9 - r, s * .1, 1.5)], [.09, .06], FW, 10)
    b.tube([(.9 - r, 0, 1.43), (2.8 - r, 0, 1.5)], .06, CYAN, 10)
    b.ball((-.35, 0, 1.68), (.3, .3, .1), CYAN, 14)
    if fire:
        flash(b, (2.65, 0, 1.49), (1, 0, .03), 1.0, True)


def heli5(b, ph, fire):
    G1, G2 = ('#59683f', .55, 0, 0, .1, 6), ('#414d30', .55)
    GL = ('#2c5066', .08, .1)
    b.tube([(2.5, 0, 1.15), (2.2, 0, 1.2), (1.5, 0, 1.4), (.6, 0, 1.55), (-.7, 0, 1.55), (-1.3, 0, 1.55), (-2.2, 0, 1.6), (-4.0, 0, 1.8)], [.1, .34, .52, .68, .68, .45, .22, .12], G1, 18)
    b.ball((1.55, 0, 1.72), (.72, .4, .42), GL, 18)
    b.ball((.75, 0, 1.98), (.6, .42, .4), GL, 18)
    b.tube([(1.05, -.36, 1.9), (1.15, 0, 2.22), (1.05, .36, 1.9)], .05, G1, 8)
    b.box((-.4, 0, 2.2), (.75, .34, .24), G2, None, .8, .08)
    b.tube([(-.2, 0, 2.3), (-.2, 0, 2.78)], .08, IRON, 10)
    b.prism([(-3.7, 1.8), (-4.35, 2.85), (-4.65, 2.85), (-4.3, 1.75)], -.05, .05, 'team')
    b.box((-3.6, 0, 1.85), (.22, .75, .035), G2)
    for i in range(3):
        q = ph * 2 + i * 2.094
        b.tube([(-4.35, .12, 2.45), (-4.35 + .6 * math.cos(q), .12, 2.45 + .6 * math.sin(q))], [.05, .03], '#1c1e1a', 6, True, .4)
    for s in (-1, 1):
        b.box((-.3, s * 1.05, 1.42), (.32, .5, .05), G2)
        for y in (.95, 1.35):
            b.tube([(-.75, s * y, 1.22), (.25, s * y, 1.22), (.35, s * y, 1.22)], [.16, .16, .1], '#2b3026', 12)
        b.box((-1.9, s * .2, 1.62), (.42, .015, .13), 'team', Matrix.Rotation(.0, 3, 'Z'))
        b.box((-.15, s * .68, 1.6), (.42, .02, .28), ('#23291d', .7))
        b.tube([(.75, s * .62, .62), (.7, s * .5, 1.05)], .045, IRON, 6)
        b.tube([(-.75, s * .62, .62), (-.7, s * .5, 1.05)], .045, IRON, 6)
        b.tube([(1.25, s * .65, .72), (1.0, s * .65, .6), (-1.2, s * .65, .6)], .05, IRON, 8)
    mg(b, (2.1, 0, .86), .6, .05)
    for i in range(4):
        q = ph + i * PI / 2
        d, s = V((math.cos(q), math.sin(q), 0)), V((-math.sin(q), math.cos(q), 0))
        L = [V((-.2, 0, 2.8)) + d * r for r in (.1, 3.3)]
        b.add([L[0] + s * .1, L[0] - s * .1, L[1] - s * .12 + V((0, 0, -.06)), L[1] + s * .12 + V((0, 0, -.06)), L[0] + s * .1 + V((0, 0, .04)), L[0] - s * .1 + V((0, 0, .04)), L[1] - s * .12, L[1] + s * .12], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], '#23261f', False)
    if fire:
        for s in (-1, 1):
            flash(b, (.4, s * .95, 1.22), (1, 0, -.05), .8)


def drone6(b, ph, fire):
    b.lathe((0, 0, 1.5), [(.3, -.3), (.8, -.16), (1.0, 0), (.75, .2), (.3, .34), (.002, .37)], FW, 30, 1.5, .85)
    b.ball((.8, 0, 1.6), (.55, .4, .2), ('#0f2c3c', .08), 16)
    b.box((-.55, 0, 1.78), (.5, .28, .05), 'team', None, .9, .02)
    for x in (-1.2, 1.2):
        for s in (-1, 1):
            c = V((x, s * 1.45, 1.6))
            b.tube([(x * .5, s * .45, 1.5), c], [.14, .08], FG, 10)
            b.tube([c + V((.62 * math.cos(q), .62 * math.sin(q), 0)) for q in [6.283 * i / 24 for i in range(25)]], .085, FW, 8, False)
            b.tube([c + V((.62 * math.cos(q), .62 * math.sin(q), .09)) for q in [6.283 * i / 24 for i in range(25)]], .03, CYAN, 6, False)
            for i in range(3):
                q = ph * 1.5 + i * 2.094
                b.tube([c, c + V((.56 * math.cos(q), .56 * math.sin(q), .02))], [.05, .07], FG, 6, True, .3)
    for s in (-1, 1):
        b.tube([(.4, s * .3, 1.2), (1.5, s * .3, 1.2)], [.08, .05], FG, 10)
        b.ball((1.55, s * .3, 1.2), .08, CYAN, 10)
        if fire:
            flash(b, (1.55, s * .3, 1.2), (1, 0, -.1), .7, True)


def oruwa(b, t, fish):
    R = Matrix.Rotation(.05 * math.sin(t * 6.283), 4, 'X') @ Matrix.Translation((0, 0, .04 * math.sin(t * 6.283 + 1)))
    b.push(R)
    L = []
    for i in range(15):
        x = -3 + 6 * i / 14
        e = 1 - abs(x / 3) ** 3
        w, z0 = .06 + .4 * e, .06 + .55 * abs(x / 3) ** 3.2
        L.append([V((x, w * 1.0, .62 + .5 * abs(x / 3) ** 3)), V((x, w * .9, z0 + .2)), V((x, 0, z0 - .12)), V((x, -w * .9, z0 + .2)), V((x, -w * 1.0, .62 + .5 * abs(x / 3) ** 3)), V((x, -w * .7, .5 + .4 * abs(x / 3) ** 3)), V((x, w * .7, .5 + .4 * abs(x / 3) ** 3))])
    b.rings(L, ('#8a5a32', .7, 0, 0, .25, 6))
    for s in (-1, 1):
        b.tube([L[i][0 if s > 0 else 4] + V((0, 0, .03)) for i in range(15)], .05, 'team', 6)
    for x in (-1.1, 1.1):
        b.tube([(x, -.3, .78), (x, .8, 1.02), (x, 1.5, .82), (x, 1.85, .2)], .055, WOOD, 8)
    b.tube([(-2.1, 1.86, .3), (-1.6, 1.86, .12), (1.6, 1.86, .12), (2.2, 1.86, .34)], [.05, .13, .13, .04], ('#a5713f', .7, 0, 0, .2, 8), 10)
    if not fish:
        b.tube([(.5, 0, .6), (.45, 0, 4.0)], .05, WOOD, 8)
        b.tube([(.5, 0, 1.2), (-1.7, 0, 3.8)], .04, WOOD, 8)
        n = 6
        vs, fs = [], []
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n, j / n
                p = V((.48, 0, 1.25 + 2.6 * v)).lerp(V((-1.75 * (.25 + .75 * v), 0, 1.15 + 2.6 * v)), u)
                p.y += .5 * math.sin(PI * u) * math.sin(PI * (.2 + .7 * v))
                vs.append(p)
        for i in range(n):
            for j in range(n):
                fs.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
        b.add(vs, fs, ('#c9663a', .9, 0, 0, .12, 8))
    f = dict(FISH, hat='straw')
    for x, q in ((-2.0, dict(seat=(.5, .16, -.1), hr=(.35, -.2, 1.2), hl=(.35, .12, 1.1))), (1.3 if fish else -.9, dict(seat=(.5, .16, -.1), hr=(.35, -.2, 1.2), hl=(.35, .12, 1.1)))):
        seated(b, (x, 0, .72), f, q, 1.15)
    if fish:
        b.tube([(1.6, -.2, 1.25), (2.9, -1.1, 2.6)], [.03, .012], WOOD, 6)
        b.tube([(2.9, -1.1, 2.6), (3.0, -1.2, .1)], .012, '#eef2f4', 4)
        b.ball((-.4, 0, .74), (.5, .28, .14), ('#b8c6cc', .4, .3, 0, .3, 30), 12)
    else:
        b.tube([(-2.2, -.2, 1.35), (-2.5, -.75, .3), (-2.6, -.95, -.1)], [.03, .03, .1], WOOD, 8)
    b.pop()


def motorboat(b, t, fish):
    b.push(Matrix.Rotation(.04 * math.sin(t * 6.283), 4, 'X'))
    L = []
    for i in range(13):
        u = i / 12
        x = -2.4 + 5.2 * u
        w = .95 * (1 - max(0, (u - .45) / .55) ** 2.2) + .03
        z = .85 + .5 * u * u
        L.append([V((x, w, z)), V((x, w * .86, .2 + .5 * max(0, u - .6))), V((x, 0, .02 + .8 * max(0, u - .7))), V((x, -w * .86, .2 + .5 * max(0, u - .6))), V((x, -w, z)), V((x, -w * .85, z - .12)), V((x, w * .85, z - .12))])
    b.rings(L, ('#eef2f4', .4))
    for k in (0, 4):
        b.tube([r[k] for r in L], .06, 'team', 8)
    b.tube([r[1] + V((0, .03, .25)) for r in L], .05, 'team', 6)
    b.tube([r[3] + V((0, -.03, .25)) for r in L], .05, 'team', 6)
    b.box((.2, 0, 1.35), (.6, .55, .5), ('#f7f9fa', .5), None, .9, .05)
    b.box((.5, 0, 1.55), (.36, .57, .2), ('#274a60', .1), None, .95)
    b.box((.1, 0, 1.9), (.85, .65, .05), ('#3a6f9e', .6), None, 1, .02)
    b.box((-2.5, 0, .85), (.18, .2, .36), '#24282b', None, .9, .05)
    o = dict(FISH, hat='hard', top=('shirt', ('#e27a2a', .7), 1, .9), low=('trouser', JEANS))
    b.push(Matrix.Translation((-1.2, .25, .55)))
    person(b, dict(hr=(.4, -.1, 1.2), hl=(.4, .2, 1.2)) if fish else dict(hr=(.2, -.25, 1.0)), o)
    b.pop()
    if fish:
        b.tube([(-.75, .3, 1.75), (.0, 1.9, 2.7), (.1, 2.0, .2)], .02, '#2b2b2b', 6)
    b.pop()


def hoverboat(b, t, fish):
    b.push(Matrix.Translation((0, 0, .25 + .06 * math.sin(t * 6.283))))
    hull6(b, 2.6, 1.0, .75)
    b.ball((.5, 0, 1.1), (.95, .6, .42), ('#12384a', .08), 20)
    b.box((-1.3, 0, 1.06), (.7, .5, .1), 'team', None, .9, .04)
    if fish:
        for i in range(5):
            b.tube([(1.5, (i - 2) * .12, .6), (2.4, (i - 2) * .35, .0)], .025, CYAN, 6)
    b.pop()


# ================================================================ who is who
FISH = dict(era=1, low=('loin', RED, .55), hair='short', mous=1)
AX = dict(strap=LEATHER)
WORK = {
    'worker_m1': dict(era=1, low=('loin', RED, .5), hair='mane', beard=1, beads=1, k=1.04, bag='team', strap='team', tool=axe, gath=[sickle]),
    'worker_f1': dict(era=1, fem=1, low=('skirt', RED, .34, [(0, .12, RUST), (.9, 1, RUST)]), top=('band', ('#8a2419', .9, 0, 0, .2, 18)), drape=('#8a2419', .9, 0, 0, .2, 18), k=.96, hair='long', beads=1, bag='team', strap='team', tool=axe, gath=[sickle], seed=4),
    'worker_m2': dict(era=2, low=('skirt', TAN, .5, [(0, .14, 'team'), (.62, .68, BROWN), (.84, .94, BROWN)]), hair='mane', hat='band', hatc='team', beard=1, beads=1, k=1.04, armband=GOLD, bangle=GOLD, bag=BROWN, strap='team', tool=axe, gath=[sickle], seed=2),
    'worker_f2': dict(era=2, fem=1, k=.96, drape=RUST, low=('skirt', RUST, .3, [(0, .12, 'team'), (.72, .76, TAN), (.82, .95, TAN)]), top=('band', TAN), hair='long', beads=2, armband=GOLD, bangle=GOLD, bag=TAN, strap='team', tool=axe, gath=[sickle], seed=5),
    'worker_m3': dict(era=3, low=('skirt', BEIGE, .44, [(0, .1, TAN)]), hair='bun', beard=1, hat='turban', hatc=BEIGE, shawl='team', beads=1, tool=axe, gath=[sickle], load=1.93),
    'worker_f3': dict(era=3, fem=1, low=('skirt', BEIGE, .3, [(0, .1, 'team'), (.9, .97, 'team')]), top=('band', BEIGE), drape=BEIGE, sash='team', sashw=.03, hair='bun', beads=1, tool=axe, gath=[sickle]),
    'worker_m4': dict(era=4, low=('skirt', 'team', .16, [(.3, .34, IVORY), (.6, .64, IVORY), (.88, .94, IVORY)]), top=('shirt', IVORY, 1, .95), hair='short', mous=1, hat='straw', hatc='team', tool=pick, gath=[sickle], load=1.99),
    'worker_f4': dict(era=4, fem=1, low=('skirt', IVORY, .12, [(.86, .95, 'team')]), top=('shirt', 'team', 1, 1.06), drape=IVORY, hair='bun', flower='#f4f4f0', beads=1, bangle=GOLD, tool=pick, gath=[sickle]),
    'worker_m5': dict(era=5, low=('trouser', JEANS), top=('shirt', 'team', 1, .88), vest=('#f07f22', .7), belt=LEATHER, shoes='#2b2420', boots=1, hair='short', mous=1, hat='hard', hatc=YEL, tool=pick, gath=[sickle], load=1.95),
    'worker_f5': dict(era=5, fem=1, low=('trouser', ('#3a3f4b', .9)), top=('shirt', 'team', 2, .74), vest=('#f07f22', .7), shoes='#2b2420', boots=1, hair='tail', hat='hard', hatc=YEL, tool=pick, gath=[sickle], load=1.95),
    'worker_m6': dict(era=6, low=('trouser', FW), top=('shirt', FW, 2, .88), vest='team', belt=FG, shoes=FG, boots=1, glove=FG, helm='visor', pad=FW, tank=1, tool=laser_tool, gath=[laser_tool]),
    'worker_f6': dict(era=6, fem=1, low=('trouser', FG), top=('shirt', FW, 2, .8), sash='team', sashw=.05, cross=1, belt='team', shoes=FW, boots=1, glove=FG, helm='visor', pad='team', tank=1, tool=laser_tool, gath=[laser_tool]),
}
SOLD = {
    'soldier1': ('spear', dict(era=1, low=('skirt', IVORY, .5, [(0, .14, 'team'), (.82, .92, 'team')]), sash='team', cross=1, belt=BRONZE, armband=BRONZE, bangle=BRONZE, hair='top', mous=1, items=[spear, shield(.25, BRONZE)])),
    'soldier2': ('sword', dict(era=2, low=('skirt', IVORY, .5, [(0, .16, 'team'), (.8, .9, RED)]), vest=('#7d5230', .6, .1, 0, .3, 26), belt=GOLD, armband=GOLD, bangle=GOLD, pad=BRONZE, hair='top', mous=1, hat='cone', hatc=BRONZE, items=[sword, shield(.26, GOLD)])),
    'soldier3': ('sword', dict(era=3, low=('skirt', IVORY, .34, [(0, .1, 'team'), (.86, .95, 'team')]), top=('coat', 'team', 2, .9), sash=IVORY, cross=1, belt=('#a7242a', .7), bangle=GOLD, hair='short', mous=1, hat='shako', hatc='#1c1a1c', swc=.2, swl=.58, items=[sword, shield(.22, GOLD)])),
    'soldier4': ('bayonet', dict(era=4, low=('trouser', ('#e8e2d2', .85)), top=('coat', 'team', 2, .8), sash=IVORY, cross=1, belt='#1d1a18', shoes='#17130f', boots=1, hair='short', mous=1, hat='kepi', hatc='team', pack=LEATHER, items=[gun('musket')])),
    'soldier5': ('gun', dict(era=5, low=('trouser', CAMO), top=('shirt', CAMO, 2, .88), vest=OLIVE, belt='#2c3022', armband='team', shoes='#1c1814', boots=1, hair='short', hat='helmet', hatc=OLIVE, pack='team', items=[gun('rifle')])),
    'soldier6': ('spear', dict(era=6, low=('trouser', FG), top=('shirt', FG, 2, .88), vest=FW, belt='team', pad='team', shoes=FW, boots=1, glove=FW, helm='visor', k=1, items=[lance, glassshield])),
    'archer1': ('bow', dict(era=1, low=('skirt', BEIGE, .55, [(0, .14, 'team')]), sash='team', hair='top', mous=1, bangle=BRONZE, quiver=1, items=[bow])),
    'archer2': ('bow', dict(era=2, low=('skirt', IVORY, .52, [(0, .16, 'team'), (.84, .94, 'team')]), top=('shirt', BROWN, 0, .98), belt=GOLD, armband=GOLD, hair='long', hat='band', hatc='team', mous=1, quiver=1, items=[bow], seed=7)),
    'archer3': ('bow', dict(era=3, low=('skirt', IVORY, .4, [(0, .1, 'team'), (.88, .96, 'team')]), top=('shirt', ('#f1e9d8', .85), 1, .95), vest='team', belt=('#a7242a', .7), hair='bun', hat='turban', hatc='team', beard=1, quiver=1, items=[bow])),
    'archer4': ('gun', dict(era=4, low=('trouser', ('#d8c9a2', .85)), top=('coat', KHAKI, 2, .82), sash='team', cross=1, belt='#2b1d12', shoes='#2b1d12', boots=1, hair='short', mous=1, hat='turban', hatc='team', items=[gun('musket')])),
    'archer5': ('gun', dict(era=5, low=('trouser', OLIVE), top=('shirt', OLIVE, 2, .88), vest=('#3f4a31', .9, 0, 0, .3, 18), belt='#2c3022', armband='team', shoes='#1c1814', boots=1, hair='short', hat='beret', hatc='team', items=[gun('sniper')])),
    'archer6': ('gun', dict(era=6, low=('trouser', FW), top=('shirt', 'team', 2, .88), vest=FG, belt=FW, shoes=FG, boots=1, glove=FG, helm='visor', tank=1, items=[gun('laser')])),
}


GLOW = [0]  # his eyes burn while he strikes


def mask(b):  # Mahasona
    R_, OR, YE, WH = ('#c4261d', .45), ('#f0701c', .5), ('#f7b422', .5), ('#f7f2e6', .35)
    b.ball((-.03, 0, .12), (.1, .1, .12), HAIR, 14)
    b.ball((.05, 0, .1), (.105, .12, .15), R_, 20)
    b.ball((.1, 0, .03), (.09, .1, .07), R_, 16)
    b.ball((.155, 0, .12), (.035, .045, .035), R_, 12)
    for s in (-1, 1):
        b.ball((.175, s * .035, .112), (.018, .02, .016), ('#8a1712', .5), 8)
        b.ball((.13, s * .058, .185), (.045, .052, .052), ('#e9c9a0', .5), 14)
        b.ball((.142, s * .058, .185), (.044, .043, .043), WH, 14)
        if GLOW[0]:
            b.ball((.15, s * .058, .185), (.046, .046, .046), ('#fff3c0', .5, 0, 2.2), 14)
        else:
            b.ball((.176, s * .054, .183), (.014, .021, .021), '#120a08', 10)
        b.tube([(.13, s * .012, .232), (.15, s * .06, .252), (.11, s * .118, .232)], [.014, .02, .01], YE, 8)
        # ears like fans
        for rr, c, x in ((.12, OR, 0), (.092, YE, .014), (.062, ('#3d63b8', .5), .026), (.034, R_, .036)):
            b.ball((.01 + x, s * .2, .12), (.016, rr, rr * 1.08), c, 18)
        for i in range(7):
            q = -1.2 + i * .42
            d = V((0, s * math.cos(q), math.sin(q)))
            b.tube([V((0, s * .24, .12)) + d * .05, V((-.01, s * .25, .12)) + d * .16 + V((0, 0, .02)), V((-.02, s * .25, .12)) + d * .24 + V((0, 0, .06))], [.04, .03, .003], OR if i % 2 else YE, 8, True, .5)
        b.tube([(.165, s * .062, .045), (.19, s * .075, .0), (.185, s * .07, -.045)], [.016, .013, .002], WH, 8)
    op = .035 if GLOW[0] else 0  # the mouth opens wide
    b.ball((.135, 0, .025 - op * .6), (.065, .085, .035 + op), '#3a0a08', 14)
    for j, z in enumerate((.045, .005 - op * 1.8)):
        for i in range(7):
            y = -.06 + .02 * i
            b.box((.19 - abs(y) * .35, y, z), (.012, .0085, .016), WH, None, .9)
    # the crown of fire, three rows deep
    for row, (n, L, c1, c2, x) in enumerate(((11, .46, OR, R_, -.03), (9, .38, YE, OR, .02), (7, .27, R_, YE, .06))):
        for i in range(n):
            q = -1.25 + 2.5 * i / (n - 1)
            d = V((0, math.sin(q) * .82, math.cos(q) + .12))
            p = V((x, 0, .17)) + d * .1
            w = .03 * math.sin(i * 2.1 + row)
            l = L * (1 - .22 * abs(q)) * (1 + .1 * math.sin(i * 3.3))
            b.tube([p, p + d * l * .35 + V((0, w, 0)), p + d * l * .7 + V((-.01, -w, .02)), p + d * l + V((-.02, w * 1.4, .05))], [.04, .052, .034, .003], c1 if i % 2 else c2, 8, True, .6, (1, 0, 0))
    for i in range(9):
        q = -1.1 + 2.2 * i / 8
        b.ball((.105, .112 * math.sin(q), .15 + .125 * math.cos(q)), .016, YE if i % 2 else ('#3d63b8', .5), 7)


def batik(a, t):
    """the white diamonds on Mahasona's sarong"""
    for c in (.1, .9, .4, .6):
        d = abs(a - c) * 7 + abs(t - .5) * 3.6
        if d < .62:
            return IVORY if d > .4 or d < .17 else NAVY
    return None


DEMON = dict(era=3, k=1, low=('skirt', NAVY, .16, [(.8, .83, IVORY), (.86, .93, IVORY), (.97, 1, IVORY)], .05, batik), top=('shirt', BLACK, 1, .92), shoes=('#20283a', .7), mask=mask, hs=1.75, swl=.95, swc=.34, sww=.05, items=[sword], skin='#a5683f')
TELLER = dict(era=3, low=('skirt', CREAM, .12, [(.55, .6, GOLD), (.82, .92, GOLD)], .06), top=('coat', MAROON, 2, .86), vest=('#6b1a22', .55, .1, 0, .4, 24, '#d2a45c'), puff=('#6b1a22', .55, .1, 0, .45, 24, '#d2a45c'), belt=GOLD, sash=('#c22a2a', .6), sashw=.03, beard=1, hair='short', hat='four', hatc=('#6b1a22', .55, .1, 0, .4, 24, '#c9a878'), bangle=GOLD, shoes=LEATHER, items=[], skin='#9a6238')


def demon_frames():
    """Mahasona: a prowl, and three attacks: a leaping cut, a spinning sweep and a breath of fire"""
    HOT, GOLDEN = ('#ff6a12', .5, 0, 1.3), ('#ffd45a', .5, 0, 1.7)

    def crescent(b, c, u, w, a0, a1, r, wd):
        n = 14
        c, u, w = V(c), V(u), V(w)
        for m, g, q in ((HOT, 1, 0), (GOLDEN, .5, .035)):
            L = [c + (u * math.cos(a) + w * math.sin(a)) * (r - q) for a in [a0 + (a1 - a0) * j / n for j in range(n + 1)]]
            b.tube(L, [.002 + wd * g * (j / n) ** .8 if j < n else .004 for j in range(n + 1)], m, 8)

    def ground(b, x, k):
        for i in range(11):
            q = i * 2 * PI / 11
            d = V((math.cos(q), math.sin(q), 0))
            o = V((x, 0, .02))
            b.tube([o + d * .1 * k, o + d * .3 * k + V((0, 0, .1 * k)), o + d * .52 * k + V((0, 0, (.34 + .14 * (i % 3)) * k))], [.06 * k, .07 * k, .003], HOT if i % 2 else GOLDEN, 7)

    def breath(b, L):
        o = V((.42, 0, 1.6))
        d = V((1, 0, -.42)).normalized()
        for i in range(15):
            q = i * 2.4
            s = .05 + .3 * (i / 15) ** .6
            e = V((0, math.cos(q) * s, math.sin(q) * s))
            l = L * (1 - .35 * (i % 4) / 4)
            b.tube([o, o + d * l * .35 + e * .35, o + d * l * .7 + e * .9, o + d * l + e * 1.15], [.03, .085, .11, .003], (HOT, GOLDEN, ('#e0341a', .5, 0, 1.1))[i % 3], 8)

    def go(b, q):
        DEMON['items'] = [] if q.get('bare') else [sword]
        GLOW[0] = q.get('glow', 0)
        b.push(Matrix.Translation((q.get('fwd', 0), 0, q.get('up', 0))) @ Matrix.Rotation(q.get('spin', 0), 4, 'Z'))
        person(b, q, DEMON)
        b.pop()
        GLOW[0] = 0
        for f in q.get('fx', ()):
            f(b)
    prowl = dict(hr=(.24, -.36, 1.08), hl=(.26, .4, 1.14), td=(.5, -.25, .85), tf=(-1, 0, .3), wide=.07)
    F = [('idle', dict(prowl, fl=(.1, 0), fr=(-.12, 0), crouch=.05 + .03 * math.sin(i * PI / 2), lean=.08, yaw=.14 * math.sin(i * PI / 2), hl=(.28, .42, 1.16 + .05 * math.cos(i * PI / 2)))) for i in range(4)]
    F += [('walk', dict(walk(t), **dict(prowl, lean=.16, hl=(.22 + .16 * math.cos(2 * PI * t), .38, 1.12)))) for t in [i / 6 for i in range(6)]]
    W = dict(wide=.14, free=1)
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    F += [('atk', dict(W, **q)) for q in (
        dict(fl=(.22, 0), fr=(-.2, 0), crouch=.2, hr=(-.14, -.32, 1.34), hl=(.4, .3, 1.2), td=(-.85, -.2, .4), tf=(-.4, 0, -1), tw=-.5, lean=.1),
        dict(fl=(.3, .22), fr=(-.2, .1), up=.3, hr=(.0, -.16, 1.82), hl=(.06, .06, 1.78), td=(-.8, 0, .55), tf=(-.6, 0, -.8), lean=-.24, glow=1),
        dict(fl=(.36, .1), fr=(-.26, .02), up=.22, fwd=.1, hr=(.46, -.06, 1.62), hl=(.4, .06, 1.54), td=(.75, 0, .62), tf=(-.6, 0, .8), lean=.18, glow=1, fx=[lambda b: crescent(b, (.15, -.05, 1.6), X, Z, 2.7, .55, 1.22, .13)]),
        dict(fl=(.4, 0), fr=(-.3, 0), fwd=.14, crouch=.26, hr=(.5, -.04, 1.12), hl=(.42, .08, 1.1), td=(.9, 0, -.38), tf=(.3, 0, 1), lean=.5, glow=1, fx=[lambda b: crescent(b, (.2, -.04, 1.15), X, Z, 1.9, -.65, 1.3, .15), lambda b: ground(b, 1.2, .8)]),
        dict(fl=(.4, 0), fr=(-.3, 0), fwd=.14, crouch=.28, hr=(.5, -.04, 1.06), hl=(.42, .08, 1.04), td=(.9, 0, -.42), tf=(.3, 0, 1), lean=.54, fx=[lambda b: ground(b, 1.2, 1.15)]),
        dict(fl=(.3, 0), fr=(-.24, 0), fwd=.06, crouch=.14, hr=(.4, -.2, 1.08), hl=(.3, .34, 1.12), td=(.8, -.1, .3), tf=(-.4, 0, 1), lean=.26))]
    sw = dict(W, fl=(.18, 0), fr=(-.18, 0), crouch=.2, hr=(.34, -.44, 1.2), hl=(-.18, .46, 1.24), td=(.45, -1, 0), tf=(1, .4, 0), er=(-.4, -1, 0))
    for i, s in enumerate((-.9, -1.3, .0, 1.5, 3.1, 4.7, 5.9)):
        q = dict(sw, spin=s, up=.05 if 1 < i < 6 else 0, glow=1 if 1 < i < 6 else 0)
        if i < 2:
            q.update(tw=-.4, crouch=.26)
        elif i < 6:
            q['fx'] = [lambda b, a=s - .95: crescent(b, (0, 0, 1.02), X, Y, a - 2.3, a, 1.22, .14)]
        else:
            q.update(crouch=.14, hr=(.28, -.36, 1.08), td=(.5, -.6, .5))
        F.append(('atk2', q))
    arms = dict(W, fl=(.16, 0), fr=(-.16, 0), bare=1)
    F += [('atk3', dict(arms, **q)) for q in (
        dict(hr=(.2, -.46, 1.3), hl=(.2, .46, 1.3), crouch=.14, lean=.12),
        dict(hr=(-.06, -.56, 1.66), hl=(-.06, .56, 1.66), crouch=.04, lean=-.3, nod=-.3, glow=1),
        dict(hr=(-.02, -.58, 1.5), hl=(-.02, .58, 1.5), crouch=.18, lean=.26, nod=.1, glow=1, fx=[lambda b: breath(b, 1.0)]),
        dict(hr=(-.08, -.56, 1.36), hl=(-.08, .56, 1.36), crouch=.2, lean=.3, nod=.1, glow=1, fx=[lambda b: breath(b, 1.75)]),
        dict(hr=(-.08, -.56, 1.32), hl=(-.08, .56, 1.32), crouch=.2, lean=.3, nod=.14, glow=1, fx=[lambda b: breath(b, 1.5)]),
        dict(hr=(.16, -.46, 1.2), hl=(.16, .46, 1.2), crouch=.12, lean=.16))]
    return [(n, (lambda b, q=q: go(b, q))) for n, q in F]


def teller_frames():
    def go(b, q):
        person(b, q, TELLER)
        b.tube([(.1, .22, 1.02), (-.1, .34, .85), (-.4, .42, .66)], [.022, .024, .006], LEATHER, 8)
        b.tube([(.1, .22, 1.02), (.17, .18, 1.08)], .02, GOLD, 8)
    st = dict(fl=(.03, 0), fr=(-.05, 0))
    Q = [('idle', dict(st, hr=(.1, -.3, .94), hl=(.16, .26, 1.02)))] + [('walk', dict(walk(i / 6))) for i in range(6)]
    Q += [('talk', dict(st, **q)) for q in (dict(hr=(.36, -.3, 1.2), hl=(.16, .26, 1.02), er=(-.2, -1, -.5)), dict(hr=(.42, -.24, 1.42), hl=(.16, .26, 1.02), er=(-.2, -1, -.5), yaw=.12), dict(hr=(.34, -.05, 1.3), hl=(.34, .05, 1.3), lean=.16, nod=.12), dict(hr=(.34, -.32, 1.16), hl=(.34, .32, 1.16)))]
    return [(n, (lambda b, q=q: go(b, q))) for n, q in Q]


RID = {
    'rider2': ('spear', dict(SOLD['soldier2'][1], items=[spear], low=('trouser', IVORY)), lambda b, t, i, f: horse(b, t, '#7c4d2a', '#2a1a10', True, i)),
    'rider3': ('sword', dict(SOLD['soldier3'][1], items=[sword], swl=.75, low=('trouser', IVORY)), lambda b, t, i, f: horse(b, t, '#3a271b', '#15100c', True, i)),
    'rider4': ('sword', dict(SOLD['soldier4'][1], items=[sword], pack=None, swl=.75, swc=.12), lambda b, t, i, f: horse(b, t, '#b9b2a6', '#e9e4da', True, i)),
}


def ele(mode, crew):
    def go(b, t, idle, tr):
        elephant(b, t, mode, idle, tr)
        z = 2.05
        if mode != 'mech':
            seated(b, (.78, 0, 1.98), dict(crew[0]), dict(seat=(.1, .42, -.5), hr=(.35, -.2, 1.2), hl=(.35, .2, 1.1)), .95)
            for x in (-.62, .2):
                for s in (-1, 1):
                    b.tube([(x, s * .42, z - .05), (x, s * .42, z + .55)], .035, GOLD if mode == 'war' else IRON, 8)
            for s in (-1, 1):
                b.box((-.2, s * .44, z + .26), (.44, .025, .17), 'team' if mode == 'war' else ('#59645c', .5, .4), None, 1, .01)
            b.box((-.66, 0, z + .26), (.025, .44, .17), 'team' if mode == 'war' else ('#59645c', .5, .4), None, 1, .01)
            b.box((-.2, 0, z - .02), (.46, .46, .05), WOOD)
            q = dict(hl=(.54, .08, 1.43), hr=(.06, -.13, 1.46), pull=1, er=(-.4, -1, .25)) if mode == 'war' else dict(hr=(.2, -.12, 1.42), hl=(.5, .03, 1.42), gd=(1, 0, 0))
            seated(b, (-.22, 0, z + .32), dict(crew[1]), dict(q, seat=(.2, .16, -.3)), .95)
        else:
            b.lathe((-.2, 0, 2.4), [(.36, 0), (.32, .22), (.002, .34)], FW, 18)
            for s in (-1, 1):
                b.tube([(-.1, s * .16, 2.55), (.85, s * .16, 2.6)], [.07, .05], FG, 10)
                b.ball((.88, s * .16, 2.6), .06, CYAN, 8)
    F = [('idle', lambda b: go(b, 0, True, 0))] + [('walk', lambda b, t=i / 6: go(b, t, False, 0)) for i in range(6)]
    return F + [('atk', lambda b, q=q: go(b, 0, True, q)) for q in (1, .55, .15)]


def vroll(f, n=1):
    return [('idle', lambda b: f(b, 0)), ('atk', lambda b: f(b, 1))]


def stilt_f(b, t):
    b.tube([(0, 0, -.5), (.05, .03, 1.25), (.06, .03, 2.2)], .045, WOOD, 8)
    b.tube([(-.08, -.35, 1.2), (-.02, .4, 1.24)], .04, WOOD, 8)
    seated(b, (-.06, -.02, 1.36), dict(FISH, hat='straw', hatc=('#8c6229', .8), low=('skirt', ('#c9663a', .9), .6)), dict(seat=(.28, .1, -.5), hr=(.38, -.14, 1.18), hl=(.1, .22, 1.35)))
    z = 2.75 + .12 * math.sin(t * 6.283)
    b.tube([(.22, -.16, 1.62), (1.0, -.16, 2.2 + (z - 2.75) * .5), (1.75, -.16, z)], [.02, .014, .007], WOOD, 6)
    b.tube([(1.75, -.16, z), (1.85, -.16, -.1)], .007, '#f2f5f6', 4)


J = {}
for k, o in WORK.items():
    J[k] = (.5, 8, working(o))
for k, (kd, o) in SOLD.items():
    J[k] = (.5, 8, fighter(o, kd))
J['demon'] = (.8, 8, demon_frames())
J['teller'] = (.56, 8, teller_frames())
for k, (kd, o, f) in RID.items():
    J[k] = (.46, 8, riding(o, f, kd, (-.05, 0, 1.36)))
J['rider5'] = (.5, 8, riding(dict(SOLD['soldier5'][1], items=[], hat='helmet', hatc='#1d1f22'), motorbike, 'bike', (-.28, 0, .98), (.42, .2, -.5)))
J['rider6'] = (.5, 8, riding(dict(SOLD['soldier6'][1], items=[]), hoverbike, 'bike', (-.28, 0, .8), (.36, .24, -.4)))
C1 = (dict(SOLD['soldier1'][1], items=[], sash=None), dict(SOLD['archer1'][1]))
J['elephant1'] = (.42, 8, ele('war', C1))
J['elephant5'] = (.42, 8, ele('arm', (dict(SOLD['soldier5'][1], items=[], pack=None), dict(SOLD['archer5'][1]))))
J['elephant6'] = (.42, 8, ele('mech', None))
q3, q4, q5, q6 = [dict(SOLD['soldier' + str(i)][1], items=[], pack=None) for i in (3, 4, 5, 6)]
J['cannon3'] = (.44, 8, gunners('bronze', q3, q3))
J['cannon4'] = (.44, 8, gunners('field', q4, q4))
J['cannon5'] = (.44, 8, gunners('art', q5, q5))
J['cannon6'] = (.44, 8, gunners('plasma', q6, q6))
J['truck5'] = (.235, 16, vroll(truck5))
J['truck6'] = (.25, 16, vroll(truck6))
J['tank5'] = (.25, 16, vroll(tank5))
J['tank6'] = (.25, 16, vroll(tank6))
for k, f in (('heli5', heli5), ('heli6', drone6)):
    J[k] = (.23 if k == 'heli5' else .3, 16, [('idle', lambda b, i=i, f=f: f(b, i * PI / 6, 0)) for i in range(3)] + [('atk', lambda b, f=f: f(b, .3, 1))])
for k, f, s in (('boat1', oruwa, .25), ('boat5', motorboat, .25), ('boat6', hoverboat, .25)):
    J[k] = (s, 8, [('idle', lambda b, i=i, f=f: f(b, i / 4, 0)) for i in range(4)] + [('fish', lambda b, i=i, f=f: f(b, i / 4, 1)) for i in range(4)])
J['stilt'] = (.5, 8, [('idle', lambda b, i=i: stilt_f(b, i / 4)) for i in range(4)])
J['dog'] = (.5, 8, [('idle', lambda b: dog(b, .25))] + [('walk', lambda b, i=i: dog(b, i / 4)) for i in range(4)])
J['pea'] = (.5, 8, [('idle', lambda b: peacock(b, 0))] + [('walk', lambda b, i=i: peacock(b, i / 4)) for i in range(4)] + [('fan', lambda b: peacock(b, 0, True))])
J['ele'] = (.42, 8, [('idle', lambda b: elephant(b, 0, 'wild', True))] + [('walk', lambda b, i=i: elephant(b, i / 6, 'wild')) for i in range(6)])


def torch_(b, H, P, D):
    for k, dz in (('hr', .0), ('hl', .0)):
        h = H[k]
        stick(b, h + V((0, 0, -.12)), h + V((.03, 0, .42)), .022, WOOD)
        b.ball(h + V((.03, 0, .46)), (.06, .06, .05), ('#2c1c12', .9), 8)
        b.tube([h + V((.03, 0, .44)), h + V((.03, 0, .56)), h + V((.03, 0, .8))], [.05, .085, .004], ('#ff8a1c', .5, 0, 1.6), 8)
        b.tube([h + V((.05, 0, .46)), h + V((.05, 0, .55)), h + V((.05, 0, .7))], [.03, .05, .003], ('#ffe27a', .5, 0, 2), 8)


def sannimask(b):  # one of the eighteen sanni masks
    b.push(Matrix.Scale(1 / 1.32, 4) @ Matrix.Translation((-.012, 0, -1.53)))
    sanniface(b)
    b.pop()


def sanniface(b):
    RD, YL, GN = ('#c9302a', .55), ('#f0bf3a', .55), ('#2f8a4a', .55)
    b.ball((0, 0, 1.66), (.17, .18, .23), RD, 16)
    for s in (-1, 1):
        b.ball((.13, s * .075, 1.72), (.06, .06, .065), IVORY, 10)
        b.ball((.185, s * .075, 1.715), (.022, .026, .028), BLACK, 8)
        b.tube([(.06, s * .18, 1.68), (0, s * .27, 1.7), (-.02, s * .33, 1.78)], [.07, .09, .01], YL, 8)
    b.ball((.17, 0, 1.64), (.05, .045, .05), GN, 8)
    b.box((.16, 0, 1.54), (.025, .085, .022), IVORY, None, 1, .005)
    for i in range(-3, 4):
        b.tube([(-.02, i * .045, 1.84), (-.04, i * .075, 2.0), (-.07, i * .11, 2.16 - abs(i) * .035)], [.04, .045, .004], (YL, GN, RD)[i % 3], 7)


DANCER = dict(era=1, low=('skirt', IVORY, .5, [(.1, .16, ('#c9302a', .6)), (.82, .9, ('#c9302a', .6))], .16), belt=('#c9302a', .6), mask=sannimask, bangle=IVORY, items=[torch_], skin='#8a5230')


def dancing():
    Q = []
    for i in range(8):
        t = i / 8 * 2 * PI
        Q.append(('idle', dict(walk(i / 8), hr=(.22 + .12 * math.sin(t), -.42, 1.42 + .28 * math.cos(t)), hl=(.22 - .12 * math.sin(t), .42, 1.42 - .28 * math.cos(t)), tw=.35 * math.sin(t), yaw=.3 * math.sin(t), bob=.09 * abs(math.sin(t)), lean=.12)))
    return [(n, (lambda b, q=q: person(b, q, DANCER))) for n, q in Q]


J['dancer'] = (.5, 8, dancing())


def aagun(fut):
    def go(b, fire):
        A, C = (FW, FG) if fut else (('#59683f', .55, .2), ('#3b4046', .4, .6))
        b.lathe((0, 0, 0), [(.95, 0), (.9, .22), (.7, .3)], C, 24)
        for s in (-1, 1):
            b.box((-.1, s * .62, .85), (.42, .09, .62), A, None, 1, .05)
        b.tube([(-.1, -.7, 1.2), (-.1, .7, 1.2)], .14, C, 12)
        d = V((.74, 0, .67)); r = .22 if fire else 0
        for s in (-1, 1):
            e = V((-.1, s * .3, 1.25))
            b.tube([e - d * .55, e + d * .55], .17, A, 12)
            if fut:
                b.tube([e + d * (.5 - r), e + d * (2.3 - r)], [.1, .07], C, 10)
                b.tube([e + d * .9, e + d * 1.0], .13, CYAN, 12)
                b.ball(e + d * (2.35 - r), .09, CYAN, 8)
            else:
                for q in (-.07, .07):
                    b.tube([e + V((0, q, 0)) + d * (.5 - r), e + V((0, q, 0)) + d * (2.6 - r)], [.055, .04], C, 8)
            if fire:
                flash(b, e + d * 2.5, d, .9, fut)
        b.box((.18, 0, 1.05), (.05, .5, .42), 'team', None, 1, .03)
        b.box((-.75, 0, .75), (.2, .26, .2), A, None, 1, .04)
        if not fut:
            person_at(b)
    return [('idle', lambda b: go(b, 0)), ('atk', lambda b: go(b, 1))]


def person_at(b):
    seated(b, (-.62, 0, .95), dict(SOLD['soldier5'][1], items=[], pack=None), dict(seat=(.28, .16, -.4), hr=(.42, -.14, 1.2), hl=(.42, .14, 1.2)), .8)


J['aagun5'] = (.24, 16, aagun(False))
J['aagun6'] = (.24, 16, aagun(True))


# ================================================================ the ruler in the field, and the fighters of Angampora
def cape(c, edge=GOLD, long=.42):
    def f(b, H, P, D):
        s = P.get('fly', 0)
        L = []
        n = 12
        for j in range(8):
            t = j / 7
            w = .2 + .13 * t
            row = []
            for i in range(n + 1):
                a = (i / n - .5) * 2
                row.append(V((-.15 - .1 * t - .05 * math.cos(a * 1.5) * (1 - t) - s * t * t - .022 * math.sin(i * 1.9) * t, a * w, 1.45 - (1.45 - long) * t + .03 * abs(a) * (1 - t) + s * .5 * t)))
            L.append(row)
        for j in range(7):
            for i in range(n + 1):
                b.tube([L[j][i], L[j + 1][i]], .034 if i % 2 == 0 else .027, c, 6)
        b.tube(L[7], .022, edge, 7)
        for s_ in (-1, 1):
            b.tube([(.06, s_ * .1, 1.43), (-.06, s_ * .19, 1.46), L[0][0 if s_ < 0 else n]], [.02, .03, .03], c, 7)
            b.ball((.09, s_ * .1, 1.41), .022, edge, 8)
    return f


def necklace(b, H, P, D):
    for r, z in ((.08, 1.38), (.11, 1.3), (.135, 1.21)):
        b.tube([(.045 + r * .95 * math.cos(a), r * 1.15 * math.sin(a), 1.45 - (1.45 - z) * max(0, math.cos(a))) for a in [-1.45 + 2.9 * i / 16 for i in range(17)]], .013, GOLD, 6)
    b.ball((.172, 0, 1.2), (.02, .034, .04), ('#e02a55', .15, 0, .3), 10)


SOLD['hero1'] = ('sword', dict(era=3, k=1.06, low=('skirt', IVORY, .3, [(0, .12, GOLD), (.6, .66, 'team'), (.84, .96, GOLD)]), belt=GOLD, sash='team', sashw=.05, armband=GOLD, bangle=GOLD, pad=GOLD, hair='mane', beard=1, mous=1, hat='crown', swc=.16, swl=.72, items=[cape('team'), necklace, sword, shield(.27, GOLD)]))
SOLD['hero5'] = ('sword', dict(era=5, k=1.04, low=('trouser', ('#f1ede2', .8)), top=('coat', ('#f4f0e6', .8), 2, .84), sash='team', sashw=.045, belt=GOLD, pad=GOLD, shoes='#15120f', boots=1, hair='short', mous=1, hat='kepi', hatc=('#1d2740', .8), swc=.14, swl=.72, items=[cape('team'), sword]))
SOLD['hero6'] = ('spear', dict(era=6, k=1.06, low=('trouser', FW), top=('shirt', FW, 2, .88), vest=('#d9b24a', .3, .8), belt='team', pad=GOLD, shoes=FG, boots=1, glove=FG, hair='short', mous=1, hat='crown', items=[cape('team', CYAN), lance, glassshield]))


def hero(o, kind):
    F = fighter(o, kind)
    q0 = dict(hl=(.2, .42, 1.28), td=(.1, 0, 1), tf=(-1, 0, 0), wide=.08, free=1)
    for q in (dict(q0, hr=(.1, -.28, 1.6), lean=-.05, fl=(.1, 0), fr=(-.12, 0)),
              dict(q0, hr=(.06, -.2, 1.88), lean=-.14, nod=-.2, fl=(.16, 0), fr=(-.16, 0), bob=-.03, fly=.16),
              dict(q0, hr=(.08, -.2, 1.9), lean=-.12, nod=-.22, fl=(.16, 0), fr=(-.16, 0), bob=-.03, fly=.22)):
        F.append(('roar', (lambda b, q=q: person(b, q, o))))
    return F


for k in ('hero1', 'hero5', 'hero6'):
    J[k] = (.56, 8, hero(SOLD[k][1], SOLD[k][0]))


def whip(b, H, P, D):  # ethunu kaduwa, the sword that bends like a whip
    h = H['hr']
    d = V(P.get('td', (.5, 0, .8))).normalized()
    f = V(P.get('tf', (-1, 0, 0)))
    stick(b, h - d * .07, h + d * .07, .02, GOLD)
    for j in (-1, 0, 1):
        e = d.cross(f).normalized() * .05 * j
        c = P.get('curl', .25) * (1 + .25 * j)
        b.tube([h + e * t + d * (.08 + .95 * t) + f * c * math.sin(t * 5) * t for t in [i / 12 for i in range(13)]], [.017] * 9 + [.014, .011, .008, .002], STEEL, 6)


# ================================================================ scouts and healers
CLAY = ('#a8562f', .8, 0, 0, .15, 10)
LEAF = ('#4d8a2c', .7)


def herbpot(b, H, P, D):  # a clay pot of herbal oil and leaves, the Vedarala's medicine
    h = V(H['hl']) + V((0, 0, -.15))
    b.lathe(h, [(.0, 0), (.06, .01), (.085, .06), (.07, .1), (.045, .125), (.055, .14)], CLAY, 16)
    for i in range(5):
        a = i * 1.26
        b.tube([h + V((0, 0, .12)), h + V((.06 * math.cos(a), .06 * math.sin(a), .22))], [.014, .004], LEAF, 5)


def medbag(c, glow=False):
    def f(b, H, P, D):
        h = V(H['hl']) + V((0, 0, -.13))
        b.box(h, (.11, .055, .08), c, None, 1, .015)
        b.box(h + V((0, 0, .0)), (.113, .058, .022), 'team')
        b.tube([h + V((-.06, 0, .08)), h + V((-.04, 0, .13)), h + V((.04, 0, .13)), h + V((.06, 0, .08))], .01, LEATHER if not glow else FG, 6)
        if glow:
            b.ball(h + V((.115, 0, .03)), .026, CYAN, 8)
    return f


def spyglass(b, H, P, D):  # a brass glass hung from the belt
    b.tube([V((.02, .17, .92)), V((.05, .2, .72))], [.026, .022], BRONZE, 8)


SCOUT = {
    'scout1': ('spear', dict(era=1, k=.97, low=('loin', TAN, .5), sash='team', hair='top', hat='band', hatc='team', bangle=BRONZE, beads=1, strap=LEATHER, items=[cape('team', BRONZE, .92), spear], seed=9)),
    'scout4': ('gun', dict(era=4, k=.98, low=('trouser', ('#d8c9a2', .85)), top=('shirt', KHAKI, 1, .95), sash='team', belt=LEATHER, shoes='#2b1d12', boots=1, hair='short', mous=1, hat='straw', hatc=KHAKI, items=[cape('team', BRONZE, .9), spyglass, gun('musket')], seed=11)),
    'scout5': ('gun', dict(era=5, k=.98, low=('trouser', OLIVE), top=('shirt', CAMO, 2, .88), belt='#2c3022', armband='team', shoes='#1c1814', boots=1, hair='short', hat='beret', hatc='team', pack=OLIVE, items=[spyglass, gun('rifle')], seed=12)),
    'scout6': ('gun', dict(era=6, k=.98, low=('trouser', FG), top=('shirt', FW, 2, .88), sash='team', sashw=.04, belt=FG, shoes=FW, boots=1, glove=FG, helm='visor', items=[cape('team', CYAN, .9), gun('laser')], seed=13)),
    'healer1': ('heal', dict(era=1, k=1.0, low=('skirt', IVORY, .5, [(0, .1, 'team')]), top=('shirt', IVORY, 0, 1.02), shawl='team', hair='bun', beard=1, mous=1, beads=1, items=[herbpot], seed=21)),
    'healer4': ('heal', dict(era=4, k=1.0, low=('skirt', IVORY, .3, [(0, .08, 'team')]), top=('coat', IVORY, 2, .9), sash='team', cross=1, hair='short', mous=1, hat='turban', hatc=IVORY, items=[medbag(LEATHER)], seed=22)),
    'healer5': ('heal', dict(era=5, k=1.0, low=('trouser', ('#3d4b5c', .9)), top=('shirt', FW, 2, .9), armband='team', belt='#2c3022', shoes='#1c1814', boots=1, hair='short', hat='band', hatc='team', items=[medbag(('#f2efe8', .6))], seed=23)),
    'healer6': ('heal', dict(era=6, k=1.0, low=('trouser', FW), top=('shirt', FW, 2, .88), vest='team', belt=FG, shoes=FG, boots=1, glove=FG, helm='visor', items=[medbag(FW, True)], seed=24)),
}
for k, (kd, o) in SCOUT.items():
    J[k] = (.5, 8, fighter(o, kd))


ANG = dict(era=1, low=('skirt', ('#b5281f', .85, 0, 0, .14, 12), .72, [(.84, .97, IVORY)]), belt='team', sash='team', armband='team', bangle=IVORY, hair='top', hat='band', hatc='team', mous=1, beads=1, items=[whip, shield(.17, BRONZE)])


def angam():
    w = dict(wide=.1, free=1)
    g = dict(w, hr=(.34, -.3, 1.2), hl=(.4, .2, 1.34), td=(.6, -.3, .8), tf=(-.3, 0, 1), crouch=.13, lean=.1)
    F = [('idle', dict(g, fl=(.17, 0), fr=(-.18, 0)))]
    F += [('walk', dict(walk(t), **dict(g, crouch=.08, lean=.2))) for t in [i / 6 for i in range(6)]]
    S = dict(w, hl=(-.1, .44, 1.4), crouch=.02, er=(-.3, -1, 0))
    for q, s in ((dict(S, hr=(-.1, -.42, 1.5), td=(-.8, -.6, .3), tf=(0, 0, 1), fl=(.2, 0), fr=(-.2, 0), crouch=.2, tw=-.5, curl=.1), 0),
                 (dict(S, hr=(.4, -.26, 1.5), td=(.8, -.5, .2), tf=(0, 1, 0), fl=(.28, .24), fr=(-.2, .2), up=.22, curl=.35), .8),
                 (dict(S, hr=(.46, -.1, 1.3), td=(.9, .4, -.1), tf=(0, -1, .3), fl=(.3, .1), fr=(-.26, .08), up=.12, lean=.2, curl=.4), 5.6),
                 (dict(S, hr=(.42, .06, 1.1), td=(.8, .5, -.2), tf=(0, 0, 1), fl=(.36, 0), fr=(-.28, 0), crouch=.2, lean=.3, curl=.2), 6.28)):
        F.append(('atk', dict(q, spin=s)))

    def go(b, q):
        b.push(Matrix.Translation((0, 0, q.get('up', 0))) @ Matrix.Rotation(q.get('spin', 0), 4, 'Z'))
        person(b, q, ANG)
        b.pop()
    return [(n, (lambda b, q=q: go(b, q))) for n, q in F]


J['angam1'] = (.5, 8, angam())

# ================================================================ rendering
mp = os.path.join(OUT, 'meta.json')
meta = json.load(open(mp)) if os.path.exists(mp) else {}
OB = []
for name, (S, N, F) in J.items():
    if ONLY and not any(name == q or name.startswith(q + '*') or (q.endswith('*') and name.startswith(q[:-1])) for q in ONLY):
        continue
    for o in OB:
        bpy.data.objects.remove(o)
    OB.clear()
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    MS = []
    W = U = D = 0
    dirs = []
    for k in range(N):
        th = 2 * PI * k / N
        dirs.append(Matrix.Rotation(math.atan2(math.cos(th), math.sin(th)), 4, 'Z') @ Matrix.Scale(S, 4))
    for fn, f in F:
        b = B()
        f(b)
        me = b.mesh()
        MS.append(me)
        for M in dirs:
            for p in b.v[::3]:
                q = M @ V(p)
                x, y = q.dot(RIGHT) * PPT, q.dot(UP) * PPT
                W, U, D = max(W, abs(x)), max(U, y), max(D, -y)
    W, U, D = math.ceil(W + 2), math.ceil(U + 2), math.ceil(D + 2)
    cw, ch = W * 2, U + D
    tw, th_ = cw * N, ch * len(F)
    for j, me in enumerate(MS):
        for i, M in enumerate(dirs):
            o = bpy.data.objects.new('u', me)
            sc.collection.objects.link(o)
            OB.append(o)
            at = RIGHT * ((i + .5) * cw - tw / 2) / PPT + UP * (th_ / 2 - j * ch - U) / PPT - view * (j * N + i) * 4
            o.matrix_world = Matrix.Translation(at) @ M
    sc.render.resolution_x, sc.render.resolution_y = round(tw * K), round(th_ * K)
    sc.render.resolution_percentage = 100
    cam_d.ortho_scale = max(tw, th_) / PPT
    cam.location = -view * (N * len(F) * 4 + 50)
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    fr = {}
    for j, (fn, f) in enumerate(F):
        fr.setdefault(fn, [j, 0])[1] += 1
    meta[name] = dict(n=N, w=W, u=U, d=D, f=fr, k=K)
    json.dump(meta, open(mp, 'w'))
    print('DONE', name, sc.render.resolution_x, sc.render.resolution_y, flush=True)
