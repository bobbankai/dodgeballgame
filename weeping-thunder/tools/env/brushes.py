"""Tools for painting surfaces in numpy: noise that tiles, cells, stamped strokes, and the last passes a painter makes
over a form (light from above, dark in the cracks, a bright worn edge). Everything wraps, so every picture is a tile."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, uniform_filter
from scipy.spatial import cKDTree
S = 1024; TAU = np.pi * 2
V, U = np.mgrid[0:S, 0:S] / S  # row = v, column = u
def G(a, s): return gaussian_filter(a, s, mode='wrap')
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(a): a = a - a.mean(); return a / (a.std() + 1e-9)
def noise(seed, f0, f1=512, slope=1.2, ax=1., ay=1.):
    """Noise with chosen grain: energy between f0 and f1 cycles a tile, stretched by ax/ay (large = short that way)."""
    r = np.random.default_rng(seed); F = np.fft.rfft2(r.normal(size=(S, S))); fy = np.fft.fftfreq(S, 1 / S)[:, None] / ay; fx = np.fft.rfftfreq(S, 1 / S)[None] / ax; f = np.hypot(fx, fy); w = np.where((f >= f0) & (f <= f1), 1 / np.maximum(f, 1e-6) ** slope, 0); return norm(np.fft.irfft2(F * w, (S, S)))
def warp(a, dx, dy, order=1): return map_coordinates(a, [(V * S + dy) % S, (U * S + dx) % S], order=order, mode='grid-wrap')
def points(seed, n, relax=4, asp=1.):
    r = np.random.default_rng(seed); P = r.uniform(0, 1, (n, 2))
    if relax:
        q = r.uniform(0, 1, (n * 60, 2))
        for _ in range(relax): _, i = tree(P, asp).query(q * [1, asp]); i %= n; d = (q - P[i] + .5) % 1 - .5; P = (P + np.stack([np.bincount(i, d[:, k], n) for k in (0, 1)], 1) / np.maximum(np.bincount(i, minlength=n), 1)[:, None]) % 1
    return P
def tree(P, asp=1.): o = np.array([[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]); return cKDTree(np.concatenate([P + k for k in o]) * [1, asp])
def cells(P, wx=0, wy=0, asp=1., off=None):
    """Which stone each spot belongs to, how far it is from that stone's edge (in tiles), and where it lies on the stone."""
    n = len(P); u, v = (U + wx).ravel(), (V + wy).ravel(); T = tree(P, asp); d, i = T.query(np.stack([u, v * asp], 1), k=3, workers=2); D = T.data; a, b, c = D[i[:, 0]], D[i[:, 1]], D[i[:, 2]]
    e = np.minimum((d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(b - a, axis=1) + 1e-9), (d[:, 2] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(c - a, axis=1) + 1e-9)); return (i[:, 0] % n).reshape(S, S), e.reshape(S, S), (u - a[:, 0]).reshape(S, S), (v * asp - a[:, 1]).reshape(S, S) / asp
def facets(seed, n, tilt=1., asp=1., wob=.01):
    """A chiselled face: tilted planes meeting in crisp ridges. Mean 0, about -1..1."""
    r = np.random.default_rng(seed); P = points(seed + 1, n, 2, asp); T = tree(P, asp); w = noise(seed + 2, 3, 40, 1.6) * wob; w2 = noise(seed + 3, 3, 40, 1.6) * wob; q = np.stack([(U + w).ravel(), (V + w2).ravel() * asp], 1); d, i = T.query(q, k=6, workers=2); g = r.normal(size=(n, 2)) * tilt; h = r.uniform(-.25, .25, n); D = T.data; j = i % n
    H = h[j] + ((q[:, None] - D[i]) * g[j]).sum(-1) * np.sqrt(n) - d * np.sqrt(n) * .55; return norm(H.max(1).reshape(S, S))
def normals(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5; n = np.stack([-gx * k, -gy * k, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def cavity(h, k=1.): return np.clip(((h - G(h, 2.2)) * 5 + (h - G(h, 7)) * 2.4 + (h - G(h, 22)) * 1.1) * k, -1, 1)
def kuwahara(a, r):
    """Four overlapping quadrants, the calmest wins: photographic grain becomes dabs of paint."""
    lum = a @ np.array([.3, .59, .11]); best = None
    for sy in (-1, 1):
        for sx in (-1, 1):
            f = lambda x: np.roll(uniform_filter(x, r + 1, mode='wrap'), (sy * (r // 2 + 1), sx * (r // 2 + 1)), (0, 1)); m = f(lum); v = f(lum * lum) - m * m; c = np.stack([f(a[..., k]) for k in range(3)], -1); w = 1 / (1e-6 + np.maximum(v, 0)) ** 2.2; best = (c * w[..., None], w) if best is None else (best[0] + c * w[..., None], best[1] + w)
    return best[0] / best[1][..., None]
class Sheet:
    """Paper for stamped strokes. Each stamp has its own shape, tone and lift; later stamps lie over earlier ones."""
    def __init__(s, tone, height=None): s.c = np.broadcast_to(np.asarray(tone, float), (S, S, 3)).copy(); s.h = np.zeros((S, S)) if height is None else height.copy(); s.a = np.zeros((S, S))
    def stamp(s, u, v, alpha, col, lift, shade=0.):
        n, m = alpha.shape; y = (int(v * S) - n // 2 + np.arange(n)) % S; x = (int(u * S) - m // 2 + np.arange(m)) % S; ix = np.ix_(y, x); a = alpha[..., None]; s.c[ix] = s.c[ix] * (1 - a) + col * a; s.h[ix] = s.h[ix] * (1 - alpha) + lift * alpha; s.a[ix] = np.maximum(s.a[ix], alpha)
    def shade(s, u, v, alpha, k): n, m = alpha.shape; ix = np.ix_((int(v * S) - n // 2 + np.arange(n)) % S, (int(u * S) - m // 2 + np.arange(m)) % S); s.c[ix] *= 1 - alpha[..., None] * k
def stroke(L, W, ang, bend=0., tip=1.6, root=.35, aa=1.1):
    """One tapering, bending mark. Returns coverage, distance along it 0..1 and across it -1..1."""
    R = int(L * .5 + abs(bend) * L * .5 + W + 3); y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(float); ca, sa = np.cos(ang), np.sin(ang); t = (x * ca + y * sa) / L + .5; w = -x * sa + y * ca - bend * L * ((t - .5) ** 2 - .08) * 1.6; q = np.clip(t, 0, 1); prof = W * np.minimum((q + .02) / root, 1) ** .6 * np.clip(1 - q, 0, 1) ** (1 / tip); return np.clip((prof - np.abs(w)) / aa + .5, 0, 1) * (t > -.02) * (t < 1.02), q, w / np.maximum(prof, .5)
def paint(tone, h, cav=.5, up=0., lift=0., dabs=2, relief=1.):
    """Last passes: a little light from +v, dark cracks that lean cool, warm bright edges, then the grain pulled into dabs."""
    c = cavity(h, relief); a = tone if tone.ndim == 3 else np.repeat(tone[..., None], 3, -1); n = normals(h, 26 * relief); a = a * (1 + up * n[..., 1:2])
    dark = np.clip(-c, 0, 1)[..., None]; lite = np.clip(c, 0, 1)[..., None]; a = a * (1 - dark * cav * np.array([1.04, 1., .90])) * (1 + lite * cav * .85 * np.array([1.05, 1., .90])) + lift
    if dabs: a = a * .35 + kuwahara(a, dabs) * .65
    return a, c
