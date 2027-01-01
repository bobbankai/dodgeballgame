"""shimmer.py <film.mp4> [--sheet out.jpg] [--from s] [--to s]
Finds what flickers while the camera moves. Every picture is compared with the one before and the one after, both moved to where
things have gone in the meantime (dense optical flow). What is steady in the world is predicted well by its two neighbours; what
sparkles, crawls or pops is not. Prints how much of the picture flickers and draws where."""
import sys, numpy as np, cv2
a = sys.argv[1:]; film = a[0]; opt = lambda n, d: (type(d)(a[a.index(n) + 1]) if n in a else d); sheet = opt('--sheet', ''); t0, t1 = opt('--from', 0.0), opt('--to', 1e9)
v = cv2.VideoCapture(film); fps = v.get(cv2.CAP_PROP_FPS) or 24; F = []; i = 0
while True:
    ok, f = v.read()
    if not ok: break
    if t0 <= i / fps <= t1: F.append(f)
    i += 1
G = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in F]; h, w = G[0].shape; X, Y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def warp(src, cur):  # src as it would look at the time of cur
    f = dis.calc(cur, src, None); b = dis.calc(src, cur, None); mx, my = X + f[..., 0], Y + f[..., 1]; back = cv2.remap(b, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=99)
    good = (np.hypot(f[..., 0] + back[..., 0], f[..., 1] + back[..., 1]) < 0.7) & (mx > 1) & (my > 1) & (mx < w - 2) & (my < h - 2); return cv2.remap(src, mx, my, cv2.INTER_CUBIC).astype(np.float32), good
acc = np.zeros((h, w), np.float32); cnt = np.zeros((h, w), np.float32); rows = []
for k in range(1, len(G) - 1):
    A, ga = warp(G[k - 1], G[k]); B, gb = warp(G[k + 1], G[k]); C = G[k].astype(np.float32); ok = ga & gb
    lo, hi = np.minimum(A, B), np.maximum(A, B); e = np.maximum(0, np.maximum(lo - C, C - hi))  # brighter or darker than both neighbours: a flash
    # a small shift is not a flicker: take the best match within one pixel
    k3 = np.ones((3, 3), np.uint8); e = np.maximum(0, np.maximum(cv2.erode(lo, k3) - C, C - cv2.dilate(hi, k3))) * 0.6 + e * 0.4
    e[~ok] = 0; acc += e; cnt += ok; rows.append((float((e > 7).sum() / max(1, ok.sum())), float(e[ok].mean()) if ok.any() else 0, k))
M = acc / np.maximum(cnt, 1); M[cnt < len(rows) * 0.25] = 0; r = np.array([x[:2] for x in rows]); worst = max(rows)
print(f'{film.split("/")[-1]}: flickering area {r[:,0].mean() * 100:.2f} % of the picture (worst {worst[0] * 100:.2f} % at {t0 + worst[2] / fps:.2f} s), strength {r[:,1].mean():.2f}')
gy, gx = 6, 8; cell = [(float(M[j * h // gy:(j + 1) * h // gy, q * w // gx:(q + 1) * w // gx].mean()), j, q) for j in range(gy) for q in range(gx)]; print('strongest places (row, column of 6 x 8):', ', '.join(f'{j},{q} {m:.2f}' for m, j, q in sorted(cell, reverse=True)[:6]))
if sheet:
    mid = F[len(F) // 2]; H = cv2.applyColorMap(np.clip(M * 28, 0, 255).astype(np.uint8), cv2.COLORMAP_INFERNO); k = worst[2]; cv2.imwrite(sheet, np.vstack([np.hstack([mid, H]), np.hstack([F[k - 1], F[k]])]))
