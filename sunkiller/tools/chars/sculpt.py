"""sculpt.py: clothes, hoods, masks and armour sculpted as distance fields round a body from charlib, then meshed, unwrapped and
painted from the shape itself (where cloth folds in it gets darker, where it folds out it gets worn). Used by cast.py."""
import math, numpy as np, trimesh, xatlas, fast_simplification
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from charlib import Part, Image, unit, fbm, sstep, hexc, mixc, im, bake_maps, grid_faces, outward, dilate

A3 = lambda *a: np.array(a, float)

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ellipsoid(X, p, r):
    q = (X - np.asarray(p, float)) / np.asarray(r, float); n = np.linalg.norm(q, axis=-1); return (n - 1) * n / np.maximum(np.linalg.norm(q / np.asarray(r, float), axis=-1), 1e-6)
def segment(X, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); ab = b - a; t = np.clip(((X - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); return np.linalg.norm(X - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def fold(p, sharp=0.75):
    """a row of folds: round on top, a narrow valley between two. -1 (valley) .. 1"""
    return 1 - 2 * (1 - np.abs(np.sin(p))) ** sharp

class Body:
    """how far any point is from the body and what it already wears (minus inside)"""
    def __init__(self, parts, n=160000, seed=5):
        V = np.concatenate([p.V for p in parts]); o = 0; F = []
        for p in parts: F.append(p.F + o); o += len(p.V)
        m = trimesh.Trimesh(V, np.concatenate(F), process=False); q, f = trimesh.sample.sample_surface(m, n, seed=seed); self.n = m.face_normals[f]; self.t = cKDTree(q); self.p = q
    def __call__(self, X):
        s = X.shape[:-1]; d, i = self.t.query(X.reshape(-1, 3), k=5, workers=-1); v = X.reshape(-1, 1, 3) - self.p[i]; side = (v * self.n[i]).sum(-1).mean(1); return (np.where(side < 0, -1, 1) * d[:, 0]).reshape(s)

class Clay:
    """a block of space with a distance field in it"""
    def __init__(self, lo, hi, st):
        self.lo, self.st = np.asarray(lo, float), st; self.dim = np.ceil((np.asarray(hi, float) - self.lo) / st).astype(int); self.ax = [self.lo[i] + np.arange(self.dim[i]) * st for i in range(3)]; self.X = np.stack(np.meshgrid(*self.ax, indexing='ij'), -1); self.G = np.full(self.dim, 1.0)
    def add(self, d, k=0.0): self.G = smin(self.G, d, k); return self
    def cut(self, d, k=0.0): self.G = smax(self.G, -d, k); return self
    def keep(self, d, k=0.0): self.G = smax(self.G, d, k); return self
    def smooth(self, r): self.G = gaussian_filter(self.G, r / self.st); return self
    def at(self, P, g=None, order=1): g = self.G if g is None else g; return map_coordinates(g, ((np.asarray(P, float) - self.lo) / self.st).reshape(-1, 3).T, order=order, mode='nearest').reshape(np.asarray(P).shape[:-1])
    def even(self):
        """after cutting and bending: make the field a distance again near its surface"""
        g = np.gradient(self.G, self.st); self.G = self.G / np.maximum(np.sqrt(sum(q * q for q in g)), 0.35); return self
    def mesh(self, tris, soft=0, drop=0.02):
        v, f, _, _ = marching_cubes(self.G, 0.0, spacing=(self.st,) * 3); v = v + self.lo; f = f[:, ::-1]; m = trimesh.Trimesh(v, f, process=True); c = sorted(m.split(only_watertight=False), key=lambda q: -len(q.faces)); m = trimesh.util.concatenate([q for q in c if len(q.faces) > drop * len(c[0].faces)])
        if soft: trimesh.smoothing.filter_taubin(m, iterations=soft)
        if len(m.faces) > tris: v, f = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_count=tris, agg=4); m = trimesh.Trimesh(v, f, process=True)
        return self.outwards(np.asarray(m.vertices), np.asarray(m.faces))
    def outwards(self, V, F):
        """faces look to where the distance grows"""
        t = V[F]; n = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); c = t.mean(1); return V, (F if np.median(self.at(c + n * self.st) - self.at(c - n * self.st)) > 0 else F[:, ::-1])
    def thin(self, V, F, tris, agg=3):
        """fewer triangles, after some faces have been taken away"""
        v, f = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_count=tris, agg=agg); m = trimesh.Trimesh(v, f, process=True); m.remove_unreferenced_vertices(); return self.outwards(np.asarray(m.vertices), np.asarray(m.faces))
    def inside(self, V, F, g):
        """faces that look back into the shape g: the lining"""
        t = V[F]; n = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); c = t.mean(1); return self.at(c + n * self.st, g) < self.at(c - n * self.st, g)
    def shade(self, P, N, reach=0.05):
        """for painting: how open a point is (0..1), and how much it stands out (+) or lies in a fold (-)"""
        o = 0; w = 0
        for i, d in enumerate((0.12, 0.3, 0.6, 1.0)): d = d * reach; k = 0.75 ** i; o = o + k * np.clip(self.at(P + N * d) / d, -0.2, 1); w += k
        if not hasattr(self, '_b'): self._b = gaussian_filter(self.G, 0.007 / self.st)
        return np.clip(o / w, 0, 1), np.clip((self.at(P, self._b) - self.at(P)) / 0.0022, -1, 1)

