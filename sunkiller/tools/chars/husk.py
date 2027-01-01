"""husk.py <skeleton.json> <out.glb>   A HUSK: what is left standing when the Hush has had everything else out of somebody.
Three metres tall, on the same bones as everybody in the game (T-pose), so it can use all their motion."""
import sys, json, numpy as np, math
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import charlib as c; from charlib import Skel, Part, unit, write_char
from skimage.measure import marching_cubes; import fast_simplification; from PIL import Image
J = json.load(open(sys.argv[1])); sk = Skel()
for n, (x, y, z, par) in J.items(): sk.add(n, par, (x, y, z))
P = {n: sk.p(n) for n in sk.names}; rng = np.random.default_rng(4); st = 0.0115; lo, hi = np.array([-1.92, -0.02, -0.42]), np.array([1.92, 3.36, 0.62]); dim = np.ceil((hi - lo) / st).astype(int); G = np.full(dim, 1.0, np.float32); BN = np.full(dim, 1.0, np.float32); ax = [lo[i] + np.arange(dim[i]) * st for i in range(3)]
V = lambda *a: np.array(a, float); m = lambda p, s: V(p[0] * s, p[1], p[2])
def put(f, a, b, k, bone=False, cut=False):
    """blend one shape into the grid, only where it can matter"""
    i0 = np.clip(((a - 3 * k - 0.05 - lo) / st).astype(int), 0, dim); i1 = np.clip(((b + 3 * k + 0.05 - lo) / st).astype(int) + 1, 0, dim); s = tuple(slice(p, q) for p, q in zip(i0, i1))
    if min(np.subtract(i1, i0)) <= 0: return
    X = np.stack(np.meshgrid(*[ax[i][s[i]] for i in range(3)], indexing='ij'), -1); d = f(X).astype(np.float32); g = G[s]
    if cut: h = np.clip(0.5 - 0.5 * (g + d) / k, 0, 1); G[s] = g * (1 - h) + (-d) * h + k * h * (1 - h); return
    h = np.clip(0.5 + 0.5 * (g - d) / k, 0, 1); G[s] = g * (1 - h) + d * h - k * h * (1 - h)
    if bone: BN[s] = np.minimum(BN[s], d)
