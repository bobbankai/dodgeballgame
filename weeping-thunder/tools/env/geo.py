"""Geometry for places: hand-cut boxes, sweeps, roofs, rocks and trees, all in numpy. Metres, +Y up.
Every vertex carries: tint, paint layer, sway, glow; occlusion and lantern light are traced at the end."""
import json, struct, zlib, os
import numpy as np
TAU = np.pi * 2; LY = {n: i for i, n in enumerate(['planks', 'beam', 'bark', 'ceramic', 'plaster', 'rock', 'masonry', 'paving', 'dirt', 'grass', 'moss', 'thatch', 'metal', 'snow', 'litter', 'gravel', 'kawara', 'tatami', 'barrel', 'cloth'])}
SC = dict(planks=1.6, beam=1.1, bark=1.6, ceramic=2., plaster=2.6, rock=3.2, masonry=2.4, paving=2.6, dirt=3., grass=3., moss=2.4, thatch=1.6, metal=1.6, snow=4., litter=2.4, gravel=2., kawara=1.15, tatami=1.82, barrel=1.15, cloth=.8)
def rgb(h):
    if isinstance(h, np.ndarray): return h
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


class Noise:
    """Tiling-free value noise in 2D/3D by hashing lattice points."""
    def __init__(s, seed=0): s.t = np.random.default_rng(seed).uniform(-1, 1, 65536).astype(np.float32)
    def h(s, i, j, k): return s.t[((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & 65535]
    def __call__(s, p, f=1., o=4, g=.5):
        p = np.asarray(p, float); p = np.concatenate([p, np.zeros(p.shape[:-1] + (3 - p.shape[-1],))], -1) if p.shape[-1] < 3 else p; r = 0; a = 1; n = 0
        for q in range(o):
            x = p * f * 2 ** q + q * 17.3; i = np.floor(x).astype(np.int64); u = x - i; u = u * u * (3 - 2 * u); v = 0
            for c in range(8): d = np.array([c & 1, c >> 1 & 1, c >> 2]); w = np.prod(np.where(d, u, 1 - u), -1); v = v + w * s.h(*(np.moveaxis(i + d, -1, 0)))
            r = r + v * a; n += a; a *= g
        return r / n
NZ = Noise(3)


BOXF = [((1, 0, 0), (0, 0, -1), (0, 1, 0)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (1, 0, 0), (0, 0, -1)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0), (0, 1, 0))]
class Geo:
    def __init__(s, seed=1): s.V = []; s.r = np.random.default_rng(seed); s.st = [(np.eye(3), np.zeros(3), 1.)]; s.n = 0; s.group = 'solid'; s.lights = []; s.marks = {}; s.inst = {}; s.tintk = 1.
    # ---------------------------------------------------------------- placement
    def at(s, x=0, y=0, z=0, yaw=0., pitch=0., roll=0., k=1.):
        class C:
            def __enter__(c): M, T, K = s.st[-1]; s.st.append((M @ ry(yaw) @ rx(pitch) @ rz(roll), T + M @ (np.array([x, y, z], float) * K), K * k)); return s
            def __exit__(c, *a): s.st.pop()
        return C()
    def mode(s, g):
        class C:
            def __enter__(c): c.o = s.group; s.group = g
            def __exit__(c, *a): s.group = c.o
        return C()
    def world(s, p): M, T, K = s.st[-1]; return np.asarray(p, float) @ M.T * K + T
    def add(s, pos, nor, uv, tri, tint, layer, sway=0., glow=0., vary=.05, ao=None):
        M, T, K = s.st[-1]; n = len(pos); pos = np.asarray(pos, float) @ M.T * K + T; nor = np.asarray(nor, float) @ M.T; t = rgb(tint) if isinstance(tint, int) else np.asarray(tint, np.float32); t = np.broadcast_to(t, (n, 3)) * (1 + s.r.uniform(-vary, vary)); s.V.append(dict(p=pos.astype(np.float32), n=nrm(nor).astype(np.float32), uv=np.asarray(uv, np.float32), t=np.asarray(tri, np.int32), c=t.astype(np.float32), l=np.full(n, LY[layer] if isinstance(layer, str) else layer, np.uint8), s=np.broadcast_to(np.asarray(sway, np.float32), (n,)), g=np.broadcast_to(np.asarray(glow, np.float32), (n,)), grp=s.group, ao=ao)); return s.V[-1]
    # ---------------------------------------------------------------- solids
    def box(s, w, h, d, at=(0, 0, 0), layer='beam', tint=0x6a4a34, bev=.02, rot=None, wob=.0, seg=1.4, sway=0., glow=0., vary=.06, uvk=1., skip=()):
        """A block centred on x/z with its foot at y=0 (at = foot centre). Rounded edges come from shared normals across thin bevels."""
        S = np.array([w, h, d], float); H = S / 2; b = min(bev, *(H * .45)); sc = SC[layer] / uvk; lng = int(np.argmax(S)); P, N, U, T = [], [], [], []; k = 0; off = s.r.uniform(0, 4, 2); edge = {}
        for fi, (n, a, c) in enumerate(BOXF):
            n, a, c = map(np.array, (n, a, c)); ia, ic = np.abs(a).argmax(), np.abs(c).argmax(); La, Lc = S[ia], S[ic]; na, nc = max(1, int(np.ceil(La / seg))), max(1, int(np.ceil(Lc / seg))); ga = np.linspace(-1, 1, na + 1) * (H[ia] - b); gc = np.linspace(-1, 1, nc + 1) * (H[ic] - b); A, C = np.meshgrid(ga, gc); q = n * H[np.abs(n).argmax()] + A[..., None] * a + C[..., None] * c
            swap = ia == lng and layer in ('planks', 'beam', 'bark'); uv = np.stack([C, A] if swap else [A, C], -1) / sc + off; i = np.arange((na + 1) * (nc + 1)).reshape(nc + 1, na + 1) + k; P.append(q.reshape(-1, 3)); N.append(np.broadcast_to(n, (i.size, 3))); U.append(uv.reshape(-1, 2)); 
            if fi not in skip: a0, a1, b0, b1 = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); T += [np.stack([a0, a1, b1], 1), np.stack([a0, b1, b0], 1)]
            edge[fi] = i; k += i.size
        P = np.concatenate(P); N = np.concatenate(N); U = np.concatenate(U)
        if b > .003:  # bevel strips between faces: match border verts by position
            def border(fi, fj): # ordered border of face fi that faces fj
                i = edge[fi]; nj = np.array(BOXF[fj][0]); a, c = np.array(BOXF[fi][1]), np.array(BOXF[fi][2]); da, dc = nj @ a, nj @ c; return i[:, -1] if da > 0 else i[:, 0] if da < 0 else i[-1, :] if dc > 0 else i[0, :]
            for i in range(6):
                for j in range(i + 1, 6):
                    ni, nj = np.array(BOXF[i][0]), np.array(BOXF[j][0])
                    if ni @ nj: continue
                    e, f = border(i, j), border(j, i); ax = np.cross(ni, nj); e = e[np.argsort(P[e] @ ax)]; f = f[np.argsort(P[f] @ ax)]
                    m = min(len(e), len(f)); e = e[np.linspace(0, len(e) - 1, m).round().astype(int)]; f = f[np.linspace(0, len(f) - 1, m).round().astype(int)]; T += [np.stack([e[:-1], f[:-1], f[1:]], 1), np.stack([e[:-1], f[1:], e[1:]], 1)]
            for q in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).reshape(3, 8).T: T.append(np.array([[edge[f][-1 if np.dot(BOXF[f][2], q) > 0 else 0, -1 if np.dot(BOXF[f][1], q) > 0 else 0] for f in range(6) if np.dot(BOXF[f][0], q) > 0]])) # and the eight corners where three strips meet
        T = np.concatenate(T); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); bad = (fn * N[T].sum(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]
        if wob: P = P + wob * np.stack([NZ(P * 1.3 + off[0] * 9 + q * 7, 1., 1) for q in range(3)], 1)
        P[:, 1] += H[1]; R = np.eye(3) if rot is None else rot; P = P @ R.T + np.array(at, float); return s.add(P, N @ R.T, U, T, tint, layer, sway, glow, vary)
    def beam(s, p0, p1, w=.12, h=None, layer='beam', tint=0x5a3e2c, bev=.012, **k):
        p0, p1 = np.array(p0, float), np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); y = d / L; x = np.cross([0, 0, 1.] if abs(y[1]) > .9 else [0, 1., 0], y); x = nrm(x); z = np.cross(x, y); return s.box(w, L, h or w, (0, 0, 0), layer, tint, bev, **k) if False else s._beam(p0, np.stack([x, y, z], 1), w, L, h or w, layer, tint, bev, **k)
    def _beam(s, p0, R, w, L, h, layer, tint, bev, **k): return s.box(w, L, h, p0, layer, tint, bev, rot=R, **k)
    def lathe(s, prof, at=(0, 0, 0), n=16, layer='rock', tint=0x8a8a92, rot=None, arc=TAU, flat=False, ripple=0., sway=0., glow=0., uvk=1.):
        """Turn a profile of (radius, height) round the upright. From the top down it is seen from outside; from the bottom up, from within (a well, a bowl)."""
        pr = np.array(prof, float); th = np.linspace(0, arc, n + 1); w = 1 + ripple * np.sin(th * n / 2 * 1.0); V = np.stack([pr[:, None, 0] * np.sin(th) * w, np.repeat(pr[:, None, 1], n + 1, 1), pr[:, None, 0] * np.cos(th) * w], -1); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]); rm = max(pr[:, 0].mean(), .05); uv = np.stack(np.broadcast_arrays(th[None] * rm, L[:, None]), -1) / SC[layer] * uvk; return s.grid(V, uv, layer, tint, at, rot, flat, sway, glow)
    def grid(s, V, uv=None, layer='rock', tint=0x808080, at=(0, 0, 0), rot=None, flat=False, sway=0., glow=0., flip=False, vary=.05, nor=None, two=False):
        V = np.asarray(V, float); R, C = V.shape[:2]; i = np.arange(R * C).reshape(R, C); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); T = np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)]); T = T[:, ::-1] if flip else T; P = V.reshape(-1, 3)
        if uv is None: L = np.linalg.norm(np.diff(V, axis=1), axis=-1).mean(0); L2 = np.linalg.norm(np.diff(V, axis=0), axis=-1).mean(1); uv = np.stack(np.broadcast_arrays(np.concatenate([[0], np.cumsum(L)])[None], np.concatenate([[0], np.cumsum(L2)])[:, None]), -1) / SC[layer]
        uv = np.asarray(uv).reshape(-1, 2); return s.mesh(P, T, uv, layer, tint, at, rot, flat, sway, glow, vary, nor, two)
    def mesh(s, P, T, uv=None, layer='rock', tint=0x808080, at=(0, 0, 0), rot=None, flat=False, sway=0., glow=0., vary=.05, nor=None, two=False):
        P = np.asarray(P, float); T = np.asarray(T); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-10; T, fn = T[ok], fn[ok]
        if flat: P = P[T].reshape(-1, 3); uv = uv[T].reshape(-1, 2) if uv is not None else None; sway = np.broadcast_to(sway, (T.max() + 1,))[T].ravel() if np.ndim(sway) else sway; N = np.repeat(nrm(fn), 3, 0); T = np.arange(len(P)).reshape(-1, 3)
        elif nor is not None: N = np.asarray(nor)
        else:
            key = np.round(P * 2e3).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); A = np.zeros((inv.max() + 1, 3)); [np.add.at(A, inv[T[:, k]], fn) for k in range(3)]; N = nrm(A)[inv]
        if uv is None: ax = np.abs(N).argmax(1); uv = np.stack([np.where(ax == 0, P[:, 2], P[:, 0]), np.where(ax == 1, P[:, 2], P[:, 1])], 1) / SC[layer]
        R = np.eye(3) if rot is None else rot; P = P @ R.T + np.array(at, float); N = N @ R.T
        if two: n = len(P); P = np.concatenate([P, P - N * .004]); N = np.concatenate([N, -N]); uv = np.concatenate([uv, uv]); T = np.concatenate([T, T[:, ::-1] + n]); sway = np.concatenate([np.broadcast_to(sway, (n,))] * 2); tint = np.concatenate([tint, tint]) if np.ndim(tint) == 2 else tint; glow = np.concatenate([glow, glow]) if np.ndim(glow) else glow
        return s.add(P, N, uv, T, tint, layer, sway, glow, vary)
    def tube(s, pts, r, n=8, layer='bark', tint=0x5a463a, sub=4, sway=0., glow=0., uvk=1.):
        P = np.array(pts, float); r = np.broadcast_to(np.array(r, float), (len(P),)); m = (len(P) - 1) * sub + 1; t = np.linspace(0, len(P) - 1, m); i = np.clip(t.astype(int), 0, len(P) - 2); u = (t - i)[:, None]; E = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]; C = .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3); R = np.interp(t, np.arange(len(P)), r); D = nrm(np.gradient(C, axis=0)); x = nrm(np.cross(D[0], [0.3, .1, 1.])); X = []
        for q in range(m): x = nrm(x - D[q] * (x @ D[q])); X.append(x)
        X = np.array(X); Y = np.cross(D, X); th = np.linspace(0, TAU, n + 1); V = C[:, None] + R[:, None, None] * (np.cos(th)[None, :, None] * X[:, None] + np.sin(th)[None, :, None] * Y[:, None]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); uv = np.stack(np.broadcast_arrays(th[None] * R.mean() * 1.0, L[:, None]), -1) / SC[layer] * uvk; sw = np.repeat(np.broadcast_to(np.interp(t, np.arange(len(P)), np.broadcast_to(sway, (len(P),))), (m,)), n + 1); return s.grid(V, uv, layer, tint, sway=sw, glow=glow, flip=True)
    def rock(s, size=(1, .7, 1), at=(0, 0, 0), seed=None, layer='rock', tint=0x7c7f8a, sub=3, rough=.30, yaw=None, cut=.55, sink=.25):
        """Broad planes first, then a little noise: cliffs and boulders the way a background painter blocks them in."""
        r = np.random.default_rng(seed if seed is not None else int(s.r.integers(1e6))); V, F = ico(sub); d = V.copy(); rad = np.ones(len(V)) * 1.25
        for _ in range(16): n = nrm(r.normal(size=3)); c = r.uniform(cut, 1.0); dn = d @ n; rad = np.where(dn > 1e-3, np.minimum(rad, c / np.maximum(dn, 1e-3)), rad)
        rad = rad * (1 + rough * .35 * NZ(V * 1.4 + r.uniform(0, 50, 3), 1.6, 3)); P = V * rad[:, None] * np.array(size) * .5; P = P @ ry(r.uniform(0, 6) if yaw is None else yaw).T; P[:, 1] += size[1] * (.5 - sink); return s.mesh(P, F, None, layer, tint, at)


