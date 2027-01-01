"""Rocks for the game, from scanned ones (Poly Haven, CC0). A scan is all pits and crumbs; a stylised rock is a few big planes with
clean edges between them. So each scan is closed at the back (or doubled, so it can stand free), its small unevenness is ironed out
while real edges stay sharp, and what is left is kept in as few triangles as it needs. Then light and dark are painted in.
   python tools/fx/rocks.py <folder of .npz scans> public/world/rocks.glb [only,these] [--sheet out.png]
The scans are arrays v, t in Blender axes (z up)."""
import sys, os, time, json, struct, heapq
import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree
from scipy import ndimage as nd
from skimage.measure import marching_cubes
import fast_simplification as fs, trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
A = [a for a in sys.argv[1:]]; SHEET = A.pop(A.index('--sheet') + 1) if '--sheet' in A else None; A = [a for a in A if a != '--sheet']; SRC, OUT = A[0], A[1]; ONLY = A[2].split(',') if len(A) > 2 else None
V = lambda *a: np.array(a, float); T0 = time.time()
def say(*a): print(f'{time.time() - T0:6.1f}s', *a, flush=True)
def rot(yaw=0, pitch=0, roll=0):
    a, b, c = np.radians([yaw, pitch, roll]); Z = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); X = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]]); Y = np.array([[np.cos(c), 0, np.sin(c)], [0, 1, 0], [-np.sin(c), 0, np.cos(c)]]); return Z @ X @ Y
def noise(P, f=1.0, seed=0):
    """smooth value noise, about -1..1"""
    q = P * f + V(seed * 7.13, seed * 3.7, seed * 5.9); i = np.floor(q).astype(np.int64); u = q - i; u = u * u * u * (u * (u * 6 - 15) + 10); r = np.zeros(len(P))
    for k in range(8):
        d = V(k & 1, k >> 1 & 1, k >> 2 & 1).astype(np.int64); h = (i + d) @ np.array([374761393, 668265263, 2147483647 // 7]); h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff; w = np.prod(np.where(d, u, 1 - u), axis=1); r += w * (h % 65536 / 32768.0 - 1)
    return r
class Scan:
    """a scanned surface, asked "how far, and on which side?" """
    def __init__(s, name, scale=1.0, R=np.eye(3), n=170000, at=(0, 0, 0)):
        d = np.load(f'{SRC}/{name}.npz'); v, t = d['v'].astype(float), d['t']; v = v @ R.T * scale + V(*at); m = trimesh.Trimesh(v, t, process=True); s.lo, s.hi = m.bounds; rng = np.random.default_rng(1); a = m.area_faces; f = rng.choice(len(a), n, p=a / a.sum()); u = rng.random((n, 2)); w = u.sum(1) > 1; u[w] = 1 - u[w]; T = m.triangles[f]; s.p = T[:, 0] + u[:, :1] * (T[:, 1] - T[:, 0]) + u[:, 1:] * (T[:, 2] - T[:, 0]); s.n = m.face_normals[f]; s.tree = cKDTree(s.p); s.mesh = m
    def __call__(s, P, k=7):
        d, i = s.tree.query(P, k=k, workers=4); w = 1 / (d + 1e-3); q = P[:, None] - s.p[i]; side = (w * np.einsum('ijk,ijk->ij', q, s.n[i])).sum(1); return np.where(side >= 0, 1, -1) * d[:, 0]
def outline(scan, step=0.12, down=True):
    """the shape a scan covers, seen from the front: distance to its edge, negative inside"""
    lo = scan.lo - 1; n = np.ceil((scan.hi - scan.lo + 2) / step).astype(int); I = ((scan.p - lo) / step).astype(int); G = np.zeros((n[0], n[2]), bool); G[I[:, 0], I[:, 2]] = True; G = nd.binary_fill_holes(nd.binary_closing(G, iterations=3)); G = np.flip(np.maximum.accumulate(np.flip(G, 1), 1), 1) if down else G; D = (nd.distance_transform_edt(~G) - nd.distance_transform_edt(G)) * step; D = nd.gaussian_filter(D, 1.2)
    return lambda P: nd.map_coordinates(D, [(P[:, 0] - lo[0]) / step - 0.5, (P[:, 2] - lo[2]) / step - 0.5], order=1, mode='nearest')
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k); smax = lambda a, b, k: -smin(-a, -b, k)
def ball(P, c, r): q = (P - V(*c)) / V(*r); l = np.linalg.norm(q, axis=1); return (l - 1) * min(r)
def solid(f, lo, hi, step, drop=0.06):
    lo, hi = V(*lo) - step * 2, V(*hi) + step * 2; n = np.ceil((hi - lo) / step).astype(int) + 1; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * step for i in range(3)], indexing='ij'), -1).reshape(-1, 3); F = f(g).reshape(n); F[[0, -1]] = np.maximum(F[[0, -1]], step); F[:, [0, -1]] = np.maximum(F[:, [0, -1]], step); F[:, :, [0, -1]] = np.maximum(F[:, :, [0, -1]], step)
    v, t, _, _ = marching_cubes(F, 0, spacing=(step,) * 3); v = v + lo; m = trimesh.Trimesh(v, t[:, ::-1], process=True); parts = m.split(only_watertight=False); big = max(len(p.faces) for p in parts); m = trimesh.util.concatenate([p for p in parts if len(p.faces) > big * drop]); m = m if m.volume > 0 else trimesh.Trimesh(m.vertices, m.faces[:, ::-1], process=False); return np.array(m.vertices), np.array(m.faces)
