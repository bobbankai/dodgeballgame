"""Clean walking and running cycles from motion capture (CMU, mocap.cs.cmu.edu).
  python -I gait.py <dir of NN_NN.glb> <out dir> <lior.glb> | <dir> x --look file ...
Every stride in a take is found from the feet, brought to the same length and averaged; the average is made to meet
itself exactly (position and speed) and part of the left/right difference is evened out. Stored at 60 frames a second
with the ground speed in hip heights per second."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from retarget import Lib, UE, BONES, PAR, qm, qi, qv
from acting import rest, cont, norm, yawq
FPS = 60
# name: (takes, options)  v = which strides to use (hip heights a second), sym = how much left and right are evened out, big = swing
# exaggerated around its average, lean = degrees forward, rate = faster feet
A = { # the takes were chosen by scoring every candidate with a judge trained on people's choices (tools/motion)
    'WalkM': (['35_01', '35_05', '35_10', '35_28'], {'v': (0.9, 1.8), 'sym': 0.5, 'big': 1.0}), 'Stride': (['07_12'], {'v': (2.1, 2.4), 'sym': 0.6, 'big': 1.04}), 'JogSoft': (['16_35', '16_36'], {'v': (2.4, 3.6), 'sym': 0.6, 'big': 0.80, 'rate': 0.93}), 'JogM': (['16_35', '16_36'], {'v': (2.4, 3.6), 'sym': 0.6, 'big': 1.12, 'lean': 3}),
    'RunM': (['09_01', '09_04', '09_05', '09_06'], {'v': (3.6, 4.1), 'sym': 0.6, 'big': 1.2, 'lean': 4, 'rate': 0.95}), 'DashM': (['16_55', '16_56', '16_45', '16_46'], {'v': (3.0, 5.2), 'sym': 0.7, 'big': 1.24, 'lean': 8}), 'Proud': (['82_09'], {'v': (0.9, 1.1), 'sym': 0.4, 'big': 1.05}),
    'BackM': (['113_01', '136_26'], {'v': (0.83, 0.97), 'sym': 0.55, 'back': 1, 'big': 1.05}), 'BackJog': (['143_39'], {'v': (1.68, 1.92), 'sym': 0.55, 'back': 1, 'big': 1.08}),
}
# whole pieces with their travel kept: running to a stop, setting off. name: (take, from, to, how much of the lean to keep)
T = {'Stop': ('143_02', 0.42, 1.66, {}), 'StopB': ('127_05', 0.70, 2.0, {}), 'StopJog': ('16_57', 0.45, 2.15, {}), 'Start': ('143_03', 0.72, 1.6, {}), 'StartB': ('104_54', 0.0, 9.0, {})}
def slog(q): q = np.where(q[..., 3:] < 0, -q, q); s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True); return q[..., :3] * np.where(s < 1e-8, 2.0, 2 * np.arctan2(s, q[..., 3:]) / np.maximum(s, 1e-8))
def sexp(v): a = np.linalg.norm(v, axis=-1, keepdims=True); return np.concatenate([v * np.where(a < 1e-8, 0.5, np.sin(a / 2) / np.maximum(a, 1e-8)), np.cos(a / 2)], -1)
def gauss(x, s): # along time, open ends
    r = int(4 * s) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); p = np.pad(x, ((r, r),) + ((0, 0),) * (x.ndim - 1), 'edge'); return np.stack([np.convolve(p[:, i], k, 'valid') for i in range(x.shape[1])], 1)
def ring(x, s): # along time, cyclic
    n = len(x); f = np.fft.rfft(x, axis=0); w = np.arange(len(f)) / n; return np.fft.irfft(f * np.exp(-0.5 * (2 * np.pi * w * s) ** 2)[:, None], n, axis=0)

def take(path, t=None):
    L = Lib(path); rR, rP, _, _ = rest(L); WR, WP, n, dur = L.world(list(L.an)[0], FPS); a, b = (0, n) if not t else (int(t[0] * FPS), min(n, int(t[1] * FPS))); I = {x: L.id[UE[x]] for x in BONES}; H = rP[I['hips']][1]
    W = {x: norm(gauss(cont(qm(WR[I[x]][a:b], np.tile(qi(rR[I[x]]), (b - a, 1)))), 1.3)) for x in BONES}; P = {x: WP[I[x]][a:b] / H for x in ('hips', 'footL', 'footR', 'toesL', 'toesR', 'head')}; P = {k: gauss(v, 1.0) for k, v in P.items()}; return W, P
def strides(P, lo=0.45, hi=1.6):
    """touch-down to touch-down of each foot: the foot is furthest ahead of the hips along the way it travels"""
    h = P['hips']; v = gauss(np.gradient(h, axis=0) * FPS, 12); d = v * [1, 0, 1]; sp = np.linalg.norm(d, axis=1); d = d / np.maximum(sp, 1e-6)[:, None]; out = []
    for s in 'LR':
        a = ((P['foot' + s] - h) * d).sum(1); pk = [i for i in range(3, len(a) - 3) if a[i] == a[i - 3:i + 4].max() and a[i] > 0.12]
        for i, j in zip(pk, pk[1:]):
            if lo * FPS <= j - i <= hi * FPS: out.append((s, i, j, sp[i:j].mean(), sp[i:j].std()))
    return out, sp
def look(path):
    W, P = take(path); st, sp = strides(P); print(os.path.basename(path), f'{len(sp) / FPS:.1f}s', 'speed', ' '.join(f'{x:.1f}' for x in sp[::15]))
    for s, i, j, v, sd in st: print(f'   {s} {i / FPS:.2f}-{j / FPS:.2f} ({(j - i) / FPS:.2f}s) v {v:.2f} +-{sd:.2f} stride {v * (j - i) / FPS:.2f} bounce {np.ptp(P["hips"][i:j, 1]):.3f}')

def cycle(W, P, st, n, sym, back=0):
    """average of the given strides, starting on the left foot's touch-down"""
    R, T, V = [], [], []
    for s, i, j, v, _ in st:
        u = np.linspace(i, j, n + 1); k = np.minimum(np.floor(u).astype(int), len(P['hips']) - 2); f = (u - k)[:, None]; tr = P['hips'][j] - P['hips'][i]; y = np.arctan2(tr[0], tr[2]) + np.pi * back; r = np.tile(yawq(-y), (n + 1, 1)); q = {}
        for x in BONES: a, b = W[x][k], W[x][k + 1]; b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b); q[x] = qm(r, norm(a + (b - a) * f))
        p = P['hips'][k] + (P['hips'][k + 1] - P['hips'][k]) * f; ln = p[:1] + tr * np.linspace(0, 1, n + 1)[:, None]; p = qv(r, p - ln * [1, 0, 1]); sh = 0 if s == 'L' else n // 2
        # close the loop: the difference between the ends is spread over the whole stride
        w = np.linspace(-0.5, 0.5, n + 1)[:, None]
        for x in BONES: d = slog(qm(q[x][-1:], qi(q[x][:1]))); q[x] = np.roll(qm(sexp(-d * w), q[x])[:-1], sh, 0)
        p = np.roll((p - (p[-1:] - p[:1]) * w)[:-1], sh, 0); R.append(q); T.append(p); V.append(np.hypot(tr[0], tr[2]) / ((j - i) / FPS))
    C = {}
    for x in BONES: # mean of rotations around the first
        ref = R[0][x]; C[x] = qm(sexp(np.mean([slog(qm(q[x], qi(ref))) for q in R], 0)), ref)
    p = np.mean(T, 0); p[:, [0, 2]] -= p[:, [0, 2]].mean(0)
    return (*even(C, p, n, sym), float(np.mean(V)), float(np.mean([(j - i) / FPS for _, i, j, _, _ in st])))
