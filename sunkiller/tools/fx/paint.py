# Turns scanned stone (Poly Haven, CC0) into stone that looks painted by hand.
#   python tools/fx/paint.py <folder of scans> public/world/rock.webp [preview.png]
#
# A photograph of rock is all small noise; a painter leaves that out and keeps the planes, a few long cracks and the light on
# the edges. Three steps do the same: the scan's relief is lit from the upper left, the picture is broken into brush strokes that
# follow its forms (an anisotropic Kuwahara filter: every point takes the calmest of eight wedges around it, stretched along the
# grain), and only cracks that run on for a while are drawn as lines. Each result repeats without a seam.
#   red = lighter or darker than the stone's own colour (0.5 = as it is), green = drawn cracks, blue = height (dust lies low)
# Side by side in one picture: cut stone, wild rock, jointed cliff, dry masonry.
import sys, os, numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter
from skimage.filters import sato
from skimage.morphology import remove_small_objects
G = lambda a, s: gaussian_filter(a, s, mode='wrap')

@njit(parallel=True, cache=True, fastmath=True)
def strokes(I, A, B, C, R, q):
    """anisotropic Kuwahara filter: A, B, C map a step on the picture into the unit disc of the brush; R = reach in points"""
    n, m, ch = I.shape; O = np.empty_like(I); zeta = 2.0 / R; eta = (zeta + np.cos(np.pi / 8)) / (np.sin(np.pi / 8) ** 2)
    for j in prange(n):
        M = np.empty((8, ch)); S = np.empty((8, ch)); W = np.empty(8); w = np.empty(8)
        for i in range(m):
            M[:] = 0; S[:] = 0; W[:] = 0; a, b, c, d = A[j, i], B[j, i, 0], B[j, i, 1], C[j, i]
            for y in range(-R, R + 1):
                for x in range(-R, R + 1):
                    u = a * x + b * y; v = c * x + d * y; r2 = u * u + v * v
                    if r2 > 1: continue
                    s = 0.0
                    for h in range(2):                         # eight wedges, their weights are cheap polynomials
                        if h: t = np.sqrt(0.5) * (u - v); v = np.sqrt(0.5) * (u + v); u = t
                        vx = zeta - eta * u * u; vy = zeta - eta * v * v
                        z = max(0.0, v + vx); w[h] = z * z; z = max(0.0, -u + vy); w[h + 2] = z * z; z = max(0.0, -v + vx); w[h + 4] = z * z; z = max(0.0, u + vy); w[h + 6] = z * z
                    for k in range(8): s += w[k]
                    if s <= 0: continue
                    g = np.exp(-3.125 * r2) / s; jj = (j + y) % n; ii = (i + x) % m
                    for k in range(8):
                        k_ = w[k] * g; W[k] += k_
                        for c_ in range(ch): z = I[jj, ii, c_]; M[k, c_] += z * k_; S[k, c_] += z * z * k_
            tot = 0.0
            for c_ in range(ch): O[j, i, c_] = 0
            for k in range(8):
                if W[k] <= 1e-9: continue
                e = 0.0
                for c_ in range(ch): z = M[k, c_] / W[k]; e += abs(S[k, c_] / W[k] - z * z)
                al = 1.0 / (1.0 + (255.0 * np.sqrt(e)) ** q)
                for c_ in range(ch): O[j, i, c_] += al * M[k, c_] / W[k]
                tot += al
            for c_ in range(ch): O[j, i, c_] /= tot
    return O
def brush(I, R=7, q=8.0, grain=2.5, stretch=1.0):
    """one pass of strokes over a picture (h, w, channels) in 0..1"""
    L = I.mean(-1); gy, gx = np.gradient(np.pad(G(L, 1), 1, mode='wrap')); gx, gy = gx[1:-1, 1:-1], gy[1:-1, 1:-1]; E, F, H = G(gx * gx, grain), G(gx * gy, grain), G(gy * gy, grain); D = np.sqrt((E - H) ** 2 + 4 * F * F); l1, l2 = (E + H + D) / 2, (E + H - D) / 2; phi = np.arctan2(l1 - E, -F) ; phi = np.where(np.abs(F) < 1e-14, np.where(E > H, np.pi / 2, 0.0), np.arctan2(l1 - E, F)) + 0.0; an = np.where(l1 + l2 > 1e-12, (l1 - l2) / (l1 + l2 + 1e-12), 0)
    ph = 0.5 * np.arctan2(2 * F, E - H) + np.pi / 2; a = R * np.clip((stretch + an) / stretch, 0.5, 2.0); b = R * np.clip(stretch / (stretch + an), 0.5, 1.0); a = np.minimum(a, 2 * R); c, s = np.cos(ph), np.sin(ph); a, b = a / 2, b
    return strokes(I.astype(np.float64), c / a, np.stack([s / a, -s / b], -1), c / b, int(R), q)

