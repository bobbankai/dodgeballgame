# Simulated smoke for the game's flipbooks. A small 3D solver (incompressible flow on a grid, MacCormack advection, swirl put back
# in where the grid eats it), then every frame is looked at from the front and stored as: r, g = which way the surface faces
# (right, up), b = how much it hides. The game lights it with whatever is burning nearby.
#   python tools/fx/smoke.py <out.webp> [preview.png] [preset]
import sys, time, numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import uniform_filter

NX, NY, NZ = 88, 72, 88

@njit(parallel=True, fastmath=True, cache=True)
def sample(out, f, X, Y, Z):
    nx, ny, nz = f.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                x = min(max(X[i, j, k], 0.0), nx - 1.001); y = min(max(Y[i, j, k], 0.0), ny - 1.001); z = min(max(Z[i, j, k], 0.0), nz - 1.001)
                a = int(x); b = int(y); c = int(z); u = x - a; v = y - b; w = z - c
                p00 = f[a, b, c] * (1 - w) + f[a, b, c + 1] * w; p01 = f[a, b + 1, c] * (1 - w) + f[a, b + 1, c + 1] * w
                p10 = f[a + 1, b, c] * (1 - w) + f[a + 1, b, c + 1] * w; p11 = f[a + 1, b + 1, c] * (1 - w) + f[a + 1, b + 1, c + 1] * w
                out[i, j, k] = (p00 * (1 - v) + p01 * v) * (1 - u) + (p10 * (1 - v) + p11 * v) * u

@njit(parallel=True, fastmath=True, cache=True)
def back(X, Y, Z, U, V, W, s):
    nx, ny, nz = U.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                X[i, j, k] = i - s * U[i, j, k]; Y[i, j, k] = j - s * V[i, j, k]; Z[i, j, k] = k - s * W[i, j, k]

@njit(parallel=True, fastmath=True, cache=True)
def correct(out, f, f1, f0, X, Y, Z):
    nx, ny, nz = f.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                a = min(max(int(X[i, j, k]), 0), nx - 2); b = min(max(int(Y[i, j, k]), 0), ny - 2); c = min(max(int(Z[i, j, k]), 0), nz - 2); lo = 1e9; hi = -1e9
                for p in range(2):
                    for q in range(2):
                        for r in range(2):
                            t = f[a + p, b + q, c + r]; lo = min(lo, t); hi = max(hi, t)
                out[i, j, k] = min(max(f1[i, j, k] + 0.5 * (f[i, j, k] - f0[i, j, k]), lo), hi)