def few(v, t, n):
    if len(t) <= n: return v, t
    a, b = fs.simplify(v.astype(np.float32), t.astype(np.int32), target_count=int(n), agg=5); m = trimesh.Trimesh(a.astype(float), b, process=True); m.update_faces(m.nondegenerate_faces()); m.remove_unreferenced_vertices(); return np.array(m.vertices), np.array(m.faces)
@njit(cache=True)
def _filter(c, a, n0, ip, ix, ss, sc, it):
    n = n0.copy(); F = len(c)
    for _ in range(it):
        o = np.empty_like(n)
        for i in range(F):
            s0 = s1 = s2 = 0.0
            for q in range(ip[i], ip[i + 1]):
                j = ix[q]; d = (c[i, 0] - c[j, 0]) ** 2 + (c[i, 1] - c[j, 1]) ** 2 + (c[i, 2] - c[j, 2]) ** 2; e = (n[i, 0] - n[j, 0]) ** 2 + (n[i, 1] - n[j, 1]) ** 2 + (n[i, 2] - n[j, 2]) ** 2; w = a[j] * np.exp(-d / (2 * sc * sc) - e / (2 * ss * ss)); s0 += w * n[j, 0]; s1 += w * n[j, 1]; s2 += w * n[j, 2]
            l = np.sqrt(s0 * s0 + s1 * s1 + s2 * s2)
            if l > 1e-12: o[i, 0] = s0 / l; o[i, 1] = s1 / l; o[i, 2] = s2 / l
            else: o[i] = n[i]
        n = o
    return n
def planes(v, t, ss=0.36, it=26, reach=2.2, passes=2, fit=24):
    """irons a surface into planes: slopes average with their neighbours unless there is an edge between them"""
    for _ in range(passes):
        m = trimesh.Trimesh(v, t, process=False); c, a, n = m.triangles_center, m.area_faces, np.array(m.face_normals); e = np.median(m.edges_unique_length); tree = cKDTree(c); L = tree.query_ball_point(c, e * reach, workers=4, return_sorted=False); ip = np.r_[0, np.cumsum([len(l) for l in L])]; ix = np.concatenate([np.array(l) for l in L]); N = _filter(c, a, n, ip, ix.astype(np.int64), ss, e * reach * 0.6, it)
        vf = [[] for _ in range(len(v))]
        I = t.reshape(-1); Fi = np.repeat(np.arange(len(t)), 3); cnt = np.bincount(I, minlength=len(v)).astype(float); v = v.copy(); v0 = v.copy()
        for _k in range(fit):
            c = v[t].mean(1); d = np.einsum('ij,ij->i', c[Fi] - v[I], N[Fi])[:, None] * N[Fi]; g = np.zeros_like(v); np.add.at(g, I, d); v = v + g / np.maximum(cnt, 1)[:, None]
        lim = e * 2.6; q = v - v0; l = np.linalg.norm(q, axis=1, keepdims=True); v = v0 + q * np.minimum(1, lim / np.maximum(l, 1e-9))
    return v, t