_ICO = {}
def ico(k):
    if k in _ICO: return _ICO[k]
    t = (1 + 5 ** .5) / 2; V = nrm(np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float)); F = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    for _ in range(k):
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); m = nrm(V[u].mean(1)); n = len(V); V = np.concatenate([V, m]); f = len(F); a, b, c = inv[:f] + n, inv[f:2 * f] + n, inv[2 * f:] + n; F = np.concatenate([np.stack([F[:, 0], a, c], 1), np.stack([F[:, 1], b, a], 1), np.stack([F[:, 2], c, b], 1), np.stack([a, b, c], 1)])
    _ICO[k] = (V, F); return _ICO[k]


# ================================================================ bake and export
KEEP = []
def scene(tris):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    s = rs.EmbreeScene(); m = TriangleMesh(s, tris.astype(np.float32)); KEEP.append((s, m)); return s
def hemi(n, seed=0):
    i = np.arange(n) + .5; ph = i * 2.399963; z = np.sqrt(1 - i / n); r = np.sqrt(i / n); return np.stack([r * np.cos(ph), r * np.sin(ph), z], 1)
def basis(N): up = np.where(np.abs(N[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]]); X = nrm(np.cross(up, N)); return X, np.cross(N, X)


def bake_ao(sc, P, N, n=48, dist=3.5, floor=None):
    D = hemi(n); X, Y = basis(N); acc = np.zeros(len(P)); O = (P + N * .015).astype(np.float32)
    for q in range(n):
        d = (X * D[q, 0] + Y * D[q, 1] + N * D[q, 2]).astype(np.float32); t = sc.run(O, d, query='DISTANCE'); acc += np.clip(1 - t / dist, 0, 1) ** .7
    return 1 - acc / n


