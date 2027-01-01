# Turns scanned ground (Poly Haven, CC0) into ground that looks painted by hand. Same idea as paint.py (stone): the noise of the
# photograph goes, the things that lie there stay: every pebble, leaf and slab keeps its shape, gets one calm tone, a lit side
# and a drawn edge where it touches the earth.
#   python tools/fx/ground.py <folder of scans> public/world/ground [preview.png] [only,these]
#
# One grey picture for each kind of ground (see src/render/ground.ts): dry earth, cracked mud, a trodden way, dead leaves, river
# pebbles, old flagstones, cobbles. Each repeats without a seam and holds four fields, two across, two down:
#   tone   = lighter or darker than the ground's own colour (0.5 = as it is); drawn lines and the shade under a leaf are its darkest part
#   things = how much this point is a THING lying there (pebble, leaf, slab) and not the earth between them: it gets a colour of its own
#   lean x, lean y = which way the surface leans (0.5 = level), x to the right, y down the picture. The painted light comes from the upper left
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label, maximum_filter, minimum_filter, median_filter
from skimage.segmentation import watershed
from skimage.feature import peak_local_max
from paint import brush, cracks, scan
G = lambda a, s: gaussian_filter(a, s, mode='wrap')
norm = lambda a, lo=1, hi=99: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo) + 1e-9), 0, 1)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
LT = np.array([-.55, .62, .56]); LT /= np.linalg.norm(LT)

def pieces(H, size, floor, depth):
    """things that lie on the ground, found by their relief: every hill of the height picture that rises enough above its surroundings is one"""
    n = H.shape[0]; P = 64; h = np.pad(H, P, mode='wrap'); s = gaussian_filter(h, size * .22); base = gaussian_filter(h, size * 2.2); up = s - base; mask = up > floor
    pk = peak_local_max(s, min_distance=max(2, int(size * .42)), labels=mask.astype(int), exclude_border=False); mk = np.zeros(h.shape, int); mk[tuple(pk.T)] = np.arange(1, len(pk) + 1); lab = watershed(-s, mk, mask=mask); return lab[P:-P, P:-P], (step(floor, floor + depth, up))[P:-P, P:-P]

def ground(d, things=None, relief=.6, own=.4, R=6, calm=.55, crack=None, broad=.25, flat=.5, tone_things=.5, line=.9, gain=1.0, steep=9):
    """`things` = (size in points, how high above the ground, over what height they fade in)"""
    D, H, A, N = scan(d); L = D.mean(-1); L = L / G(L, 70) - 1; H = norm(H, .2, 99.8); Hh = H - G(H, 90); Hh = norm(Hh, .2, 99.8); lam = N @ LT; lam -= G(lam, 80); big = G(Hh, 6) - G(Hh, 50)
    v = relief * lam / (lam.std() + 1e-6) * .13 + own * L / (L.std() + 1e-6) * .10 + broad * big / (big.std() + 1e-6) * .10 - .16 * (1 - A); v -= v.mean(); X = np.clip(.5 + v * gain, 0, 1)
    X = brush(np.repeat(X[..., None], 1, -1), R, 8.0)[..., 0]; it = np.zeros_like(X); ink = np.zeros_like(X)
    if things:
        lab, it = pieces(Hh, *things); n = lab.max() + 1; c = np.bincount(lab.ravel(), minlength=n).astype(float); m = np.bincount(lab.ravel(), X.ravel(), n) / np.maximum(c, 1); one = m[lab]; lit = np.bincount(lab.ravel(), (N @ LT).ravel(), n) / np.maximum(c, 1)
        s = np.clip((N @ LT) - lit[lab], -.6, .6); own_tone = .5 + (one - .5) * 1.5 + step(-.05, .35, s) * .16 - step(.05, .45, -s) * .20       # one tone each, a lit side, a shaded side: two steps, not a gradient
        X = X * (1 - it * tone_things) + own_tone * it * tone_things; small = c[lab] < 14; it = np.where(small, it * .4, it)
        hi, lo = maximum_filter(lab, 3, mode='wrap'), minimum_filter(lab, 3, mode='wrap'); big_ = maximum_filter(np.where(lab > 0, c[lab], 0), 3, mode='wrap') > 20; e = (hi != lo) & big_ & ((lo == 0) | (G(Hh, 1) < G(Hh, 4) - .008)); ink = np.clip(G(e.astype(float), .8) * 1.25, 0, 1)   # round every thing; between two that touch only where there is a real gap
    k = np.round((X - .5) / .07) * .07 + .5; X = X * (1 - calm) + G(k, .8) * calm; edge = np.clip((X - G(X, 1.8)) * 5, 0, 1); X = X + edge * .12
    if crack: ink = np.maximum(ink, cracks(L * .5 + .5, A, *crack))
    shade = np.clip((G(Hh, 9) - Hh) * 5 - .12, 0, 1) * .5 * (1 - it) + np.clip(1 - A, 0, 1) * .35; ink = np.clip(ink * line + shade * flat, 0, 1)
    h = G(Hh, 1.1); nx, ny = [(np.roll(h, 1, a) - np.roll(h, -1, a)) * steep for a in (1, 0)]; soft = np.sqrt(1 + nx * nx + ny * ny)
    return np.stack([np.clip(X, 0, 1), np.clip(it, 0, 1), nx / soft, ny / soft, 1 - .8 * ink], -1)