@njit(cache=True)
def _grow(nb, n, c, a, seeds, pn):
    """every triangle joins the plane it fits best, planes growing outwards from their seeds"""
    F = len(n); lab = -np.ones(F, np.int64); import_h = [(0.0, 0, 0)]; import_h.pop(); h = import_h
    for r in range(len(seeds)): lab[seeds[r]] = r
    for r in range(len(seeds)):
        f = seeds[r]
        for q in range(3):
            j = nb[f, q]
            if j >= 0: heapq.heappush(h, (a[j] * ((n[j, 0] - pn[r, 0]) ** 2 + (n[j, 1] - pn[r, 1]) ** 2 + (n[j, 2] - pn[r, 2]) ** 2), j, r))
    while h:
        e, f, r = heapq.heappop(h)
        if lab[f] >= 0: continue
        lab[f] = r
        for q in range(3):
            j = nb[f, q]
            if j >= 0 and lab[j] < 0: heapq.heappush(h, (a[j] * ((n[j, 0] - pn[r, 0]) ** 2 + (n[j, 1] - pn[r, 1]) ** 2 + (n[j, 2] - pn[r, 2]) ** 2), j, r))
    return lab
def chisel(v, t, k, keep=0.12, it=14, seed=5):
    """cuts a surface into about k flat planes (variational shape approximation) and moves every point onto the planes it touches; `keep` = how much of its own relief stays"""
    m = trimesh.Trimesh(v, t, process=False); n, a, c = np.array(m.face_normals), np.array(m.area_faces), np.array(m.triangles_center); F = len(t); nb = -np.ones((F, 3), np.int64); fill = np.zeros(F, int)
    for i, j in m.face_adjacency:
        if fill[i] < 3: nb[i, fill[i]] = j; fill[i] += 1
        if fill[j] < 3: nb[j, fill[j]] = i; fill[j] += 1
    rng = np.random.default_rng(seed); seeds = [int(rng.integers(F))]; d = np.linalg.norm(c - c[seeds[0]], axis=1)
    while len(seeds) < k: seeds.append(int(d.argmax())); d = np.minimum(d, np.linalg.norm(c - c[seeds[-1]], axis=1))
    seeds = np.array(seeds); pn = n[seeds].copy()
    for q in range(it):
        lab = _grow(nb, n, c, a, seeds, pn); lab[lab < 0] = 0; s = np.zeros((k, 3)); np.add.at(s, lab, n * a[:, None]); pn = s / np.maximum(np.linalg.norm(s, axis=1), 1e-9)[:, None]; e = a * ((n - pn[lab]) ** 2).sum(1) / a + 0.02 * np.linalg.norm(c - _mean(c, a, lab, k)[lab], axis=1) ** 2 / a.sum() * k; o = np.lexsort((e, lab)); first = np.r_[True, lab[o][1:] != lab[o][:-1]]; ns = seeds.copy(); ns[lab[o][first]] = o[first]
        if (ns == seeds).all(): break
        seeds = ns
    pc = _mean(c, a, lab, k); touch = {}
    I = t.reshape(-1); L = np.repeat(lab, 3); u = np.unique(np.c_[I, L], axis=0); M = np.tile(np.eye(3) * 0.03, (len(v), 1, 1)); r = np.zeros((len(v), 3)); N = pn[u[:, 1]]; D = np.einsum('ij,ij->i', N, pc[u[:, 1]] - v[u[:, 0]]); np.add.at(M, u[:, 0], N[:, :, None] * N[:, None, :]); np.add.at(r, u[:, 0], N * D[:, None]); x = np.linalg.solve(M, r[:, :, None])[:, :, 0]; e = np.median(m.edges_unique_length); l = np.linalg.norm(x, axis=1, keepdims=True); x = x * np.minimum(1, e * 5 / np.maximum(l, 1e-9)) * (1 - keep)
    for _ in range(14): # a triangle that turned over goes back half the way
        w = v + x; q = np.cross(w[t[:, 1]] - w[t[:, 0]], w[t[:, 2]] - w[t[:, 0]]); q /= np.maximum(np.linalg.norm(q, axis=1), 1e-12)[:, None]; bad = (q * n).sum(1) < 0.45
        if not bad.any(): break
        x[np.unique(t[bad])] *= 0.5
    return v + x, t