@njit(parallel=True, fastmath=True, cache=True)
def confine(U, V, W, eps, dt):
    nx, ny, nz = U.shape; A = np.zeros((nx, ny, nz, 4), np.float32)
    for i in prange(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                a = 0.5 * ((W[i, j + 1, k] - W[i, j - 1, k]) - (V[i, j, k + 1] - V[i, j, k - 1])); b = 0.5 * ((U[i, j, k + 1] - U[i, j, k - 1]) - (W[i + 1, j, k] - W[i - 1, j, k])); c = 0.5 * ((V[i + 1, j, k] - V[i - 1, j, k]) - (U[i, j + 1, k] - U[i, j - 1, k]))
                A[i, j, k, 0] = a; A[i, j, k, 1] = b; A[i, j, k, 2] = c; A[i, j, k, 3] = np.sqrt(a * a + b * b + c * c)
    for i in prange(2, nx - 2):
        for j in range(2, ny - 2):
            for k in range(2, nz - 2):
                gx = A[i + 1, j, k, 3] - A[i - 1, j, k, 3]; gy = A[i, j + 1, k, 3] - A[i, j - 1, k, 3]; gz = A[i, j, k + 1, 3] - A[i, j, k - 1, 3]; L = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5; gx /= L; gy /= L; gz /= L
                U[i, j, k] += dt * eps * (gy * A[i, j, k, 2] - gz * A[i, j, k, 1]); V[i, j, k] += dt * eps * (gz * A[i, j, k, 0] - gx * A[i, j, k, 2]); W[i, j, k] += dt * eps * (gx * A[i, j, k, 1] - gy * A[i, j, k, 0])

@njit(parallel=True, fastmath=True, cache=True)
def project(U, V, W, P, D, E, it):
    nx, ny, nz = U.shape
    for i in prange(nx):
        for k in range(nz): V[i, 0, k] = 0.0
    for i in prange(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1): D[i, j, k] = 0.5 * (U[i + 1, j, k] - U[i - 1, j, k] + V[i, j + 1, k] - V[i, j - 1, k] + W[i, j, k + 1] - W[i, j, k - 1]) - E[i, j, k]
    for n in range(it):
        for red in range(2):
            for i in prange(1, nx - 1):
                for j in range(1, ny - 1):
                    for k in range(1 + (i + j + red) % 2, nz - 1, 2):
                        dn = P[i, j - 1, k] if j > 1 else P[i, j, k]
                        P[i, j, k] += 1.7 * ((P[i + 1, j, k] + P[i - 1, j, k] + P[i, j + 1, k] + dn + P[i, j, k + 1] + P[i, j, k - 1] - D[i, j, k]) / 6.0 - P[i, j, k])
    for i in prange(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                dn = P[i, j - 1, k] if j > 1 else P[i, j, k]; U[i, j, k] -= 0.5 * (P[i + 1, j, k] - P[i - 1, j, k]); V[i, j, k] -= 0.5 * (P[i, j + 1, k] - dn); W[i, j, k] -= 0.5 * (P[i, j, k + 1] - P[i, j, k - 1])

@njit(parallel=True, fastmath=True, cache=True)
def look(rho, S, x0, x1, y0, y1, sig, tilt):
    # an orthographic lens, a little above; returns facing (right, up) and cover
    nx, ny, nz = rho.shape; out = np.zeros((S, S, 3), np.float32); ct = np.cos(tilt); st = np.sin(tilt); cz = nz * 0.5
    for v in prange(S):
        for u in range(S):
            X = x0 + (x1 - x0) * (u + 0.5) / S; h = y1 + (y0 - y1) * (v + 0.5) / S; T = 1.0; ax = 0.0; ay = 0.0; az = 0.0; n = int(nz * 1.7)
            for s in range(n):
                d = (n * 0.5 - s); y = h * ct + d * st; z = cz + d * ct - h * st
                if X < 1 or X > nx - 3 or y < 1 or y > ny - 3 or z < 1 or z > nz - 3: continue
                a = int(X); b = int(y); c = int(z); fu = X - a; fv = y - b; fw = z - c; r = 0.0; gx = 0.0; gy = 0.0; gz = 0.0
                for p in range(2):
                    for q in range(2):
                        for t in range(2):
                            w = (fu if p else 1 - fu) * (fv if q else 1 - fv) * (fw if t else 1 - fw); i = a + p; j = b + q; k = c + t; r += w * rho[i, j, k]
                            gx -= w * (rho[i + 1, j, k] - rho[i - 1, j, k]); gy -= w * (rho[i, j + 1, k] - rho[i, j - 1, k]); gz -= w * (rho[i, j, k + 1] - rho[i, j, k - 1])
                if r < 0.002: continue
                al = 1.0 - np.exp(-sig * r); w = T * al; up = gy * ct - gz * st; fz = gy * st + gz * ct; L = np.sqrt(gx * gx + up * up + fz * fz) + 0.02
                ax += w * gx / L; ay += w * up / L; az += w * fz / L; T *= 1.0 - al
                if T < 0.01: break
            L = np.sqrt(ax * ax + ay * ay + az * az) + 1e-4; out[v, u, 0] = ax / L; out[v, u, 1] = ay / L; out[v, u, 2] = 1.0 - T
    return out

@njit(parallel=True, fastmath=True, cache=True)
def shape(out, depth, A, B, C, f, amp, eat):
    # small heads on the big ones, and holes as it wears thin. Both are fixed to the smoke itself (A, B, C = where each bit of it began), so they stretch and roll with it
    nx, ny, nz = depth.shape
    def h(i, j, k, s):
        n = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435); n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                d = depth[i, j, k]
                if d < 0.12: out[i, j, k] = 0.0; continue
                w = 0.0
                for o in range(2):
                    g = f * (1.0 + 1.15 * o); x = A[i, j, k] * g + 31.7 * o; y = B[i, j, k] * g + 7.1 * o; z = C[i, j, k] * g; a = int(np.floor(x)); b = int(np.floor(y)); c = int(np.floor(z)); m = 9.0
                    for p in range(-1, 2):
                        for q in range(-1, 2):
                            for r in range(-1, 2):
                                u = a + p + h(a + p, b + q, c + r, 1) - x; v = b + q + h(a + p, b + q, c + r, 2) - y; t = c + r + h(a + p, b + q, c + r, 3) - z; m = min(m, u * u + v * v + t * t)
                    w += (1.0 - min(1.0, m)) * (0.68 if o == 0 else 0.32)
                n = 0.0; am = 0.5; g = f * 0.55
                for o in range(3):
                    x = A[i, j, k] * g + 3.3 + o * 17; y = B[i, j, k] * g + 9.2; z = C[i, j, k] * g + 5.1; a = int(np.floor(x)); b = int(np.floor(y)); c = int(np.floor(z)); u = x - a; v = y - b; t = z - c; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); t = t * t * (3 - 2 * t); e = 0.0
                    for p in range(2):
                        for q in range(2):
                            for r in range(2): e += (u if p else 1 - u) * (v if q else 1 - v) * (t if r else 1 - t) * h(a + p, b + q, c + r, 5)
                    n += am * e; am *= 0.5; g *= 2.1
                out[i, j, k] = min(max((d - 0.52 + amp * (w - 0.66) - eat * (0.16 + 1.15 * n)) * 3.4, 0.0), 1.0)

