"""The old world's stonework, all of it about the sun; and the flowers. Sculpted with signed distance fields.
   blender -b --factory-startup -P monuments.py -- <out.glb> <piece...>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from giant import *
A = sys.argv[sys.argv.index('--') + 1:]; OUT, WHO = A[0], A[1:]; reset(); MAT = material('stone'); DONE = []
pi = math.pi; plane = sdf.plane; cyl = sdf.cylinder; rev = sdf.revolve; Zup = np.eye(3)
FRONT = frame((0, -1, 0), (1, 0, 0))  # local z looks out of the front, local x is right
def chips(f, amp=0.05, fr=1.1, seed=1, fine=0.012):
    """weather: broad wear, a few bites out of the edges, fine grain"""
    return lambda P: f(P) + amp * np.maximum(noise(P, fr, seed) - 0.28, 0) * 1.6 + fine * noise(P, fr * 5, seed + 3) + amp * 0.25 * noise(P, fr * 0.5, seed + 7)
def courses(f, h=0.62, w=1.3, depth=0.035, groove=0.05):
    """block joints cut into a wall facing the front/back"""
    def g(P):
        row = np.floor(P[:, 2] / h); z = np.abs((P[:, 2] / h) % 1 - 0.5); x = np.abs(((P[:, 0] + (row % 2) * w * 0.5) / w) % 1 - 0.5); jz = smooth01(0.5 - groove / h, 0.5, z); jx = smooth01(0.5 - groove / w, 0.5, x); return f(P) + depth * np.maximum(jz, jx)
    return g
def rays(n, r0, r1, w0, w1, t, c=(0, 0, 0), R=None, wavy=0.0, a0=0.0, arc=2 * pi):
    """a sunburst: n blades between two radii, lying in local xy"""
    def f(P):
        q = (P - V(c)) @ (R if R is not None else Zup); r = np.hypot(q[:, 0], q[:, 1]); a = np.arctan2(q[:, 1], q[:, 0]) - a0; k = 2 * pi / n; a = (a + k / 2) % k - k / 2; a = a + wavy * np.sin((r - r0) * 7 / (r1 - r0)) / np.maximum(r, 0.1); u = np.clip((r - r0) / (r1 - r0), 0, 1); hw = w0 + (w1 - w0) * u; d = np.maximum(np.abs(np.sin(a)) * r - hw, np.maximum(r0 - r, r - r1)); d = np.maximum(d, np.where(np.cos(a) > 0, d, 1)); return np.maximum(d, np.abs(q[:, 2]) - t)
    return f
def piece(name, f, lo, hi, step, tris, col, ao=1.2, gold=None, project=2):
    o = sculpt(name, f, lo, hi, step, MAT, tris=tris, project=project); DONE.append((o, col, ao, gold)); log(name, len(o.data.vertices)); return o
STONE = ('#6f675e', '#b9ad9a', '#e6dcc8'); GOLD = lin('#d59a2f'); DARK = ('#17161c', '#34313b', '#5d5660')
def sph(p, r): return sphere(p, r)
def column(h, broken=0, seed=1):
    fl = lambda th, z: 1 - 0.055 * np.maximum(0, np.cos(th * 14)) ** 0.7
    shaft = rev([(0.60, 0.75), (0.565, h * 0.4), (0.50, h - 1.0)], rmod=fl); f = union(shaft, cyl((0, 0, 0.18), 0.86, 0.18, 0.05), cyl((0, 0, 0.45), 0.74, 0.12, 0.05), torus((0, 0, 0.66), 0.60, 0.11), k=0.03)
    if not broken: f = union(f, cyl((0, 0, h - 0.95), 0.60, 0.07, 0.03), rev([(0.52, h - 0.9), (0.62, h - 0.55), (0.92, h - 0.24)]), box((0, 0, h - 0.10), (0.95, 0.95, 0.13), 0.03), k=0.04); f = union(f, *[rays(9, 0.18, 0.46, 0.05, 0.015, 0.05, (math.sin(a) * 0.80, -math.cos(a) * 0.80, h - 0.48), frame((math.sin(a), -math.cos(a), -0.35), (math.cos(a), math.sin(a), 0))) for a in (0, pi / 2, pi, -pi / 2)], *[sph((math.sin(a) * 0.80, -math.cos(a) * 0.80, h - 0.48), 0.17) for a in (0, pi / 2, pi, -pi / 2)])
    else: f = intersect(f, lambda P: P[:, 2] - (h + 0.9 * noise(P * V((1, 1, 0)), 1.5, seed) + P[:, 0] * 0.55), k=0.03)
    return chips(f, 0.07 if broken else 0.045, 1.3, seed)
B = {}
def reg(f): B[f.__name__] = f; return f
@reg
def pillar(): piece('pillar', column(9.0), (-1.1, -1.1, 0), (1.1, 1.1, 9.1), 0.055, 3600, STONE, 0.8, lambda P: (P[:, 2] > 8.1) & (np.hypot(P[:, 0], P[:, 1]) > 0.70) & (P[:, 2] < 8.85))
@reg
def pillarB(): piece('pillarB', column(5.0, 1, 4), (-1.1, -1.1, 0), (1.1, 1.1, 7.2), 0.055, 2600, STONE, 0.8); piece('pillarC', column(2.2, 1, 9), (-1.1, -1.1, 0), (1.1, 1.1, 4.0), 0.055, 1500, STONE, 0.8)
@reg
def drum():
    f = chips(intersect(cyl((0, 0, 0.56), 0.56, 1.3, 0.03, frame((0, 1, 0))), lambda P: P[:, 1] - 1.0 - 0.5 * noise(P * V((1, 0, 1)), 1.6, 3)), 0.07, 1.4, 6); piece('drum', f, (-0.7, -1.4, -0.05), (0.7, 1.5, 1.25), 0.045, 900, STONE)
@reg
def gate():
    """the arch at the top of the stair"""
    W, H = 4.2, 8.2; pier = lambda s: union(box((s * (W + 1.35), 0, H / 2), (1.35, 1.25, H / 2), 0.05), box((s * (W + 1.35), 0, 0.5), (1.65, 1.55, 0.5), 0.06), box((s * (W + 1.35), 0, H - 0.2), (1.62, 1.5, 0.22), 0.05), k=0.02); arch = lambda P: np.maximum(np.maximum(np.abs(np.hypot(P[:, 0], P[:, 2] - H) - (W + 1.0)) - 1.05, np.abs(P[:, 1]) - 1.1), H - 0.05 - P[:, 2])
    def vous(P): a = np.arctan2(P[:, 2] - H, P[:, 0]); k = pi / 17; return arch(P) + 0.05 * smooth01(0.42, 0.5, np.abs((a / k) % 1 - 0.5))
    f = union(courses(pier(1), 0.68, 1.35), courses(pier(-1), 0.68, 1.35), vous, box((0, 0, H + W + 2.55), (3.0, 1.2, 0.35), 0.05), k=0.02); top = H + W + 1.0
    f = union(f, cyl((0, -1.25, top), 1.15, 0.28, 0.08, FRONT), rays(20, 1.0, 2.35, 0.13, 0.03, 0.16, (0, -1.22, top), FRONT, 0.05), torus((0, -1.45, top), 0.92, 0.09, FRONT), torus((0, -1.45, top), 0.45, 0.05, FRONT), k=0.02); f = union(f, *[rays(12, 0.42, 0.95, 0.07, 0.02, 0.07, (s * (W + 1.35), -1.27, 5.6), FRONT) for s in (1, -1)], *[cyl((s * (W + 1.35), -1.24, 5.6), 0.40, 0.14, 0.05, FRONT) for s in (1, -1)])
    piece('gate', chips(f, 0.05, 0.9, 2), (-7.3, -1.9, -0.05), (7.3, 1.7, 15.4), 0.10, 9000, STONE, 1.6, lambda P: (P[:, 1] < -1.22) & ((np.hypot(P[:, 0], P[:, 2] - top) < 2.4) | (np.hypot(np.abs(P[:, 0]) - W - 1.35, P[:, 2] - 5.6) < 0.98)))
@reg
def statue():
    """a pilgrim, hooded, holding a bowl of light over their head"""
    robe = rev([(0.98, 0.5), (0.74, 1.4), (0.52, 2.5), (0.60, 3.1), (0.42, 3.55)], depth=0.82, rmod=lambda th, z: 1 + (0.055 * np.sin(th * 11 + z * 0.6) + 0.03 * np.sin(th * 5 + 1.3)) * smooth01(3.3, 0.8, z)); hood = subtract(union(ellipsoid((0, 0.02, 3.92), (0.36, 0.40, 0.44)), cone((0, 0.05, 4.05), (0, 0.42, 4.28), 0.28, 0.06), k=0.12), ellipsoid((0, -0.36, 3.86), (0.21, 0.28, 0.29)), k=0.05); face = ellipsoid((0, -0.10, 3.86), (0.185, 0.22, 0.26)); f = union(robe, hood, k=0.16); f = union(f, face, k=0.03)
    for s in (1, -1): f = union(f, tube([(0.46 * s, 0.02, 3.30), (0.80 * s, -0.22, 3.72), (0.46 * s, -0.34, 4.62)], [0.24, 0.24, 0.11]), rev([(0.36, 0), (0.24, 0.6), (0.16, 1.0)], (0.66 * s, -0.26, 3.45), 0.8), k=0.12)
    bowl = subtract(ellipsoid((0, -0.34, 5.05), (0.66, 0.66, 0.46)), union(ellipsoid((0, -0.34, 5.12), (0.56, 0.56, 0.38)), box((0, -0.34, 5.6), (1, 1, 0.5))), k=0.03); f = union(f, bowl, torus((0, -0.34, 5.10), 0.62, 0.05), k=0.03); f = union(f, box((0, 0, 0.26), (1.15, 1.05, 0.26), 0.05), box((0, 0, 0.56), (1.0, 0.92, 0.08), 0.03), k=0.02); piece('statue', chips(f, 0.04, 1.5, 3, 0.008), (-1.25, -1.3, -0.02), (1.25, 1.2, 5.6), 0.05, 5200, STONE, 0.8, lambda P: (P[:, 2] > 5.0) & (np.hypot(P[:, 0], P[:, 1] + 0.34) > 0.55))
@reg
def rail():
    f = union(box((0, 0, 0.12), (1.5, 0.22, 0.12), 0.03), box((0, 0, 0.98), (1.5, 0.24, 0.10), 0.04), box((-1.4, 0, 0.55), (0.18, 0.25, 0.60), 0.03), *[rev([(0.10, 0.24), (0.135, 0.42), (0.065, 0.62), (0.10, 0.88)], (x, 0, 0)) for x in (-0.95, -0.50, -0.05, 0.40, 0.85, 1.28)], k=0.02); piece('rail', chips(f, 0.03, 1.8, 5, 0.006), (-1.65, -0.35, -0.02), (1.55, 0.35, 1.25), 0.034, 1700, STONE, 0.4)
@reg
def lamp():
    """a vigil lamp: a brass sun-ring on a stone post with a bowl for the fire in the middle of it"""
    f = union(cyl((0, 0, 0.14), 0.52, 0.14, 0.04), cyl((0, 0, 0.36), 0.36, 0.10, 0.04), rev([(0.22, 0.4), (0.15, 0.95), (0.19, 1.35)], rmod=lambda th, z: 1 + 0.04 * np.cos(th * 8)), cyl((0, 0, 1.40), 0.25, 0.06, 0.02), k=0.03); br = union(torus((0, 0, 2.12), 0.56, 0.050, FRONT), rays(16, 0.58, 0.80, 0.045, 0.012, 0.022, (0, 0, 2.12), FRONT), rev([(0.06, 1.42), (0.09, 1.60), (0.27, 1.78), (0.31, 1.92)]), k=0.02); br = subtract(br, ellipsoid((0, 0, 1.96), (0.27, 0.27, 0.16)), k=0.01); br = union(br, tube([(-0.30, 0, 1.86), (-0.55, 0, 2.05)], [0.03, 0.03]), tube([(0.30, 0, 1.86), (0.55, 0, 2.05)], [0.03, 0.03])); piece('lamp', union(chips(f, 0.03, 2.2, 4, 0.006), br), (-0.95, -0.6, -0.02), (0.95, 0.6, 3.05), 0.027, 3000, STONE, 0.5, lambda P: P[:, 2] > 1.47)
@reg
def cradle():
    """where the sun was moored: one great broken ring with rays, standing in the summit"""
    R0 = 9.5; f = lambda P: np.maximum(np.hypot(np.hypot(P[:, 0], P[:, 2]) - R0, 0 * P[:, 1]) - 0.75, np.abs(P[:, 1]) - 0.62); f = union(f, torus((0, 0, 0), R0, 0.80, FRONT), k=0.25); rr = [rays(28, R0 + 0.4, R0 + 3.0, 0.42, 0.06, 0.24, (0, 0, 0), FRONT, 0.10), torus((0, -0.62, 0), R0, 0.16, FRONT), torus((0, 0.62, 0), R0, 0.16, FRONT)]; f = union(f, *rr, k=0.05); gap = lambda P: 0.55 - np.abs(np.arctan2(P[:, 0], P[:, 2]) + 0.06 * noise(P, 0.7, 5)) * 1.0
    piece('cradle', chips(intersect(f, lambda P: (gap(P)) * 6, k=0.1), 0.08, 0.6, 2), (-13.2, -1.2, -13.2), (13.2, 1.2, 11), 0.17, 9000, STONE, 1.8, lambda P: (np.abs(P[:, 1]) > 0.60) | (np.hypot(P[:, 0], P[:, 2]) > R0 + 0.85))
@reg
def disc():
    """the summit floor: a sun carved in it, thirty metres across"""
    def f(P):
        r = np.hypot(P[:, 0], P[:, 1]); a = np.arctan2(P[:, 1], P[:, 0]); d = np.maximum(r - 15.0, np.abs(P[:, 2] + 0.45) - 0.45); g = np.zeros(len(P))
        for rr, w in ((3.4, 0.10), (3.9, 0.05), (9.4, 0.10), (10.0, 0.05), (14.2, 0.10)): g = np.maximum(g, smooth01(w, w * 0.4, np.abs(r - rr)))
        k = 2 * pi / 24; aa = np.abs((a / k) % 1 - 0.5) * 2; g = np.maximum(g, smooth01(0.10, 0.04, np.abs(aa - np.clip((r - 3.9) / 5.5, 0, 1)) * r * k * 0.5) * (r > 3.9) * (r < 9.4)); k2 = 2 * pi / 32; g = np.maximum(g, smooth01(0.07, 0.03, np.abs(((a / k2) % 1) - 0.5) * r * k2) * (r > 10) * (r < 14.2)); return d + 0.10 * g * (P[:, 2] > -0.3) + 0.02 * noise(P, 0.8, 2) + 0.05 * np.maximum(noise(P, 0.35, 9) - 0.3, 0)
    def gold(P): r = np.hypot(P[:, 0], P[:, 1]); a = np.arctan2(P[:, 1], P[:, 0]); k = 2 * pi / 24; aa = np.abs((a / k) % 1 - 0.5) * 2; return (P[:, 2] > -0.25) & (((r < 9.4) & (r > 3.9) & (np.abs(aa - np.clip((r - 3.9) / 5.5, 0, 1)) * r * k * 0.5 < 0.16)) | (np.abs(r - 3.65) < 0.30) | (np.abs(r - 9.7) < 0.32))
    piece('disc', f, (-15.2, -15.2, -1.0), (15.2, 15.2, 0.1), 0.115, 26000, STONE, 0.6, gold)
@reg
def rubble():
    for i, (sx, sy, sz) in enumerate(((1.1, 0.8, 0.6), (0.7, 0.9, 0.5), (0.45, 0.4, 0.35), (1.9, 1.3, 0.9))):
        rs = np.random.default_rng(i + 3); cuts = [plane(V(norm(rs.normal(0, 1, 3))) * V((sx, sy, sz)) * rs.uniform(0.62, 0.9), norm(rs.normal(0, 1, 3) * V((1, 1, 1)))) for _ in range(0)]; f = box((0, 0, sz * 0.8), (sx, sy, sz), 0.05, rot(rs.uniform(-9, 9), rs.uniform(-9, 9), 0)); 
        for _ in range(5): d = norm(rs.normal(0, 1, 3)); f = intersect(f, plane(V((0, 0, sz * 0.8)) + d * V((sx, sy, sz)) * rs.uniform(0.85, 1.2), d), k=0.03)
        piece(f'rubble{i}', chips(f, 0.06, 1.7 / sx, i), (-sx * 1.3, -sy * 1.4, -0.5), (sx * 1.3, sy * 1.4, sz * 2.4), max(sx, sy) * 0.055, 420, STONE, 0.6)
@reg
def cliff():
    """a standing slab of mountain, used by the dozen"""
    for i, (w, d, h) in enumerate(((5.5, 3.6, 13), (7.5, 4.5, 9), (4.2, 3.2, 18))):
        rs = np.random.default_rng(i + 20); f = union(*[box((rs.uniform(-0.45, 0.45) * w, rs.uniform(-0.3, 0.3) * d, h * k), (w * rs.uniform(0.35, 0.6), d * rs.uniform(0.4, 0.62), h * k), 0.25, rot(rs.uniform(-5, 5), rs.uniform(-6, 6), rs.uniform(-28, 28))) for k in (0.5, 0.42, 0.34, 0.27, 0.2, 0.14)], k=0.35); g = lambda P, f=f, i=i: f(P) + 0.32 * noise(P * V((1, 1, 0.35)), 0.42, i) + 0.16 * np.abs(noise(P * V((1, 1, 0.5)), 1.1, i + 5)) + 0.05 * noise(P, 3.0, i + 9)
        piece(f'cliff{i}', g, (-w * 1.25, -d * 1.4, -0.3), (w * 1.25, d * 1.4, h * 1.08), 0.24, 1900, ('#4a4652', '#77707a', '#a59c9f'), 2.5)
@reg
def bridge():
    """twelve metres of stone bridge, four wide, on an arch"""
    def f(P):
        deck = box((0, 0, -0.35), (6.0, 2.5, 0.35), 0.04)(P); body = np.maximum(np.maximum(np.abs(P[:, 0]) - 6.0, np.abs(P[:, 1]) - 2.15), np.maximum(P[:, 2] + 0.4, -4.2 - P[:, 2])); hole = np.maximum(np.hypot(P[:, 0], (P[:, 2] + 6.3) * 1.0) - 5.0, -99); b = np.maximum(body, -hole); return np.minimum(deck, b)
    g = lambda P: courses(f, 0.55, 1.2, 0.03)(P) + 0.03 * smooth01(0.45, 0.5, np.abs((P[:, 0] / 1.0) % 1 - 0.5)) * (P[:, 2] > -0.05); piece('bridge', chips(g, 0.05, 1.0, 8), (-6.1, -2.7, -4.3), (6.1, 2.7, 0.1), 0.095, 3600, STONE, 1.2)
@reg
def hearth():
    """the Great Hearth: a bowl the size of a house"""
    f = subtract(ellipsoid((0, 0, 4.6), (7.0, 7.0, 4.6)), union(ellipsoid((0, 0, 5.4), (6.35, 6.35, 4.5)), box((0, 0, 9), (9, 9, 3.4)))); f = union(f, torus((0, 0, 5.55), 6.95, 0.42), k=0.12); f = union(f, *[rays(24, 6.9, 8.6, 0.42, 0.10, 0.20, (0, 0, 5.55), None, 0.12)], cyl((0, 0, 0.35), 4.6, 0.35, 0.08), rev([(3.3, 0.6), (2.5, 1.3), (3.1, 2.0)]), k=0.10); f = union(f, *[cyl((math.sin(a) * 6.45, -math.cos(a) * 6.45, 3.55), 0.55, 0.16, 0.05, frame((math.sin(a), -math.cos(a), -0.55), (math.cos(a), math.sin(a), 0))) for a in np.arange(12) * pi / 6]); piece('hearth', chips(f, 0.06, 0.8, 2), (-8.8, -8.8, -0.05), (8.8, 8.8, 6.4), 0.13, 11000, ('#2b2118', '#6e4d26', '#c08a3a'), 2.0)
@reg
def boat():
    def hull(P): u = P[:, 1] / 2.3; w = 0.72 * np.sqrt(np.clip(1 - np.abs(u) ** 2.6, 0, 1)); z0 = 0.10 + 0.34 * np.abs(u) ** 2.4; q = (P[:, 2] - z0) / 0.55; ww = w * np.sqrt(np.clip(q, 0, 1)) ; return np.maximum(np.maximum(np.abs(P[:, 0]) - ww, z0 - P[:, 2]), P[:, 2] - 0.62 - 0.30 * np.abs(u) ** 2.4) * 0.8
    f = subtract(hull, lambda P: hull(P * V((1.12, 1.05, 1)) - V((0, 0, 0.07)))); f = union(f, *[box((0, y, 0.50), (0.60 * math.sqrt(1 - (abs(y) / 2.3) ** 2.6), 0.13, 0.025), 0.01) for y in (-0.95, 0.1, 1.05)]); g = lambda P: f(P) + 0.010 * smooth01(0.36, 0.5, np.abs((P[:, 2] / 0.13) % 1 - 0.5)); piece('boat', g, (-0.9, -2.45, 0), (0.9, 2.45, 1.05), 0.028, 2600, ('#1d130d', '#4a3524', '#7d6044'), 0.5)
def flower(name, dead, seed):
    rs = np.random.default_rng(seed); H = 2.05 * rs.uniform(0.92, 1.08); S_ = Shells(); tilt = -0.25 if not dead else -1.05; pts = [(0, 0, 0), (0.03, 0.02, H * 0.35), (-0.02, 0.03, H * 0.7), (0, 0.0, H * 0.93), (0, -0.10 if not dead else -0.16, H * (1.0 if not dead else 0.985)), (0, -0.20 if not dead else -0.30, H * (1.02 if not dead else 0.93))]; T = np.linspace(0, 5, 14); P = np.stack([np.interp(T, range(6), [p[c] for p in pts]) for c in range(3)], 1); P[1:-1] += rs.normal(0, 0.012, (12, 3)); S_.sweep(P, np.linspace(0.042, 0.026, 14), 6, 0.15, seed); hd = P[-1]; nrm = norm((0, -math.cos(tilt), -math.sin(tilt) * (1 if not dead else -1) * (1 if not dead else 1))) if not dead else norm((0, -0.72, -0.70)); FR = frame(nrm, (1, 0, 0)); st = S_.make(name + '_stem', MAT); ob = [st]; cols = [np.tile(lin('#4d7a2c' if not dead else '#5d5960'), (len(st.data.vertices), 1))]
    # head: a dome of seeds, then two rings of petals, each a curved strip
    hv, hf = [], []; R0 = 0.17
    for i in range(6):
        r = R0 * i / 5
        for j in range(16): a = 2 * pi * j / 16; hv.append(hd + FR @ V((math.cos(a) * r, math.sin(a) * r, 0.045 * (1 - (i / 5) ** 2) - (0.03 if i == 5 else 0) + 0.006 * ((i + j) % 2))))
    for i in range(5):
        for j in range(16): k = (j + 1) % 16; hf.append((i * 16 + j, (i + 1) * 16 + j, (i + 1) * 16 + k, i * 16 + k))
    o = mesh(name + '_seed', hv, hf, MAT); ob.append(o); rr = np.repeat(np.arange(6) / 5, 16); cols.append(mixc(np.tile(lin('#2a1609' if not dead else '#2f2c33'), (96, 1)), lin('#7a4a16' if not dead else '#59545c'), rr))
    pv, pf, pc = [], [], []
    for ring, (n, L, z) in enumerate(((17, 0.30, 0.0), (14, 0.25, 0.022)) if not dead else ((11, 0.24, 0.0), (6, 0.19, 0.02))):
        for j in range(n):
            a = 2 * pi * (j + 0.5 * ring) / n + rs.normal(0, 0.05); l = L * rs.uniform(0.85, 1.1); droop = rs.uniform(-0.05, 0.10) if not dead else rs.uniform(0.25, 0.8); b = len(pv); d = V((math.cos(a), math.sin(a), 0)); s = V((-math.sin(a), math.cos(a), 0))
            for k in range(5): u = k / 4; w = 0.052 * math.sin(pi * (0.16 + 0.84 * u) ** 0.8) * (1 if u < 1 else 0) + 0.002; zz = z - droop * u * u * l * 1.6 + 0.02 * math.sin(u * 3); rr_ = 0.15 + l * u * (1 - 0.25 * droop * u); pv += [hd + FR @ (d * rr_ + s * w + V((0, 0, zz))), hd + FR @ (d * rr_ + V((0, 0, zz - 0.012))), hd + FR @ (d * rr_ - s * w + V((0, 0, zz)))]; pc += [mixc(lin('#e08a0c' if not dead else '#57525a')[None], lin('#ffd23a' if not dead else '#8d868c'), [u])[0]] * 3
            for k in range(4): q = b + k * 3; pf += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
    o = mesh(name + '_pet', pv, pf, MAT); ob.append(o); cols.append(np.array(pc))
    lv, lf, lc = [], [], []
    for j, (h, a, L) in enumerate(((0.42, 0.5, 0.42), (0.55, 2.7, 0.46), (0.70, 4.6, 0.36), (0.30, 3.6, 0.40))):
        c = V((0, 0.02, H * h)); d = V((math.cos(a), math.sin(a), 0)); s = V((-math.sin(a), math.cos(a), 0)); b = len(lv)
        for k in range(5): u = k / 4; w = 0.155 * math.sin(pi * (0.10 + 0.90 * u) ** 0.75) * (1 if u < 1 else 0.02) * (1 if not dead else 0.6); z = (0.16 * math.sin(u * 2.2) - 0.12 * u * u) if not dead else (0.05 * u - 0.55 * u * u); r = L * u * (1 if not dead else 0.62); lv += [c + d * r + s * w + V((0, 0, z * L * 2.2 + 0.02)), c + d * r + V((0, 0, z * L * 2.2)), c + d * r - s * w + V((0, 0, z * L * 2.2 + 0.02))]; lc += [mixc(lin('#3f6b22' if not dead else '#4c484f')[None], lin('#7fae3a' if not dead else '#726c73'), [u])[0]] * 3
        for k in range(4): q = b + k * 3; lf += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
    o = mesh(name + '_leaf', lv, lf, MAT); ob.append(o); cols.append(np.array(lc))
    for o, c in zip(ob, cols): paint(o, c, np.ones(len(c)))
    o = join(ob, name); o.data.validate(); o.data.color_attributes.active_color = o.data.color_attributes['Color']; DONE.append((o, None, 0, None))
@reg
def sunflower(): flower('sunflower', False, 1); flower('sunflowerDead', True, 2); flower('sunflowerDead2', True, 5)
for w in WHO: B[w]()
objs = [o for o, c, _, _ in DONE if c]; from mathutils import Matrix
for i, (o, col, ao, gold) in enumerate(DONE):
    if col is None: continue
    others = [q for q in bpy.context.scene.objects if q.type == 'MESH' and q is not o]
    for q in others: q.hide_render = True
    o.hide_render = False; a = sdf.bake_ao([o], distance=ao, samples=20)[o.name]; P, Nn = points(o), normals(o); n1, n2 = fbm(P, 0.55, 3, 3), noise(P, 2.6, 8); a0, b0, c0 = (lin(x) for x in col); c = mixc(np.tile(a0, (len(P), 1)), b0, 0.55 + n1 * 1.1 + 0.25 * Nn[:, 2]); c = mixc(c, c0, 0.45 * smooth01(0.55, 1.0, a) + 0.5 * n1 + 0.15 * n2); c = c * (0.55 + 0.45 * a)[:, None]
    if gold is not None: c = mixc(c, GOLD * 0.85, gold(P) * (0.72 + 0.5 * n1))
    paint(o, c, 0.25 + 0.75 * a); o.data.color_attributes.active_color = o.data.color_attributes['Color']
for o in bpy.context.scene.objects: o.hide_render = False
for o in bpy.context.scene.objects:  # the exporter takes the colours the *render* index points at
    if o.type == 'MESH' and 'Color' in o.data.color_attributes: at = o.data.color_attributes; at.active_color = at['Color']; at.render_color_index = list(at.keys()).index('Color')
print({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o, *_ in DONE}); kw = dict(filepath=OUT, export_format='GLB', export_animations=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_normals=True, export_texcoords=False, export_materials='EXPORT', export_yup=True)
ok = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); log('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