def noise2(rng, n, f):
    """smooth noise that repeats, about -1 .. 1; f = how many hills across"""
    g = rng.standard_normal((f, f)); g = np.asarray(Image.fromarray(np.pad(g, 3, mode='wrap').astype(np.float32)).resize((int(n * (f + 6) / f),) * 2, Image.BICUBIC)); o = int(n * 3 / f); return g[o:o + n, o:o + n]
def leaves(d, n=1024, many=330, twigs=70, seed=5):
    """what a photograph cannot give cleanly: single leaves, drawn one after the other onto the dark mould below them. Each has two
    halves that lean apart (one lit, one not), a midrib, a torn edge here and there, and throws a small shade on what it lies on"""
    r = np.random.default_rng(seed); B = ground(d, None, relief=.5, own=.45, R=7, broad=.1, flat=.6); T = .5 + (B[..., 0] - .5) * .8 - .05; I = np.zeros((n, n)); K = 1 - (1 - B[..., 4]) * .7; NX = B[..., 2] * .5; NY = B[..., 3] * .5; yy, xx = np.mgrid[-80:81, -80:81].astype(float); L2 = LT[:2] / np.linalg.norm(LT[:2]); edge = noise2(r, n, 90)
    jobs = [('leaf', i) for i in range(many)] + [('twig', i) for i in range(twigs)]; r.shuffle(jobs)
    for what, _ in jobs:
        cx, cy = r.integers(0, n, 2); an = r.uniform(0, 2 * np.pi); c, s = np.cos(an), np.sin(an); ju = (cy + yy.astype(int)) % n; iu = (cx + xx.astype(int)) % n; u = xx * c + yy * s; v = -xx * s + yy * c; tone = r.uniform(.40, .64)
        if what == 'leaf':
            ln = r.uniform(26, 46); wd = ln * r.uniform(.17, .27); bend = r.uniform(-.35, .35); t = u / ln + .5; v = v - bend * ln * (t - .5) ** 2 * 1.4; fat = np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** r.uniform(.62, .95)), 0, 1) ** .85; w = wd * fat + edge[ju, iu] * .9 * (r.random() < .55); d_ = np.abs(v) - w; ins = (t > 0) & (t < 1) & (d_ < 0); stem = (t <= .02) & (t > -.22) & (np.abs(v - (t * 4) ** 2 * .6) < .9)
            side = np.sign(v); lean = r.uniform(.25, .5); nx, ny = -s * side * lean, c * side * lean; curl = r.uniform(-.3, .3); nx, ny = nx + c * curl * (t - .5) * 2, ny + s * curl * (t - .5) * 2
            lit = nx * L2[0] - ny * L2[1]; vein = np.exp(-(v / .75) ** 2) * (t < .93) * .75 + np.exp(-(((np.abs(v) * .9 - (t * ln * .5) % (ln * .115)) / .55) ** 2)) * .20 * (fat > .3); col = tone + lit * .36 - vein * .22 + (np.abs(v) / np.maximum(w, 1) > .72) * .05; mask = ins | stem; rim = ins & (d_ > -1.3)
        else:
            ln = r.uniform(40, 130); th = r.uniform(1.0, 2.6); t = u / ln + .5; v = v - 5 * np.sin(t * r.uniform(2, 5) + r.uniform(0, 6)); w = th * (1 - .55 * np.clip(t, 0, 1)) + .3; mask = (t > 0) & (t < 1) & (np.abs(v) < w); nx, ny = -s * v / w * .7, c * v / w * .7; col = tone - .06 + (nx * L2[0] - ny * L2[1]) * .24; rim = mask & (np.abs(v) > w - .9) & (v * (c * -L2[1] - s * L2[0]) < 0)
        # its shade falls away from the light, softly; then the thing itself
        sh = gaussian_filter(np.roll(mask, (2, -int(round(-2 * -np.sign(L2[0])))), (0, 1)).astype(float), 1.3) * .7; J, Q = ju, iu; K[J, Q] *= 1 - sh * (1 - mask); T[J, Q] = np.where(mask, col, T[J, Q]); I[J, Q] = np.where(mask, 1, I[J, Q]); K[J, Q] = np.where(mask, np.where(rim & (nx * L2[0] - ny * L2[1] < .06), .45, 1), K[J, Q]); NX[J, Q] = np.where(mask, nx, NX[J, Q]); NY[J, Q] = np.where(mask, ny, NY[J, Q])
    return np.stack([np.clip(T, 0, 1), G(I, .55), G(NX, .7), G(NY, .7), np.clip(K, .2, 1)], -1)

