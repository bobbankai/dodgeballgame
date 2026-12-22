"""Skies, marched once so the game never has to. Heaped summer clouds round half the horizon (seen twice round the whole),
and a deck of storm cloud seen from below. Each is lit on its own from every side, so any sun can be mixed from them.
python tools/env/clouds.py heap|deck [preview.png] -> public/env/sky_{heap,deck}_{a,b}.webp"""
import os, sys, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/env/'); TAU = np.pi * 2; EX = ThreadPoolExecutor(4)
def vol(seed, n=96, slope=1.7, f0=2, f1=48):
    r = np.random.default_rng(seed); F = np.fft.rfftn(r.normal(size=(n, n, n))); f = np.sqrt(np.fft.fftfreq(n, 1 / n)[:, None, None] ** 2 + np.fft.fftfreq(n, 1 / n)[None, :, None] ** 2 + np.fft.rfftfreq(n, 1 / n)[None, None] ** 2); a = np.fft.irfftn(F * np.where((f >= f0) & (f <= f1), 1 / np.maximum(f, 1e-6) ** (slope + 1), 0), (n, n, n)); return ((a - a.mean()) / a.std()).astype(np.float32)
def puffs(seed, n=96, f=5):
    """Round heads packed together: one at a head's centre, nothing in the creases between."""
    r = np.random.default_rng(seed); g = np.stack(np.meshgrid(*[np.arange(f)] * 3, indexing='ij'), -1).reshape(-1, 3); P = (g + r.uniform(.1, .9, g.shape)) / f; o = np.stack(np.meshgrid(*[[-1, 0, 1]] * 3, indexing='ij'), -1).reshape(-1, 3); T = cKDTree(np.concatenate([P + k for k in o])); q = (np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).reshape(-1, 3) + .5) / n; d, _ = T.query(q, workers=4); return np.clip(1 - (d * f / .82) ** 2, 0, 1).reshape(n, n, n).astype(np.float32)
def at(v, p, k):
    """Sample a tiling volume at world points (km); k tiles a kilometre. Cut in slabs, four at a time."""
    n = v.shape[0]; out = np.empty(p[0].shape, np.float32); idx = np.array_split(np.arange(out.shape[-1]), 16)
    def go(i): out[..., i] = map_coordinates(v, [np.broadcast_to(x, out.shape)[..., i] * (k * n) for x in p], order=1, mode='grid-wrap')
    list(EX.map(go, idx)); return out
def window(a, ax, m, wrap=False):
    """Sum of the m cells that follow each cell along an axis."""
    a = np.moveaxis(a, ax, 0); n = len(a); c = np.concatenate([np.zeros_like(a[:1]), np.cumsum(np.concatenate([a, a[:m]]) if wrap else np.concatenate([a, np.zeros_like(a[:m])]), 0)]); return np.moveaxis(c[m + 1:m + 1 + n] - c[1:n + 1], 0, ax)
