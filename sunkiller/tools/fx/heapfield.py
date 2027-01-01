# The floor of a sea of cloud, seen from above and laid like tiles.   python tools/fx/heapfield.py public/fx/heapfield.webp [preview.png]
#
# Big bubbles crowd each other on a flat base, smaller ones bud from their shoulders and smaller ones again from those: the way cloud grows,
# and the reason it never looks like hills. What the game needs from it is how every spot is turned and how deep it lies between its neighbours.
#   rows    0-1023   red, green = the normal's x and z; blue = how open the place is to the sky
#   rows 1024-1279   a 256 x 256 picture of the height (red), 0 = the deepest valley
import sys, numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter

S, T, TOP = 1024, 160.0, 24.0; PX = S / T; R = np.random.default_rng(11)

@njit(cache=True)
def domes(H, L):
    n = H.shape[0]
    for x, y, z, r, k in L:
        q = int(r * PX) + 1; cx, cy = x * PX, y * PX; ix, iy = int(np.floor(cx)), int(np.floor(cy))
        for j in range(iy - q, iy + q + 1):
            for i in range(ix - q, ix + q + 1):
                d = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (PX * PX * r * r)
                if d >= 1: continue
                h = z + r * k * np.sqrt(1 - d); a, b = j % n, i % n
                if h > H[a, b]: H[a, b] = h

def grow():
    big = []
    for want, r0, r1 in ((9, 17, 22), (22, 11, 16), (60, 6, 10), (120, 3.4, 5.6)):      # the large ones first, the others where there is room
        made = 0
        for _ in range(4000):
            if made >= want: break
            x, y, r = R.uniform(0, T), R.uniform(0, T), R.uniform(r0, r1); ok = True
            for X, Y, _, Q, _ in big:
                dx, dy = abs(x - X), abs(y - Y); dx, dy = min(dx, T - dx), min(dy, T - dy)
                if dx * dx + dy * dy < (0.62 * (r + Q)) ** 2: ok = False; break
            if ok: big.append((x, y, R.uniform(-2.5, 1.0) - (0 if r > 6 else 1.0), r, R.uniform(0.62, 0.92))); made += 1
    def bud(L, n, lo, hi, low):
        o = []
        for x, y, z, r, k in L:
            m = int(n * R.uniform(0.75, 1.25))
            for _ in range(m):
                c = R.uniform(low, 1.0); s = np.sqrt(1 - c * c); a = R.uniform(0, 2 * np.pi); q = r * R.uniform(lo, hi) * (0.72 + 0.4 * c)
                o.append((x + r * s * np.cos(a), y + r * s * np.sin(a), z + r * k * c - q * 0.42, q, 0.9))
        return o
    kids = bud(big, 30, 0.22, 0.42, 0.02); grand = bud(kids, 9, 0.24, 0.44, 0.10); return big, kids, grand

big, kids, grand = grow(); H = np.full((S, S), -3.0); wrap = dict(mode='wrap')
# between the heaps lies a lower, quieter floor of the same stuff
floor = [(R.uniform(0, T), R.uniform(0, T), R.uniform(-7.5, -5.0), R.uniform(3, 6.5), 0.7) for _ in range(900)]; tiny = []
for x, y, z, r, k in floor[:900]:
    for _ in range(7): c = R.uniform(0.2, 1); s = np.sqrt(1 - c * c); a = R.uniform(0, 6.283); q = r * R.uniform(0.2, 0.36); tiny.append((x + r * s * np.cos(a), y + r * s * np.sin(a), z + r * k * c - q * 0.4, q, 0.9))
H[:] = -6.0
for L in (floor, tiny, big, kids, grand): domes(H, np.array(L))
print(len(big), 'heaps', len(kids), 'heads', len(grand), 'buds', 'height', round(H.min(), 1), round(H.max(), 1), 'mean', round(H.mean(), 1))
# nothing in a cloud is a perfect ball: push the picture about a little, twice, and let the creases fill with mist
from scipy.ndimage import map_coordinates
def wild(s, a): n = gaussian_filter(R.normal(size=(S, S)), s * PX, **wrap); return n / n.std() * a * PX
yy, xx = np.mgrid[0:S, 0:S].astype(np.float64)
for s, a in ((3.2, 0.95), (0.9, 0.30)): H = map_coordinates(H, (yy + wild(s, a), xx + wild(s, a)), order=1, mode='grid-wrap')
soft = gaussian_filter(H, 1.0 * PX, **wrap); H = gaussian_filter(np.where(H < soft, H * 0.45 + soft * 0.55, H), 0.2 * PX, **wrap)

def slope(h): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * PX / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * PX / 2
# mist lets light in: what is small counts less than what is large
g = [slope(gaussian_filter(H, s, **wrap)) for s in (0.8, 3.0, 9.0)]; w = (0.30, 0.40, 0.45); sx = sum(a[0] * b for a, b in zip(g, w)); sy = sum(a[1] * b for a, b in zip(g, w)); n = np.sqrt(sx * sx + sy * sy + 1); nx, nz = -sx / n, -sy / n
occ = sum(k * np.maximum(0, gaussian_filter(H, s * PX, **wrap) - H) / s for s, k in ((0.7, 0.5), (2.2, 0.75), (6.0, 1.0))); openness = np.exp(-1.15 * occ)
h = np.clip((H + 6.5) / (TOP + 6.5), 0, 1); small = np.asarray(Image.fromarray((gaussian_filter(h, 2.0, **wrap)).astype(np.float32)).resize((256, 256), Image.BOX))
out = np.zeros((S + 256, S, 3), np.uint8); out[:S] = np.stack([nx * 127.5 + 127.5, nz * 127.5 + 127.5, openness * 255], -1).clip(0, 255); out[S:, :256] = (small[..., None] * 255).clip(0, 255)
Image.fromarray(out).save(sys.argv[1], quality=88, method=6); import os; print(sys.argv[1], os.path.getsize(sys.argv[1]) // 1024, 'KB', 'open', round(openness.mean(), 2), 'normals', round(np.abs(nx).mean(), 2))
if len(sys.argv) > 2:
    P = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0; ny = np.sqrt(np.maximum(0, 1 - nx * nx - nz * nz)); pics = []
    for L in ((0.8, 0.45, 0.2), (0.0, 0.35, -0.9)):
        L = np.array(L) / np.linalg.norm(L); nl = (nx * L[0] + ny * L[1] + nz * L[2]) * 0.5 + 0.5; t = nl * 0.62 + openness * 0.42; ss = lambda a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (b - a), 0, 1))[..., None]; c = P('#8489b8') + (P('#b3a8c8') - P('#8489b8')) * ss(0.38, 0.60); c = c + (P('#f7c3a0') - c) * ss(0.58, 0.80); c = c + (P('#fff0d4') - c) * ss(0.78, 0.98); pics.append(c)
    Image.fromarray((np.concatenate(pics, 1).clip(0, 1) * 255).astype(np.uint8)).resize((1600, 800), Image.LANCZOS).save(sys.argv[2])