def _mean(c, a, lab, k): s = np.zeros((k, 3)); w = np.zeros(k); np.add.at(s, lab, c * a[:, None]); np.add.at(w, lab, a); return s / np.maximum(w, 1e-12)[:, None]
def creases(v, t, deg=34):
    """corner by corner: the slope is shared across soft bends, not across edges"""
    m = trimesh.Trimesh(v, t, process=False); fn, a = np.array(m.face_normals), np.array(m.area_faces); ang = np.array(m.face_angles); cos = np.cos(np.radians(deg)); vf = [[] for _ in range(len(v))]
    for f, tri in enumerate(t):
        for k in range(3): vf[tri[k]].append((f, k))
    P, Nn, Ix, seen = [], [], np.zeros_like(t), {}
    for i, L in enumerate(vf):
        F = np.array([x[0] for x in L]); W = np.array([a[f] * ang[f, k] for f, k in L]); G = fn[F]; near = (G @ G.T) > cos
        for q, (f, k) in enumerate(L):
            s = (near[q] * W) @ G; s /= max(np.linalg.norm(s), 1e-9); key = (i, *np.round(s * 24).astype(int)); j = seen.get(key)
            if j is None: j = seen[key] = len(P); P.append(v[i]); Nn.append(s)
            Ix[f, k] = j
    return np.array(P), np.array(Nn), Ix
def shade(P, Nn, v, t, far, n=72):
    """how much of the open sky each corner sees"""
    R = RayMeshIntersector(trimesh.Trimesh(v, t, process=False)); rng = np.random.default_rng(3); o = np.zeros(len(P)); O = P + Nn * far * 0.012
    for _ in range(n): d = rng.normal(size=(len(P), 3)); d /= np.linalg.norm(d, axis=1)[:, None]; d += Nn; d /= np.linalg.norm(d, axis=1)[:, None]; _i, r, loc = R.intersects_id(O, d, multiple_hits=False, return_locations=True); h = np.ones(len(P)); h[r] = np.clip(np.linalg.norm(loc - O[r], axis=1) / far, 0, 1) ** 0.7; o += h
    return o / n
lin = lambda h: np.array([((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))])
s01 = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
DONE = {}
def finish(name, v, t, tris, col, far, deg=34, top=0.35, tone=None):
    v, t = few(v, t, tris); P, Nn, Ix = creases(v, t, deg); a = shade(P, Nn, v, t, far); a0, b0, c0 = (lin(c) for c in col); k = np.clip(0.55 + noise(P, 0.9 / far, 3) * 0.35 + 0.22 * Nn[:, 2], 0, 1)[:, None]; c = a0 + (b0 - a0) * k; k = np.clip(0.55 * s01(0.6, 1.0, a) * s01(-0.2, 0.7, Nn[:, 2]) + top * s01(0.45, 0.85, Nn[:, 2]) + 0.16 * noise(P, 2.2 / far, 8), 0, 1)[:, None]; c = c + (c0 - c) * k; c = c * (0.58 + 0.42 * a)[:, None]; c = c if tone is None else c * tone(P, Nn); DONE[name] = (P, Nn, np.c_[np.clip(c, 0, 1), 0.25 + 0.75 * a], Ix); say(name, len(t), 'triangles', len(P), 'points', np.round(P.min(0), 1), np.round(P.max(0), 1))
LAND = ('#35333d', '#6b6769', '#93908e'); PALE = ('#6f675e', '#b9ad9a', '#e6dcc8'); BARK = ('#1b1a1a', '#343230', '#4a4744')
B = {}
def reg(f): B[f.__name__] = f; return f

# ── rock faces: a scanned front, and the same front turned round as the back, so it can stand against the sky ──
def crag(name, scan, scale, R, thick, step, tris, lo=None, hi=None, cut=None, back=(1.0, 0.0), mid=16000, k=110, foot=0.0, soft=(0.30, 10, 1)):
    f = Scan(scan, scale, R); a, b = f.lo.copy(), f.hi.copy(); edge = outline(f); y0 = a[1]; W = b[0] - a[0]; H = b[2] - a[2]
    def g(P):
        q = P - V(0, y0, a[2]); front = f(P); M = V(-1, -1, 1); r = P * M + V(a[0] + b[0], 2 * y0 + thick, 0); r[:, 2] = r[:, 2] * back[0] + back[1]; d = smax(front, f(r), 0.25); d = smax(d, edge(P), 0.3); d = smax(d, edge(r), 0.3)
        return np.maximum(d, cut(P)) if cut else d
    L, U = V(a[0], y0, a[2] - foot), V(b[0], y0 + thick, b[2])
    if lo is not None: L = np.maximum(L, V(*lo))
    if hi is not None: U = np.minimum(U, V(*hi))
    v, t = solid(g, L, U, step); say(name, 'solid', len(t)); v, t = few(v, t, mid); v, t = planes(v, t, soft[0], soft[1], passes=soft[2]); v, t = chisel(v, t, k); c = (v.min(0) + v.max(0)) / 2; v = v - V(c[0], c[1], v[:, 2].min() + 0.35 * scale); finish(name, v, t, tris, LAND, 0.16 * H + 0.5, 22)