beer = lambda t: .72 * np.exp(-t) + .28 * np.exp(-.20 * t)
def save(name, A, B, prev=None):
    f = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(f(A)).save(OUT + f'sky_{name}_a.webp', quality=90, method=6); Image.fromarray(f(B)).save(OUT + f'sky_{name}_b.webp', quality=92, method=6); print(name, A.shape, [os.path.getsize(OUT + f'sky_{name}_{k}.webp') // 1024 for k in 'ab'], 'KB')


def heap():
    NA, NE, NR = 2048, 512, 60; E0, E1 = -2., 58.; th = np.arange(NA) / NA * np.pi; ph = np.radians(E0 + (np.arange(NE) + .5) / NE * (E1 - E0)); rad = 3.6 * (19 / 3.6) ** (np.arange(NR) / (NR - 1)); r = np.random.default_rng(12); t0 = time.time()
    F = np.full((NE, NA, NR), -1., np.float32)  # how far inside a mass each cell lies
    def ball(c, R, flat=.78):
        a, y, d = c; ce, se = np.cos(ph), np.sin(ph); D = np.hypot(d, y); k0, k1 = np.searchsorted(rad, [D - R * 1.3, D + R * 1.3]); e = np.arctan2(y, d); w = 1.25 * R / d; i0, i1 = np.searchsorted(ph, [e - w, e + w]); m = int(np.ceil(w / np.pi * NA)); ja = (int(a / np.pi * NA) + np.arange(-m, m + 1)); k1 = max(k1, k0 + 1)
        if i1 <= i0: return
        dt = (ja / NA * np.pi - a)[None, :, None]; pe = ph[i0:i1][:, None, None]; rr = rad[k0:k1][None, None]; hz = rr * np.cos(pe); x = hz * np.sin(dt); z = hz * np.cos(dt) - d; yy = rr * np.sin(pe) - y; yy = np.where(yy < 0, yy / flat, yy); q = 1 - np.sqrt(x * x + yy * yy + z * z) / R; ix = np.ix_(np.arange(i0, i1), ja % NA, np.arange(k0, k1)); o = F[ix]; h = np.clip(.5 + .5 * (q - o) / .22, 0, 1); F[ix] = np.where((q > -.5) | (o > -.5), o * (1 - h) + q * h + .22 * h * (1 - h), o)
    def mass(a, d, w, h, base=.95, lean=0., n=26):
        for i in range(n): t = (i / n) ** .8; s = (1 - t ** 1.5) * .92 + .16; g = w * s * .55; R = w * (.42 - .20 * t) * r.uniform(.75, 1.2); ball((a + (r.normal() * g + lean * t * w) / d, base + R * .55 + t * h, d + r.normal() * g * .7), R)
    mass(.62, 9.5, 2.1, 4.9, lean=.5, n=54); mass(.36, 10.5, 1.7, 2.4, n=26); mass(.95, 11, 1.9, 2.0, n=26)  # the great tower and its shoulders
    mass(2.25, 11.5, 2.0, 3.6, lean=-.4, n=40); mass(2.56, 12, 1.6, 1.7, n=20)
    for i in range(24): a = i / 24 * np.pi + r.normal() * .05; mass(a, r.uniform(12, 17), r.uniform(1.0, 1.9), r.uniform(.3, 1.5), n=12)  # banks on the horizon
    for i in range(17): a, d = r.uniform(0, np.pi), r.uniform(4.6, 9); mass(a, d, r.uniform(.28, .75), r.uniform(.05, .35), base=r.uniform(1.5, 3.4), n=9)  # fair-weather puffs
    print('masses', round(time.time() - t0, 1), flush=True); inside = F > -.45; X = (rad[None, None] * np.cos(ph)[:, None, None] * np.sin(2 * th)[None, :, None] * .8).astype(np.float32); Z = (rad[None, None] * np.cos(ph)[:, None, None] * np.cos(2 * th)[None, :, None] * .8).astype(np.float32); Y = (rad[None, None] * np.sin(ph)[:, None, None]).astype(np.float32) + 0 * X[:1, :1]
    A1, A2, A3, W = puffs(1, f=5), puffs(2, f=7), puffs(3, f=9), vol(4); n = np.zeros_like(F); w = at(W, (X, Y, Z), .16); n += at(A1, (X + w * .10, Y, Z), .19) * .50; n += at(A2, (X, Y + w * .05, Z), .37) * .29; n += at(A3, (X, Y, Z + w * .03), .74) * .20; n += w * .10; print('detail', round(time.time() - t0, 1), flush=True)
    D = np.clip((F + (n - .56) * .95) * 5.5, 0, 1) * inside; base = np.clip((Y - .80 - .10 * w) * 7, 0, 1); D *= base; del F, n, inside
    dr = np.gradient(rad).astype(np.float32); ds = rad * np.pi / NA; de = rad * np.radians((E1 - E0) / NE); sg = 9.; q = 3.0  # extinction to the eye, and toward the light (softer: light scatters on)
    od = D * (sg * dr); T = np.exp(-np.concatenate([np.zeros_like(od[..., :1]), np.cumsum(od, 2)[..., :-1]], 2)); wt = T * (1 - np.exp(-od)); al = wt.sum(2); eps = al + 1e-4; tk = np.minimum(od.sum(2), 12)
    def comp(tau): return (beer(tau) * wt).sum(2) / eps
    def side(ax, step, rev, wrap):  # shade gathered over about 1.6 km toward the light
        o = np.empty_like(D)
        def go(k): m = max(2, min(int(1.6 / step[k]), D.shape[ax] - 1)); a = D[..., k]; a = np.flip(a, ax) if rev else a; s = window(a, ax, m, wrap) * (q * step[k]); o[..., k] = np.flip(s, ax) if rev else s
        list(EX.map(go, range(NR))); return o
    R = comp(side(1, ds, False, True)); L = comp(side(1, ds, True, True)); Up = comp(side(0, de, False, False)); print('sides', round(time.time() - t0, 1), flush=True)
    c = np.cumsum(D * (q * dr), 2); K = comp(np.minimum(c[..., -1:] - c, 12)); Fr = comp(np.concatenate([np.zeros_like(c[..., :1]), c[..., :-1]], 2) * .55); occ = np.stack([gaussian_filter(D[..., k], (min(26, .30 / de[k]), min(26, .30 / ds[k])), mode=('nearest', 'wrap')) for k in range(0, NR)], 2); Fr = Fr * .45 + .55 * ((1 - .85 * np.clip(occ, 0, 1)) * wt).sum(2) / eps * 1.45
    def fill(a):  # carry the light a little past the edge so nothing dark shows through a soft rim
        w = al ** 2 + 1e-5; s = (6, 6); m = ('nearest', 'wrap'); b = gaussian_filter(a * w, s, mode=m) / gaussian_filter(w, s, mode=m); k = np.clip(al * 3, 0, 1); return a * k + b * (1 - k)
    soft = np.clip(1 - np.exp(-tk * .55), 0, 1); st = lambda a: np.clip((a - np.percentile(a[al > .5], 1)) / (np.percentile(a[al > .5], 99) - np.percentile(a[al > .5], 1)), 0, 1); A = np.stack([fill(st(x)) for x in (R, Up, L)], -1)[::-1]; B = np.stack([fill(st(K)), soft, fill(st(Fr))], -1)[::-1]; print('done', round(time.time() - t0, 1)); return A, B


def deck():
    N, H = 1024, 40; ks = 9.0; x = np.arange(N) / N * ks; h = np.linspace(0, 1.5, H); X, Z, Y = [a.astype(np.float32) for a in np.meshgrid(x, x, h, indexing='ij')]; t0 = time.time(); W, A1, A2, A3 = vol(21, slope=1.5, f0=1), puffs(22, f=4), puffs(23, f=6), puffs(24, f=8); k = 1 / ks
    c = at(W, (X, Y * .7, Z), k) * .5 + at(W, (Z + 3, Y, X), 2 * k) * .25; n = at(A1, (X + c * .12, Y, Z), 2 * k) * .46 + at(A2, (X, Y, Z + c * .1), 4 * k) * .30 + at(A3, (X, Y, Z), 8 * k) * .22; sh = np.clip(Y / .28, 0, 1) * np.clip((1.5 - Y) / .75, 0, 1); D = np.clip((c * .62 + (n - .48) * 1.25 + .16 - (1 - sh) * .95) * 3.4, 0, 1); print('detail', round(time.time() - t0, 1), flush=True)
    dy = 1.5 / (H - 1); dx = ks / N; sg, q = 7., 2.6; od = D * sg * dy; T = np.exp(-np.concatenate([np.zeros_like(od[..., :1]), np.cumsum(od, 2)[..., :-1]], 2)); wt = T * (1 - np.exp(-od)); eps = wt.sum(2) + 1e-4; m = int(1.5 / dx); comp = lambda tau: (beer(tau) * wt).sum(2) / eps
    sd = lambda ax, rev: comp((np.flip(window(np.flip(D, ax), ax, m, True), ax) if rev else window(D, ax, m, True)) * (q * dx)); px, nx, pz, nz = sd(0, False), sd(0, True), sd(1, False), sd(1, True); cc = np.cumsum(D, 2) * dy * q; top = comp(cc[..., -1:] - cc); tot = od.sum(2); soft = 1 - np.exp(-tot * .22); print('sides', round(time.time() - t0, 1), flush=True)
    st = lambda a: np.clip((a - np.percentile(a, 1)) / (np.percentile(a, 99) - np.percentile(a, 1)), 0, 1); return np.stack([st(px), st(top), st(nx)], -1).transpose(1, 0, 2), np.stack([st(pz), np.clip(soft, 0, 1), st(nz)], -1).transpose(1, 0, 2)



def tidy(A, B, scrap=2600, hole=2400):
    """Sweep the panorama: lone scraps of cloud go, pin-holes in a cloud are closed with the light around them."""
    from scipy.ndimage import label
    A, B = A.copy(), B.copy(); g = B[..., 1]; W = g.shape[1]; lab = lambda m: label(np.concatenate([m, m], 1))[0]  # laid out twice: the picture wraps
    def small(m, n):
        L = lab(m); c = np.bincount(L.ravel()); keep = (c < n) & (np.arange(len(c)) > 0); q = keep[L]; return q[:, :W] & q[:, W:] & m
    s = small(g > .16, scrap); s = gaussian_filter(s.astype(np.float32), 2.5, mode=('nearest', 'wrap')); g *= 1 - np.clip(s * 3, 0, 1)
    from scipy.ndimage import binary_closing; y = np.arange(g.shape[0])[:, None]; r = 13; disk = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r; t = np.concatenate([g, g, g], 1) > .5; notch = binary_closing(t, disk)[:, W:2 * W] & (g < .8) & (y > g.shape[0] * .77)
    h = small(g < .80, hole) | notch; f = np.clip(gaussian_filter(h.astype(np.float32), 2., mode=('nearest', 'wrap')) * 3, 0, 1); w = np.clip(g - .6, 0, 1) * (1 - f) + 1e-6; m = ('nearest', 'wrap')
    for P, ks in ((A, (0, 1, 2)), (B, (0, 2))):
        for k in ks: b = sum(gaussian_filter(P[..., k] * w, q, mode=m) / gaussian_filter(w, q, mode=m) for q in (5, 11)) / 2; P[..., k] = P[..., k] * (1 - f) + b * f
    B[..., 1] = np.maximum(g, f); return A, B


if __name__ == '__main__':
    n = sys.argv[1]
    if n == 'tidy': A, B = [np.asarray(Image.open(OUT + f'sky_heap_{q}.webp').convert('RGB')).astype(np.float32) / 255 for q in 'ab']; save('heap', *tidy(A, B)); sys.exit()
    A, B = globals()[n](); A, B = tidy(A, B) if n == 'heap' else (A, B); save(n, A, B)
    if len(sys.argv) > 2:
        lit = lambda w: np.clip(w[0] * A[..., 0] + w[1] * A[..., 1] + w[2] * A[..., 2] + w[3] * B[..., 0] + w[4] * B[..., 2], 0, 1)[..., None]; a = np.clip((B[..., 1:2] - .25) / .35, 0, 1); a = a * a * (3 - 2 * a); rows = []
        for w, s, l, d in (((.35, .45, 0, 0, .2), (.30, .55, .86), (1., .98, .94), (.50, .60, .82)), ((0, .1, .75, .1, .05), (.90, .62, .50), (1., .80, .55), (.46, .36, .56)), ((0, .25, 0, .7, .05), (.10, .14, .30), (.45, .55, .85), (.06, .08, .18))): c = np.array(d) + (np.array(l) - np.array(d)) * lit(w); rows.append(np.array(s) * (1 - a) + c * a)
        im = Image.fromarray((np.clip(np.concatenate(rows), 0, 1) ** (1 / 1.15) * 255).astype(np.uint8)); im.resize((im.width * 1400 // max(im.width, 1400), im.height * 1400 // max(im.width, 1400)), Image.LANCZOS).save(sys.argv[2])
