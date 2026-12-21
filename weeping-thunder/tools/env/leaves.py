"""Painted foliage cards: clusters of leaves, each a few strokes, dark behind and light in front. -> public/env/leaves.webp"""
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
def conifer():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for layer in range(3):
        for i in range(17):
            t = i / 16; x = S * .5; y = S * (.94 - .86 * t); L = S * .43 * (1 - t) ** .7 + 40
            for sg in (-1, 1):
                a = -np.pi / 2 + sg * (1.18 - .35 * t) + r.normal() * .06; n = int(L / 13)
                for j in range(n): u = j / n; p = (x + np.cos(a) * L * u, y + np.sin(a) * L * u + 30 * u * u); v = .30 + layer * .20 + .24 * u; [poly(d, p, a + s2 * .75 + r.normal() * .1, 58 * (1 - u * .5), 11, LONG, g(v)) for s2 in (-1, 1)]
    d.line([(S * .5, S * .97), (S * .5, S * .1)], fill=g(.35), width=10); return im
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
cells = [cluster(broad, 120, .40, .26, 1.), cluster(momiji, 150, .41, .26, 1.), cluster(sakura, 330, .42, .1, 1.), conifer(), cluster(bamboo, 80, .34), hydrangea(), lily(), tuft()]
def bleed(im):
    a = np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(np.float32); w = a[..., 3:] / 255; c = a[..., :3] * w; cur, cw = c.copy(), w.copy()
    for k in (2, 6, 20, 60):
        fc = np.stack([gaussian_filter(c[..., q], k) for q in range(3)], -1); fw = gaussian_filter(w[..., 0], k)[..., None]; m = cw < .02; cur = np.where(m, fc, cur); cw = np.where(m, fw, cw)
    return Image.fromarray(np.clip(cur / np.maximum(cw, 1e-4), 0, 255).astype(np.uint8)), Image.fromarray(a[..., 3].astype(np.uint8))
A = Image.new('RGB', (2048, 1024)); M = Image.new('L', (2048, 1024))
for i, c in enumerate(cells): x, m = bleed(c); A.paste(x, (512 * (i % 4), 512 * (i // 4))); M.paste(m, (512 * (i % 4), 512 * (i // 4)))
A.save(OUT, quality=88, method=6); M.save(OUT.replace('.webp', '_a.webp'), quality=88, method=6); print(os.path.getsize(OUT) // 1024, 'KB')
if len(sys.argv) > 1: b = Image.new('RGB', A.size, (90, 100, 130)); b.paste(A, (0, 0), M); b.resize((1400, 700)).save(sys.argv[1])
