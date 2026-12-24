"""A SKULK: a starved hound the Hush made out of someone's dog. Sculpted four times life size and performed at half speed,
so the same weighty rig that moves the Mourner moves something quick when the game plays it back small and fast.
blender -b --factory-startup -P skulk.py -- <out.glb>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from giant import *
OUT = sys.argv[sys.argv.index('--') + 1]; reset(); rng = np.random.default_rng(5); MAT = material('giant'); GLOW = material('glow'); RAG = material('rag')
SP = dict(tail=(0, 2.75, 3.95), hips=(0, 2.05, 4.10), spine1=(0, 1.05, 4.42), spine2=(0, 0.05, 4.50), chest=(0, -0.95, 4.32), neck1=(0, -1.75, 4.30), neck2=(0, -2.25, 4.45), neck3=(0, -2.68, 4.68), neck4=(0, -3.05, 4.92), head=(0, -3.38, 5.08))
FL = [(0.50, -1.05, 3.85), (0.62, -0.55, 2.55), (0.56, -1.00, 1.02), (0.55, -1.12, 0.30), (0.56, -1.52, 0.04)]; HL = [(0.46, 1.95, 3.75), (0.64, 1.00, 2.45), (0.54, 2.42, 1.28), (0.53, 2.06, 0.30), (0.54, 1.66, 0.04)]
mx = lambda p, s: (p[0] * s, p[1], p[2]); rig = Rig(); rig.add('root', None, (0, 0, 0)); rig.add('body', 'root', (0, 0.4, 4.1)); rig.add('hips', 'body', SP['hips']); rig.add('tail', 'hips', SP['tail']); rig.add('spine2', 'body', SP['spine2']); rig.add('chest', 'spine2', SP['chest'])
for a, b in zip(['neck1', 'neck2', 'neck3', 'neck4', 'head'], ['chest', 'neck1', 'neck2', 'neck3', 'neck4']): rig.add(a, b, SP[a])
HO = V((0, -3.45, 5.10)); HR = Rx(math.radians(16)); w = lambda p: HO + HR @ V(p); JH = (0.24, -0.20, -0.16)
rig.add('jaw', 'head', w((0, -0.20, -0.16))); rig.add('jawL', 'jaw', w(JH)); rig.add('jawR', 'jaw', w((-JH[0], JH[1], JH[2]))); rig.add('heart', 'chest', (0, -0.6, 3.5))
for s, S in ((1, 'L'), (-1, 'R')):
    for n, pts, par in (('f', FL, 'chest'), ('h', HL, 'hips')):
        q = par
        for i, p in enumerate(pts[:4]): q = rig.add(f'{n}{i}{S}', q, mx(p, s))
RAGS = [('tail', (0, 2.8, 3.95), 2.6, 0.34, (1, 0, 0), (0, 1.3)), ('neck1', (0.30, -1.6, 4.55), 1.5, 0.34, (0.2, 1, 0), (0.35, 0.7)), ('neck1', (-0.30, -1.5, 4.55), 1.7, 0.34, (0.2, -1, 0), (-0.35, 0.8)), ('spine2', (0.34, 0.3, 4.55), 1.5, 0.36, (0.1, 1, 0), (0.45, 0.5)), ('spine2', (-0.34, 0.1, 4.55), 1.4, 0.36, (0.1, -1, 0), (-0.45, 0.5)), ('neck3', (0, -2.4, 4.75), 1.3, 0.26, (1, 0, 0), (0.0, 1.2))]; RP = []
for i, (par, p, L, wd, side, dr) in enumerate(RAGS):
    pts = [(p[0] + dr[0] * (k / 3) ** 0.7, p[1] + dr[1] * k / 3, p[2] - L * k / 3 * (0.35 if i in (5,) else 0.8)) for k in range(4)]; RP.append(pts); q = par
    for k in range(3): q = rig.add(f'rag{i}_{k}', q, pts[k])
rig.build(); parts = []
order = ['tail', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3', 'neck4', 'head']; back = [SP[k] for k in order]; spine = tube(back, [0.10, 0.34, 0.26, 0.32, 0.52, 0.46, 0.36, 0.30, 0.26, 0.24], k=0.2); yy = np.array([p[1] for p in back])[::-1]; zz = np.array([p[2] for p in back])[::-1]; sz = lambda y: float(np.interp(y, yy, zz)); fins = []
for i in range(22): y = 2.6 - i * 0.235; h = 0.22 + 0.75 * math.exp(-((y + 1.2) / 0.9) ** 2) + 0.18 * math.exp(-((y - 1.9) / 0.6) ** 2) + rng.uniform(-0.05, 0.08); fins.append(cone((0, y, sz(y) + 0.15), (rng.uniform(-0.08, 0.08), y + 0.22 + h * 0.55, sz(y) + 0.28 + h), 0.10, 0.015))
mass = union(ellipsoid((0, -0.95, 3.85), (0.56, 0.95, 0.92), rot(-8, 0, 0)), ellipsoid((0, 0.35, 4.02), (0.40, 0.95, 0.48), rot(12, 0, 0)), ellipsoid((0, 1.95, 3.88), (0.46, 0.66, 0.50)), ellipsoid((0.42, -0.95, 3.55), (0.26, 0.46, 0.80), rot(10, 0, 0)), ellipsoid((-0.42, -0.95, 3.55), (0.26, 0.46, 0.80), rot(10, 0, 0)), ellipsoid((0.40, 1.65, 3.25), (0.30, 0.56, 0.82), rot(-28, 0, 0)), ellipsoid((-0.40, 1.65, 3.25), (0.30, 0.56, 0.82), rot(-28, 0, 0)), k=0.24)
legs, claws = [], []
for s in (1, -1):
    f = [mx(p, s) for p in FL]; h = [mx(p, s) for p in HL]; legs += [tube([f[0], f[1]], [0.36, 0.22]), tube([f[1], V(f[1]) * 0.5 + V(f[2]) * 0.5, f[2]], [0.23, 0.14, 0.13]), sphere(f[2], 0.17), tube([f[2], f[3]], [0.14, 0.13]), tube([h[0], h[1]], [0.42, 0.24]), tube([h[1], V(h[1]) * 0.5 + V(h[2]) * 0.5, h[2]], [0.24, 0.14, 0.12]), cone(h[2], V(h[2]) + V((0, 0.26, 0.20)), 0.14, 0.06), sphere(h[2], 0.16), tube([h[2], h[3]], [0.13, 0.13]), cone((f[1][0], f[1][1] + 0.05, f[1][2]), (f[1][0] * 1.05, f[1][1] + 0.55, f[1][2] + 0.24), 0.12, 0.02)]
    for c, k in ((f, f[3]), (h, h[3])):
        legs.append(ellipsoid((k[0], k[1] - 0.10, 0.19), (0.22, 0.30, 0.16)))
        for j in (-1, 0, 1): a = V((k[0] + 0.13 * j, k[1] - 0.24, 0.17)); legs.append(sphere(a, 0.105)); claws.append(tube([a, a + V((0.03 * j, -0.20, 0.03)), a + V((0.04 * j, -0.40, -0.13))], [0.075, 0.055, 0.012]))
ribs = [tube([(0.10 * s, y, sz(y) - 0.08), (0.44 * s, y + 0.05, sz(y) - 0.24), (0.56 * s, y + 0.12, sz(y) - 0.70), (0.40 * s, y + 0.20, sz(y) - 1.12)], [0.055, 0.07, 0.06, 0.03]) for s in (1, -1) for y in (-1.05, -0.70, -0.36, -0.03, 0.28, 0.58)]
BONY = union(*fins, *claws, *ribs); bodyf = union(spine, mass, k=0.25); bodyf = union(bodyf, union(*legs, k=0.08), k=0.16); bodyf = subtract(bodyf, ellipsoid((0, 0.55, 3.40), (0.6, 0.75, 0.34)), k=0.3); bodyf = union(bodyf, union(*ribs), k=0.05); bodyf = union(bodyf, union(*fins, k=0.04), union(*claws), k=0.06); bodyf = displace(bodyf, lambda P: 0.030 * (np.abs(noise(P * V((1, 0.35, 1)), 5.2, 3)) - 0.25) + 0.022 * noise(P, 2.2, 9))
body = sculpt('body', bodyf, (-1.2, -3.8, -0.1), (1.2, 3.5, 6.3), 0.050, MAT, tris=8200); parts.append(body); log('body', len(body.data.vertices))
segs = [('hips', SP['hips'], SP['spine1'], 0.55), ('spine2', SP['spine1'], SP['chest'], 0.5), ('chest', SP['chest'], SP['neck1'], 0.75), ('neck1', SP['neck1'], SP['neck2'], 0.5), ('neck2', SP['neck2'], SP['neck3'], 0.45), ('neck3', SP['neck3'], SP['neck4'], 0.4), ('neck4', SP['neck4'], SP['head'], 0.4), ('tail', SP['tail'], V(SP['tail']) + V((0, 0.3, -0.1)), 0.25), ('chest', (0, -0.9, 3.3), (0, -0.7, 4.1), 0.7)]
for s, S in ((1, 'L'), (-1, 'R')):
    for n, pts in (('f', FL), ('h', HL)): q = [mx(p, s) for p in pts]; segs += [(f'{n}{i}{S}', q[i], q[i + 1], [0.42, 0.28, 0.20][i]) for i in range(3)] + [(f'{n}3{S}', (q[3][0], q[3][1], 0.2), (q[4][0], q[4][1], 0.12), 0.30)]
bind(body, rig, *capsule_weights(points(body), segs, 5.0))
inS = lambda f: (lambda P: f((P - HO) @ HR)); sk = union(ellipsoid((0, -0.20, 0.08), (0.36, 0.46, 0.33)), ellipsoid((0, -0.58, 0.12), (0.30, 0.34, 0.22)), k=0.12); sk = union(sk, tube([(0, -0.70, 0.05), (0, -1.10, -0.02), (0, -1.52, -0.10)], [0.23, 0.17, 0.12]), k=0.10); sk = union(sk, tube([(0, 0.25, 0.28), (0, -0.15, 0.42), (0, -0.55, 0.30)], [0.04, 0.07, 0.04]), k=0.06)
for s in (1, -1): sk = union(sk, tube([(0.30 * s, -0.62, 0.02), (0.40 * s, -0.36, -0.02), (0.34 * s, -0.06, 0.00)], [0.07, 0.065, 0.08]), k=0.05); sk = union(sk, tube([(0.20 * s, -0.80, -0.06), (0.13 * s, -1.30, -0.16), (0.07 * s, -1.56, -0.18)], [0.08, 0.07, 0.05]), k=0.06); sk = union(sk, tube([(0.24 * s, 0.02, 0.28), (0.40 * s, 0.24, 0.52), (0.50 * s, 0.58, 0.60)], [0.10, 0.07, 0.015]), k=0.06)
for s in (1, -1): sk = subtract(sk, ellipsoid((0.29 * s, -0.58, 0.14), (0.14, 0.17, 0.13)), k=0.03)
sk = subtract(sk, ellipsoid((0, -1.52, 0.00), (0.07, 0.16, 0.08)), k=0.03); teeth = []
for s in (1, -1):
    for i in range(7): u = i / 6; p = V(((0.21 - 0.12 * u) * s, -0.72 - 0.76 * u, -0.10 - 0.08 * u)); L = 0.34 if i == 5 else 0.13 + 0.05 * (i % 2); teeth.append(cone(p + V((0, 0, 0.05)), p + V((0.01 * s, -0.02, -L)), 0.045, 0.006))
crack = lambda P: 0.010 * noise(P, 6.0, 2)
def bb(lo, hi): c = [w((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]; return tuple(np.min(c, 0)), tuple(np.max(c, 0))
lo, hi = bb((-0.6, -1.75, -0.55), (0.6, 0.7, 0.75)); skull = sculpt('skull', displace(inS(union(sk, union(*teeth), k=0.015)), crack), lo, hi, 0.022, MAT, tris=3000); bind(skull, rig, 'head'); parts.append(skull)
for s, S in ((1, 'L'), (-1, 'R')):
    jw = union(tube([(0.24 * s, -0.18, -0.10), (0.27 * s, -0.24, -0.34), (0.22 * s, -0.45, -0.40), (0.14 * s, -0.95, -0.33), (0.045 * s, -1.42, -0.30)], [0.06, 0.08, 0.08, 0.06, 0.05]), *[cone(V(((0.19 - 0.13 * u) * s, -0.62 - 0.76 * u, -0.34 + 0.05 * u)), V(((0.19 - 0.13 * u) * s, -0.64 - 0.76 * u, -0.17 + 0.05 * u + (0.10 if i == 5 else 0))), 0.04, 0.006) for i, u in enumerate(np.linspace(0, 1, 7))], k=0.02); lo, hi = bb((min(0, 0.4 * s), -1.65, -0.55), (max(0, 0.4 * s), 0.0, 0.1)); j = sculpt('jaw' + S, displace(inS(jw), crack), lo, hi, 0.022, MAT, tris=700); bind(j, rig, 'jaw' + S); parts.append(j)
def ball(name, c, r): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, 0)); o = bpy.context.object; o.name = o.data.name = name; o.data.materials.append(GLOW); v = points(o) * r + V(c); o.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
eyes = join([ball('eL', w((0.27, -0.56, 0.14)), 0.085), ball('eR', w((-0.27, -0.56, 0.14)), 0.085)], 'eyes'); bind(eyes, rig, 'head'); heart = ball('heart', (0, -0.55, 3.72), 0.16); bind(heart, rig, 'heart')
aos = sdf.bake_ao(parts, distance=0.9, samples=32); BONE, OLD, HIDE, DEEP = lin('#d6cdbf'), lin('#85767a'), lin('#2a2735'), lin('#121019')
for o in parts:
    P, Nn, ao = points(o), normals(o), aos[o.name]; n1, n2 = fbm(P, 1.6, 3, 21), noise(P, 6.8, 31)
    if o.name == 'body': c = mixc(np.tile(DEEP, (len(P), 1)), HIDE, 0.5 + 0.9 * n1 + 0.35 * Nn[:, 2]); bn = smooth01(0.05, 0.0, BONY(P) + n2 * 0.015); c = mixc(c, mixc(np.tile(OLD, (len(P), 1)), BONE, 0.4 + n1), bn * 0.9); c = mixc(c, OLD, smooth01(1.3, 0.5, P[:, 2] + n1) * 0.55)
    else: c = mixc(np.tile(OLD, (len(P), 1)), BONE, 0.68 + n1 * 0.8); Q = (P - HO) @ HR; c = mixc(c, DEEP * 0.5, np.exp(-(((np.abs(Q[:, 0]) - 0.28) / 0.13) ** 2 + ((Q[:, 1] + 0.58) / 0.14) ** 2 + ((Q[:, 2] - 0.14) / 0.12) ** 2)) * 2); c = mixc(c, HIDE, smooth01(-0.15, 0.2, Q[:, 1]) * 0.9)
    paint(o, c, 0.32 + 0.68 * ao ** 0.9)
rags = []
for i, (par, p, L, wd, side, dr) in enumerate(RAGS):
    ps = [V(q) for q in RP[i]]; sd = norm(side); ou = np.cross(sd, (0, 0, 1))
    for j, (ln, k, off, dep) in enumerate(((1.0, 0.7, 0.0, 0.0), (0.75, 0.45, 0.6, 0.03), (0.85, 0.4, -0.65, 0.05))):
        o, dn = rag(f'rag{i}_{j}', ps, wd * k, side, RAG, seg=5, seed=i * 7 + j, k=3, length=ln, shift=sd * wd * off + ou * dep); W = np.zeros((len(dn), 3))
        for v, d in enumerate(dn): k_ = min(int(d), 2); f = d - k_; W[v, k_] += 1; W[v, max(k_ - 1, 0)] += (1 - f) * 0.6
        W /= W.sum(1, keepdims=True); bind(o, rig, [f'rag{i}_{k}' for k in range(3)], W); paint(o, mixc(np.tile(lin('#17141f'), (len(dn), 1)), lin('#453c4b'), dn / 3 * 0.75 + 0.35 * noise(points(o), 3.0, 5)), 0.5 + 0.5 * np.clip(dn / 3, 0, 1)); rags.append(o)
rags = join(rags, 'rags'); merged = join(parts, 'skulk')
for o in (rags, merged): o.data.validate(); o.data.color_attributes.active_color = o.data.color_attributes['Color']; o.data.color_attributes.render_color_index = list(o.data.color_attributes.keys()).index('Color')
log('triangles', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'}); info = dict(rags=[[f'rag{i}_{k}' for k in range(3)] for i in range(len(RAGS))], height=5.2, loops=[], events={}, speeds={})
rig.ob['rest'] = json.dumps({k: [None if v['parent'] is None else v['parent'], [float(x) for x in v['p']]] for k, v in rig.b.items()}); rig.ob['order'] = json.dumps(rig.order); rig.ob['legs'] = json.dumps(dict(f=FL, h=HL)); bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))

# ── the performance: half speed, four times the size ────────────────────────────────────────
from quad import Quad
q = Quad(rig.ob); sin, cos, pi = math.sin, math.cos, math.pi
def wob(a, f, t0, t1, ph=0, decay=0.0): return lambda t: a * sin(2 * pi * f * (t - t0) + ph) * float(smooth01(t0, t0 + 0.12, t) * smooth01(t1, t1 - 0.25, t)) * math.exp(-decay * max(t - t0, 0))
def add(tr, **fn): tr.fn = getattr(tr, 'fn', {}); tr.fn.update(fn); return tr
def done(name, tr, ev=(), speed=None, **kw):
    q.bake(name, tr, **kw); info['events'][name] = [[round(float(t), 3), f] for t, f in ev]
    if tr.loop: info['loops'].append(name)
    if speed: info['speeds'][name] = round(speed, 3)
REST = dict(p=(0, 0, -0.35), r=(2, 0, 0), hp=(0, 0, 0), sp=(0, 0, 0), n=(26, 0, 0), nc=4, h=(-10, 0, 0), j=5, js=0, fl=(0, 0, 0), fr=(0, 0, 0), hl=(0, 0, 0), hr=(0, 0, 0), flp=0, frp=0, hlp=0, hrp=0, t=(10, 0, 0))
# waiting: low, weight from foot to foot, the head always hunting
t = Track(6, True).key(0, **REST).key(1.4, p=(0.16, -0.05, -0.42), r=(3, 2, 2), n=(30, 20, 4), h=(-12, 12, -8)).key(2.6, p=(0.05, -0.18, -0.55), n=(36, 6, 0), h=(-20, 0, 0), j=12).key(4.2, p=(-0.17, 0, -0.40), r=(1, -2, -2), n=(24, -22, -4), h=(-8, -12, 9), j=6).key(6, **REST); t.key(4.6, fr=(0, 0, 0), frp=0).key(4.85, 'soft', fr=(0.05, -0.12, 0.42), frp=30).key(5.1, 'in', fr=(0, 0, 0), frp=0); add(t, t=lambda s: (0, 14 * sin(2 * pi * s / 3), 0)); done('idle', t)
# stalking, trot-diagonals, shoulder blades rolling
b = dict(p=lambda a: (0.07 * sin(a - 0.5), 0, -0.62 + 0.05 * cos(2 * a + 0.9)), r=lambda a: (3 + 1.2 * sin(2 * a), 2.6 * sin(a), 4 * sin(a - 0.7)), hp=lambda a: (0, 4 * sin(a + 0.4), 5 * sin(a + 1.1)), sp=lambda a: (1.6 * sin(2 * a + 1.2), -6 * sin(a), -5 * sin(a - 0.5)), n=lambda a: (38 + 3 * sin(2 * a - 0.6), 4 * sin(a - 0.6), 0), nc=lambda a: (4,), h=lambda a: (-24 - 2 * sin(2 * a - 1.4), -4 * sin(a - 0.8), 0), j=lambda a: (8,), t=lambda a: (12, 12 * sin(a - 1.2), 0))
tr, ev, v = q.gait(1.9, dict(hl=0.0, fl=0.24, hr=0.5, fr=0.74), 0.62, 2.0, 0.55, b); done('stalk', tr, ev, v)
# a flat-out gallop: gathered, stretched, all four off the ground twice
g = dict(p=lambda a: (0, 0, -0.45 + 0.34 * sin(a + 2.3)), r=lambda a: (9 * sin(a + 0.5), 0, 0), hp=lambda a: (20 * sin(a + 2.6), 0, 0), sp=lambda a: (17 * sin(a + 2.4), 0, 0), n=lambda a: (18 + 10 * sin(a - 0.6), 0, 0), nc=lambda a: (2,), h=lambda a: (-14 - 6 * sin(a - 1.4), 0, 0), j=lambda a: (14 + 6 * sin(a),), t=lambda a: (-10 + 20 * sin(a - 1), 0, 0))
tr, ev, v = q.gait(0.86, dict(hl=0.0, hr=0.10, fl=0.44, fr=0.56), 0.26, 2.9, 0.95, g, 50); done('run', tr, ev, v, f_body=5)
# lunge: gathers itself, flies, lands with the jaws already closing. the game moves it forward between .74 and 1.36
C = dict(p=(0, 0.75, -1.30), r=(-4, 0, 0), hp=(12, 0, 0), sp=(12, 0, 0), n=(34, 0, 0), nc=14, h=(-22, 0, 0), j=4, t=(-14, 0, 0))
t = Track(2.5).key(0, **REST).key(0.55, **C).key(0.70, p=(0, 0.95, -1.42), n=(40, 0, 0), j=2, **{k: (0, 0, 0) for k in ('fl', 'fr', 'hl', 'hr')}).key(0.90, 'fast', p=(0, -0.35, 0.75), r=(-16, 0, 0), hp=(-20, 0, 0), sp=(-16, 0, 0), n=(4, 0, 0), nc=-4, h=(8, 0, 0), j=52, js=20, t=(24, 0, 0), fl=(0.10, -1.7, 2.3), fr=(0.10, -1.45, 2.0), flp=-30, frp=-30, hl=(0, 1.3, 0.55), hr=(0, 1.0, 0.45), hlp=60, hrp=60)
t.key(1.16, 'soft', p=(0, -0.55, 0.62), r=(6, 0, 0), hp=(10, 0, 0), sp=(6, 0, 0), n=(10, 0, 0), h=(16, 0, 0), j=46, js=16, fl=(0.06, -1.35, 1.2), fr=(0.06, -1.10, 1.0), flp=0, frp=0, hl=(0, 0.3, 1.0), hr=(0, 0.1, 0.9), hlp=30, hrp=30).key(1.26, 'in', j=1, js=0, n=(28, 0, 0), h=(6, 0, 0)).key(1.36, 'in', p=(0, -0.55, -1.0), r=(10, 0, 0), fl=(0.10, -0.65, 0), fr=(0.10, -0.35, 0), hl=(0, -0.65, 0.35), hr=(0, -0.55, 0.3)).key(1.50, 'in', hl=(0.05, -0.5, 0), hr=(0.05, -0.4, 0), hlp=0, hrp=0, p=(0, -0.55, -1.25), n=(44, 0, 0), h=(-6, 12, 10), sp=(10, 0, 0), hp=(8, 0, 0)).key(1.78, n=(30, -14, -8), h=(-10, -14, -10), j=10, p=(0, -0.3, -0.8))
for i, k in enumerate(('fl', 'hr', 'fr', 'hl')): a = 1.80 + i * 0.13; z = {'fl': (0.10, -0.65, 0), 'hr': (0.05, -0.4, 0), 'fr': (0.10, -0.35, 0), 'hl': (0.05, -0.5, 0)}[k]; t.key(a, **{k: z}).key(a + 0.11, 'soft', **{k: (0.05, z[1] / 2, 0.30)}).key(a + 0.22, 'in', **{k: (0, 0, 0)})
t.key(2.5, **{k: v for k, v in REST.items() if k not in ('fl', 'fr', 'hl', 'hr')}); done('lunge', t, [(0.70, 'leap'), (1.22, 'bite'), (1.36, 'f3L')], f_body=5)
# a snap from standing, quick and mean
t = Track(1.5).key(0, **REST).key(0.34, p=(0, 0.45, -0.75), sp=(8, 0, 0), n=(20, -16, -8), nc=18, h=(-26, -10, -14), j=6).key(0.56, 'fast', p=(0, -0.95, -0.55), r=(5, 0, 0), sp=(-6, 0, 0), n=(24, 8, 6), nc=-10, h=(0, 6, 14), j=48, js=16).key(0.70, 'in', j=0, js=0, n=(34, 10, 6), h=(-6, 8, 18), p=(0, -1.05, -0.65)).key(0.95, n=(24, -12, -6), h=(-12, -16, -18), p=(0, -0.6, -0.55), j=6).key(1.5, **REST); t.key(0.40, fl=(0, 0, 0), flp=0).key(0.50, 'soft', fl=(0.05, -0.4, 0.4), flp=10).key(0.60, 'in', fl=(0.05, -0.8, 0), flp=0).key(1.05, fl=(0.05, -0.8, 0)).key(1.2, 'soft', fl=(0.02, -0.4, 0.3)).key(1.35, 'in', fl=(0, 0, 0)); done('bite', t, [(0.67, 'bite')], f_body=5)
# struck, from either side; and thrown
t = Track(1.1).key(0, **REST).key(0.10, 'fast', p=(-0.40, 0.70, -0.55), r=(-5, -12, -12), hp=(0, 8, 6), sp=(-4, -14, -8), n=(-6, -34, -16), h=(-16, -22, -22), j=30, js=8).key(0.45, 'soft', p=(-0.28, 0.5, -0.8), n=(30, -12, -6), h=(-8, 0, -6), j=10, sp=(4, -4, -3)).key(1.1, **REST); t.key(0.02, hr=(0, 0, 0), hrp=0).key(0.14, 'soft', hr=(0.1, 0.4, 0.4), hrp=20).key(0.28, 'in', hr=(0.15, 0.75, 0), hrp=0).key(0.70, hr=(0.15, 0.75, 0)).key(0.85, 'soft', hr=(0.05, 0.3, 0.3)).key(1.0, 'in', hr=(0, 0, 0)); done('hurt', t, f_body=6)
t = Track(2.3).key(0, **REST).key(0.14, 'fast', p=(-0.2, 1.2, 0.9), r=(-30, -14, -30), hp=(-14, 0, 0), sp=(-16, -10, 0), n=(-20, -20, -20), h=(-20, -20, -10), j=46, js=18, fl=(0.4, -0.6, 2.2), fr=(0.3, -0.9, 2.6), hl=(0.3, 0.6, 0.9), hr=(0.2, 0.5, 1.3), flp=50, frp=60, hlp=50, hrp=50).key(0.52, 'in', p=(-0.3, 1.6, -2.7), r=(8, -10, 62), hp=(6, 0, 8), sp=(6, -6, 10), n=(30, 0, 20), h=(0, 0, 10), j=20, js=4, fl=(0.7, -0.9, 1.0), fr=(0.7, -1.2, 1.4), hl=(0.6, 0.3, 0.7), hr=(0.5, 0.2, 1.2)).key(0.80, 'out', p=(-0.3, 1.7, -2.55), r=(4, -10, 66)).key(1.05, 'in', p=(-0.3, 1.7, -2.75), r=(6, -10, 60), n=(10, 0, 10))
t.key(1.45, p=(-0.15, 1.1, -1.9), r=(4, -4, 20), n=(24, 8, 0), h=(-10, 0, 0), fl=(0.2, 0.1, 0), fr=(0.2, 0.3, 0), flp=0, frp=0, hl=(0.2, 0.4, 0.3), hr=(0.2, 0.2, 0.2), hlp=0, hrp=0).key(1.62, 'in', hl=(0.1, 0.2, 0), hr=(0.1, 0.1, 0)).key(2.0, p=(0, 0.2, -0.6), r=(2, 0, 0), sp=(0, 0, 0), hp=(0, 0, 0)).key(2.3, **REST); done('thrown', t, [(0.52, 'body')], f_body=6)
# the end of it: legs go, one last look up, down
t = Track(2.6).key(0, **REST).key(0.12, 'fast', p=(-0.2, 0.7, 0.1), r=(-12, -8, -10), n=(-26, -10, -10), h=(-30, -10, 0), j=54, js=24, sp=(-10, 0, 0)).key(0.62, 'in', p=(-0.1, 0.4, -2.3), r=(10, -6, 14), hp=(-6, 0, 6), sp=(6, 0, 6), n=(34, 6, 6), h=(-6, 0, 0), j=20, js=6, fl=(0.5, -0.9, 0.2), fr=(0.6, -0.4, 0.2), flp=40, frp=40, hl=(0.5, -0.7, 0.1), hr=(0.6, -0.9, 0.1)).key(1.15, 'out', n=(-8, 14, 0), nc=12, h=(-26, 6, 6), j=36, p=(-0.1, 0.4, -2.2)).key(1.9, 'in', n=(66, 8, 14), nc=-8, h=(10, 0, 20), j=16, p=(-0.15, 0.4, -2.75), r=(8, -6, 26)).key(2.6, n=(70, 8, 16), j=12); done('death', t, [(0.62, 'body')], f_body=5)
# out of the ground: the head first, then the claws find an edge
D = {k: v for k, v in REST.items()}
t = Track(3.2).key(0, p=(0, 0.3, -7.2), r=(-52, 0, 0), hp=(0, 0, 0), sp=(-10, 0, 0), n=(-30, 0, 0), nc=0, h=(-10, 0, 0), j=4, js=0, fl=(0.2, -0.6, -3.5), fr=(0.2, -0.3, -4.2), flp=30, frp=30, hl=(0, 0.3, -6.4), hr=(0, 0.3, -6.4), hlp=0, hrp=0, t=(0, 0, 0)).key(0.50, 'out', p=(0, 0.4, -4.4), n=(-34, 12, 0), h=(-20, 8, 0), j=30, js=10, fl=(0.3, -1.1, 1.0), fr=(0.2, -0.3, -3.0)).key(0.72, 'in', fl=(0.35, -1.2, 0), flp=0, p=(0, 0.2, -3.9)).key(0.95, 'out', fr=(0.3, -0.9, 1.1), frp=20).key(1.15, 'in', fr=(0.3, -0.8, 0), frp=0, p=(0, 0, -3.6), r=(-40, 0, 0), n=(10, -14, 0), j=14).key(1.65, p=(0, -0.7, -1.6), r=(-14, 0, 0), n=(20, 10, 0), hl=(0.2, 0.2, -2.2), hr=(0.2, 0.2, -2.6)).key(1.85, 'out', hl=(0.25, -0.3, 0.8)).key(2.05, 'in', hl=(0.2, -0.3, 0)).key(2.1, 'out', hr=(0.25, -0.1, 0.8)).key(2.28, 'in', hr=(0.2, -0.1, 0), p=(0, -0.45, -0.9), r=(4, 0, 0))
for i, k in enumerate(('fl', 'hr', 'fr', 'hl')): a = 2.40 + i * 0.12; t.key(a, **{k: t.k[k][-1][1]}); z = t.k[k][-1][1]; t.key(a + 0.12, 'soft', **{k: (0.05, z[1] / 2, 0.35)}).key(a + 0.24, 'in', **{k: (0, 0, 0)})
t.key(3.2, **{k: v for k, v in REST.items() if k not in ('fl', 'fr', 'hl', 'hr')}); add(t, n=lambda s: (0, wob(9, 3.2, 2.2, 3.1)(s), wob(12, 3.2, 2.2, 3.1, 1)(s))); done('rise', t, [(0.72, 'f3L'), (1.15, 'f3R'), (2.05, 'h3L'), (2.28, 'h3R')])
# head back, throat open
t = Track(3.6).key(0, **REST).key(0.7, p=(0, 0.35, -0.75), n=(44, 0, 0), h=(4, 0, 0), j=3).key(1.15, 'out', p=(0, -0.10, 0.05), r=(-7, 0, 0), sp=(-10, 0, 0), n=(-34, 0, 0), nc=10, h=(-46, 0, 0), j=46, js=16, t=(30, 0, 0)).key(2.5, n=(-30, 8, 0), h=(-42, 6, 0), j=40).key(3.6, **REST); add(t, h=lambda s: (wob(2.4, 7.5, 1.2, 2.6)(s), wob(3, 5.3, 1.2, 2.6, 1)(s), 0), j=lambda s: (wob(3, 10, 1.2, 2.6)(s),)); done('howl', t)
print('REPORT', json.dumps(q.report)); rig.ob['info'] = json.dumps(info); export(OUT, 30, info)