def lumps(shape, f, rng):
    g = rng.standard_normal([int(np.ceil(n / f)) + 3 for n in shape]).astype(np.float32); I = np.stack(np.meshgrid(*[np.arange(n, dtype=np.float32) / f for n in shape], indexing='ij')); out = np.zeros(shape, np.float32); sm = [i - np.floor(i) for i in I]; s = [x * x * (3 - 2 * x) for x in sm]; b = [np.floor(i).astype(int) for i in I]
    for p in range(2):
        for q in range(2):
            for r in range(2): out += (s[0] if p else 1 - s[0]) * (s[1] if q else 1 - s[1]) * (s[2] if r else 1 - s[2]) * g[b[0] + p, b[1] + q, b[2] + r]
    return out

def run(seed, preset, frames, sub=2):
    rng = np.random.default_rng(seed); sh = (NX, NY, NZ); z = lambda: np.zeros(sh, np.float32); U, V, W, P, D, T1, T0, X, Y, Z, X2, Y2, Z2, E = [z() for _ in range(14)]
    i, j, k = np.meshgrid(*[np.arange(n, dtype=np.float32) for n in sh], indexing='ij'); cx, cz = NX / 2, NZ / 2; dx, dy, dz = i - cx, j - 1.0, k - cz; r = np.sqrt(dx**2 + (dy * 1.35)**2 + dz**2); n1 = lumps(sh, 11, rng); n2 = lumps(sh, 5.0, rng)
    rho = z(); M = z()
    if preset == 'puff':   # dust knocked out of the ground: a cluster of heads, each thrown its own way, each rolling over itself
        n = 19; buoy, eps, fade, drag, swell, dur = 26.0, 0.13, 0.42, 1.0, 17.0, 0.36
        for m in range(n):
            u = (m + 0.5) / n; el = np.arcsin(0.04 + 0.92 * u); an = m * 2.39996 + rng.uniform(-0.3, 0.3); d = np.array([np.cos(el) * np.cos(an), np.sin(el), np.cos(el) * np.sin(an)]); far = rng.uniform(3.5, 7.5); br = rng.uniform(2.8, 4.6); q = np.sqrt((dx - d[0] * far)**2 + (dy - d[1] * far * 0.8 - 1)**2 + (dz - d[2] * far)**2); w = np.clip((br - q) / 1.6 + 0.5, 0, 1); rho = np.maximum(rho, w); sp = rng.uniform(26, 78); g = np.exp(-(q / br)**2); M += g
            U += g * d[0] * sp; V += g * (d[1] * 0.9 + 0.30) * sp; W += g * d[2] * sp
    else:                  # smoke that has let go of its fire
        n = 15; buoy, eps, fade, drag, swell, dur = 44.0, 0.12, 0.42, 0.7, 10.0, 0.35
        for m in range(n):
            d = rng.normal(size=3); d /= np.linalg.norm(d); far = rng.uniform(2, 6); br = rng.uniform(3.2, 5.2); q = np.sqrt((dx - d[0] * far)**2 + (dy - 12 - d[1] * far)**2 + (dz - d[2] * far)**2); w = np.clip((br - q) / 1.6 + 0.5, 0, 1); rho = np.maximum(rho, w); sp = rng.uniform(8, 34); g = np.exp(-(q / br)**2); M += g; U += g * d[0] * sp; V += g * (d[1] * sp + 26); W += g * d[2] * sp
    M = np.maximum(M, 1); U /= M; V /= M; W /= M
    dt = 1 / 30 / sub; out = []; Q = [i.copy() - cx, j.copy(), k.copy() - cz]; top = float(rho.max())
    for f in range(frames):
        t = f / (frames - 1); e = np.clip((t - 0.30) / 0.70, 0, 1); d = np.clip(rho / max(1e-3, top * np.exp(-fade * f / 30)), 0, 1); d = uniform_filter(uniform_filter(d, 5), 5); o = z(); shape(o, d, Q[0], Q[1], Q[2], 0.26, 0.95, 0.86 * e ** 1.35); out.append(o)
        for _ in range(sub):
            tt = (f + _ / sub) / 30; E[:] = rho * swell * max(0.0, 1 - tt / dur)
            V += dt * buoy * rho; confine(U, V, W, eps * 60, dt); g = np.exp(-drag * dt); U *= g; V *= g; W *= g; project(U, V, W, P, D, E, 22)
            back(X, Y, Z, U, V, W, dt); back(X2, Y2, Z2, U, V, W, -dt); new = []
            for a in (U, V, W): sample(T1, a, X, Y, Z); new.append(T1.copy())
            for n in range(3): sample(T1, Q[n], X, Y, Z); Q[n] = T1.copy()
            sample(T1, rho, X, Y, Z); sample(T0, T1, X2, Y2, Z2); o = z(); correct(o, rho, T1, T0, X, Y, Z); rho = o * np.exp(-fade * dt); U, V, W = new
            for a in (U, V, W, rho): a[0] = a[-1] = 0; a[:, -1] = 0; a[:, :, 0] = a[:, :, -1] = 0
    return out

