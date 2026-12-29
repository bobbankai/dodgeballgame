"""A rock face as one sees it from far away: beds of stone, broken into rough blocks that lean and reach out or have fallen, smaller ones behind them, long cracks, ash on the ledges, rain running down.
   Sculpted from nothing, 24 by 24 metres, and it goes on without a seam on all four sides. For what lies closer there is stone2 (relief.py).
   usage: bluff.py <out folder> [preview.png]   ->  bluff.webp, 2048 square, grey, four fields of 1024: lean x (to the right), lean y (up),
   how open (1 = out in the light, 0 = deep in a crack), tone (0.5 = as it is; pale ledges, dark streaks)"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as GF, zoom
N, L = 2048, 24.0; px = L / N; R = np.random.default_rng(20)
G = lambda a, m: GF(a, m / px, mode='wrap')                                   # smooth by so many metres
def cloud(m, seed, oct=4, fall=.5):
    """periodic noise, features about m metres across, mean 0, spread about 1"""
    r = np.random.default_rng(seed); s = np.zeros((N, N)); k = 1.
    for o in range(oct):
        n = max(2, int(round(L / m * 2 ** o))); g = r.standard_normal((n, n)); g = np.pad(g, 3, mode='wrap'); z = zoom(g, N / n, order=3, mode='grid-wrap', grid_mode=True); c = int(round(3 * N / n)); s += k * z[c:c + N, c:c + N]; k *= fall
    return s / s.std()
v, u = np.mgrid[0:N, 0:N].astype(np.float32) * px; v = L - v                      # v upwards
from numba import njit
@njit(cache=True)
def lay(h, idn, B, P):
    """every block is a rough stone: the lowest of its planes; where blocks meet the one further out is seen"""
    n = h.shape[0]
    for k in range(len(B)):
        cx, cy, rx, ry = B[k]; i0, i1, j0, j1 = int((cx - rx) / PX), int((cx + rx) / PX) + 1, int((cy - ry) / PX), int((cy + ry) / PX) + 1
        for j in range(j0, j1):
            y = (j + .5) * PX - cy
            for i in range(i0, i1):
                x = (i + .5) * PX - cx; z = 1e9
                for q in range(P.shape[1]):
                    e = P[k, q, 0] + P[k, q, 1] * x + P[k, q, 2] * y
                    if e < z: z = e
                a, c = j % n, i % n
                if z > h[a, c]: h[a, c] = z; idn[a, c] = k
PX = px
big = cloud(8, 31, 2) * .42 + np.abs(cloud(4.5, 32, 2)) * -.30                 # buttresses and hollows
at = lambda f, x, y: f[int((y % L) / px) % N, int((x % L) / px) % N]
def stones(size, depth, seed, flat, missing):
    """a layer of blocks in beds; size = how thick the beds are, from .. to"""
    r = np.random.default_rng(seed); B, P = [], []; y = 0.; T = []
    while y < L: t = float(np.clip(r.lognormal(np.log((size[0] * size[1]) ** .5), .45), *size)); T.append(t); y += t
    T = np.array(T) * L / sum(T); E = np.r_[0, np.cumsum(T)]
    for b, t in enumerate(T):
        hard = r.normal(0, .55); W = []
        while sum(W) < L: W.append(float(np.clip(r.lognormal(np.log(t * flat), .55), t * .5, t * 5)))
        W = np.array(W) * L / sum(W); x = r.uniform(0, L)
        for w in W:
            x += w; cx, cy = x - w / 2, E[b] + t / 2 + r.normal(0, .10) * t; hw, hh = w / 2 * r.uniform(1.0, 1.18), t / 2 * r.uniform(1.0, 1.35); cy += (hh - t / 2) * r.uniform(-1, 1); f = depth * (hard + r.normal(0, .8) - (r.uniform(1.2, 2.4) if r.random() < missing else 0)) + at(big, cx, cy)
            tx, ty = r.normal(0, .27), r.normal(-.10, .24); pl = [(f, tx, ty)]                                   # its face
            for sx in (-1, 1): s = r.uniform(1.0, 4.0); pl.append((f + s * hw * r.uniform(.80, .98), -sx * s, r.normal(0, .3) * s))   # its sides, rarely square
            s = r.uniform(.7, 2.0); pl.append((f + s * hh * r.uniform(.70, .95), r.normal(0, .15) * s, -s)); s = r.uniform(2.2, 5); pl.append((f + s * hh * .97, r.normal(0, .12) * s, s))   # the weathered top, the bottom under which it is dark
            for _ in range(3):                                                                                                     # corners that broke off
                a = r.uniform(0, 2 * np.pi); s = r.uniform(.35, 1.1); d = r.uniform(.45, .85) * (abs(np.cos(a)) * hw + abs(np.sin(a)) * hh); pl.append((f + s * d, -np.cos(a) * s, -np.sin(a) * s))
            B.append((cx, cy, hw * 1.35 + .3, hh * 1.35 + .3)); P.append(pl)
    return np.array(B), np.array(P)
h = np.full((N, N), -9.); idn = np.zeros((N, N), np.int64); n0 = 0; own = []
for size, depth, seed, flat, missing, back in (((1.3, 4.2), .34, 41, 1.25, .10, 0), ((.55, 1.5), .22, 42, 1.5, .12, .16), ((.28, .7), .12, 43, 1.6, .1, .42)):   # large ones, smaller ones between and behind them, rubble in the gaps
    B, P = stones(size, depth, seed, flat, missing); P[:, :, 0] -= back; g = h.copy(); m = np.full((N, N), -1, np.int64); lay(g, m, B, P); idn = np.where(m >= 0, m + n0, idn); h = g; n0 += len(B)
h = np.maximum(h, G(h, 1.2) - 1.1)                                                                                        # no holes without a bottom
h += G(cloud(.5, 6, 3) * .020 + np.minimum(cloud(.26, 7, 2), 0) * .016, .012) - np.clip(cloud(1.1, 5, 2) - 1.0, 0, None) * .07      # rough, with flakes off
for k in range(4):                                                                                                         # long cracks through many beds, from corner to corner
    r = np.random.default_rng(70 + k); x0, y0, len_ = r.uniform(0, L), r.uniform(0, L), r.uniform(5, 10); yy = (v[:, 0] - y0) % L; K = np.r_[0, np.cumsum(r.uniform(.35, 1.1, 40))]; X = np.r_[0, np.cumsum(r.normal(0, .30, 40))]; path = (x0 + np.interp(yy, K, X))[:, None]; d = np.abs((u - path + L / 2) % L - L / 2); wd = .045 * np.clip(np.sin(np.pi * np.clip(yy / len_, 0, 1)), 0, 1)[:, None] ** .5 + 1e-4; h -= .30 * np.exp(-(d / wd) ** 2) * (yy < len_)[:, None]
h = G(h, .018); tone = np.random.default_rng(12).normal(0, .085, n0 + 1)[idn]; tone = G(tone, .03); crack = np.clip(G(h, .12) - h - .05, 0, .3) / .3
top = np.clip(G((np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * px) * -1, .05) - .55, 0, 1)                              # where it leans up like a shelf: sand and ash lie there
# normals, how open it is, tone
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px); lim = lambda x: x / np.sqrt(1 + (x / 1.6) ** 2); lx, ly = -lim(gx), -lim(gy)
op = 1 - np.clip(np.clip(G(h, .10) - h, 0, None) * 4.2 + np.clip(G(h, .35) - h, 0, None) * 1.5 + np.clip(G(h, 1.1) - h, 0, None) * .45, 0, .92)
rain = GF(np.random.default_rng(9).standard_normal((N, N)), (1.7 / px, .07 / px), mode='wrap'); rain = np.clip(rain / rain.std() - .5, 0, 2.2) * np.clip(1 - top * 3, 0, 1); to = .5 + tone * .9 + np.clip(ly, 0, 1) * .16 + top * .20 - rain * .075 + cloud(3.2, 10, 4) * .035 - crack * .10
def half(x): return x.reshape(N // 2, 2, N // 2, 2).mean((1, 3))
F = [half(lx) * .30 + .5, half(ly) * .30 + .5, half(op), half(to)]; q = np.block([[F[0], F[1]], [F[2], F[3]]]); a = Image.fromarray((np.clip(q, 0, 1) * 255 + .5).astype(np.uint8)); a.save(sys.argv[1] + '/bluff.webp', quality=90, method=6)
print('blocks', n0, 'lean', np.abs(lx).mean().round(3), 'open', op.mean().round(3), 'tone', to.mean().round(3), to.std().round(3))
if len(sys.argv) > 2:
    n = np.stack([lx, ly, np.ones_like(lx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); s = np.array([-.62, .55, .56]); s = s / np.linalg.norm(s); d = np.clip(n @ s, 0, 1); c = (np.array([.20, .20, .26]) * (op ** 1.4)[..., None] + d[..., None] * np.array([.86, .84, .80]) * (op ** .6)[..., None]) * (to * 1.1)[..., None]; im = Image.fromarray((np.clip(c, 0, 1) ** (1 / 1.7) * 255).astype(np.uint8)); o = Image.new('RGB', (1600, 1200)); o.paste(im.resize((800, 800), Image.LANCZOS), (0, 0)); o.paste(im.resize((800, 800), Image.LANCZOS), (800, 0)); o.paste(im.resize((400, 400), Image.LANCZOS), (0, 800)); o.paste(im.crop((300, 300, 900, 700)).resize((600, 400)), (400, 800)); [o.paste(Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8)).resize((300, 200)).convert('RGB'), (1000 + 300 * (i % 2), 800 + 200 * (i // 2))) for i, f in enumerate(F)]; o.save(sys.argv[2])