S3 = lambda x, y, z: np.diag([x, y, z]).astype(float)
@reg
def crag0(): crag('crag0', 'drone_rock_01', 1.7, S3(1, 1, 1.35), 8.4, 0.17, 1400, k=100)
# the tall ones are piles of single boulders at giant size, grown together where they meet
R1, R4, R5, R7, R11, R3 = 'rock_moss_set_01_rock01', 'rock_moss_set_01_rock04', 'rock_moss_set_01_rock05', 'rock_moss_set_02_rock07', 'rock_moss_set_02_rock11', 'rock_moss_set_01_rock03'
def pile(name, parts, step, tris, k, mid=14000, melt=0.22, floor=0.0):
    """parts: (scan, (sx, sy, sz), (yaw, pitch, roll), (x, y, z))"""
    F = [Scan(n, 1.0, rot(*r) @ S3(*sc), 60000, at) for n, sc, r, at in parts]; lo = np.min([f.lo for f in F], 0); hi = np.max([f.hi for f in F], 0); lo[2] = floor
    def g(P):
        d = np.full(len(P), 9.0)
        for f in F: q = np.all((P > f.lo - 0.8) & (P < f.hi + 0.8), axis=1); e = np.full(len(P), 9.0); e[q] = f(P[q]); d = smin(d, e, melt)
        return d
    v, t = solid(g, lo, hi, step); v, t = few(v, t, mid); v, t = planes(v, t, 0.32, 10, passes=1); v, t = chisel(v, t, k, 0.06); c = (v.min(0) + v.max(0)) / 2; v = v - V(c[0], c[1], floor + 0.5); finish(name, v, t, tris, LAND, 0.16 * (hi[2] - floor) + 0.5, 22)
@reg
def crag1(): pile('crag1', [(R4, (3.0, 2.6, 5.2), (10, 0, 5), (-4.6, 0.3, 3.2)), (R3, (2.9, 1.7, 6.0), (14, 8, -9), (0.6, 0.5, 2.5)), (R4, (2.6, 2.4, 3.6), (200, 0, -6), (5.0, -0.3, 2.0)), (R7, (3.0, 3.0, 2.4), (30, 0, 0), (2.6, -2.2, 0.8)), (R5, (2.6, 2.2, 2.4), (80, 0, 0), (-2.2, -2.4, 0.7))], 0.2, 1500, 95)
@reg
def crag2(): pile('crag2', [(R4, (2.5, 2.3, 7.4), (150, 0, 6), (0, 0, 5.0)), (R4, (1.9, 1.8, 4.2), (20, 4, -8), (2.7, -0.7, 2.6)), (R5, (2.1, 1.7, 2.6), (40, 0, 4), (-2.3, -0.8, 1.2)), (R7, (2.4, 2.4, 1.8), (110, 0, 0), (0.6, -2.4, 0.5))], 0.19, 1200, 78)
@reg
def crag3(): pile('crag3', [(R7, (4.2, 4.0, 3.2), (15, 0, 2), (0, 0, 1.2)), (R1, (2.7, 2.4, 2.6), (100, 0, -4), (-0.6, 0.6, 3.4)), (R5, (2.3, 1.9, 2.4), (60, 0, 5), (1.2, 0.2, 5.0)), (R5, (1.8, 1.7, 2.2), (20, 0, 0), (-4.3, -0.9, 0.9))], 0.19, 1200, 80)
@reg
def crag4(): pile('crag4', [(R3, (3.6, 1.7, 7.6), (6, 12, 10), (-1.4, 0, 3.4)), (R3, (3.0, 1.5, 5.6), (-10, 8, 16), (2.6, -0.9, 2.2)), (R7, (2.6, 2.4, 2.0), (50, 0, 0), (-3.8, -1.4, 0.6)), (R1, (1.7, 1.5, 1.7), (0, 0, 0), (0.8, -2.6, 0.5))], 0.19, 1200, 70)
# ── boulders and loose stones ──
def rock(name, scan, scale, tris, k, R=np.eye(3), sink=0.0, res=34, col=LAND, soft=(0.34, 8, 1), deg=22, keep=0.08):
    f = Scan(scan, scale, R, 60000); size = (f.hi - f.lo).max(); v, t = solid(f, f.lo, f.hi, size / res); v, t = few(v, t, 5000); v, t = planes(v, t, soft[0], soft[1], passes=soft[2]); v, t = chisel(v, t, k, keep); c = (v.min(0) + v.max(0)) / 2; v = v - V(c[0], c[1], c[2] if sink == 0.5 else v[:, 2].min() + sink * size); finish(name, v, t, tris, col, size * 0.22, deg)