def bake_lamps(sc, P, N, lamps, wrap=.25):
    L = np.zeros((len(P), 3), np.float32); O = (P + N * .03)
    for (pos, col, pw, rad) in lamps:
        d = np.array(pos) - O; r = np.linalg.norm(d, axis=1); m = np.where(r < rad)[0]
        if not len(m): continue
        dn = d[m] / np.maximum(r[m, None], 1e-3); nl = np.clip(((dn * N[m]).sum(1) + wrap) / (1 + wrap), 0, 1); k = np.where(nl > 0)[0]; m = m[k]; dn, nl = dn[k], nl[k]; vis = 0
        for j in np.array([[0, 0, 0], [.09, .05, 0], [-.05, .02, .09], [0, -.06, -.09]]): e = np.array(pos) + j - O[m]; el = np.linalg.norm(e, axis=1); h = sc.run(O[m].astype(np.float32), (e / np.maximum(el[:, None], 1e-3)).astype(np.float32), query='DISTANCE'); vis = vis + (h > el - .30)
        a = np.clip(1 - (r[m] / rad) ** 2, 0, 1) ** 2 / (1 + .35 * r[m] ** 2); L[m] += (rgb(col) ** 2.2)[None] * (pw * a * nl * vis / 4)[:, None]
    return L


