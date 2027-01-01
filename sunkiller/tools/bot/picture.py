#!/usr/bin/env python3
"""What a single picture is like, measured the same way for our game and for the best-looking games with drawn outlines.
   picture.py <image | folder | sheet.png@WxH> ...      prints one row for each picture and the middle of each group
   Every picture is brought to the size a phone draws (585 lines) and loses its black bars first.
     ink     share of the picture that is a thin dark line, per thousand
     line    how dark those lines are against what lies beside them (0..1), the middle one
     strong  share of the lines that are plainly dark (contrast over .6)
     black   how dark the darkest twentieth is (0 = black)
     veil    how much even light lies over everything (the dark channel: 0 = none)
     bite    contrast between neighbouring patches
     sat     how much colour; hues: how many different ones (1 = one hue only)
     pop     how far the middle of the picture stands out from its edge, in light and colour"""
import sys, os, glob
import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter, minimum_filter, gaussian_filter, map_coordinates
Image.MAX_IMAGE_PIXELS = None
LUM = np.array([.2126, .7152, .0722], np.float32); H = 585

def load(f):
    size = None
    if '@' in f: f, s = f.rsplit('@', 1); size = tuple(int(v) for v in s.split('x'))
    im = Image.open(f).convert('RGB')
    if size:
        w, h = size
        for y in range(im.height // h):
            for x in range(im.width // w): yield im.crop((x * w, y * h, (x + 1) * w, (y + 1) * h))
    else: yield im

def clean(im):
    a = np.asarray(im); m = a.max(axis=2); rows = np.where(np.percentile(m, 99, axis=1) > 6)[0]; cols = np.where(np.percentile(m, 99, axis=0) > 6)[0]
    if len(rows) < 40 or len(cols) < 40: return None
    full = im.height; im = im.crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1)); k = H / full   # lines are measured against the whole screen, bars included
    return np.asarray(im.resize((max(8, round(im.width * k)), max(8, round(im.height * k))), Image.LANCZOS if k < 1 else Image.BICUBIC)).astype(np.float32) / 255

def linear(e): return np.where(e <= .04045, e / 12.92, ((e + .055) / 1.055) ** 2.4)

def ridges(Y):
    """for each point: how far it lies below BOTH of its sides, whichever way the line runs; lines from one to about four points wide"""
    best = np.zeros_like(Y); side = np.zeros_like(Y); yy, xx = np.mgrid[0:Y.shape[0], 0:Y.shape[1]].astype(np.float32); G = gaussian_filter(Y, .5)
    for r in (2.0, 3.2):
        S = gaussian_filter(Y, r * .28)
        for a in range(6):
            th = a * np.pi / 6; dx, dy = np.cos(th) * r, np.sin(th) * r
            p = map_coordinates(S, [yy + dy, xx + dx], order=1, mode='nearest'); q = map_coordinates(S, [yy - dy, xx - dx], order=1, mode='nearest'); lo = np.minimum(p, q); d = lo - G
            m = d > best; best[m] = d[m]; side[m] = lo[m]
    return best, side

def look(im):
    e = clean(im)
    if e is None: return None
    Y = e @ LUM; d, side = ridges(Y); is_line = (d > .05) & (side > .10); c = np.where(is_line, d / np.maximum(side, .06), 0); n = is_line.sum(); v = c[is_line]
    dark = minimum_filter(e.min(axis=2), 15); mx, mn = e.max(axis=2), e.min(axis=2); s = np.where(mx > .06, (mx - mn) / np.maximum(mx, 1e-3), 0)
    B = uniform_filter(Y, 24)[12::24, 12::24]; b = np.concatenate([np.abs(np.diff(B, axis=0)).ravel(), np.abs(np.diff(B, axis=1)).ravel()])
    r, g, bl = e[..., 0], e[..., 1], e[..., 2]; hue = np.arctan2(np.sqrt(3) * (g - bl), 2 * r - g - bl); w = (mx - mn).ravel(); hist = np.histogram(hue.ravel(), 24, (-np.pi, np.pi), weights=w)[0]; hist = hist / max(hist.sum(), 1e-6); hues = float(np.exp(-(hist * np.log(np.maximum(hist, 1e-9))).sum()))
    h, wd = Y.shape; yy, xx = np.mgrid[0:h, 0:wd]; rr = np.hypot((yy / h - .5), (xx / wd - .5)); mid, rim = rr < .24, rr > .42; pop = float(np.linalg.norm(e[mid].mean(0) - e[rim].mean(0)) + abs(Y[mid].std() - Y[rim].std()))
    return dict(ink=1000 * n / Y.size, line=float(np.median(v)) if n > 40 else 0, strong=float((v > .6).mean()) if n > 40 else 0, black=float(np.percentile(Y, 5)), veil=float(dark.mean()), bite=float(b.mean()), sat=float(s.mean()), hues=hues, pop=pop)

KEYS = ['ink', 'line', 'strong', 'black', 'veil', 'bite', 'sat', 'hues', 'pop']; FMT = dict(ink='%6.1f', line='%6.2f', strong='%7.2f', black='%6.3f', veil='%6.3f', bite='%6.3f', sat='%6.2f', hues='%6.1f', pop='%6.3f')
def row(n, r): return '%-26s' % n[-26:] + ' '.join(FMT[k] % r[k] for k in KEYS)
if __name__ == '__main__':
    print('%-26s' % '' + '    ink   line  strong  black   veil   bite    sat   hues    pop'); every = []
    quiet = '-q' in sys.argv
    for a in [x for x in sys.argv[1:] if x != '-q']:
        L = sorted(glob.glob(os.path.join(a, '*.jpg')) + glob.glob(os.path.join(a, '*.png'))) if os.path.isdir(a) else [a]; R = []
        for f in L:
            for i, im in enumerate(load(f)):
                r = look(im)
                if r: R.append(r); quiet or print(row(os.path.basename(f.split('@')[0])[:20] + ':%d' % i, r))
        if R: m = {k: float(np.median([r[k] for r in R])) for k in KEYS}; every.append(m); print(row('= ' + os.path.basename(a.rstrip('/').split('@')[0]), m))
    if len(every) > 1:
        for q, n in ((10, 'lowest tenth'), (50, 'the middle of all'), (90, 'highest tenth')): print(row('== ' + n, {k: float(np.percentile([m[k] for m in every], q)) for k in KEYS}))
