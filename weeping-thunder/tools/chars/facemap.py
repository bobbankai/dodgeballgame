"""How light goes round a face, worked out once for everybody: public/chars/face.png
   python3 tools/chars/facemap.py [preview.png]
A drawn face is not shaded like a ball. The shadow comes in from the far side in one clean curve, the nose throws a small wedge, and for a while a triangle of light stays under the far
eye. So a face is modelled here in clay (a smooth egg from the real head, with nose, brows, cheekbones, lips and chin laid on it), lamps are carried round it, and what is kept for every
spot is the turn of the lamp at which it goes dark. The shader then only has to compare (`faceLit` in src/render/toon.ts), and the edge stays clean at any size.
   r: how far the lamp may go round (towards the side of +x) before this spot is dark, 0..180 degrees; for a lamp on the other side the picture is read mirrored
   g: how far it may climb (0: level, 1: straight above)
   b: the form itself, soft: sockets, the sides of the nose, under the lip
All heads come from the same maker and are unrolled the same way, so one picture serves them all."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt, grey_erosion; from scipy.interpolate import griddata
from build import base, OUT
N = 512; c = base('HairSample_Male'); f = c.part('_Face_'); head = c.bp('head')
# --- unrolled: which spot of the head each dot of the picture is
def unroll(vals):
    o = np.zeros((N, N, vals.shape[1])); w = np.zeros((N, N)); uv = f.uv * N - .5
    for t in f.tris:
        a, b, d = uv[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), d)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), d)).astype(int); X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1 + 1, N)), np.arange(max(y0, 0), min(y1 + 1, N))); den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1])
        if abs(den) < 1e-9 or X.size == 0: continue
        p = ((b[1] - d[1]) * (X - d[0]) + (d[0] - b[0]) * (Y - d[1])) / den; q = ((d[1] - a[1]) * (X - d[0]) + (a[0] - d[0]) * (Y - d[1])) / den; r = 1 - p - q; m = (p > -.02) & (q > -.02) & (r > -.02); yy, xx = Y[m], X[m]; o[yy, xx] = p[m][:, None] * vals[t[0]] + q[m][:, None] * vals[t[1]] + r[m][:, None] * vals[t[2]]; w[yy, xx] = 1
    i = distance_transform_edt(w == 0, return_distances=False, return_indices=True); return o[i[0], i[1]], w
P, W = unroll(f.pos.astype(float)); Nm, _ = unroll(f.nrm.astype(float))
# --- the clay: height over a sheet held before the face, half a millimetre a dot
E = (.044, 1.587); chin = 1.496; S = .0005; xs = np.arange(-.11, .11, S); ys = np.arange(1.45, 1.75, S); X, Y = np.meshgrid(xs, ys); fr = (f.nrm[:, 2] > -.1) & (f.pos[:, 2] > head[2] - .02)
Z = griddata(f.pos[fr][:, :2], f.pos[fr][:, 2], (X, Y), 'linear'); bad = np.isnan(Z); i = distance_transform_edt(bad, return_distances=False, return_indices=True); near = Z[i[0], i[1]]; far = distance_transform_edt(bad) * S; Z = near - np.sqrt(np.maximum(far * .3, 0)) * bad; Z = gaussian_filter(Z, .010 / S)
G = lambda x, y, a, b, h, tilt=0.: h * np.exp(-(((X - x) * np.cos(tilt) + (Y - y) * np.sin(tilt)) / a) ** 2 - ((-(X - x) * np.sin(tilt) + (Y - y) * np.cos(tilt)) / b) ** 2); ey = E[1] + .013; L = E[1] - chin; tip, mouth = E[1] - .30 * L, E[1] - .58 * L; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def clay(deep=1.):
    """deep 0: without the hollows beside the bridge, which would leave a smudge between the eyes when a lamp goes round"""
    z = Z.copy(); t = np.clip((ey + .008 - Y) / (ey + .008 - tip), 0, 1.35); hgt = (.0012 + .0082 * t ** 1.9) * sm(-.02, .12, t) * (1 - sm(1.0, 1.20, t)); wid = .0052 + .0026 * t; z += hgt * np.exp(-np.abs(X / wid) ** 1.7)  # the nose: a ridge that rises to its tip and breaks off beneath
    for s in (-1, 1): z += G(s * .0075, tip + .0030, .0045, .0042, .0018) + G(s * .036, ey + .004, .021, .0115, -.0062 * (.45 + .55 * deep)) + G(s * .015, ey + .006, .0075, .013, -.0050) * deep + G(s * .040, ey + .025, .024, .0075, .0026) + G(s * .047, E[1] - .021, .018, .013, .0062, s * -.35) + G(s * .026, mouth + .004, .009, .016, -.0022)
    return z + G(0, mouth + .0048, .0135, .0032, .0022) + G(0, mouth - .0062, .0115, .0040, .0031) + G(0, mouth, .017, .0014, -.0016) + G(0, mouth - .0145, .017, .0050, -.0032) + G(0, chin + .013, .015, .011, .0048)
Zf = clay(); Zc = clay(0.); gy, gx = np.gradient(gaussian_filter(Zc, 1.6), S); n0 = np.stack([-gx, -gy, np.ones_like(gx)], -1); n0 /= np.linalg.norm(n0, axis=-1, keepdims=True)
def shadowed(L):  # walk toward the lamp over the clay
    s = np.zeros_like(Zc); h = np.hypot(L[0], L[1]) + 1e-6
    for k in range(1, 40): d = k * .0009; yy = (Y + L[1] * d / h - ys[0]) / S; xx = (X + L[0] * d / h - xs[0]) / S; z = map_coordinates(Zc, [yy, xx], order=1, mode='nearest'); s = np.maximum(s, np.where((xx < 0) | (xx > len(xs) - 1), 0, (z - Zc - L[2] * d / h) / .0009))
    return s
lift = np.radians(16); T = np.zeros_like(Zc); TE = np.zeros_like(Zc); alive = np.ones_like(Zc)
turns = np.linspace(0, 180, 73); climbs = np.linspace(0, 90, 46)
# where the clay ends (sides, back, ears, neck) the real head's own facing takes over
def at(M): return map_coordinates(M, [(P[..., 1] - ys[0]) / S, (P[..., 0] - xs[0]) / S], order=1, mode='nearest')
edge = np.clip(np.minimum(sm(.088, .066, np.abs(P[..., 0])), sm(chin - .010, chin + .004, P[..., 1])) * sm(-.02, .03, P[..., 2] - head[2]), 0, 1)
lit = []
for a in np.radians(turns): D = np.array([np.sin(a) * np.cos(lift), np.sin(lift), np.cos(a) * np.cos(lift)]); lam = (n0 @ D) ; lit.append(at(sm(-.02, .22, lam) * (1 - sm(.0, 1.0, shadowed(D)))) * edge + sm(-.02, .22, Nm @ D) * (1 - edge))
up = []
for a in np.radians(climbs): D = np.array([0, np.sin(a), np.cos(a)]); lam = n0 @ D; up.append(at(sm(-.06, .16, lam) * (1 - sm(.0, 1.0, shadowed(D)))) * edge + sm(-.06, .16, Nm @ D) * (1 - edge))
def threshold(stack, vals):
    s = np.array(stack); s = np.minimum.accumulate(s, 0) if False else s; q = s > .5; last = np.where(q.any(0), len(vals) - 1 - np.argmax(q[::-1], 0), 0); first = np.argmin(q, 0); first = np.where(q.all(0), len(vals), first); j = first; j0 = np.clip(j - 1, 0, len(vals) - 1); j1 = np.clip(j, 0, len(vals) - 1); I, J = np.indices(j.shape); a, b = s[j0, I, J], s[j1, I, J]; t = np.clip((a - .5) / np.maximum(a - b, 1e-3), 0, 1); return np.where(j == 0, 0, vals[j0] + (vals[j1] - vals[j0]) * t), vals[last]
T1, T1b = threshold(lit, turns / 180); T2, _ = threshold(up, climbs / 90)
# a triangle of light under the far eye comes back into the light after the nose has passed over it: such spots count as lit until they are dark for good
back = np.clip((T1b - T1) * 180 / 14, 0, 1) * edge; T1 = T1 + (T1b - T1) * back * sm(E[1] + .002, E[1] - .006, P[..., 1]) * sm(mouth - .004, mouth + .010, P[..., 1])
# a lamp from above darkens what lies under the nose and the lip; cheeks and jaw stay clean, or a young face grows a beard
T2 = T2 + (1 - np.exp(-(P[..., 0] / .021) ** 2)) * .30 * edge
form = at(gaussian_filter(Zf, .0065 / S) - gaussian_filter(Zf, .0012 / S)); form = 1 - np.clip(form / .0030, 0, 1) * edge
soft = lambda M, s: np.where(W > 0, gaussian_filter(M * W, s) / np.maximum(gaussian_filter(W, s), 1e-4), gaussian_filter(M, s)); T1 = soft(T1, 3.2); T2 = soft(T2, 2.6); form = soft(form, 1.6)
# shadow comes in from an edge or from the nose, never as an island on a cheek, where it would look like a bruise: hollows no path leads out of are filled up to their rim, as water would
cheek = (P[..., 2] > head[2]) & (W > 0) & (np.abs(P[..., 0]) < .068) & (P[..., 1] > 1.48) & (np.abs(P[..., 0]) >= .012); full = np.where(cheek, 9., T1)
while True:
    n = np.maximum(grey_erosion(full, footprint=[[0, 1, 0], [1, 1, 1], [0, 1, 0]]), T1); done = np.abs(n - full).max() < 1e-6; full = n
    if done: break
T1 = np.where(cheek, np.where(full - T1 > .004, soft(full, 2.4), T1), T1)
im = Image.fromarray((np.clip(np.stack([T1, T2, form], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGB'); im.save(OUT + 'face.png', optimize=True); print('face.png', os.path.getsize(OUT + 'face.png'))
if len(sys.argv) > 1:
    A = np.asarray(im).astype(float) / 255; tiles = []; sk, sh = np.array([250, 214, 190.]), np.array([196, 132, 124.]); q = lambda M: map_coordinates(M, [np.clip(V, 0, N - 1), np.clip(H, 0, N - 1)], order=1)
    # seen from the front: look up which dot of the picture lies there
    fx = np.linspace(-.085, .085, 300); fy = np.linspace(1.70, 1.485, 380); QX, QY = np.meshgrid(fx, fy); front = (P[..., 2] > head[2] + .0) & (W > 0) & (Nm[..., 2] > .05); I, J = np.nonzero(front); sel = np.random.default_rng(0).permutation(len(I))[:30000]; V = griddata(np.stack([P[I, J, 0], P[I, J, 1]], 1)[sel], I[sel].astype(float), (QX, QY), 'linear', fill_value=0); H = griddata(np.stack([P[I, J, 0], P[I, J, 1]], 1)[sel], J[sel].astype(float), (QX, QY), 'linear', fill_value=0); ok = (V > 0)[..., None]
    for turn, climb in ((0, 10), (25, 10), (40, 10), (55, 10), (70, 10), (90, 10), (-40, 10), (-60, 10), (0, 40), (0, 60), (30, 50), (120, 10)):
        M = A[..., 0] if turn >= 0 else A[:, ::-1, 0]; l = sm(-.02, .02, q(M) - abs(turn) / 180) * sm(-.03, .03, q(A[..., 1]) - climb / 90); fo = q(A[..., 2]); C = (sh + (sk - sh) * l[..., None]) * (np.array([.90, .74, .72]) + (1 - np.array([.90, .74, .72])) * fo[..., None]); tiles.append(np.where(ok, C, 40))
    Image.fromarray(np.concatenate([np.concatenate(tiles[i:i + 6], 1) for i in (0, 6)], 0).astype(np.uint8)).save(sys.argv[1])
