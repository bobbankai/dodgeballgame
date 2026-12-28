#!/usr/bin/env python3
"""How much there is to see in a picture, measured the same way for our game and for the best-looking games.
   rich.py <image | folder> ...        prints one row for each picture and the middle of each group
   Black bars are cut off and the picture is brought to 720 lines, so that everybody is judged at the same size.
     bare    share of the picture where nothing happens at all (tiles of 16 points without any shape in them)
     floor   the same for the lower half alone: the ground one walks on
     fine / mid / large    contrast of small things (2-4 points), middle ones (8-16) and big shapes (32-128), in thousandths
     depth   how many clearly different brightness steps lie behind each other from the bottom of the picture to the top
     under   how much darker it gets where things meet (dark, soft and small: the shade under and between things), in thousandths"""
import sys, os, glob
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, uniform_filter
LUM = np.array([.2126, .7152, .0722], np.float32)

def clean(f):
    im = Image.open(f).convert('RGB'); a = np.asarray(im); m = a.max(axis=2); r = np.where(np.percentile(m, 99, axis=1) > 6)[0]; c = np.where(np.percentile(m, 99, axis=0) > 6)[0]
    if len(r) < 40 or len(c) < 40: return None
    k = 720 / im.height; im = im.crop((c[0], r[0], c[-1] + 1, r[-1] + 1)); return np.asarray(im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS if k < 1 else Image.BICUBIC)).astype(np.float32) / 255

def rich(f):
    e = clean(f)
    if e is None: return None
    Y = e @ LUM; h, w = Y.shape; T = 16; H, W = h // T, w // T
    d = Y - gaussian_filter(Y, 6); t = d[:H * T, :W * T].reshape(H, T, W, T).transpose(0, 2, 1, 3).std(axis=(2, 3)); bare = t < .010; low = slice(H // 2, H)
    b = [gaussian_filter(Y, s) for s in (.7, 1.6, 4, 9, 18, 60)]; band = lambda i, j: float(np.sqrt(((b[i] - b[j]) ** 2).mean()))
    rows = np.median(gaussian_filter(Y, 8), axis=1); under = np.clip(gaussian_filter(Y, 14) - gaussian_filter(Y, 3), 0, None); sm = np.clip(under - .02, 0, None)
    return dict(bare=float(bare.mean()), floor=float(bare[low].mean()), fine=1000 * band(0, 1), mid=1000 * band(2, 3), large=1000 * band(4, 5), depth=float(np.abs(np.diff(rows)).sum()), under=1000 * float(sm.mean()))

K = ['bare', 'floor', 'fine', 'mid', 'large', 'depth', 'under']; F = dict(bare='%6.2f', floor='%6.2f', fine='%6.1f', mid='%6.1f', large='%6.1f', depth='%6.2f', under='%6.2f')
row = lambda n, r: '%-24s' % n[-24:] + ' '.join(F[k] % r[k] for k in K)
if __name__ == '__main__':
    quiet = '-q' in sys.argv; A = []; print(' ' * 24 + ' '.join('%6s' % k for k in K))
    for g in [x for x in sys.argv[1:] if x != '-q']:
        L = sorted(glob.glob(g + '/*.jpg') + glob.glob(g + '/*.png')) if os.path.isdir(g) else [g]; R = [(f, rich(f)) for f in L]; R = [(f, r) for f, r in R if r]; A += [r for _, r in R]
        if not quiet: [print(row(os.path.basename(f), r)) for f, r in R]
        if len(R) > 1: print(row('= ' + os.path.basename(g.rstrip('/')), {k: float(np.median([r[k] for _, r in R])) for k in K}))
    if len(A) > 8:
        for n, p in (('lowest tenth', 10), ('middle', 50), ('highest tenth', 90)): print(row(n, {k: float(np.percentile([r[k] for r in A], p)) for k in K}))