KIND = dict(
    earth=lambda s: ground(f'{s}/rocky_trail_02', (15, .022, .05), relief=.55, own=.35, R=7, broad=.3),
    mud=lambda s: ground(f'{s}/mud_cracked_dry_riverbed_002', None, relief=.45, own=.3, R=7, crack=(.10, .20, 60), broad=.1, flat=.9, line=1),
    way=lambda s: ground(f'{s}/rocks_ground_03', (13, .05, .06), relief=.6, own=.45, R=6, broad=.35),
    leaves=lambda s: leaves(f'{s}/dry_decay_leaves'),
    pebbles=lambda s: ground(f'{s}/ganges_river_pebbles', (26, -.03, .05), relief=.45, own=.5, R=6, broad=.1, tone_things=.75, line=1),
    flags=lambda s: paved(f'{s}/grassy_cobblestone', (.42, .56), R=7, crack=(.10, .22, 90)),
    cobbles=lambda s: paved(f'{s}/cobblestone_floor_08', (.30, .46), R=6, crack=(.14, .30, 120)),
)
def paved(d, at, **k):
    """laid stone: the high, flat parts are the slabs, what grows and gathers between them is the ground"""
    f = ground(d, None, relief=.45, own=.4, broad=.1, flat=.9, **k); H = norm(scan(d)[1], .2, 99.8); H = norm(H - G(H, 90), .2, 99.8); f[..., 1] = step(*at, G(H, 1.5)); f[..., 4] = np.minimum(f[..., 4], 1 - .55 * step(.10, .0, np.abs(G(H, 1.5) - at[0] - .02)) * (G(H, 1) < G(H, 5))); return f
if __name__ == '__main__':
    import os; src, out = sys.argv[1], sys.argv[2]; only = sys.argv[4].split(',') if len(sys.argv) > 4 else list(KIND); os.makedirs(out, exist_ok=True); show = []
    lin = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2; col = dict(earth=('#5a5452', '#8d8788'), mud=('#5d5654', '#5d5654'), way=('#625c5a', '#8f8a8a'), leaves=('#3c3634', '#8a6a4c'), pebbles=('#47444a', '#85838b'), flags=('#4c4a42', '#83807f'), cobbles=('#3f3b3c', '#7d7674'))
    for k in only:
        t = KIND[k](src); tone = np.clip(t[..., 0] * t[..., 4], 0, 1); tone += .5 - np.median(tone); q = [np.clip(tone, 0, 1), t[..., 1], t[..., 2] * .5 + .5, t[..., 3] * .5 + .5]; a = np.concatenate([np.concatenate(q[:2], 1), np.concatenate(q[2:], 1)], 0)
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'L').convert('RGB').save(f'{out}/{k}.webp', quality=78, method=6); print(k, os.path.getsize(f'{out}/{k}.webp') // 1024, 'KB', 'tone', q[0].mean().round(3), '±', q[0].std().round(3), 'things', q[1].mean().round(3), 'lean', np.abs(t[..., 2]).mean().round(3))
        b, th = map(lin, col[k]); x = q[0][..., None]; c = b * (1 - t[..., 1:2]) + th * t[..., 1:2]; c = c * np.maximum(1 + (x - .5) * 1.9, .08) * (1 + (x - .5) * np.array([.22, .02, -.24])); show.append(np.clip(c, 0, 1) ** (1 / 2.2))
    if len(sys.argv) > 3:
        while len(show) % 4: show.append(np.zeros_like(show[0]))
        Image.fromarray((np.concatenate([np.concatenate(show[i:i + 4], 1) for i in range(0, len(show), 4)], 0) * 255).astype(np.uint8)).resize((2400, 600 * (len(show) // 4)), Image.LANCZOS).save(sys.argv[3])