def one(a):
    v, preset, S, F = a; out = []
    for rho in run(3 + v * 8, preset, F):
        c = look(rho, S * 2, NX / 2 - 31, NX / 2 + 31, -1.5, 60.5, 0.42, 0.20).reshape(S, 2, S, 2, 3).mean((1, 3)); e = np.linspace(0, 1, S); c[..., 2] *= np.minimum(1, np.minimum(e, 1 - e) * 14)[None] * np.minimum(1, np.linspace(0, 1, S) * 14)[:, None]; out.append(c)
    return out

def main():
    from concurrent.futures import ProcessPoolExecutor
    out, prev, preset = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else '-'), (sys.argv[3] if len(sys.argv) > 3 else 'puff'); t0 = time.time(); S, G, F = 128, 8, 32; sheet = np.zeros((S * G, S * G, 3), np.float32); sheet[..., :2] = 0.5
    with ProcessPoolExecutor(2) as ex: both = list(ex.map(one, [(v, preset, S, F) for v in range(2)]))
    for v in range(2):
        for n, c in enumerate(both[v]): q = v * F + n; y, x = (q // G) * S, (q % G) * S; sheet[y:y + S, x:x + S, :2] = 0.5 + 0.5 * c[..., :2]; sheet[y:y + S, x:x + S, 2] = c[..., 2]
    im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(out, quality=90, method=6); print('wrote', out, round(time.time() - t0, 1), 's')
    if prev != '-':
        N = sheet[..., :2] * 2 - 1; nz = np.sqrt(np.clip(1 - (N**2).sum(-1), 0, 1)); L = np.array([-0.55, 0.65, 0.52]); lam = np.clip((N[..., 0] * L[0] + N[..., 1] * L[1] + nz * L[2]) * 0.5 + 0.5, 0, 1); c = (0.25 + 0.75 * lam)[..., None] * np.array([0.8, 0.82, 0.9]); a = sheet[..., 2:3]; bg = np.array([0.13, 0.17, 0.30]); Image.fromarray((np.clip(c * a + bg * (1 - a), 0, 1) * 255).astype(np.uint8)).save(prev)
if __name__ == '__main__': main()
