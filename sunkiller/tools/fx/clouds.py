# Heaped clouds, sculpted as solids of mist and lit from every side.   python tools/fx/clouds.py public/fx [preview.png] [quick]
#
# A cloud grows the way a real one does: a few big bubbles on a flat base, smaller ones budding from their shoulders, smaller
# ones again from those, and a skin of cauliflower on all of it. Light is let into the mist from the right, the left, above,
# behind and in front, one after the other, and each time what reaches the eye is written into its own channel. In the game
# the five are mixed by where the light really stands, so one picture answers to a sun that sinks, breaks and goes out:
# bright shoulders, blue bellies, and a burning edge when the sun is behind.
#   clouds_a.webp  red = lit from the right, green = from the left, blue = from above
#   clouds_b.webp  red = lit from behind,    green = from the front, blue = how much of the sky it hides
import sys, numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt

@njit(cache=True, fastmath=True)
def h3(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n = (n ^ (n >> 16)) & 0xffffffff
    a = (n * 2654435761) & 0xffffffff; b = ((n ^ 0x5bd1e995) * 1597334677) & 0xffffffff; return n / 4294967296.0, a / 4294967296.0, b / 4294967296.0

@njit(cache=True, fastmath=True)
def bubbles(x, y, z, s):
    """0 in the creases between round heads, 1 on top of a head"""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); best = 9.0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                u, v, w = h3(i + a, j + b, k + c, s); dx = i + a + u - x; dy = j + b + v - y; dz = k + c + w - z; q = dx * dx + dy * dy + dz * dz
                if q < best: best = q
    return 1.0 - min(1.0, np.sqrt(best))

@njit(cache=True, fastmath=True)
def smooth(x, y, z, s):
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); fx, fy, fz = x - i, y - j, z - k; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); r = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2): r += h3(i + a, j + b, k + c, s)[0] * (fx if a else 1 - fx) * (fy if b else 1 - fy) * (fz if c else 1 - fz)
    return r

@njit(parallel=True, cache=True, fastmath=True)
def balls(nx, ny, nz, S, k):
    """how far every point of a coarse grid lies inside the bubbles (negative = inside), joined softly"""
    D = np.empty((nz, ny, nx), np.float32); h = 2.0 / (nx - 1)
    for c in prange(nz):
        for b in range(ny):
            for a in range(nx):
                x, y, z = -1 + a * h, b * h, (c - (nz - 1) / 2) * h; e = 0.0
                for m in range(S.shape[0]):
                    dx, dy, dz = x - S[m, 0], y - S[m, 1], z - S[m, 2]; d = np.sqrt(dx * dx + dy * dy + dz * dz) - S[m, 3]; e += np.exp(-min(d, 1.5) / k)
                D[c, b, a] = -k * np.log(max(e, 1e-30))
    return D

@njit(parallel=True, cache=True, fastmath=True)
def mist(nx, ny, nz, D, st, seed, amp, soft, base):
    R = np.zeros((nz, ny, nx), np.float32); h = 2.0 / nx; gz, gy, gx = D.shape
    for c in prange(nz):
        for b in range(ny):
            for a in range(nx):
                q, r, t = min(a / st, gx - 1.001), min(b / st, gy - 1.001), min(c / st, gz - 1.001); i, j, k = int(q), int(r), int(t); u, v, w = q - i, r - j, t - k
                d = (((D[k, j, i] * (1 - u) + D[k, j, i + 1] * u) * (1 - v) + (D[k, j + 1, i] * (1 - u) + D[k, j + 1, i + 1] * u) * v) * (1 - w) + ((D[k + 1, j, i] * (1 - u) + D[k + 1, j, i + 1] * u) * (1 - v) + (D[k + 1, j + 1, i] * (1 - u) + D[k + 1, j + 1, i + 1] * u) * v) * w)
                x, y, z = -1 + (a + .5) * h, (b + .5) * h, (c + .5 - nz / 2) * h
                if d > amp * 1.25: continue
                if d < -amp * 0.55 - soft: v0 = 1.0
                else:
                    wx, wy, wz = smooth(x * 5, y * 5, z * 5, seed + 5) - .5, smooth(x * 5, y * 5, z * 5, seed + 6) - .5, smooth(x * 5, y * 5, z * 5, seed + 7) - .5; x2, y2, z2 = x + wx * .10, y + wy * .10, z + wz * .10
                    n = bubbles(x2 * 7.5, y2 * 7.5, z2 * 7.5, seed) * .50 + bubbles(x2 * 16, y2 * 16, z2 * 16, seed + 1) * .27 + bubbles(x2 * 34, y2 * 34, z2 * 34, seed + 2) * .15 + bubbles(x2 * 70, y2 * 70, z2 * 70, seed + 3) * .08
                    low = 1.0 - min(1.0, max(0.0, (y - base) / .22)); s2 = soft * (1 + 5.0 * low); e = d + amp * (.55 - n) * (1 - .35 * low) * 1.5; v0 = min(1.0, max(0.0, -e / s2 + .18 * low))
                f = min(1.0, max(0.0, (y - base + (smooth(x * 9, 3.3, z * 9, seed + 9) - .5) * .05) / .10)); R[c, b, a] = v0 * f * f * (3 - 2 * f)
    return R