def even(C, p, n, sym):
    if sym: # half a stride later the other side should do the same
        sw = lambda b: b[:-1] + ('R' if b[-1] == 'L' else 'L') if b[-1] in 'LR' else b; M = {x: np.roll(C[sw(x)] * [1, -1, -1, 1], n // 2, 0) for x in BONES}; C = {x: qm(sexp(slog(qm(M[x], qi(C[x]))) * 0.5 * sym), C[x]) for x in BONES}; m = np.roll(p * [-1, 1, 1], n // 2, 0); p = p + (m - p) * 0.5 * sym
    return C, ring(p, 1.2)

def body(glb):
    b = open(glb, 'rb').read(); import struct; n = struct.unpack('<I', b[12:16])[0]; N = json.loads(b[20:20 + n])['nodes']; par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; at = lambda i: np.array(N[i].get('translation', [0, 0, 0]), float) + (at(par[i]) if i in par else 0); return {x: at(next(i for i, m in enumerate(N) if m.get('name') == x)) for x in BONES}
def shape(C, p, o, J):
    """exaggerate, lean, then set the standing foot on the floor for this game's proportions"""
    C = {x: q.copy() for x, q in C.items()}; big = o.get('big', 1); n = len(p); L = {x: C[x] if x not in PAR else qm(qi(C[PAR[x]]), C[x]) for x in BONES}
    for x in BONES:
        if x in ('head', 'neck') or 'toes' in x: continue
        m = norm(np.mean(cont(L[x]), 0)[None])[0]; m = np.tile(m, (n, 1)); d = slog(qm(qi(m), L[x])); L[x] = qm(m, sexp(d * (big if 'Leg' in x or 'Arm' in x else 1 + (big - 1) * 0.7)))
    if o.get('lean'): a = np.radians(o['lean']); L['hips'] = qm(np.tile([np.sin(a * 0.25), 0, 0, np.cos(a * 0.25)], (n, 1)), L['hips']); L['spine'] = qm(np.tile([np.sin(a * 0.25), 0, 0, np.cos(a * 0.25)], (n, 1)), L['spine']); L['neck'] = qm(np.tile([np.sin(-a * 0.35), 0, 0, np.cos(-a * 0.35)], (n, 1)), L['neck'])
    for x in BONES: C[x] = L[x] if x not in PAR else qm(C[PAR[x]], L[x])
    H = J['hips'][1]; p = p.copy(); p[:, 1] += (big - 1) * 0.6 * (p[:, 1] - p[:, 1].mean()); low = np.full(n, 9.0)
    for s in 'LR':
        P = p * H; q = 'hips'
        for x in ('upperLeg' + s, 'lowerLeg' + s, 'foot' + s, 'toes' + s): P = P + qv(C[q], np.tile(J[x] - J[q], (n, 1))); low = np.minimum(low, P[:, 1] - J[x][1]) if x[:4] in ('foot', 'toes') else low; q = x
    # the lower envelope: only while a foot is down
    c = low.copy(); down = low < low.min() + 0.035 * H; i = np.where(down)[0]; c = np.interp(np.arange(-n, 2 * n), np.concatenate([i - n, i, i + n]), np.tile(low[i], 3))[n:2 * n]; p[:, 1] -= ring(c[:, None], 2.0)[:, 0] / H; return C, p
def write(out, clips, whole={}):
    blob = bytearray(); head = {'bones': BONES, 'fps': FPS, 'clips': {}}
    for name, (C, p, v, dur) in clips.items():
        n = len(p); m = max(16, int(round(dur * FPS))); u = np.arange(m + 1) / m * n; k = np.floor(u).astype(int) % n; f = (u - np.floor(u))[:, None]; at = lambda q: norm(q[k] + (np.where((q[k] * q[(k + 1) % n]).sum(1, keepdims=True) < 0, -1, 1) * q[(k + 1) % n] - q[k]) * f)
        W = {x: at(C[x]) for x in BONES}; P = p[k] + (p[(k + 1) % n] - p[k]) * f; clip = {'o': len(blob), 'n': m + 1, 'd': round(m / FPS, 4), 'loop': 1, 'st': [], 'v': round(v * dur / (m / FPS), 4)}; blob += P.astype('<f4').tobytes()
        for x in BONES:
            q = W[x] if x not in PAR else qm(qi(W[PAR[x]]), W[x]); q = cont(norm(q)); q = np.concatenate([norm(ring(q[:-1], 1.0) if (q[0] * q[-1]).sum() > 0 else q[:-1]), q[:1]]) if len(q) > 8 else q; q[-1] = q[0]; q = -q if q[0, 3] < 0 else q; st = np.abs(q - q[:1]).max() < 0.004; clip['st'].append(int(st)); blob += np.round((q[:1] if st else q) * 32767).astype('<i2').tobytes()
        blob += b'\0' * (-len(blob) % 4); head['clips'][name] = clip
    for name, (C, p) in whole.items():
        m = len(p); clip = {'o': len(blob), 'n': m, 'd': round((m - 1) / FPS, 4), 'loop': 0, 'st': []}; blob += p.astype('<f4').tobytes()
        for x in BONES: q = C[x] if x not in PAR else qm(qi(C[PAR[x]]), C[x]); q = norm(gauss(cont(norm(q)), 1.0)); q = -q if q[0, 3] < 0 else q; st = np.abs(q - q[:1]).max() < 0.004; clip['st'].append(int(st)); blob += np.round((q[:1] if st else q) * 32767).astype('<i2').tobytes()
        blob += b'\0' * (-len(blob) % 4); head['clips'][name] = clip
    open(out + '/gait.bin', 'wb').write(blob); json.dump(head, open(out + '/gait.json', 'w'), separators=(',', ':')); print(len(blob) // 1024, 'KB', ' '.join(f"{k}:{c['d']}s@{c.get('v', 0)}" for k, c in head['clips'].items()))

find = lambda g: next(p for p in (f'{sys.argv[1]}/{d}{g}.glb' for d in ('', 'glb2/', 'glb/')) if os.path.exists(p))
if __name__ == '__main__':
    if '--look' in sys.argv:
        for f in sys.argv[sys.argv.index('--look') + 1:]: look(find(f))
        sys.exit()
    clips, takes, J = {}, {}, body(sys.argv[3])
    for name, (f, o) in A.items():
        R = []
        for g in f:
            W, P = takes[g] if g in takes else takes.setdefault(g, take(find(g))); st, sp = strides(P, o.get('lo', 0.45), o.get('hi', 1.6)); st = [s for s in st if o['v'][0] <= s[3] <= o['v'][1]]
            if st: R.append((len(st), cycle(W, P, st, 120, 0, o.get('back', 0))))
        if not R: print(name, 'no strides'); continue
        k = sum(r[0] for r in R); C, p = {}, 0
        for x in BONES: ref = R[0][1][0][x]; C[x] = qm(sexp(sum(r[0] / k * slog(qm(r[1][0][x], qi(ref))) for r in R)), ref)
        p = sum(r[0] / k * r[1][1] for r in R); v = sum(r[0] / k * r[1][2] for r in R); d = sum(r[0] / k * r[1][3] for r in R); C, p = even(C, p, 120, o.get('sym', 0.6)); C, p = shape(C, p, o, J); rate = o.get('rate', 1); reach = 1 + (o.get('big', 1) - 1) * 0.8; clips[name] = (C, p, v * rate * reach * (-1 if o.get('back') else 1), d / rate); print(name, f, k, 'strides', f'v {v * rate * reach:.2f} stride {v * d * reach:.2f}')
    whole = {}
    for name, (f, a, b, o) in T.items():
        W, P = takes[f] if f in takes else takes.setdefault(f, take(find(f))); i, j = int(a * FPS), min(int(b * FPS), len(P['hips']) - 1); C = {x: W[x][i:j + 1] for x in BONES}; p = P['hips'][i:j + 1]; d = P['hips'][min(i + 18, j)] - P['hips'][i] if name[:4] == 'Stop' else p[-1] - p[-18]; r = np.tile(yawq(-np.arctan2(d[0], d[2])), (len(p), 1)); whole[name] = ({x: qm(r, C[x]) for x in BONES}, qv(r, p - p[0] * [1, 0, 1]))
    write(sys.argv[2], clips, whole)