# ---------------------------------------------------------------- lighter versions for far away
FAR = (.015, .04, .10, .25)  # each version may stray this far from the true shape, metres (place.ts has the same list)
TOL = [.03] * 3 + [.05] * 4 + [.06] * 4 + [.04] * 2 + [.2]  # and what counts as much as all of that: how surfaces turn, tint and occlusion, lamps and glow, the picture on it, sway. Strict: a stone whose light changes shows from further than one that lost its bevel
def _lib():
    """meshoptimizer, called by hand: its Python wrapper leaves out some types."""
    import ctypes as C, meshoptimizer as mo
    f = mo.simplifier.lib.meshopt_simplifyWithAttributes; f.restype = C.c_size_t; f.argtypes = [C.c_void_p, C.c_void_p, C.c_size_t, C.c_void_p, C.c_size_t, C.c_size_t, C.c_void_p, C.c_size_t, C.c_void_p, C.c_size_t, C.c_void_p, C.c_size_t, C.c_float, C.c_uint, C.c_void_p]
    return f, mo
def tidy(ix, P):
    """The same triangles in an order that lets the graphics chip reuse corners it has just worked out, front ones first where that costs little."""
    mo = _lib()[1]; ix = np.ascontiguousarray(ix, np.uint32); P = np.ascontiguousarray(P, np.float32); a = np.zeros_like(ix); b = np.zeros_like(ix); mo.optimize_vertex_cache(a, ix, vertex_count=len(P)); mo.optimize_overdraw(b, a, P, threshold=1.05); return b