@reg
def boulders():
    for i, (n, sc, k, tr, sk) in enumerate((('rock_moss_set_01_rock01', 1.0, 34, 420, 0.10), ('rock_moss_set_01_rock04', 1.25, 30, 380, 0.08), ('rock_moss_set_02_rock11', 1.3, 30, 380, 0.08), ('rock_moss_set_01_rock05', 0.95, 32, 400, 0.10), ('rock_moss_set_02_rock07', 1.0, 28, 340, 0.10))): rock(f'boulder{i}', n, sc, tr, k, sink=sk)
@reg
def stones():
    for i, n in enumerate(('rock_moss_set_02_rock08', 'rock_moss_set_02_rock10', 'rock_moss_set_02_rock12', 'rock_moss_set_02_rock09')): rock(f'stone{i}', n, 0.62, 110, 15, sink=0.10, res=24)
@reg
def shards():
    """what flies when stone breaks: about one metre across, turned about their middle"""
    for i, (n, z) in enumerate((('rock_moss_set_02_rock08', 1.0), ('rock_moss_set_02_rock12', 0.8), ('rock_moss_set_01_rock04', 0.7))): rock(f'shard{i}', n, 1.0, 44, 10, S3(1, 1, z), sink=0.5, res=20, col=PALE)
def limb(P, L):
    """a bent, tapering tube through points (x, y, z, radius)"""
    d = np.full(len(P), 9.0)
    for a, b in zip(L[:-1], L[1:]): a, b = V(*a), V(*b); u = b[:3] - a[:3]; h = np.clip((P - a[:3]) @ u / (u @ u), 0, 1); d = smin(d, np.linalg.norm(P - a[:3] - h[:, None] * u, axis=1) - (a[3] + (b[3] - a[3]) * h), 0.05)
    return d
@reg
def roots():
    """the foot of a dead tree: roots that run out over the ground and dive into it. The trunk (radius 1 here is a trunk 0.3 m thick) goes in from above"""
    rng = np.random.default_rng(4); L = [[(0, 0, 0.32, 0.07), (0, 0, 0.16, 0.15), (0, 0, -0.4, 0.25)]]  # stays inside the trunk, which is .18 thick here: only the roots may show, whichever way the tree leans
    for i in range(7):
        a = i / 7 * 2 * np.pi + rng.uniform(-0.3, 0.3); l = rng.uniform(0.50, 0.86); w = rng.uniform(0.8, 1.2); q = lambda r, t: (np.cos(a + t) * r, np.sin(a + t) * r); t = rng.uniform(-0.35, 0.35); L.append([(*q(0.07, 0), 0.36, 0.09 * w), (*q(0.21, 0), 0.20, 0.115 * w), (*q(0.60 * l, t * 0.5), 0.07, 0.10 * w), (*q(1.0 * l, t), 0.00, 0.075 * w), (*q(1.35 * l, t * 1.6), -0.24, 0.04)])
    def g(P):
        d = np.full(len(P), 9.0); 
        for l in L: d = smin(d, limb(P, l), 0.10)
        a = np.arctan2(P[:, 1], P[:, 0]); return d + 0.014 * np.sin(a * 17 + P[:, 2] * 3 + noise(P, 2.4, 2) * 2.5) * s01(1.2, 0.3, np.hypot(P[:, 0], P[:, 1]))
    v, t = solid(g, V(-2.1, -2.1, -0.3), V(2.1, 2.1, 0.8), 0.036); v, t = few(v, t, 9000); v, t = planes(v, t, 0.30, 5, passes=1); finish('roots', v, t, 760, BARK, 0.4, 40)
