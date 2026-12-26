"""THE MOURNER: a stag the size of a church. Bone and wet dark, an open ribcage with a cold light hung in it, antlers like
a dead wood, lanterns for everyone it took.   blender -b --factory-startup -P mourner.py -- <out.glb> [--draft] [--noanim]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from giant import *
args = sys.argv[sys.argv.index('--') + 1:]; OUT = args[0]; DRAFT = '--draft' in args; reset(); rng = np.random.default_rng(7); MAT = material('giant'); GLOW = material('glow'); RAG = material('rag')

# ── landmarks ──
SP = dict(tail=(0, 5.5, 9.3), hips=(0, 4.2, 9.9), spine1=(0, 2.3, 10.3), spine2=(0, 0.3, 10.7), chest=(0, -1.9, 11.2), neck1=(0, -3.5, 11.2), neck2=(0, -4.9, 11.8), neck3=(0, -6.0, 12.9), neck4=(0, -6.7, 14.2), head=(0, -7.2, 15.4))
FL = [(1.20, -2.2, 9.9), (1.45, -1.15, 7.5), (1.28, -2.25, 4.35), (1.25, -1.95, 1.10), (1.25, -2.55, 0.12)]
HL = [(1.05, 3.8, 9.5), (1.45, 2.35, 7.0), (1.25, 5.05, 4.45), (1.20, 4.45, 1.10), (1.20, 3.85, 0.12)]
mx = lambda p, s: (p[0] * s, p[1], p[2])
rig = Rig(); rig.add('root', None, (0, 0, 0)); rig.add('body', 'root', (0, 0.8, 9.9)); rig.add('hips', 'body', SP['hips']); rig.add('tail', 'hips', SP['tail']); rig.add('spine2', 'body', SP['spine2']); rig.add('chest', 'spine2', SP['chest'])
for a, b in zip(['neck1', 'neck2', 'neck3', 'neck4', 'head'], ['chest', 'neck1', 'neck2', 'neck3', 'neck4']): rig.add(a, b, SP[a])
HO = V((0, -7.35, 15.55)); HR = Rx(math.radians(24)); sk2w = lambda p: HO + HR @ V(p); JH = (0.52, -0.55, -0.32)
rig.add('jaw', 'head', sk2w((0, -0.55, -0.32))); rig.add('jawL', 'jaw', sk2w(JH)); rig.add('jawR', 'jaw', sk2w((-JH[0], JH[1], JH[2]))); rig.add('heart', 'chest', (0, -0.5, 9.0))
for s, S in ((1, 'L'), (-1, 'R')):
    for n, pts, par in (('f', FL, 'chest'), ('h', HL, 'hips')):
        q = par
        for i, p in enumerate(pts[:4]): q = rig.add(f'{n}{i}{S}', q, mx(p, s))
# torn hide: (bone it hangs from, start, drop, width, side axis, sideways drift)
RAGS = [('neck2', (0.45, -4.9, 11.5), 3.0, 0.42, (0.3, 1, 0), (0.25, 0.1)), ('neck2', (-0.45, -4.6, 11.4), 3.4, 0.46, (0.3, -1, 0), (-0.2, 0.2)), ('neck3', (0.05, -6.2, 12.4), 3.1, 0.44, (1, 0.2, 0), (0.0, -0.2)), ('neck1', (0.75, -3.7, 10.9), 4.1, 0.55, (0.2, 1, 0), (0.4, 0.0)), ('neck1', (-0.75, -3.5, 10.9), 3.7, 0.55, (0.2, -1, 0), (-0.4, 0.1)),
        ('chest', (1.15, -1.5, 10.7), 4.6, 0.72, (0.1, 1, 0), (0.5, 0.2)), ('chest', (-1.15, -1.2, 10.7), 5.2, 0.72, (0.1, -1, 0), (-0.5, 0.2)), ('spine2', (1.0, 0.9, 10.3), 3.6, 0.62, (0.05, 1, 0), (0.45, 0.1)), ('spine2', (-1.0, 0.6, 10.3), 3.0, 0.62, (0.05, -1, 0), (-0.45, 0.1)), ('hips', (1.0, 3.4, 9.9), 4.4, 0.70, (-0.1, 1, 0), (0.4, 0.3)), ('hips', (-1.0, 3.7, 9.9), 3.9, 0.70, (-0.1, -1, 0), (-0.4, 0.3)), ('tail', (0.0, 5.5, 9.2), 5.2, 0.50, (1, 0, 0), (0.0, 0.7))]
RP = []
for i, (par, p, L, w, side, dr) in enumerate(RAGS):
    pts = [(p[0] + dr[0] * (k / 3) ** 0.7, p[1] + dr[1] * k / 3, p[2] - L * k / 3) for k in range(4)]; RP.append(pts); q = par
    for k in range(3): q = rig.add(f'rag{i}_{k}', q, pts[k])
rig.build(); parts = []

# ── body: spine, spines, pelvis, shoulders, legs ──
order = ['tail', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3', 'neck4', 'head']; back = [SP[k] for k in order]; radii = [0.16, 0.56, 0.42, 0.48, 0.80, 0.68, 0.47, 0.37, 0.33, 0.36]
spine = tube(back, radii, k=0.35); yy = np.array([p[1] for p in back])[::-1]; zz = np.array([p[2] for p in back])[::-1]
sz = lambda y: float(np.interp(y, yy, zz)); fins = []
for i in range(26):
    y = 5.0 - i * 0.44; z = sz(y); h = 0.45 + 1.55 * math.exp(-((y + 1.9) / 1.7) ** 2) + 0.25 * math.exp(-((y - 3.6) / 1.2) ** 2) + rng.uniform(-0.1, 0.16); fins.append(cone((0, y, z + 0.25), (rng.uniform(-0.12, 0.12), y + 0.30 + h * 0.34, z + 0.55 + h), 0.20, 0.035))
necky = [(-3.9, 11.45), (-4.5, 11.75), (-5.1, 12.25), (-5.6, 12.85), (-6.0, 13.5), (-6.35, 14.15), (-6.6, 14.75)]
for y, z in necky: fins.append(cone((0, y + 0.30, z + 0.15), (rng.uniform(-0.1, 0.1), y + 1.05, z + 0.62), 0.17, 0.03))
plates = []
for s in (1, -1):
    plates += [ellipsoid((1.36 * s, -1.75, 10.35), (0.13, 0.50, 1.22), rot(24, 0, -7 * s)), tube([(1.44 * s, -1.35, 11.25), (1.52 * s, -1.80, 10.3), (1.46 * s, -2.2, 9.5)], [0.05, 0.10, 0.09]), ellipsoid((0.98 * s, 3.55, 10.05), (0.16, 0.92, 0.42), rot(-24, 10 * s, 12 * s)), tube([(0.5 * s, 2.7, 10.55), (1.15 * s, 3.1, 10.35), (1.22 * s, 4.2, 9.75), (0.55 * s, 5.0, 9.3)], [0.13, 0.17, 0.15, 0.11])]
mass = union(ellipsoid((0, 4.0, 9.55), (1.12, 1.30, 0.92)), ellipsoid((0.88, -2.1, 10.1), (0.62, 1.05, 1.55), rot(12, 0, 0)), ellipsoid((-0.88, -2.1, 10.1), (0.62, 1.05, 1.55), rot(12, 0, 0)), ellipsoid((0, -2.9, 10.2), (0.75, 0.9, 1.35)), ellipsoid((0.75, 3.3, 8.9), (0.66, 1.1, 1.35), rot(-22, 0, 0)), ellipsoid((-0.75, 3.3, 8.9), (0.66, 1.1, 1.35), rot(-22, 0, 0)), k=0.55)
legs = []
for s in (1, -1):
    f = [mx(p, s) for p in FL]; h = [mx(p, s) for p in HL]
    legs += [tube([f[0], f[1]], [0.78, 0.44]), tube([f[1], V(f[1]) * 0.55 + V(f[2]) * 0.45, f[2]], [0.46, 0.30, 0.27]), sphere(f[2], 0.40), tube([f[2], V(f[2]) * 0.5 + V(f[3]) * 0.5, f[3]], [0.29, 0.20, 0.25]), sphere(f[3], 0.33), tube([f[3], (f[4][0], f[4][1], 0.35)], [0.28, 0.40]),
             tube([h[0], h[1]], [0.95, 0.52]), tube([h[1], V(h[1]) * 0.5 + V(h[2]) * 0.5, h[2]], [0.54, 0.34, 0.28]), cone(h[2], V(h[2]) + V((0, 0.55, 0.35)), 0.30, 0.12), sphere(h[2], 0.38), tube([h[2], V(h[2]) * 0.5 + V(h[3]) * 0.5, h[3]], [0.30, 0.21, 0.26]), sphere(h[3], 0.33), tube([h[3], (h[4][0], h[4][1], 0.35)], [0.28, 0.40]),
             cone((f[1][0], f[1][1] + 0.1, f[1][2] + 0.1), (f[1][0] * 1.06, f[1][1] + 1.0, f[1][2] + 0.45), 0.22, 0.03), cone(V(f[3]) + V((0, 0.2, 0)), V(f[3]) + V((0, 0.62, -0.35)), 0.13, 0.03), cone(V(h[3]) + V((0, 0.2, 0)), V(h[3]) + V((0, 0.62, -0.35)), 0.13, 0.03)]
    for c in (f[4], h[4]):  # cloven hooves
        for d in (0.21, -0.21): legs.append(intersect(cone((c[0] + d, c[1] + 0.25, 0.62), (c[0] + d * 1.25, c[1] - 0.18, 0.02), 0.24, 0.31), lambda P: -P[:, 2] + 0.02, k=0.04))
sinew = []
for i in range(34):
    a = rng.uniform(0, 1); y = 4.6 - a * 9.2; s = rng.choice([-1, 1]); z = sz(y); x = s * rng.uniform(0.2, 0.55); y2 = y + rng.uniform(-1.4, 1.4); sinew.append(tube([(x, y, z + rng.uniform(-0.1, 0.25)), (x * 1.5, (y + y2) / 2, z - 0.45), (x * 1.2, y2, sz(np.clip(y2, -7, 5)) - rng.uniform(0.3, 0.75))], [0.10, 0.07, 0.09]))
bodyf = union(union(spine, mass, k=0.6), union(*fins, k=0.12), k=0.22); bodyf = union(bodyf, union(*legs, k=0.16), k=0.32); bodyf = union(bodyf, union(*sinew), k=0.12); bodyf = union(bodyf, union(*plates), k=0.07); BONY = union(*fins, *plates)
bodyf = displace(bodyf, lambda P: 0.055 * (np.abs(noise(P * V((1, 0.35, 1)), 2.6, 3)) - 0.25) + 0.05 * noise(P, 1.1, 9))
st = 0.12 if DRAFT else 0.085; body = sculpt('body', bodyf, (-2.4, -8.2, -0.1), (2.4, 6.6, 17.2), st, MAT, tris=9000 if DRAFT else 17000); parts.append(body); log('body', len(body.data.vertices))
segs = [('hips', SP['hips'], SP['spine1'], 1.2), ('spine2', SP['spine1'], SP['chest'], 1.1), ('chest', SP['chest'], SP['neck1'], 1.5), ('neck1', SP['neck1'], SP['neck2'], 1.0), ('neck2', SP['neck2'], SP['neck3'], 0.9), ('neck3', SP['neck3'], SP['neck4'], 0.8), ('neck4', SP['neck4'], SP['head'], 0.8), ('tail', SP['tail'], V(SP['tail']) + V((0, 0.5, -0.2)), 0.5), ('hips', (0.9, 3.6, 9.6), (-0.9, 3.6, 9.6), 1.2), ('chest', (0.9, -2.1, 10.4), (-0.9, -2.1, 10.4), 1.2)]
for s, S in ((1, 'L'), (-1, 'R')):
    for n, pts in (('f', FL), ('h', HL)):
        q = [mx(p, s) for p in pts]
        for i in range(3): segs.append((f'{n}{i}{S}', q[i], q[i + 1], [0.95, 0.62, 0.5][i]))
        segs.append((f'{n}3{S}', q[3], (q[4][0], q[4][1], 0.2), 0.55))
bind(body, rig, *capsule_weights(points(body), segs, 5.0))

# ── ribs ──
ribs = []
for i in range(9):
    y = -2.5 + i * 0.62; z = sz(y); k = 1 - 0.055 * i; dp = [3.9, 4.35, 4.5, 4.4, 4.1, 3.6, 3.1, 2.5, 1.9][i] * rng.uniform(0.95, 1.04)
    for s in (1, -1):
        j = rng.uniform(-0.06, 0.06); pts = [(0.25 * s, y, z - 0.05), (1.15 * k * s, y + 0.10, z - 0.35), (1.86 * k * s, y + 0.25 + j, z - 0.32 * dp), (1.82 * k * s, y + 0.42 + j, z - 0.62 * dp), (1.18 * k * s, y + 0.55 + j, z - 0.88 * dp), (0.45 * k * s, y + 0.50 + j, z - 1.0 * dp)]
        T = np.linspace(0, 5, 21); from_pts = np.array(pts); q = np.stack([np.interp(T, range(6), from_pts[:, c]) for c in range(3)], 1)
        for _ in range(3): q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
        r = np.interp(T, [0, 1, 3, 4.4, 5], [0.17, 0.185, 0.15, 0.10, 0.03]); ribs.append(tube(q[::2] if DRAFT else q, (r[::2] if DRAFT else r)))
stern = tube([(0, -3.3, 8.6), (0, -2.9, 7.5), (0, -1.8, 6.75), (0, -0.4, 6.35)], [0.30, 0.24, 0.20, 0.08])
ribf = displace(union(union(*ribs), stern, k=0.10), lambda P: 0.03 * noise(P, 3.2, 5)); rb = sculpt('ribs', ribf, (-2.3, -3.8, 5.8), (2.3, 3.4, 12.0), 0.10 if DRAFT else 0.062, MAT, tris=5000 if DRAFT else 10000); parts.append(rb); log('ribs', len(rb.data.vertices))
bind(rb, rig, *capsule_weights(points(rb), [('chest', (0, -3.4, 9), (0, -1.2, 9), 1.4), ('spine2', (0, 0.4, 9.5), (0, 2.6, 9.5), 1.3)], 3.0))

# ── skull: a deer's, with a musk deer's tusks and a jaw in two halves ──
inS = lambda f: (lambda P: f((P - HO) @ HR))
sk = union(ellipsoid((0, -0.55, 0.22), (0.76, 0.95, 0.70)), ellipsoid((0, -1.25, 0.36), (0.74, 0.80, 0.46)), k=0.25); sk = union(sk, tube([(0, -1.45, 0.10), (0, -2.3, -0.02), (0, -3.2, -0.15), (0, -3.95, -0.30)], [0.56, 0.42, 0.29, 0.19]), k=0.22); sk = union(sk, tube([(0, -1.5, 0.62), (0, -2.4, 0.38), (0, -3.15, 0.13), (0, -3.42, 0.02)], [0.20, 0.17, 0.12, 0.05]), k=0.10)
for s in (1, -1):
    fx = norm((0.90 * s, -0.42, 0.12)); FR = frame(fx, (0, 0, 1)); sk = union(sk, ellipsoid((0.60 * s, -1.42, 0.14), (0.36, 0.48, 0.46)), k=0.10); sk = union(sk, torus((0.76 * s, -1.50, 0.15), 0.40, 0.105, FR), k=0.07)
    sk = union(sk, tube([(0.80 * s, -1.10, -0.12), (0.84 * s, -0.70, -0.20), (0.62 * s, -0.25, -0.12)], [0.10, 0.09, 0.12]), tube([(0.70 * s, -1.85, -0.12), (0.50 * s, -2.5, -0.24), (0.34 * s, -3.1, -0.32)], [0.15, 0.15, 0.10]), tube([(0.17 * s, -3.2, -0.16), (0.17 * s, -3.8, -0.26), (0.09 * s, -4.45, -0.42)], [0.13, 0.10, 0.045]), tube([(0.38 * s, -1.85, -0.36), (0.30 * s, -2.5, -0.44), (0.22 * s, -3.1, -0.46)], [0.15, 0.13, 0.10]), cone((0.42 * s, -0.62, 0.78), (0.56 * s, -0.55, 1.18), 0.28, 0.27), torus((0.545 * s, -0.56, 1.13), 0.29, 0.085, frame(norm((0.14 * s, 0.07, 0.4)), (1, 0, 0))), k=0.09)
for s in (1, -1): sk = subtract(sk, ellipsoid((0.80 * s, -1.52, 0.15), (0.34, 0.36, 0.34)), k=0.05); sk = subtract(sk, ellipsoid((0.52 * s, -2.12, 0.13), (0.10, 0.30, 0.09), rot(10, 0, 0)), k=0.05); sk = subtract(sk, ellipsoid((0.70 * s, -0.75, 0.05), (0.13, 0.42, 0.24)), k=0.08)
sk = subtract(sk, ellipsoid((0, -3.62, 0.05), (0.145, 0.56, 0.22), rot(12, 0, 0)), k=0.05); sk = subtract(sk, ellipsoid((0, -2.7, -0.52), (0.17, 1.3, 0.16), rot(5, 0, 0)), k=0.06); teeth = []
for s in (1, -1):
    for i in range(6): u = i / 5; p = V(((0.37 - 0.12 * u) * s, -1.90 - 1.02 * u, -0.46 - 0.06 * u)); teeth.append(cone(p, p + V((0.015 * s, -0.03, -0.20)), 0.085, 0.045))
    teeth.append(tube([(0.25 * s, -3.18, -0.46), (0.30 * s, -3.22, -0.86), (0.29 * s, -3.10, -1.30), (0.25 * s, -2.90, -1.62)], [0.10, 0.085, 0.055, 0.015]))
cracks = lambda P: 0.020 * noise(P, 3.0, 2) + 0.016 * (np.abs(noise(P * V((1, 0.4, 1)), 7.0, 6)) - 0.3)
bb = lambda lo, hi: (np.min([sk2w((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], 0), np.max([sk2w((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], 0))
lo, hi = bb((-1.15, -4.7, -1.75), (1.15, 0.65, 1.35)); skull = sculpt('skull', displace(inS(union(sk, union(*teeth), k=0.04)), cracks), tuple(lo), tuple(hi), 0.055 if DRAFT else 0.036, MAT, tris=6000 if DRAFT else 11000); bind(skull, rig, 'head'); parts.append(skull)
for s, S in ((1, 'L'), (-1, 'R')):
    jw = union(tube([(0.52 * s, -0.50, -0.25), (0.56 * s, -0.62, -0.75), (0.50 * s, -1.05, -1.02), (0.36 * s, -2.1, -0.88), (0.19 * s, -3.3, -0.72), (0.085 * s, -4.05, -0.66)], [0.12, 0.15, 0.17, 0.135, 0.095, 0.075]), ellipsoid((0.55 * s, -0.72, -0.72), (0.09, 0.30, 0.42)), k=0.10); jt = [cone(V(((0.40 - 0.15 * u) * s, -1.75 - 1.05 * u, -0.80 + 0.06 * u)), V(((0.40 - 0.15 * u) * s, -1.78 - 1.05 * u, -0.60 + 0.06 * u)), 0.08, 0.04) for u in np.linspace(0, 1, 6)] + [cone((0.05 * s + 0.055 * s * i, -4.02 + 0.10 * i, -0.62), (0.07 * s + 0.085 * s * i, -4.36 + 0.12 * i, -0.40), 0.055, 0.02) for i in range(3)]
    lo, hi = bb((min(0.0, 0.85 * s), -4.6, -1.35), (max(0.0, 0.85 * s), -0.2, 0.0)); j = sculpt('jaw' + S, displace(inS(union(jw, union(*jt), k=0.035)), cracks), tuple(lo), tuple(hi), 0.055 if DRAFT else 0.036, MAT, tris=1300 if DRAFT else 2000); bind(j, rig, 'jaw' + S); parts.append(j)
log('skull', len(skull.data.vertices))

# ── antlers, and the hooks where the lanterns hang ──
hooks = []; AN = Shells()
def branch(p, d, L, r, depth, s, bend):
    """one tine: wanders, tapers, forks"""
    p = V(p); d = norm(d); n = max(4, int(L / 0.36)); pts, rr = [p.copy()], [r]; up = V((0, 0, 1))
    for i in range(n): d = norm(d + bend * 0.10 + rng.normal(0, 0.085, 3) + up * 0.035); p = p + d * L / n; pts.append(p.copy()); rr.append(max(r * (1 - (i + 1) / n) ** 0.72, 0.022))
    AN.sweep(pts, rr, 7 if r > 0.10 else 5, 0.10, len(AN.v), ridges=3)
    for i in range(1, len(pts)):
        if rr[i] < 0.16 and rng.random() < 0.62: hooks.append((pts[i] - V((0, 0, rr[i])))) 
    if depth > 0:
        k = 3 if depth > 1 else 2
        for j in range(k): i = int(len(pts) * (0.28 + 0.60 * (j + rng.uniform(0.1, 0.6)) / k)); i = min(i, len(pts) - 2); t = norm(pts[i + 1] - pts[i]); o = norm(np.cross(t, rng.normal(0, 1, 3)) + up * 0.75 + V((0.25 * s, -0.12, 0))); branch(pts[i], norm(t * 0.55 + o), L * rng.uniform(0.36, 0.55), rr[i] * 0.72, depth - 1, s, o * 0.5)
for s in (1, -1):
    m = [tuple(sk2w((0.55, -0.55, 1.05))), (1.20, -7.35, 17.55), (2.55, -6.75, 18.15), (3.95, -6.85, 19.15), (5.05, -7.45, 20.5), (5.65, -8.35, 21.9), (5.75, -9.35, 23.1)]; T = np.linspace(0, 6, 25); q = np.stack([np.interp(T, range(7), [p[c] for p in m]) for c in range(3)], 1)
    for _ in range(4): q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
    q[:, 0] *= s; q[3:] += rng.normal(0, 0.06, (22, 3)); r = np.interp(T, [0, 1, 3, 5, 6], [0.33, 0.29, 0.235, 0.13, 0.02]); AN.sweep(q, r, 10, 0.08, 3 + s, ridges=5)
    for at, d, L, rr, dep in ((2, (0.15, -1.0, 0.35), 2.5, 0.17, 1), (6, (0.05, -0.75, 1.0), 2.9, 0.18, 2), (10, (0.10, 0.45, 1.0), 3.1, 0.18, 2), (14, (0.35, -0.55, 1.0), 2.9, 0.16, 2), (17, (0.9, 0.35, 0.7), 2.4, 0.14, 1), (20, (-0.45, 0.30, 1.0), 2.1, 0.12, 1), (4, (0.75, 0.55, 0.45), 1.9, 0.12, 1), (12, (-0.55, -0.35, 1.0), 2.3, 0.13, 2), (22, (0.9, -0.2, 0.8), 1.5, 0.09, 1)): branch(q[at], (d[0] * s, d[1], d[2]), L * rng.uniform(0.9, 1.12), rr, dep, s, V(d) * V((s, 1, 1)) * 0.2)
    for i in range(6, 24):
        if rng.random() < 0.75: hooks.append(q[i] - V((0, 0, r[i])))
ant = AN.make('antlers', MAT); bind(ant, rig, 'head'); parts.append(ant); log('antlers', len(ant.data.vertices), 'hooks', len(hooks))

# ── what it weeps ──
TAR = Shells(); full = inS(union(sk, k=0.0)); tr = np.random.default_rng(11)
for s in (1, -1):
    for y0, dr, z1, w in ((-1.62, 0.62, -1.75, 0.085), (-1.46, 0.22, -1.15, 0.060), (-1.80, 1.05, -1.30, 0.055), (-1.32, 0.10, -1.55, 0.050), (-1.72, 0.85, -0.72, 0.040), (-1.55, 0.40, -0.60, 0.045), (-1.22, -0.05, -0.80, 0.035)):
        zs = np.linspace(-0.12, z1, 16); path = []; hx = None
        for z in zs:
            y = y0 - dr * max(-0.05 - z, 0) ** 0.9 + 0.03 * math.sin(z * 9 + y0 * 20); xs = np.linspace(1.15, 0.05, 45); d = sk(np.stack([xs * s, np.full(45, y), np.full(45, z)], 1)); hit = np.nonzero(d < 0.012)[0]
            if len(hit): hx = xs[hit[0]]
            elif hx is None: continue
            path.append(sk2w((hx * s, y, z)) if len(hit) else path[-1] + V((0, 0, -(zs[0] - zs[1]))))
        if len(path) > 4: n = len(path); TAR.sweep(path, [w * (0.6 + 0.4 * math.sin(i * 1.3 + y0 * 9) ** 2) * (0.35 if i == n - 1 else 1.25 if i == n - 2 else 1) for i in range(n)], 6, 0.12, int(abs(y0) * 100) + s)
    for k in range(5): p = sk2w((0.20 * s + tr.uniform(-0.05, 0.05), -2.2 - k * 0.42, -1.02 + k * 0.05)); L = tr.uniform(0.35, 1.3); TAR.sweep([p + V((0, 0, 0.08)), p - V((0, 0, L * 0.4)), p - V((0, 0, L * 0.8)), p - V((0, 0, L))], [0.05, 0.022, 0.035, 0.01], 5, 0.1, k)
tar = TAR.make('tar', RAG); bind(tar, rig, 'head'); paint(tar, np.tile(lin('#07060a'), (len(tar.data.vertices), 1)), 1.0)

# ── eyes and the light in the ribs ──
def ball(name, c, r, n=2): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=n, radius=1, location=(0, 0, 0)); o = bpy.context.object; o.name = o.data.name = name; o.data.materials.append(GLOW); v = points(o) * V(r) + V(c); o.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
eyes = join([ball('eL', sk2w((0.66, -1.50, 0.15)), (0.21, 0.21, 0.21)), ball('eR', sk2w((-0.66, -1.50, 0.15)), (0.21, 0.21, 0.21))], 'eyes'); bind(eyes, rig, 'head'); heart = ball('heart', (0, -0.5, 9.0), (0.50, 0.50, 0.62), 3); bind(heart, rig, 'heart')

# ── paint: pale bone where it is bare, wet dark where it is not, grief down the face ──
log('ao'); 
aos = sdf.bake_ao(parts, distance=2.2, samples=12 if DRAFT else 48)
BONE, OLD, HIDE, DEEP, HOOF = lin('#d3cabb'), lin('#85767a'), lin('#2e2a38'), lin('#14111b'), lin('#1c1720')
for o in parts:
    P, Nn, ao = points(o), normals(o), aos[o.name]; n1, n2 = fbm(P, 0.8, 3, 21), noise(P, 3.4, 31)
    if o.name == 'body':
        c = mixc(np.tile(DEEP, (len(P), 1)), HIDE, 0.5 + 0.9 * n1 + 0.35 * Nn[:, 2]); fib = np.abs(noise(P * V((1, 0.25, 0.6)), 3.6, 77)); c = mixc(c, lin('#5d5058'), smooth01(0.10, 0.0, fib) * 0.55 * smooth01(-0.3, 0.3, n1)); low = smooth01(5.6, 5.1, P[:, 2] + n1 * 1.4); up = np.interp(P[:, 1], yy, zz); nk = smooth01(0.16, 0.34, P[:, 2] - up) * (P[:, 1] <= -3.6); bn = smooth01(0.11, 0.0, BONY(P) + n2 * 0.03); b = np.maximum(np.maximum(low * 0.95, bn), nk * 0.9); c = mixc(c, mixc(np.tile(OLD, (len(P), 1)), BONE, 0.45 + 0.8 * n1), b); c = mixc(c, HOOF, smooth01(1.0, 0.75, P[:, 2] + n2 * 0.12))
    elif o.name in ('jawL', 'jawR'): c = mixc(np.tile(OLD, (len(P), 1)), BONE, 0.45 + n1 * 0.9)
    elif o.name == 'skull':
        c = mixc(np.tile(OLD, (len(P), 1)), BONE, 0.66 + n1 * 0.8); Q = (P - HO) @ HR; x = np.abs(Q[:, 0]); sock = np.exp(-(((x - 0.74) / 0.30) ** 2 + ((Q[:, 1] + 1.52) / 0.30) ** 2 + ((Q[:, 2] - 0.15) / 0.29) ** 2)); c = mixc(c, DEEP * 0.5, sock * 2.2); nose = np.exp(-((Q[:, 0] / 0.15) ** 2 + ((Q[:, 1] + 3.62) / 0.5) ** 2 + ((Q[:, 2] - 0.0) / 0.2) ** 2)); c = mixc(c, DEEP, nose * 1.4); run = np.zeros(len(P))
        for y0, w, end, dr in ((-1.62, 0.085, -0.85, 0.55), (-1.44, 0.055, -0.45, 0.20), (-1.80, 0.060, -0.60, 0.95), (-1.30, 0.045, -0.25, 0.05)): line = y0 - dr * np.maximum(0.05 - Q[:, 2], 0) + 0.035 * np.sin(Q[:, 2] * 13 + y0 * 30); run = np.maximum(run, np.exp(-((Q[:, 1] - line) / w) ** 2) * smooth01(0.10, -0.05, Q[:, 2]) * smooth01(end, end + 0.35, Q[:, 2]) * (x > 0.22))
        c = mixc(c, DEEP * 0.45, run * 1.5); c = mixc(c, lin('#e8dfca'), smooth01(-0.62, -0.95, Q[:, 2]) * 0.8)
    elif o.name == 'ribs': c = mixc(np.tile(OLD, (len(P), 1)), BONE, 0.40 + n1 * 0.9 + 0.25 * smooth01(10.5, 7.5, P[:, 2])); c = mixc(c, HIDE, smooth01(9.9, 10.9, P[:, 2] + n1))
    else: r = np.linalg.norm(P - V((0, -7.5, 16)), axis=1); c = mixc(np.tile(lin('#4b4148'), (len(P), 1)), lin('#a59c95'), smooth01(1.0, 8.5, r + n1 * 3)); c = mixc(c, lin('#2b242c'), smooth01(0.1, -0.3, n2) * 0.45)
    paint(o, c, 0.30 + 0.70 * ao ** 0.9)
rags = [tar]
def ragcolor(o, dn, top=3.0): u = dn / top; paint(o, mixc(np.tile(lin('#1d1925'), (len(dn), 1)), lin('#4a414e'), u * 0.75 + 0.35 * noise(points(o), 2.0, 5)), 0.50 + 0.50 * np.clip(u, 0, 1))
for i, (par, p, L, w, side, dr) in enumerate(RAGS):
    ps = [V(q) for q in RP[i]]; ps[0] = ps[0] + V((0, 0, 0.25)); sd = norm(side); ou = np.cross(sd, (0, 0, 1)); ou = ou * (1 if ou[0] * p[0] >= 0 else -1)
    for j, (ln, wd, off, dep) in enumerate(((1.0, 0.62, 0.0, 0.0), (0.72, 0.42, 0.75, 0.07), (0.84, 0.36, -0.80, 0.10), (0.5, 0.5, 0.2, 0.16))):
        o, dn = rag(f'rag{i}_{j}', ps, w * wd, side, RAG, seed=i * 7 + j, length=ln, shift=sd * w * off + ou * dep); W = np.zeros((len(dn), 3))
        for v, d in enumerate(dn): k = min(int(d), 2); f = d - k; W[v, k] += 1; W[v, max(k - 1, 0)] += (1 - f) * 0.6
        W /= W.sum(1, keepdims=True); bind(o, rig, [f'rag{i}_{k}' for k in range(3)], W); ragcolor(o, dn); rags.append(o)
for s, S in ((1, 'L'), (-1, 'R')):
    for n, pts in (('f', FL), ('h', HL)):
        a, b = V(mx(pts[1], s)), V(mx(pts[2], s))
        for k in range(9):
            g = k / 9 * 6.283 + s; c = a * 0.42 + b * 0.58; d = V((math.cos(g), math.sin(g), 0)); L = 0.7 + 0.9 * ((k * 0.37 + pts[1][1]) % 1); o, dn = rag(f'cuff{n}{S}{k}', [c + d * 0.26 + V((0, 0, 0.45)), c + d * 0.42, c + d * 0.47 - V((0, 0, L * 0.6)), c + d * 0.40 - V((0, 0, L))], 0.24, np.cross(d, (0, 0, 1)), RAG, seg=4, seed=k * 3 + (s > 0), k=2, jag=0.5); bind(o, rig, f'{n}1{S}'); ragcolor(o, dn); rags.append(o)
rags = join(rags, 'rags'); merged = join(parts, 'mourner')
for o in (rags, merged): o.data.validate(); o.data.color_attributes.active_color = o.data.color_attributes['Color']; o.data.color_attributes.render_color_index = list(o.data.color_attributes.keys()).index('Color')
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'}; log('triangles', tris)
hk = [h for h in hooks if h[2] > 16.4]; rng.shuffle(hk); sel = []
for h in hk:
    if all(np.linalg.norm(h - g) > 0.50 for g in sel): sel.append(h)
hd = V(SP['head']); info = dict(hooks=[[round(float(h[k] - hd[k]), 3) for k in range(3)] for h in sel[:140]], rags=[[f'rag{i}_{k}' for k in range(3)] for i in range(len(RAGS))], height=23)
log('hooks kept', len(info['hooks']))
rig.ob['rest'] = json.dumps({k: [None if v['parent'] is None else v['parent'], [float(x) for x in v['p']]] for k, v in rig.b.items()}); rig.ob['order'] = json.dumps(rig.order); rig.ob['info'] = json.dumps(info); rig.ob['legs'] = json.dumps(dict(f=FL, h=HL))
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend')); export(OUT, 30, info)