def lighter(ix, P, A, tol, lock, far=FAR):
    """Fewer triangles over the same corners. `A` are the values painted on the corners and `tol` how much of each counts as much as the whole distance allowed. Corners in `lock` stay: the neighbouring piece ends there too."""
    f, mo = _lib(); ix = np.ascontiguousarray(ix, np.uint32); P = np.ascontiguousarray(P, np.float32); A = np.ascontiguousarray(A, np.float32); lock = np.ascontiguousarray(lock, np.uint8); ext = max(1e-3, float((P.max(0) - P.min(0)).max())); out = []
    for e in far: d = np.zeros(len(ix), np.uint32); w = np.ascontiguousarray(e / np.asarray(tol) / ext, np.float32); n = f(d.ctypes.data, ix.ctypes.data, len(ix), P.ctypes.data, len(P), 12, A.ctypes.data, A.shape[1] * 4, w.ctypes.data, len(w), lock.ctypes.data, 0, float(e / ext), mo.SIMPLIFY_PRUNE, None); out.append(d[:n].copy())
    return out
def versions(ix, P, A, tol, lock, far=FAR):
    """All versions behind one another, and where each begins and how long it is. One that saves little is left out: the one before stands in."""
    L = [tidy(ix, P)]; V = [0, len(ix)]; at = len(ix); s, n = 0, len(ix)
    for x in lighter(ix, P, A, tol, lock, far):
        if len(x) < n * .85: x = tidy(x, P) if len(x) else x; L.append(x); s, n = at, len(x); at += n
        V += [s, n]
    return np.concatenate(L), V
def steps(a):
    """Column by column, each number as its step from the one before: what changes little packs small (`steps` in place.ts undoes it)."""
    a = a.reshape(len(a), -1); return np.diff(a.astype(np.int64), axis=0, prepend=0).astype(a.dtype).T