@njit(cache=True, fastmath=True)
def deep(t): return .52 * np.exp(-t) + .30 * np.exp(-.32 * t) + .18 * np.exp(-.08 * t)  # light that has been thrown about inside comes out softer, but it comes out

@njit(parallel=True, cache=True, fastmath=True)
def sweep(R, W, ax, back, s):
    """light goes in from one side (ax 0 along the eye, 1 up and down, 2 across; back = from the high end); what the eye gets of it"""
    nz, ny, nx = R.shape; I = np.zeros((ny, nx), np.float32)
    if ax == 1:
        for a in prange(nx):
            for c in range(nz):
                t = 0.0
                for b0 in range(ny):
                    b = ny - 1 - b0 if back else b0; d = R[c, b, a]
                    if d > 0: I[b, a] += W[c, b, a] * deep((t + d * .5) * s); t += d
    elif ax == 2:
        for b in prange(ny):
            for c in range(nz):
                t = 0.0
                for a0 in range(nx):
                    a = nx - 1 - a0 if back else a0; d = R[c, b, a]
                    if d > 0: I[b, a] += W[c, b, a] * deep((t + d * .5) * s); t += d
    else:
        for b in prange(ny):
            for a in range(nx):
                t = 0.0
                for c0 in range(nz):
                    c = nz - 1 - c0 if back else c0; d = R[c, b, a]
                    if d > 0: I[b, a] += W[c, b, a] * deep((t + d * .5) * s); t += d
    return I

@njit(parallel=True, cache=True, fastmath=True)
def seen(R, s):
    """how much every bit of mist adds to what the eye sees, looking along z from its high end"""
    nz, ny, nx = R.shape; W = np.zeros_like(R)
    for b in prange(ny):
        for a in range(nx):
            t = 0.0
            for c in range(nz - 1, -1, -1):
                d = R[c, b, a]
                if d > 0: W[c, b, a] = d * np.exp(-(t + d * .5) * s); t += d
    return W

def shine(R, h, s):
    W = seen(R, s * h); hid = 1 - np.exp(-R.sum(0) * s * h); tot = np.maximum(W.sum(0), 1e-6); return [sweep(R, W, ax, back, s * h * .62) / tot for ax, back in ((2, True), (2, False), (1, True), (0, False), (0, True))], hid

def heap(rng, kind):
    """the bubbles of one cloud: x, height, depth, radius"""
    L = []
    if kind == 'tower': core = [(rng.uniform(-.22, .22) + .1 * k, .16 + .13 * k, rng.uniform(-.06, .06), .24 - .025 * k) for k in range(4)] + [(rng.uniform(-.62, -.35), .12, 0, .15), (rng.uniform(.35, .62), .13, 0, .16)]
    elif kind == 'bank': core = [(x + rng.uniform(-.04, .04), .10 + .10 * rng.random() * (1 - abs(x)), rng.uniform(-.08, .08), (.12 + .08 * rng.random()) * (1.1 - .55 * abs(x))) for x in np.linspace(-.80, .80, 11)]
    else: core = [(x + rng.uniform(-.06, .06), .12 + .14 * rng.random() * (1 - abs(x) * .8), rng.uniform(-.08, .08), (.15 + .11 * rng.random()) * (1.12 - .62 * abs(x))) for x in np.linspace(-.66, .66, 7)]
    def bud(p, n, lo, hi, depth):
        for _ in range(n):
            a = rng.uniform(0, 2 * np.pi); up = rng.uniform(-.15, 1); c = np.sqrt(max(0, 1 - up * up)); r = p[3] * rng.uniform(lo, hi); q = (p[0] + np.cos(a) * c * p[3] * .92, p[1] + up * p[3] * .92, p[2] + np.sin(a) * c * p[3] * .92, r); L.append(q)
            if depth: bud(q, n - 3, lo, hi, depth - 1)
    for p in core: L.append(p); bud(p, 9, .32, .56, 1)
    A = np.array(L, np.float32); A[:, 2] *= .55; return A[(np.abs(A[:, 0]) + A[:, 3] < .985) & (A[:, 1] + A[:, 3] < TALL[kind] * .97)]