# ── field walls: stones laid by hand without mortar, in pieces two metres long that follow one another (x runs along the wall) ──
class Stone:
    def __init__(s, rng, c, h, yaw=0, pitch=0, roll=0):
        s.c, s.h, s.R = V(*c), V(*h), rot(yaw, pitch, roll); s.r = min(h) * 0.30; s.cut = []; s.tone = V(1, 1, 1) * rng.uniform(0.80, 1.16) + V(0.05, 0.0, -0.05) * rng.uniform(-1, 1); s.big = np.linalg.norm(s.h)
        for _ in range(3): n = rng.choice([-1, 1], 3) * rng.uniform(0.5, 1.0, 3); n /= np.linalg.norm(n); s.cut.append((n, np.abs(n) @ s.h * rng.uniform(0.74, 0.90)))
    def __call__(s, P):
        q = (P - s.c) @ s.R; e = np.abs(q) - s.h + s.r; d = np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - s.r
        for n, o in s.cut: d = smax(d, q @ n - o, 0.02)
        return d
def fieldwall(i, tris):
    rng = np.random.default_rng(40 + i); H = 0.84; L = []; top = lambda x: H * (1 if i < 2 else 1 - 0.80 * s01(-0.75, 0.75, x) if i == 2 else 0.20 + 0.10 * np.sin(x * 3)); half = lambda z: 0.36 - 0.15 * max(z, 0) / H
    z, k = -0.22, 0
    while z < H - 0.04:
        h = min(rng.uniform(0.15, 0.23) * (1.3 if k == 0 else 1), H - z)
        for sd in (-1, 1):
            x = -1.0 - rng.uniform(0, 0.22)
            while x < 0.98:
                l = rng.uniform(0.22, 0.46); m = x + l / 2
                if z + h * 0.7 < top(m) + rng.uniform(-0.06, 0.06): out = 0.075 if rng.random() < 0.08 else rng.uniform(-0.034, 0.034); L.append(Stone(rng, (m, sd * (half(z + h / 2) - 0.12 + out), z + h / 2), (l / 2 * 0.95, 0.13, h / 2 * 0.99), rng.uniform(-9, 9), rng.uniform(-8, 8), rng.uniform(-5, 5)))
                x += l
        z += h; k += 1
    x = -1.02
    while x < 0.98: # the slabs on top, stood on edge
        t = rng.uniform(0.09, 0.17)
        if i < 2 and rng.random() > (0.04 if i == 0 else 0.22) or i == 2 and x < -0.62: L.append(Stone(rng, (x + t / 2, rng.uniform(-0.03, 0.03), H + rng.uniform(0.08, 0.13)), (t / 2, rng.uniform(0.23, 0.29), rng.uniform(0.12, 0.17)), rng.uniform(-7, 7), rng.uniform(-6, 6), rng.uniform(-4, 12)))
        x += t
    for _ in range((2, 4, 10, 9)[i]): # and some that lie where they fell
        x = rng.uniform(-0.9, 0.95) if i != 2 else rng.uniform(-0.2, 1.0); sd = rng.choice([-1, 1]); a = rng.uniform(0.09, 0.19); L.append(Stone(rng, (x, sd * rng.uniform(0.50, 0.88), a * 0.35), (a * rng.uniform(1, 1.4), a, a * rng.uniform(0.5, 0.8)), rng.uniform(0, 360), rng.uniform(-22, 22), rng.uniform(-22, 22)))
    def g(P):
        d = np.full(len(P), 9.0); w = np.vectorize(half)(np.clip(P[:, 2], 0, H)) - 0.19; core = np.maximum(np.maximum(np.abs(P[:, 0]) - 1.0, np.abs(P[:, 1]) - w), P[:, 2] - (top(P[:, 0]) - 0.05)); d = np.minimum(d, core)
        for s in L: q = np.all(np.abs(P - s.c) < s.big + 0.1, axis=1); d[q] = smin(d[q], s(P[q]), 0.010)
        return d
    v, t = solid(g, V(-1.35, -1.12, -0.12), V(1.35, 1.12, 1.30), 0.021, 0.001); v, t = few(v, t, 9000); v, t = planes(v, t, 0.34, 5, passes=1)
    def tone(P, N): D = np.stack([s(P - N * 0.015) for s in L], 1); return np.array([s.tone for s in L])[D.argmin(1)]
    finish(f'fwall{i}', v, t, tris, ('#2c2b33', '#625f64', '#86827f'), 0.20, 30, 0.30, tone)