def finish(g, path, terrain=None, chunk=36., lamps=None, walk=None, marks=None, extra=None, leaf_ao=True, cap=2.0, extras_tris=None):
    """Trace occlusion and lamps, cut into chunks, make lighter versions for far away, write one deflated file."""
    lamps = lamps if lamps is not None else g.lights; blob = bytearray(); head = dict(chunks=[], marks={**g.marks, **(marks or {})}, inst=g.inst, lamps=[dict(p=[round(float(x), 2) for x in p], c=c, w=w, r=r) for p, c, w, r in lamps], **(extra or {})); count = np.zeros(len(FAR) + 1, int)
    def put(a):
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return o
    sol = [v for v in g.V if v['grp'] not in ('leaf',)]; tri = [v['p'][v['t']] for v in sol]
    if terrain is not None: tri.append(terrain.tris())
    sc = scene(np.concatenate(tri))
    for grp in sorted({v['grp'] for v in g.V}):
        vs = [v for v in g.V if v['grp'] == grp]; cat = lambda k: np.concatenate([v[k] for v in vs]); P, N, UV, C, La, Sw, Gl = (cat(k) for k in ('p', 'n', 'uv', 'c', 'l', 's', 'g')); o = 0; T = []
        for v in vs: T.append(v['t'] + o); o += len(v['p'])
        T = np.concatenate(T); leaf = grp == 'leaf'; ao = bake_ao(sc, P, N, 24 if leaf else 48, 3.0) if not leaf else np.concatenate([v['ao'] if v['ao'] is not None else np.ones(len(v['p'])) for v in vs]); LL = bake_lamps(sc, P, N, lamps, .8 if leaf else .25); LL = np.clip(LL / cap, 0, 1) ** .5
        ce = P[T].mean(1); key = np.floor(ce[:, [0, 2]] / chunk).astype(int); keys, kid = np.unique(key, axis=0, return_inverse=True); kid = kid.reshape(-1)
        same = np.unique(np.round(P * 500).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1); pair = np.unique(np.stack([same[T].reshape(-1), np.repeat(kid, 3)], 1), axis=0); shared = np.bincount(pair[:, 0], minlength=same.max() + 1) > 1  # corners where one piece ends and the next begins
        for kn, k in enumerate(keys):
            t = T[kid == kn]; u, inv = np.unique(t, return_inverse=True); org = np.array([(k[0] + .5) * chunk, np.round((P[u, 1].min() + P[u, 1].max()) / 2), (k[1] + .5) * chunk]); q = P[u] - org; R = max(4., float(np.abs(q).max()) * 1.001); n = len(u)
            pq = np.concatenate([np.round(q / R * 32767), np.round(np.clip(Sw[u, None], 0, 1) * 32767)], 1).astype(np.int16); nq = np.concatenate([np.round(N[u] * 127), La[u, None]], 1).astype(np.int8); cq = np.concatenate([np.clip(C[u], 0, 1), np.clip(ao[u, None], 0, 1)], 1); lq = np.concatenate([LL[u], np.clip(Gl[u, None], 0, 1)], 1); idx = inv.reshape(-1).astype(np.uint32)
            if leaf: V = [0, len(idx)] * (len(FAR) + 1)
            else: idx, V = versions(idx, q, np.concatenate([N[u], cq, lq, UV[u], Sw[u, None]], 1), TOL, shared[same[u]])
            count += np.array(V[1::2]) // 3; uo = UV[u].min(0); us = max(1e-6, float((UV[u] - uo).max()) / 65535)
            head['chunks'].append(dict(g=grp, o=[round(float(x), 3) for x in org], r=R, n=n, i=V[1], v=V, m=len(idx), b=[round(float(x), 2) for x in [*P[u].min(0), *P[u].max(0)]], p=put(steps(pq)), nn=put(steps(nq)), uv=put(steps(np.round((UV[u] - uo) / us).astype(np.uint16))), uo=[float(uo[0]), float(uo[1]), us], c=put(steps(np.round(cq * 255).astype(np.uint8))), l=put(steps(np.round(lq * 255).astype(np.uint8))), ix=put(steps(idx if n >= 65536 else idx.astype(np.uint16))), w32=int(n >= 65536)))
    if terrain is not None: terrain.write(head, put, sc, lamps, cap)
    if walk is not None: walk(head, put, g, terrain)
    h = json.dumps(head, separators=(',', ':'), default=lambda o: o.tolist() if hasattr(o, 'tolist') else str(o)).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<4sI', b'WTL2', len(h)) + h + bytes(blob); z = zlib.compress(raw, 9); open(path, 'wb').write(z)
    print(os.path.basename(path), len(head['chunks']), 'chunks', *(f'{c // 1000}' for c in count), 'k tris near to far', sum(len(v['p']) for v in g.V) // 1000, 'k verts', round(len(z) / 1e6, 2), 'MB')


class Terrain:
    """Heights on a square grid, with four painted weights (what grows and lies where)."""
    STEP = 60; FAR = (.006, .015, .04, .10)  # finer than elsewhere: where ground meets water a little height is a long way
    def __init__(s, size, res, hfn, x0=0., z0=0.): s.size, s.n, s.x0, s.z0 = size, res, x0, z0; ax = np.linspace(-size / 2, size / 2, res); s.X, s.Z = np.meshgrid(ax + x0, ax + z0); s.H = hfn(s.X, s.Z).astype(np.float32); s.W = np.zeros((res, res, 4), np.float32); s.C = np.zeros((res, res, 3), np.float32) + .5
    def at(s, x, z): u = (np.asarray(x) - s.x0 + s.size / 2) / s.size * (s.n - 1); v = (np.asarray(z) - s.z0 + s.size / 2) / s.size * (s.n - 1); u = np.clip(u, 0, s.n - 1.001); v = np.clip(v, 0, s.n - 1.001); i, j = u.astype(int) if hasattr(u, 'astype') else int(u), v.astype(int) if hasattr(v, 'astype') else int(v); a, b = u - i, v - j; H = s.H; return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b
    def pts(s): return np.stack([s.X, s.H, s.Z], -1).reshape(-1, 3)
    def tris(s): P = s.pts(); n = s.n; i = np.arange(n * n).reshape(n, n); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); return P[np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)])]
    def write(s, head, put, sc, lamps, cap):
        gz, gx = np.gradient(s.H, s.size / (s.n - 1)); N = nrm(np.stack([-gx, np.ones_like(gx), -gz], -1)).reshape(-1, 3); P = s.pts(); ao = bake_ao(sc, P + [0, .02, 0], N, 40, 3.).reshape(s.n, s.n); L = np.clip(bake_lamps(sc, P + [0, .02, 0], N, lamps) / cap, 0, 1) ** .5; W = np.clip(s.W, 0, 1).reshape(-1, 4); C = np.concatenate([np.clip(s.C, 0, 1), ao[..., None]], -1).reshape(-1, 4); L = L.reshape(-1, 3); lo, hi = float(s.H.min()), float(s.H.max()); hs = max(1e-6, (hi - lo) / 65535); flat = lambda a: steps(np.round(a).astype(np.uint8))
        F = []; IX = []; at = 0  # pieces of 60 by 60 cells, cut as place.ts cuts them; the full grid it makes itself, here are the lighter ones
        for J in range(0, s.n - 1, s.STEP):
            for I in range(0, s.n - 1, s.STEP):
                a, b = min(s.STEP, s.n - 1 - I) + 1, min(s.STEP, s.n - 1 - J) + 1; K = (np.arange(J, J + b)[:, None] * s.n + np.arange(I, I + a)).reshape(-1); k = np.arange(a * b).reshape(b, a); q, x, y, z = k[:-1, :-1].ravel(), k[1:, :-1].ravel(), k[:-1, 1:].ravel(), k[1:, 1:].ravel(); ix = np.stack([q, x, y, y, x, z], 1).reshape(-1); rim = np.zeros((b, a), bool); rim[0] = rim[-1] = True; rim[:, 0] = rim[:, -1] = True
                v = []; n = len(ix); st = -1
                for x in lighter(ix, P[K] - P[K].mean(0), np.concatenate([N[K], W[K], C[K], L[K]], 1), [.04] * 3 + [.06] * 4 + [.05] * 4 + [.06] * 3, rim.reshape(-1), s.FAR):
                    if len(x) < n * .85: x = tidy(x, P[K]); IX.append(x); st, n = at, len(x); at += n
                    v += [st, n]
                F.append(v)
        print('ground', 2 * (s.n - 1) ** 2, 'triangles, far', [sum(f[k * 2 + 1] for f in F) // 3 for k in range(len(s.FAR))]); head['terrain'] = dict(size=s.size, n=s.n, x0=s.x0, z0=s.z0, h=put(steps(np.round((s.H.reshape(-1) - lo) / hs).astype(np.uint16))), ho=lo, hs=hs, w=put(flat(W * 255)), c=put(flat(C * 255)), l=put(flat(np.concatenate([L, np.ones((len(L), 1))], -1) * 255)), v=F, m=at, ix=put(steps(np.concatenate(IX).astype(np.uint16))) if IX else 0)


def walkgrid(bounds, cell=.25, top=60., clear=.30, step=.55, floors=None, seeds=None, water=None, mask=None):
    """Where feet can go: the first floor met from above (roofs and leaves are 'over' and do not count), with room for shoulders."""
    x0, z0, x1, z1 = bounds
    def run(head, put, g, terrain):
        nx, nz = int((x1 - x0) / cell), int((z1 - z0) / cell); X, Z = np.meshgrid(x0 + (np.arange(nx) + .5) * cell, z0 + (np.arange(nz) + .5) * cell); tri = [v['p'][v['t']] for v in g.V if v['grp'] in ('solid', 'floor')]; tri += [terrain.tris()] if terrain is not None else []; sc = scene(np.concatenate(tri)); n = nx * nz; tp = np.full(n, top) if floors is None else floors(X.ravel(), Z.ravel()); D = np.tile(np.array([[0, -1, 0]], np.float32), (n, 1)); t = np.min([sc.run(np.stack([X.ravel() + ox, tp, Z.ravel() + oz], 1).astype(np.float32), D, query='DISTANCE') for ox, oz in ((0, 0), (.06, .05), (-.06, -.05), (.05, -.06), (-.05, .06))], axis=0); hit = t < 1e6; H = np.where(hit, tp - t, -99.); ok = hit.copy(); H = H.reshape(nz, nx)
        gx = np.maximum(np.abs(np.diff(H, axis=1, prepend=H[:, :1])), np.abs(np.diff(H, axis=1, append=H[:, -1:]))); gz = np.maximum(np.abs(np.diff(H, axis=0, prepend=H[:1])), np.abs(np.diff(H, axis=0, append=H[-1:]))); ok = ok.reshape(nz, nx) & (np.minimum(gx, 9) < step) & (np.minimum(gz, 9) < step)
        if water is not None: ok &= H > water
        if mask is not None: ok &= mask(X, Z)
        for h in (.45, 1.1):
            for a in range(8): d = np.array([np.sin(a * TAU / 8), 0, np.cos(a * TAU / 8)], np.float32); o = np.stack([X.ravel(), H.ravel() + h, Z.ravel()], 1).astype(np.float32); t = sc.run(o, np.tile(d, (n, 1)), query='DISTANCE'); ok &= (t > clear).reshape(nz, nx)
        from scipy.ndimage import label
        if seeds is not None: lab, _ = label(ok); keep = {lab[int((z - z0) / cell), int((x - x0) / cell)] for x, z in seeds} - {0}; print('walkable', ok.sum() * cell ** 2 // 1, 'm2 ->', end=' '); ok = np.isin(lab, list(keep)); print(ok.sum() * cell ** 2 // 1, 'm2')
        for n_, m in head['marks'].items():
            if isinstance(m, dict) and 'p' in m and not m.get('free'):
                i, j = int((m['p'][0] - x0) / cell), int((m['p'][2] - z0) / cell)
                if not (0 <= i < nx and 0 <= j < nz): print('  mark outside grid', n_); continue
                if not ok[j, i]: q = np.argwhere(ok); b = q[np.argmin(((q - [j, i]) ** 2).sum(1))]; print('  mark not walkable', n_, 'nearest', round(float(np.hypot(*(b - [j, i]))) * cell, 1), 'm'); 
                m['p'][1] = round(float(H[j, i]), 2)
        hb = np.where(ok, np.clip(np.round((H + 40) * 200), 1, 65535), 0).astype(np.uint16); raw = np.clip(np.round((H + 40) * 200), 0, 65535).astype(np.uint16); head['walk'] = dict(x0=x0, z0=z0, nx=nx, nz=nz, cell=cell, h=put(steps(hb.reshape(-1))), r=put(steps(raw.reshape(-1))))
        run.ok, run.H = ok, H
    return run
