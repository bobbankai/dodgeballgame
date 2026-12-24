"""Painted foliage cards: clusters of leaves, each a few strokes, dark behind and light in front. -> public/env/leaves.webp
`leaves.py only 2` paints one cell anew and leaves the others on the sheet as they are (a whole new sheet comes out a little different everywhere)."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
S = 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/env/leaves.webp'); r = np.random.default_rng(4); T = np.pi * 2
def poly(d, c, a, L, W, shape, col, vein=None):
    ca, sa = np.cos(a), np.sin(a); P = [(c[0] + (u * L) * ca - (v * W) * sa, c[1] + (u * L) * sa + (v * W) * ca) for u, v in shape]; d.polygon(P, fill=col)
    if vein: d.line([c, (c[0] + L * .85 * ca, c[1] + L * .85 * sa)], fill=vein, width=max(1, int(W * .08)))
LEAF = [(0, 0), (.15, .28), (.4, .5), (.68, .38), (1, 0), (.68, -.38), (.4, -.5), (.15, -.28)]; LONG = [(0, 0), (.12, .4), (.4, .5), (1, 0), (.4, -.5), (.12, -.4)]
def maple(d, c, a, R, col, vein):
    P = []
    for i in range(7): b = a + (i - 3) * .62; k = [.55, .82, .96, 1.1, .96, .82, .55][i] * R; P += [(c[0] + np.cos(b - .16) * k * .52, c[1] + np.sin(b - .16) * k * .52), (c[0] + np.cos(b) * k, c[1] + np.sin(b) * k), (c[0] + np.cos(b + .16) * k * .52, c[1] + np.sin(b + .16) * k * .52), (c[0] + np.cos(b + .31) * k * .30, c[1] + np.sin(b + .31) * k * .30)]
    P.append((c[0] - np.cos(a) * R * .15, c[1] - np.sin(a) * R * .15)); d.polygon(P, fill=col); [d.line([c, (c[0] + np.cos(a + (i - 3) * .62) * R * .7, c[1] + np.sin(a + (i - 3) * .62) * R * .7)], fill=vein, width=2) for i in range(1, 6)]
def g(v, tint=(1, 1, 1)): v = v * r.uniform(.93, 1.07); return tuple(int(np.clip(255 * v * t, 0, 255)) for t in tint) + (255,)
def cluster(fn, n, spread=.33, lo=.34, hi=.92, light=(-.4, -.8)):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(n):
        k = i / (n - 1); q = r.normal(size=2); q /= max(np.linalg.norm(q), .4); rad = spread * (1.12 - .42 * k) * np.sqrt(r.uniform(.05, 1)) * (.82 + .18 * np.sin(np.arctan2(q[1], q[0]) * 5 + n)); c = (S * (.5 + q[0] * rad), S * (.5 + q[1] * rad)); lit = .5 + .5 * (q @ np.array(light)) * rad / spread; fn(d, c, np.arctan2(q[1], q[0]) + r.normal() * .7, lo + (hi - lo) * (k * .62 + lit * .38), k)
    return im
def broad(d, c, a, v, k): poly(d, c, a, r.uniform(84, 132), r.uniform(44, 62), LEAF, g(v), g(v * .78))
def momiji(d, c, a, v, k): maple(d, c, a, r.uniform(58, 88), g(v), g(v * .8))
def sakura(d, c, a, v, k):
    R = r.uniform(24, 36); col = tuple(int(255 * x) for x in (min(1, .74 + v * .30), .44 + v * .50, .56 + v * .42)) + (255,); 
    for i in range(5): b = a + i * T / 5; e = (c[0] + np.cos(b) * R * .62, c[1] + np.sin(b) * R * .62); d.ellipse([e[0] - R * .48, e[1] - R * .48, e[0] + R * .48, e[1] + R * .48], fill=col)
    d.ellipse([c[0] - R * .2, c[1] - R * .2, c[0] + R * .2, c[1] + R * .2], fill=(214, 84, 120, 255))
def arc(p, a, L, bend, n=8): return [(p[0] + np.cos(a + bend * u * .5) * L * u, p[1] + np.sin(a + bend * u * .5) * L * u) for u in np.linspace(0, 1, n)]
def ribbon(d, P, w0, w1, col): P = np.array(P); D = np.gradient(P, axis=0); D /= np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-6); Nn = np.stack([-D[:, 1], D[:, 0]], 1); w = np.linspace(w0, w1, len(P))[:, None] / 2; d.polygon([tuple(q) for q in np.concatenate([P + Nn * w, (P - Nn * w)[::-1]])], fill=col)
def bough(k0=0, count=15):
    """One bough of a cedar seen from above, foot at the bottom: side sprays hung with thick strokes of needles, dark ones first."""
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); prof = lambda t: 1.42 * (t + .05) ** .30 * (1 - t) ** .92
    ribbon(d, arc((S * .5, S * .995), -np.pi / 2, S * .92, .05), 26, 6, g(.30, (1.1, .9, .72)))
    for layer in range(4):
        for i in range(count):
            t = (i + .5 + r.uniform(-.25, .25)) / count; x, y = S * .5 + r.normal() * 5, S * (.985 - .90 * t); Lb = S * .47 * prof(t) * r.uniform(.84, 1.08) * (1 - .07 * layer)
            for sg in ((-1, 1) if (i + layer) % 2 else (1, -1)):
                a = -np.pi / 2 + sg * (1.12 - .52 * t + r.normal() * .06); P = arc((x, y), a, Lb, sg * .42, 12); m = max(3, int(Lb / 26))
                if layer == 1: ribbon(d, P, 9, 3, g(.34, (1.1, .92, .75)))
                for j in range(m):
                    u = (j + .4) / m; q = P[min(11, int(u * 11))]; q2 = P[min(11, int(u * 11) + 1)]; b = np.arctan2(q2[1] - q[1], q2[0] - q[0]) if q2 != q else a; v = [.20, .38, .56, .74][layer] + .20 * u * (layer > 0) + r.normal() * .04; l = (86 - 40 * u) * (1 - .35 * t) * r.uniform(.8, 1.2)
                    if layer == 3 and r.uniform() < .55: continue
                    for s2 in (-1, 1): poly(d, q, b + s2 * (.62 - .25 * u) + r.normal() * .13, l, [30, 26, 21, 15][layer] * (1 - .3 * t), LONG, g(v * (1.0 if s2 * sg > 0 else .88)))
                    if j == m - 1: poly(d, q, b, l * 1.1, [28, 24, 19, 14][layer], LONG, g(v * 1.06))
    return im
def fit(im, k): o = Image.new('RGBA', (S, S)); w = int(S * k); o.paste(im.resize((w, S), Image.LANCZOS), ((S - w) // 2, 0)); return o
def fern():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); n = 13
    for i in range(n):
        k = i / (n - 1); sd = r.uniform(-1, 1) if i > 3 else [-1, 1, -.5, .5][i]; a = -np.pi / 2 + sd * 1.05; L = S * r.uniform(.66, .90) * (1 - .18 * abs(sd)); P = arc((S * .5 + sd * 26, S * .99), a, L, sd * 1.25, 26); v = .28 + .62 * k; ribbon(d, P, 11, 3, g(v * .8))
        for j in range(3, 26): u = j / 25; q = P[j]; q0 = P[j - 1]; b = np.arctan2(q[1] - q0[1], q[0] - q0[0]); l = 118 * np.sin(np.pi * min(1, u * .86 + .12)) ** .8 * (1 - .25 * u) + 8; [poly(d, q, b + s2 * 1.12 + r.normal() * .05, l, 25, LONG, g(v * (1. if s2 < 0 else .86) + .1 * u)) for s2 in (-1, 1)]
    return im
def wild():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); cols = [(255, 250, 240), (255, 214, 92), (150, 140, 255), (255, 168, 190), (250, 246, 236)]
    for i in range(46): x = S * (.5 + r.normal() * .17); a = -np.pi / 2 + r.normal() * .38; ribbon(d, arc((x, S), a, S * r.uniform(.30, .62), r.normal() * .8), r.uniform(11, 17), 1, (int(52 + 50 * i / 46), int(98 + 74 * i / 46), int(44 + 20 * i / 46), 255))
    for i in range(15):
        x = S * (.5 + r.uniform(-.27, .27)); a = -np.pi / 2 + r.normal() * .16; P = arc((x, S), a, S * r.uniform(.46, .86), r.normal() * .5); ribbon(d, P, 8, 5, (84, 132, 60, 255)); c = P[-1]; col = cols[int(r.integers(0, 5))]; R = r.uniform(42, 62); m = int(r.integers(6, 10)); sq = r.uniform(.55, .95); a0 = r.uniform(0, T)
        for j in range(m): b = a0 + j * T / m; e = (c[0] + np.cos(b) * R * .62, c[1] + np.sin(b) * R * .62 * sq); k = .84 + .16 * (np.sin(b) < 0); d.ellipse([e[0] - R * .34, e[1] - R * .30 * sq - 3, e[0] + R * .34, e[1] + R * .30 * sq + 3], fill=tuple(int(q * k) for q in col) + (255,))
        d.ellipse([c[0] - R * .24, c[1] - R * .22 * sq, c[0] + R * .24, c[1] + R * .22 * sq], fill=(236, 170, 50, 255))
    return im
def susuki():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(40): k = i / 39; sd = r.normal() * .5; ribbon(d, arc((S * .5 + r.normal() * 60, S), -np.pi / 2 + sd * .55, S * r.uniform(.45, .85), sd * 2.0), r.uniform(12, 18), 1, tuple(int(q * (.55 + .5 * k)) for q in (150, 142, 78)) + (255,))
    for i in range(13):
        sd = r.uniform(-1, 1); P = arc((S * .5 + sd * 70, S), -np.pi / 2 + sd * .30, S * r.uniform(.60, .80), sd * .55, 14); ribbon(d, P, 9, 6, (176, 156, 96, 255)); e = P[-1]; a = np.arctan2(P[-1][1] - P[-2][1], P[-1][0] - P[-2][0]); bend = (1 if sd > 0 else -1) * r.uniform(.5, 1.1); Q = arc(e, a, S * r.uniform(.17, .24), bend, 16)
        for ly in range(3):
            for j, q in enumerate(Q[:-1]):
                u = j / 15; b = np.arctan2(Q[j + 1][1] - q[1], Q[j + 1][0] - q[0]); v = [.62, .84, 1.][ly] * r.uniform(.94, 1.05); [ribbon(d, arc(q, b + s2 * r.uniform(.18, .55), (88 - 46 * u) * r.uniform(.8, 1.1), -s2 * .5, 5), 10 - ly * 2, 2, (int(min(255, 248 * v)), int(min(255, 232 * v)), int(min(255, 204 * v)), 255)) for s2 in (-1, 1)]
    return im
def bamboo(d, c, a, v, k): poly(d, c, np.pi / 2 + r.normal() * .55, r.uniform(190, 290), r.uniform(26, 40), LONG, g(v), g(v * .8))
def hydrangea():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(26): a = r.uniform(0, T); poly(d, (S * .5 + np.cos(a) * 200, S * .56 + np.sin(a) * 170), a, r.uniform(170, 240), r.uniform(100, 130), LEAF, (int(30 + 40 * i / 26), int(78 + 70 * i / 26), int(62 + 30 * i / 26), 255), (24, 60, 50, 255))
    for (hx, hy, R) in ((.36, .38, 165), (.66, .44, 180), (.47, .66, 150), (.72, .70, 110), (.24, .62, 105)):
        for i in range(150):
            k = i / 149; q = r.normal(size=2); q /= np.linalg.norm(q); rad = R * np.sqrt(r.uniform(0, 1)); c = (S * hx + q[0] * rad, S * hy + q[1] * rad * .88); v = .45 + .35 * k + .28 * (-q[1] * rad / R * .5 - q[0] * rad / R * .2); m = r.uniform(0, 1); col = tuple(int(np.clip(255 * v * x * 1.22, 0, 255)) for x in ((.52 + .30 * m), (.60 + .05 * m), 1.0)) + (255,); w = 21; a0 = r.uniform(0, T)
            for j in range(4): b = a0 + j * T / 4; d.ellipse([c[0] + np.cos(b) * w * .7 - w * .62, c[1] + np.sin(b) * w * .7 - w * .62, c[0] + np.cos(b) * w * .7 + w * .62, c[1] + np.sin(b) * w * .7 + w * .62], fill=col)
            d.ellipse([c[0] - 5, c[1] - 5, c[0] + 5, c[1] + 5], fill=(240, 240, 220, 255))
    return im
def lily():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); d.line([(S * .5, S), (S * .49, S * .7), (S * .5, S * .36)], fill=(70, 112, 52, 255), width=20); cx, cy = S * .5, S * .33
    for layer in range(3):
        for i in range(11):
            a = -np.pi * (.02 + .96 * (i + r.uniform(-.3, .3)) / 10); L = r.uniform(200, 290) * (.8 + .1 * layer); P = []; Q = []
            for u in np.linspace(0, 1, 14): b = a + (1 if np.cos(a) > 0 else -1) * u * u * 1.9 * abs(np.cos(a)) + r.normal() * .01; x = cx + np.cos(a) * L * u * .9 + np.cos(b) * 26 * u; y = cy + np.sin(a) * L * u + 210 * u * u * abs(np.cos(a)) * .7; w = 19 * np.sin(np.pi * min(1, u * .95 + .05)) + 2; P.append((x, y - w)); Q.append((x, y + w))
            v = .5 + .25 * layer; d.polygon(P + Q[::-1], fill=(int(255 * min(1, v * 1.05)), int(40 * v + 16 * layer), int(52 * v), 255))
    for i in range(16): a = -np.pi * (i + .5) / 16; d.line([(cx, cy), (cx + np.cos(a) * 330, cy + np.sin(a) * 300 - 20)], fill=(255, 120, 96, 255), width=5); e = (cx + np.cos(a) * 330, cy + np.sin(a) * 300 - 20); d.ellipse([e[0] - 9, e[1] - 9, e[0] + 9, e[1] + 9], fill=(255, 214, 120, 255))
    return im
def tuft():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(64):
        k = i / 63; x = S * (.5 + r.normal() * .10); a = r.normal() * .55; L = S * r.uniform(.5, .92) * (1 - .3 * abs(a)); w = r.uniform(9, 17); P, Q = [], []
        for u in np.linspace(0, 1, 9): px = x + np.sin(a) * L * u + np.sign(a) * 110 * u * u * abs(a); py = S - np.cos(a) * L * u; P.append((px - w * (1 - u), py)); Q.append((px + w * (1 - u), py))
        d.polygon(P + Q[::-1], fill=g(.30 + .6 * k))
    return im
cells = [cluster(broad, 120, .40, .26, 1.), cluster(momiji, 150, .41, .26, 1.), cluster(sakura, 330, .42, .1, 1.), bough(), cluster(bamboo, 80, .34), hydrangea(), lily(), tuft(), fit(fern(), .84), fit(wild(), .86), bough(1, 11), fit(susuki(), .84)]
PETAL = [(0, 0), (.30, .30), (.62, .46), (.90, .36), (1.0, .16), (.88, 0), (1.0, -.16), (.90, -.36), (.62, -.46), (.30, -.30)]
def posies(seed=11):
    """Cherry blossom: four little bunches, no two alike, as they sit along a twig: petals with a nick in them, dark pink behind, nearly white in front, and buds still shut at the edge."""
    q = np.random.default_rng(seed); im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); H = S // 2; at = lambda v, w=1.: tuple(int(255 * min(1, x)) for x in np.array([.80, .50, .62]) * (1 - v) + np.array([1.02, .95, .97]) * v * w) + (255,)
    for b in range(4):
        o = np.array([H * (b % 2 + .5), H * (b // 2 + .5)]); tilt = q.uniform(0, T); squash = q.uniform(.66, .92); n = 27
        def spot(k): a = q.uniform(0, T); p = np.array([np.cos(a), np.sin(a) * squash]) * H * .33 * (1.10 - .45 * k) * np.sqrt(q.uniform(.04, 1)); return o + [p[0] * np.cos(tilt) - p[1] * np.sin(tilt), p[0] * np.sin(tilt) + p[1] * np.cos(tilt)]
        for i in range(7):
            a = q.uniform(0, T); e = o + np.array([np.cos(a), np.sin(a)]) * H * q.uniform(.35, .43); s = o + np.array([np.cos(a + .2), np.sin(a + .2)]) * H * .2; d.line([tuple(s), tuple(e)], fill=(120, 92, 70, 255), width=5); poly(d, e - np.array([np.cos(a), np.sin(a)]) * 10, a, 34, 26, LEAF, at(.10 + .2 * q.uniform()))
        for i in range(n):
            k = i / (n - 1); c = spot(k); R = q.uniform(40, 54); a0 = q.uniform(0, T); lit = .5 - .5 * (c - o)[1] / (H * .4); v = np.clip(.10 + .62 * k + .30 * lit, 0, 1)
            for j in range(5): poly(d, c, a0 + j * T / 5, R * q.uniform(.92, 1.06), R * .96, PETAL, at(np.clip(v + q.normal() * .05, 0, 1)))
            for j in range(5): a = a0 + (j + .5) * T / 5; d.line([tuple(c), (c[0] + np.cos(a) * R * .34, c[1] + np.sin(a) * R * .34)], fill=(206, 84, 122, 255), width=4)
            d.ellipse([c[0] - R * .13, c[1] - R * .13, c[0] + R * .13, c[1] + R * .13], fill=(226, 150, 120, 255))
    return im
cells[2] = posies()  # (the old bunch is still painted above, so that everything after it gets the same chances)
def bleed(im):
    a = np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(np.float32); w = a[..., 3:] / 255; c = a[..., :3] * w; cur, cw = c.copy(), w.copy()
    for k in (2, 6, 20, 60):
        fc = np.stack([gaussian_filter(c[..., q], k) for q in range(3)], -1); fw = gaussian_filter(w[..., 0], k)[..., None]; m = cw < .02; cur = np.where(m, fc, cur); cw = np.where(m, fw, cw)
    return Image.fromarray(np.clip(cur / np.maximum(cw, 1e-4), 0, 255).astype(np.uint8)), Image.fromarray(a[..., 3].astype(np.uint8))
ONLY = [int(x) for x in sys.argv[2:]] if sys.argv[1:2] == ['only'] else None; AO = OUT.replace('.webp', '_a.webp')
A, M = (Image.open(OUT).convert('RGB'), Image.open(AO).convert('L')) if ONLY else (Image.new('RGB', (2048, 1536)), Image.new('L', (2048, 1536)))
for i, c in enumerate(cells):
    if ONLY and i not in ONLY: continue
    x, m = bleed(c); A.paste(x, (512 * (i % 4), 512 * (i // 4))); M.paste(m, (512 * (i % 4), 512 * (i // 4)))
Q = 97 if ONLY else 88; A.save(OUT, quality=Q, method=6); M.save(AO, quality=Q, method=6); print(os.path.getsize(OUT) // 1024, 'KB')
if len(sys.argv) > 1 and not ONLY: b = Image.new('RGB', A.size, (90, 100, 130)); b.paste(A, (0, 0), M); b.resize((1600, 1200)).save(sys.argv[1])