def seg(a, b, ra, rb, k=0.03, **o):
    a, b = V(*a), V(*b); ab = b - a; L = max(ab @ ab, 1e-9)
    def f(X): q = X - a; t = np.clip((q @ ab) / L, 0, 1); return np.linalg.norm(q - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
    r = max(ra, rb); put(f, np.minimum(a, b) - r, np.maximum(a, b) + r, k, **o)
def path(pts, rr, k=0.02, **o): [seg(pts[i], pts[i + 1], rr[i], rr[i + 1], k, **o) for i in range(len(pts) - 1)]
def ell(p, r, k=0.03, rx=0.0, rz=0.0, **o):
    p, r = V(*p), V(*r); cx, sx, cz, sz = math.cos(rx), math.sin(rx), math.cos(rz), math.sin(rz); R = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    def f(X): q = (X - p) @ R / r; n = np.linalg.norm(q, axis=-1); return (n - 1) * n / np.maximum(np.linalg.norm(q / r, axis=-1), 1e-6)
    put(f, p - r.max(), p + r.max(), k, **o)
hp, sp, ch, uc, nk, hd = (P[k] for k in ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head'))
# trunk: hollow belly, barrel of ribs, a spine that has started to leave
ell(hp + V(0, 0.00, 0.0), (0.155, 0.115, 0.105), 0.03); path([hp + V(0, 0.05, -0.02), sp + V(0, 0, -0.035), ch + V(0, 0, -0.045), uc + V(0, 0, -0.05), nk + V(0, 0, -0.03)], [0.088, 0.068, 0.082, 0.115, 0.075], 0.05); ell(uc + V(0, -0.02, 0.0), (0.185, 0.215, 0.118), 0.05); ell(uc + V(0, 0.12, -0.03), (0.215, 0.10, 0.10), 0.05); ell(ch + V(0, -0.02, 0.10), (0.15, 0.11, 0.075), 0.04, cut=True)
for s in (1, -1):
    ell(hp + V(0.105 * s, 0.045, 0.02), (0.030, 0.085, 0.085), 0.02, rz=0.35 * s, bone=True); ell(hp + V(0.06 * s, -0.10, 0.0), (0.095, 0.10, 0.09), 0.04)
    for i in range(7):
        y = uc[1] + 0.135 - i * 0.052; w = [0.135, 0.17, 0.188, 0.195, 0.188, 0.172, 0.145][i]; path([V(0.02 * s, y + 0.03, -0.125), V(w * 0.75 * s, y + 0.02, -0.09), V(w * s, y - 0.02, 0.01), V(w * 0.80 * s, y - 0.055, 0.105), V(0.035 * s, y - 0.055 - i * 0.004, 0.135 - i * 0.004)] if i < 5 else [V(0.02 * s, y + 0.03, -0.12), V(w * 0.8 * s, y + 0.01, -0.08), V(w * s, y - 0.04, 0.02), V(w * 0.86 * s, y - 0.085, 0.085)], [0.013, 0.015, 0.015, 0.013, 0.010][: 5 if i < 5 else 4], 0.010, bone=True)
seg(uc + V(0, 0.09, 0.135), ch + V(0, 0.0, 0.125), 0.020, 0.008, 0.015, bone=True)
for i in range(13): t = i / 12; q = hp * (1 - t) + (nk + V(0, 0.02, 0)) * t; L = 0.05 + 0.13 * math.exp(-((t - 0.72) / 0.2) ** 2) + rng.uniform(-0.01, 0.02); seg(q + V(0, 0, -0.10 - 0.02 * math.sin(t * 3)), q + V(rng.uniform(-0.015, 0.015), 0.03 + L * 0.35, -0.13 - L), 0.021, 0.004, 0.015, bone=True)
# neck, and a head that has forgotten its face: brow, no eyes where eyes should be, a mouth that goes the wrong way
path([nk + V(0, -0.02, -0.02), nk + V(0, 0.09, 0.005), hd + V(0, 0.02, 0.01)], [0.068, 0.046, 0.050], 0.03); [seg(nk + V(0.05 * s, -0.03, 0.03), hd + V(0.035 * s, 0.03, 0.0), 0.014, 0.011, 0.014) for s in (1, -1)]
ell(hd + V(0, 0.155, 0.005), (0.088, 0.135, 0.108), 0.03, bone=True); ell(hd + V(0, 0.055, 0.062), (0.056, 0.105, 0.062), 0.03, bone=True); ell(hd + V(0, -0.055, 0.075), (0.032, 0.070, 0.040), 0.025, bone=True); ell(hd + V(0, 0.165, 0.092), (0.075, 0.022, 0.030), 0.02, bone=True)
for s in (1, -1): ell(hd + V(0.040 * s, 0.112, 0.108), (0.027, 0.034, 0.034), 0.012, cut=True); path([hd + V(0.066 * s, 0.07, 0.07), hd + V(0.072 * s, 0.09, 0.02), hd + V(0.066 * s, 0.10, -0.04)], [0.016, 0.014, 0.018], 0.014, bone=True); path([hd + V(0.052 * s, 0.24, 0.02), hd + V(0.095 * s, 0.33, -0.015), hd + V(0.115 * s, 0.44, 0.025), hd + V(0.095 * s, 0.53, 0.075)], [0.024, 0.018, 0.012, 0.003], 0.015, bone=True); path([hd + V(0.078 * s, 0.17, -0.04), hd + V(0.15 * s, 0.24, -0.09), hd + V(0.185 * s, 0.34, -0.075)], [0.020, 0.012, 0.003], 0.014, bone=True)
ell(hd + V(0, -0.012, 0.128), (0.0115, 0.105, 0.05), 0.008, cut=True)
for i in range(7):
    for s in (1, -1): y = 0.070 - i * 0.026; seg(hd + V(0.017 * s, y, 0.118 - abs(i - 2) * 0.004), hd + V(-0.002 * s, y - 0.006, 0.128 - abs(i - 2) * 0.004), 0.0058, 0.0016, 0.003, bone=True)
fing = ['thumb', 'index', 'middle', 'ring', 'little']
for s, S in ((1, 'L'), (-1, 'R')):
    sh, ua, la, h = (P[k + S] for k in ('shoulder', 'upperArm', 'lowerArm', 'hand')); path([sh + V(0.02 * s, 0.03, -0.02), (sh + ua) / 2 + V(0, 0.055, -0.01), ua + V(0, 0.02, 0)], [0.045, 0.040, 0.062], 0.03); ell(ua + V(0.01 * s, 0.035, -0.005), (0.085, 0.048, 0.070), 0.025, bone=True); seg(ua + V(0.03 * s, 0.06, -0.02), ua + V(0.055 * s, 0.17, -0.09), 0.025, 0.004, 0.02, bone=True); seg(ua + V(-0.06 * s, 0.06, -0.03), ua + V(-0.055 * s, 0.14, -0.10), 0.02, 0.004, 0.02, bone=True)
    path([ua, ua * 0.6 + la * 0.4 + V(0, 0.008, -0.004), la], [0.058, 0.043, 0.036], 0.03); ell(la + V(0, 0, -0.012), (0.045, 0.040, 0.043), 0.015, bone=True); seg(la + V(0, 0, -0.03), la + V(-0.05 * s, 0.01, -0.135), 0.022, 0.003, 0.018, bone=True); path([la, la * 0.65 + h * 0.35, la * 0.2 + h * 0.8, h], [0.036, 0.046, 0.027, 0.028], 0.025); path([la * 0.55 + h * 0.45 + V(0, 0.034, 0.0), la * 0.15 + h * 0.85 + V(0, 0.026, 0)], [0.012, 0.014], 0.010, bone=True)
    ell(h + V(0.075 * s, 0, 0.012), (0.085, 0.022, 0.058), 0.02)
    for i, f in enumerate(fing): a, b, d = (P[f + str(k) + S] for k in (1, 2, 3)); e = unit(d - b); L = [0.15, 0.24, 0.29, 0.25, 0.19][i]; path([h + (a - h) * 0.35, a, b, d], [0.018, 0.0185, 0.0155, 0.0145], 0.012); path([d - e * 0.02, d + e * L * 0.5 + V(0, 0.012, 0), d + e * L + V(0, -0.02, 0)], [0.016, 0.0125, 0.0022], 0.008, bone=True); [ell(q, (0.021, 0.019, 0.019), 0.006, bone=True) for q in (a, b)]
    ul, ll, ft, to = (P[k + S] for k in ('upperLeg', 'lowerLeg', 'foot', 'toes')); path([ul + V(-0.02 * s, 0.02, 0), ul * 0.62 + ll * 0.38 + V(0, 0, 0.012), ll + V(0, 0.05, 0)], [0.090, 0.064, 0.045], 0.04); ell(ll + V(0, 0.01, 0.022), (0.048, 0.062, 0.045), 0.018, bone=True); path([ll, ll * 0.68 + ft * 0.32 + V(0, 0, -0.022), ll * 0.2 + ft * 0.8, ft], [0.046, 0.052, 0.029, 0.034], 0.03); path([ll + V(0, -0.05, 0.036), ft + V(0, 0.12, 0.052)], [0.013, 0.012], 0.010, bone=True); seg(ft + V(0, 0, -0.02), ft + V(0, -0.115, -0.085), 0.034, 0.028, 0.02); path([ft + V(0, -0.02, 0.01), to + V(0, 0.035, -0.06), to + V(0, 0, 0.02)], [0.038, 0.036, 0.034], 0.025)
    for j in (-1, 0, 1): a = to + V(0.033 * j, -0.02, 0.02); path([a, a + V(0.012 * j, 0.012, 0.09), a + V(0.018 * j, -0.050, 0.17)], [0.022, 0.017, 0.003], 0.010, bone=True)
X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); fib = np.sin(X[:, 0] * 61 + np.sin(X[:, 1] * 23) * 2) * np.sin(X[:, 1] * 37 + X[:, 2] * 41) * 0.0022 + np.sin(X[:, 0] * 19 + X[:, 2] * 33) * np.sin(X[:, 1] * 11) * 0.003; G += fib.reshape(dim).astype(np.float32)
v, f, _, _ = marching_cubes(G, 0.0, spacing=(st,) * 3); v = v + lo; f = f[:, ::-1]
import trimesh
tm = trimesh.Trimesh(v, f, process=True); cc = sorted(tm.split(only_watertight=False), key=lambda q: -len(q.faces)); tm = cc[0]; v, f = fast_simplification.simplify(tm.vertices.astype(np.float32), tm.faces.astype(np.int32), target_count=13500, agg=4); tm = trimesh.Trimesh(v, f, process=True); trimesh.repair.fix_normals(tm); v, f = np.asarray(tm.vertices), np.asarray(tm.faces)
B = []; add = lambda n, a, b, r: B.append((sk.i(n), V(*a), V(*b), r)); add('hips', hp - V(0, 0.08, 0), hp + V(0, 0.08, 0), 0.15); add('spine', sp, ch, 0.10); add('chest', ch, uc, 0.13); add('upperChest', uc, nk, 0.20); add('upperChest', uc + V(0.12, 0.1, 0), uc + V(-0.12, 0.1, 0), 0.12); add('neck', nk, hd, 0.07); add('head', hd + V(0, 0.02, 0.02), hd + V(0, 0.5, 0), 0.14); add('head', hd + V(0, -0.1, 0.08), hd + V(0, 0.1, 0.05), 0.08)
for S in 'LR':
    add('shoulder' + S, P['shoulder' + S], P['upperArm' + S], 0.07); add('upperArm' + S, P['upperArm' + S], P['lowerArm' + S], 0.07); add('lowerArm' + S, P['lowerArm' + S], P['hand' + S], 0.06); add('hand' + S, P['hand' + S], P['middle1' + S], 0.06); add('upperLeg' + S, P['upperLeg' + S], P['lowerLeg' + S], 0.10); add('lowerLeg' + S, P['lowerLeg' + S], P['foot' + S], 0.07); add('foot' + S, P['foot' + S], P['toes' + S], 0.06); add('toes' + S, P['toes' + S], P['toes' + S] + V(0, 0, 0.15), 0.06)
    for n in fing: a, b, d = (P[n + str(k) + S] for k in (1, 2, 3)); e = unit(d - b); add(n + '1' + S, a, b, 0.02); add(n + '2' + S, b, d, 0.02); add(n + '3' + S, d, d + e * 0.3, 0.02)
D = np.stack([np.linalg.norm(v - a - np.clip(((v - a) @ (b - a)) / max((b - a) @ (b - a), 1e-9), 0, 1)[:, None] * (b - a), axis=1) / r for _, a, b, r in B], 1); W = 1 / np.maximum(D, 0.05) ** 5; ids = np.array([b[0] for b in B]); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); w[w < 0.03] = 0; w /= w.sum(1, keepdims=True); jn = ids[o]
body = Part('body', v, f, np.zeros((len(v), 2)), jn, w); c.bake_ao([body], rays=40, dist=0.35, floor=0.25); ao = body.C[:, 3].copy(); lin = lambda h: c.hexc(h) ** 2.2; ix = np.clip(((v - lo) / st).round().astype(int), 0, dim - 1); bn = np.clip(1 - (BN[ix[:, 0], ix[:, 1], ix[:, 2]] - 0.002) / 0.012, 0, 1); n1 = c.fbm(v * 5.0, 4) - 0.5; n2 = c.fbm(v * 19.0, 3) - 0.5
HIDE, DEEP, BONE, OLD = lin('#322d3d'), lin('#15121d'), lin('#d6cdbf'), lin('#85767a'); col = c.mixc(DEEP, HIDE, np.clip(0.5 + n1 * 1.6 + body.N[:, 1] * 0.25, 0, 1)); col = c.mixc(col, c.mixc(OLD, BONE, np.clip(0.62 + n1 * 1.6 + n2, 0, 1)), bn * 0.92); far = np.clip((np.abs(v[:, 0]) - 1.35) / 0.35, 0, 1); col = c.mixc(col, DEEP * 0.7, far * 0.55); mouth = np.exp(-((v[:, 0] / 0.016) ** 2)) * (v[:, 2] > hd[2] + 0.07) * (np.abs(v[:, 1] - hd[1] + 0.012) < 0.105); col = c.mixc(col, DEEP * 0.3, np.clip(mouth * 1.4, 0, 1)); drip = np.clip(np.sin(v[:, 0] * 90) * 0.5 + 0.5, 0, 1) * (v[:, 1] < hd[1] + 0.10) * (v[:, 1] > hd[1] - 0.1) * (v[:, 2] > hd[2] + 0.04) * (np.abs(np.abs(v[:, 0]) - 0.04) < 0.022); col = c.mixc(col, DEEP * 0.5, drip * 0.85); body.C = np.concatenate([col, ao[:, None]], 1)
def ball(p, r): s = trimesh.creation.icosphere(2, r); q = np.asarray(s.vertices) + p; return Part('eyes', q, np.asarray(s.faces), np.zeros((len(q), 2)), np.tile([sk.i('head'), 0, 0, 0], (len(q), 1)), np.tile([1.0, 0, 0, 0], (len(q), 1)))
eyes = [ball(hd + V(0.040, 0.112, 0.098), 0.020), ball(hd + V(-0.040, 0.112, 0.098), 0.020)]; white = Image.new('RGB', (4, 4), (255, 255, 255)); n = write_char(sys.argv[2], sk, [('body', [body], 'body'), ('eyes', eyes, 'body')], {'body': white}, dict(height=3.1)); print('husk', len(f), 'triangles', n // 1024, 'KB', 'bone', round(bn.mean(), 2))