def cracks(L, ao, lo=0.10, hi=0.22, long=90, s=(1.6, 2.4)):
    """only the ones that run on: thin dark lines, joined up, short bits thrown away"""
    P = 48; X = np.pad(G(L, .6) * 0.6 + G(ao, .6) * 0.4, P, mode='wrap'); r = sato(X, sigmas=s, black_ridges=True)[P:-P, P:-P]; r = r / np.percentile(r, 99.7); from skimage.filters import apply_hysteresis_threshold as hy
    k = np.pad(hy(r, lo * 3, hi * 3), P, mode='wrap'); k = remove_small_objects(k, long)[P:-P, P:-P]; return np.clip(G(k * np.clip(r * 1.5, 0, 1), .7) * 1.5, 0, 1)
def scan(d, n=1024):
    f = lambda k: next(p for p in (f'{d}/{k}.jpg', f'{d}/{k}.png') if os.path.exists(p)); g = lambda k, m='L': np.asarray(Image.open(f(k)).convert(m).resize((n, n), Image.LANCZOS), np.float64) / 255; return g('Diffuse', 'RGB'), g('Displacement'), g('AO'), g('nor_gl', 'RGB') * 2 - 1

def rock(d, relief=.55, own=.45, R=7, line=(.10, .22, 90), contrast=1.0, broad=.35):
    """the scan as painted stone: (tone, cracks, height)"""
    D, H, A, N = scan(d); L = D.mean(-1); L = L / G(L, 60) - 1                         # its own light and dark, without the broad stains that would show the repeat
    lt = np.array([-.55, .62, .56]); lt /= np.linalg.norm(lt); lam = N @ lt; lam -= G(lam, 70); h = H - G(H, 50); big = G(h, 5) - G(h, 40)
    v = relief * lam / (lam.std() + 1e-6) * .13 + own * L / (L.std() + 1e-6) * .10 + broad * big / (big.std() + 1e-6) * .10 - .18 * (1 - A); v -= v.mean(); X = np.clip(.5 + v * contrast, 0, 1)
    X = brush(np.repeat(X[..., None], 1, -1), R, 8.0); X = brush(X, max(3, R - 3), 8.0)[..., 0]
    k = np.round((X - .5) / .075) * .075 + .5; X = X * .55 + G(k, 1.0) * .45               # a painter mixes only so many tones
    edge = np.clip((X - G(X, 2.2)) * 5, 0, 1); X = X + edge * .16; ink = cracks(L * .5 + .5, A, *line); hh = (H - H.min()) / np.ptp(H)
    return np.stack([np.clip(X, 0, 1), ink, G(hh, 1)], -1)

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    L = [rock(f'{src}/marble_cliff_05', relief=.5, own=.45, R=7, line=(.13, .30, 160)), rock(f'{src}/rock_face_03', relief=.7, own=.4, R=8, line=(.13, .27, 130)), rock(f'{src}/marble_cliff_03', relief=.7, own=.35, R=8, line=(.14, .27, 160)), rock(f'{src}/rock_wall_08', relief=.6, own=.25, R=7, line=(.10, .2, 60))]
    A = np.concatenate([np.concatenate(L[:2], 1), np.concatenate(L[2:], 1)], 0); Image.fromarray((A * 255 + .5).astype(np.uint8)).save(out, quality=90, method=6)
    for n, a in zip(('cut', 'wild', 'cliff', 'wall'), L): print(n, 'tone', a[..., 0].mean().round(3), '±', a[..., 0].std().round(3), 'lines', (a[..., 1] > .3).mean().round(4))
    if len(sys.argv) > 3:
        lin = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2; rows = []
        for T, base, sh in zip(L, ('#a39c96', '#7d736c', '#8a7f74', '#77736f'), ('#3a3040', '#2a2433', '#2f2838', '#241f2b')):
            k = T[..., 0:1]; c = lin(base) * (.30 + 1.40 * k) * (1 + (k - .5) * np.array([.22, .02, -.24])); c = c * (1 - .74 * T[..., 1:2]) + lin(sh) * .6 * .74 * T[..., 1:2]; rows.append(np.clip(c, 0, 1) ** (1 / 2.2))
        Image.fromarray((np.concatenate(rows, 1) * 255).astype(np.uint8)).resize((2560, 640), Image.LANCZOS).save(sys.argv[3])