def unwrap(name, V, F, J, W, pad=4, res=1024, N=None):
    """a flat plan of the surface, so that every spot has its own place in the picture"""
    a = xatlas.Atlas(); a.add_mesh(V.astype(np.float32), F.astype(np.uint32)) if N is None else a.add_mesh(V.astype(np.float32), F.astype(np.uint32), N.astype(np.float32)); co = xatlas.ChartOptions(); co.max_cost = 4.0; co.normal_deviation_weight = 1.4; po = xatlas.PackOptions(); po.padding = pad; po.resolution = res; po.bilinear = True; a.generate(co, po); vm, f, uv = a[0]; n0 = smooth_normals(V, F) if N is None else N
    p = Part(name, V[vm], f.astype(int), np.clip(uv, 0, 1), J[vm], W[vm]); p.N = n0[vm]; return p
def smooth_normals(V, F):
    t = V[F]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); e = [unit(t[:, (i + 1) % 3] - t[:, i]) for i in range(3)]; o = np.zeros_like(V)
    for i in range(3): ang = np.arccos(np.clip(-(e[i] * e[(i + 2) % 3]).sum(1), -1, 1)); np.add.at(o, F[:, i], unit(n) * ang[:, None])
    return unit(o)
def painted(p, w, h, fn):
    """fn(P, N) -> colours 0..1 for every spot of the surface; empty space takes the nearest colour so that small mip levels stay clean"""
    P, N, M = bake_maps(p, w, h); T = np.zeros((h, w, 3), np.float32); T[M] = np.clip(fn(P[M].astype(float), N[M].astype(float)), 0, 1); T = dilate(T, M, 10); from scipy.ndimage import distance_transform_edt; m = np.abs(T).sum(-1) > 0; i = distance_transform_edt(~m, return_distances=False, return_indices=True); T = T[tuple(i)]; p.img = im(np.concatenate([T, np.ones((h, w, 1), np.float32)], -1)); return p

def bones(V, segs, k=5, keep=0.05):
    """weights by nearness to bones: segs = [(joint, a, b, radius)]"""
    D = np.stack([np.linalg.norm(V - a - np.clip(((V - a) @ (b - a)) / max((b - a) @ (b - a), 1e-9), 0, 1)[:, None] * (b - a), axis=1) / r for _, a, b, r in segs], 1); W = 1 / np.maximum(D, 0.05) ** k; ids = np.array([s[0] for s in segs]); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); w[w < keep] = 0; w /= w.sum(1, keepdims=True); n = 4 - w.shape[1]; return np.pad(ids[o], ((0, 0), (0, n))), np.pad(w, ((0, 0), (0, n)))
def tidy(J, W):
    """the four strongest of any number of (joint, weight) columns, the same joint counted once"""
    n = J.max() + 1; T = np.zeros((len(J), n)); np.add.at(T, (np.arange(len(J))[:, None], J), W); o = np.argsort(-T, 1)[:, :4]; w = np.take_along_axis(T, o, 1); w[w < 0.02] = 0; return o, w / w.sum(1, keepdims=True)

def lame(r0, r1, width, half, n=20, thick=0.0045, bead=0.0042):
    """one plate of armour bent round an arm: the arm runs along +x, the plate covers `half` degrees to each side of straight up, wider at its outer rim, which is rolled"""
    prof = [(0.0, 0.0), (0.12, thick * 0.9), (0.55, thick), (0.80, thick), (0.88, thick + bead * 0.7), (0.95, thick + bead), (1.0, thick + bead * 0.55), (1.0, -thick * 0.3), (0.86, 0.0)]; V, U = [], []
    for i in range(n + 1):
        t = i / n * 2 - 1; a = math.radians(half) * t; e = 1 - 0.22 * abs(t) ** 6
        for j, (s, h) in enumerate(prof): r = r0 + (r1 - r0) * s + h; V.append([width * (s - 0.5) * e, math.cos(a) * r, math.sin(a) * r]); U.append([i / n, 0.02 + 0.96 * j / (len(prof) - 1)])
    V = np.array(V); F = grid_faces(n + 1, len(prof)); return V, outward(V, F, np.tile([0.0, 0.0, 0.0], (len(F), 1))), np.array(U)