TALL = dict(tower=1.0, heap=.625, bank=.625)  # how much of the half-square a cloud fills
def bake(seed, kind, nx=1024):
    rng = np.random.default_rng(seed); ny, nz, st = int(nx // 2 * TALL[kind]), nx * 11 // 32, 8; S = heap(rng, kind); D = balls(nx // st + 1, ny // st + 1, nz // st + 1, S, .020); R = mist(nx, ny, nz, D, st, seed * 17, .085 if kind != 'bank' else .070, .011, .055); L, hid = shine(R, 2.0 / nx, 62.0)
    L = [np.flipud(x) for x in L]; hid = np.flipud(hid).copy(); hid = np.clip((hid - .02) / .96, 0, 1); far = hid < .06; ix = distance_transform_edt(far, return_distances=False, return_indices=True); return [np.clip(x[tuple(ix)], 0, 1) for x in L], hid

if __name__ == '__main__':
    out = sys.argv[1]; quick = 'quick' in sys.argv; nx = 512 if quick else 1024; kinds = [(8, 'tower'), (34, 'tower'), (3, 'heap'), (21, 'heap'), (12, 'bank'), (47, 'bank')]; A = np.zeros((nx * 9 // 8, 2 * nx, 3), np.uint8); B = A.copy(); r = 0
    for n, (seed, kind) in enumerate(kinds):
        L, hid = bake(seed, kind, nx); H = hid.shape[0]; c = (n % 2) * nx; g = lambda x: np.round(255 * np.clip(x, 0, 1)).astype(np.uint8)
        A[r:r + H, c:c + nx] = np.stack([g(L[0]), g(L[1]), g(L[2])], -1); B[r:r + H, c:c + nx] = np.stack([g(L[3]), g(L[4]), g(hid)], -1); r += H * (n % 2); print(n, kind, 'covers %.0f%%' % (100 * hid.mean()), flush=True)
    Image.fromarray(A).save(f'{out}/clouds_a.webp', quality=88, method=6); Image.fromarray(B).save(f'{out}/clouds_b.webp', quality=90, method=6)
    pv = [a for a in sys.argv[2:] if a.endswith('.png')]
    if pv:
        a, b = A / 255., B / 255.; def_ = lambda v: np.array([int(v[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2; T = []
        for (lx, ly, lz), sky, lit, mid, sh in (((.75, .55, .37), '#6f86b8', '#fff0d4', '#f7b58e', '#6f7cab'), ((-.3, .25, -.92), '#e0a070', '#ffd9a0', '#c9808a', '#5a5a92'), ((.2, .35, -.91), '#16384a', '#9fd6d6', '#35586a', '#0d0a1c')):
            l = (a[..., 0] if lx > 0 else a[..., 1]) * lx * lx + a[..., 2] * ly * ly + (b[..., 1] if lz > 0 else b[..., 0]) * lz * lz; l = l[..., None] + a[..., 2:3] * .16; ss = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
            c = def_(sh) + (def_(mid) - def_(sh)) * ss(.18, .42, l); c = c + (def_(lit) - c) * ss(.42, .74, l); k = b[..., 2:3]; T.append((c * k + def_(sky) * (1 - k)) ** (1 / 2.2))
        P = np.concatenate(T, 1); Image.fromarray((255 * np.clip(P, 0, 1)).astype(np.uint8)).resize((1980, int(1980 * P.shape[0] / P.shape[1])), Image.LANCZOS).save(pv[0])