@reg
def fieldwalls():
    for i, n in enumerate((1150, 1150, 940, 520)): fieldwall(i, n)
# ── writing it all down ──
def glb(path):
    J = dict(asset=dict(version='2.0', generator='rocks.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[dict(name='stone', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1))], accessors=[], bufferViews=[], buffers=[]); bin_ = bytearray()
    def put(a, typ, comp, target, norm=False, mm=False):
        while len(bin_) % 4: bin_.append(0)
        o = len(bin_); bin_.extend(a.tobytes()); J['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=a.nbytes, target=target)); d = dict(bufferView=len(J['bufferViews']) - 1, componentType=comp, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        J['accessors'].append(d); return len(J['accessors']) - 1
    for name, (P, Nn, C, I) in DONE.items():
        sw = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]].astype('<f4'); n8 = np.c_[np.round(sw(Nn) * 127), np.zeros(len(Nn))].astype('i1'); at = dict(POSITION=put(sw(P), 'VEC3', 5126, 34962, mm=True), NORMAL=put(sw(Nn), 'VEC3', 5126, 34962), COLOR_0=put(np.round(C * 65535).astype('<u2'), 'VEC4', 5123, 34962, norm=True)); ix = put(I.reshape(-1, 1).astype('<u2'), 'SCALAR', 5123, 34963); del n8
        J['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=ix, material=0)])); J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(bin_) % 4: bin_.append(0)
    J['buffers'].append(dict(byteLength=len(bin_))); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_)); say('wrote', path, os.path.getsize(path) // 1024, 'KB')
def sheet(path, cols=4, W=560, H=420):
    """every piece in cool side light with its painted colours; the bar is a grown person"""
    from PIL import Image, ImageDraw; ims = []
    for name, (P, Nn, C, I) in DONE.items():
        for yaw in (25, 205) if len(DONE) < 7 else (25,):
            m = trimesh.Trimesh(P, I, process=False); lo, hi = m.bounds; c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2 * 0.86; y = np.radians(yaw); D = V(np.sin(y), np.cos(y), -0.16); D /= np.linalg.norm(D); Rr = np.cross(D, [0, 0, 1]); Rr /= np.linalg.norm(Rr); U = np.cross(Rr, D); X, Y = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); O = (c - D * r * 4 + (X[..., None] * Rr * r + Y[..., None] * U * r * H / W)).reshape(-1, 3); T = RayMeshIntersector(m); tri, ray, loc = T.intersects_id(O, np.tile(D, (len(O), 1)), multiple_hits=False, return_locations=True); b = trimesh.triangles.points_to_barycentric(m.triangles[tri], loc); n = np.einsum('ij,ijk->ik', b, Nn[I[tri]]); n /= np.linalg.norm(n, axis=1)[:, None]; k = np.einsum('ij,ijk->ik', b, C[I[tri]]); L = -0.75 * Rr + 0.62 * U - 0.25 * D; L /= np.linalg.norm(L); sh = ~T.intersects_any(loc + n * r * 2e-3, np.tile(L, (len(loc), 1))); li = s01(0.02, 0.16, n @ L) * sh; col = k[:, :3] * (li[:, None] * V(1.5, 1.62, 1.6) + (0.30 + 0.2 * n[:, 2:3]) * k[:, 3:] * V(0.62, 0.6, 1.0)); im = np.full((W * H, 3), (0.055, 0.12, 0.14)); im[ray] = col; q = Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(H, W, 3)); dr = ImageDraw.Draw(q); dr.text((6, 4), f'{name} {len(I)} {np.round(hi - lo, 1)}', fill=(255, 220, 120)); dr.rectangle([W - 14, H - 10 - int(1.8 / r * W / 2), W - 10, H - 10], fill=(255, 120, 60)); ims.append(q)
    o = Image.new('RGB', (cols * W, -(-len(ims) // cols) * H)); [o.paste(i, (k % cols * W, k // cols * H)) for k, i in enumerate(ims)]; o.save(path)
for n, f in B.items():
    if not ONLY or n in ONLY: f()
if SHEET: sheet(SHEET)
glb(OUT)
