"""Poses from intent. A clip is a list of keys that say where the body, hands, blade and feet should be; splines join
the keys and two-bone IK finds the joints. Character space: +X left, +Y up, +Z forward. Hands are measured from the
base of the neck, feet are given by the ball of the foot. Every result is a local rotation on a skeleton whose rest
pose is a T with no rotations, so one clip fits the whole cast."""
import json, struct, os
import numpy as np
from scipy.interpolate import PchipInterpolator
BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
IX = {b: i for i, b in enumerate(BONES)}
D2R = np.pi / 180


# ------------------------------------------------------------ quaternions (x y z w), batched
def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def qm(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qi(q): return q * np.array([-1, -1, -1, 1.])
def qr(q, v): u = q[..., :3]; w = q[..., 3:]; t = 2 * np.cross(u, np.broadcast_to(v, u.shape)); return v + w * t + np.cross(u, t)
def qax(ax, ang): ang = np.asarray(ang, float); a = np.asarray(ax, float); return np.concatenate([np.sin(ang / 2)[..., None] * a, np.cos(ang / 2)[..., None]], -1)
def ypr(y, p, r): return qm(qm(qax([0, 1, 0], y), qax([1, 0, 0], p)), qax([0, 0, 1], r))
def qmat(M):
    M = np.asarray(M); m = M.reshape(-1, 3, 3); o = np.zeros((len(m), 4)); t = np.trace(m, axis1=1, axis2=2)
    c = np.stack([m[:, 0, 0], m[:, 1, 1], m[:, 2, 2], t], 1).argmax(1)
    for i, k in enumerate(c):
        a = m[i]
        if k == 3: s = np.sqrt(t[i] + 1) * 2; o[i] = [(a[2, 1] - a[1, 2]) / s, (a[0, 2] - a[2, 0]) / s, (a[1, 0] - a[0, 1]) / s, s / 4]
        elif k == 0: s = np.sqrt(1 + a[0, 0] - a[1, 1] - a[2, 2]) * 2; o[i] = [s / 4, (a[0, 1] + a[1, 0]) / s, (a[0, 2] + a[2, 0]) / s, (a[2, 1] - a[1, 2]) / s]
        elif k == 1: s = np.sqrt(1 + a[1, 1] - a[0, 0] - a[2, 2]) * 2; o[i] = [(a[0, 1] + a[1, 0]) / s, s / 4, (a[1, 2] + a[2, 1]) / s, (a[0, 2] - a[2, 0]) / s]
        else: s = np.sqrt(1 + a[2, 2] - a[0, 0] - a[1, 1]) * 2; o[i] = [(a[0, 2] + a[2, 0]) / s, (a[1, 2] + a[2, 1]) / s, s / 4, (a[1, 0] - a[0, 1]) / s]
    return nrm(o).reshape(M.shape[:-2] + (4,))
def frame(d, a):
    """Rotation whose x is d and whose y is a (made square)."""
    x = nrm(d); z = nrm(np.cross(x, a)); y = np.cross(z, x); return np.stack([x, y, z], -1)
def align(d0, a0, d1, a1): F0 = frame(np.broadcast_to(d0, d1.shape), np.broadcast_to(a0, a1.shape)); return qmat(frame(d1, a1) @ np.swapaxes(F0, -1, -2))
def slerp(a, b, t):
    d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); th = np.arccos(d); s = np.sin(th); t = np.asarray(t)[..., None] if np.ndim(t) else t
    return nrm(np.where(s < 1e-4, a + (b - a) * t, (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.maximum(s, 1e-6)))
def between(a, b):
    a, b = nrm(np.asarray(a, float)), nrm(np.asarray(b, float)); c = np.cross(a, b); w = 1 + (a * b).sum(-1, keepdims=True); return nrm(np.concatenate([np.broadcast_to(c, c.shape), w], -1))


def rest(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); N = j['nodes']; par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; ix = {x.get('name'): i for i, x in enumerate(N)}
    def wp(i):
        p = np.zeros(3)
        while i is not None: p = p + np.array(N[i].get('translation', [0, 0, 0])); i = par.get(i)
        return p
    P = np.array([wp(ix[b]) for b in BONES]); P[:, 0] -= P[0, 0]; return P


HERE = os.path.dirname(os.path.abspath(__file__))
P0 = rest(os.path.join(HERE, '../../public/chars/kaito.glb')); OFF = np.array([P0[i] - (P0[PAR[i]] if PAR[i] >= 0 else 0) for i in range(22)]); HIP = P0[0]; NECK = P0[IX['neck']]
X = np.array([1., 0, 0]); Y = np.array([0, 1., 0]); Z = np.array([0, 0, 1.])
DEF = dict(h=(0, 0, 0), hr=(0, 0, 0), s=(0, 0, 0), look=(0, 0), hw=1., R=(-.22, -.56, .06), B=(0, 0, 1.), Bm=0., L=(.22, -.56, .06), Lm=0., eR=(-.45, -.75, -.5), eL=(.45, -.75, -.5), fR=(-.09, .10, -8, 0, 0), fL=(.09, .10, 8, 0, 0), cR=.35, cL=.35, rR=0., rL=0., wR=0., wL=0., kn=.12, gd=.15, edge=(0, 0, 0))


def solve(keys, dur=None, fps=60, loop=False, base=None):
    """keys: [(t, {channel: value}), ...]; a channel left out keeps its spline between the keys that name it."""
    ch = {}; b0 = {**DEF, **(base or {})}
    for n, (t, k) in enumerate(keys):
        for c, v in k.items(): ch.setdefault(c, []).append((t, np.atleast_1d(np.asarray(v, float))))
    T = dur or keys[-1][0]; F = int(round(T * fps)) + 1; tt = np.linspace(0, T, F); LAG = dict(h=-.018, hr=-.018, s=0, R=.012, L=.012, B=.02, look=.0)
    def get(c):
        ks = ch.get(c); d = np.atleast_1d(np.asarray(b0[c], float))
        if not ks: return np.broadcast_to(d, (F, len(d))).copy()
        if ks[0][0] > 1e-6: ks = [(0, d)] + ks
        x = np.array([k[0] for k in ks]); v = np.array([k[1] for k in ks]); cyl = c in ('R', 'L')
        if cyl:
            a = np.unwrap(np.arctan2(v[:, 0], v[:, 2] + .06)); r = np.hypot(v[:, 0], v[:, 2] + .06); v = np.stack([a, r, v[:, 1]], 1)
        if c == 'B': v = nrm(v)
        if len(x) == 1: o = np.broadcast_to(v[0], (F, v.shape[1])).copy()
        else:
            if loop:
                if x[-1] < T - 1e-6: x = np.append(x, T); v = np.vstack([v, v[0] + (np.round((v[-1, 0] - v[0, 0]) / (2 * np.pi)) * 2 * np.pi * np.array([1, 0, 0]) if cyl else 0)])
                per = v[-1] - v[0]; x2 = np.concatenate([x[-3:-1] - T, x, x[1:3] + T]); v2 = np.vstack([v[-3:-1] - per, v, v[1:3] + per]); x2, i = np.unique(x2, return_index=True); f = PchipInterpolator(x2, v2[i]); t2 = tt
            else: f = PchipInterpolator(x, v); t2 = np.clip(tt - LAG.get(c, 0) * (0 if T < .2 else 1), 0, x[-1])
            o = f(t2)
        if cyl: o = np.stack([np.sin(o[:, 0]) * o[:, 1], o[:, 2], np.cos(o[:, 0]) * o[:, 1] - .06], 1)
        if c == 'B': o = nrm(o)
        return o
    C = {c: get(c) for c in DEF}; Q = np.zeros((F, 22, 4)); Q[..., 3] = 1; W = Q.copy()
    hp = C['h'] + HIP; hq = ypr(*(C['hr'] * D2R).T); W[:, 0] = hq; Q[:, 0] = hq; pos = np.zeros((F, 22, 3)); pos[:, 0] = hp; s3 = ypr(*(C['s'] * D2R / 3).T)
    for i in (1, 2, 3): Q[:, i] = s3; W[:, i] = qm(W[:, PAR[i]], s3); pos[:, i] = pos[:, PAR[i]] + qr(W[:, PAR[i]], OFF[i])
    pos[:, 4] = pos[:, 3] + qr(W[:, 3], OFF[4]); look = ypr(-0 + C['look'][:, 0] * D2R, C['look'][:, 1] * D2R, np.zeros(F)); tgt = slerp(W[:, 3], qm(ypr(np.round(C['hr'][:, 0] / 360) * 0, np.zeros(F), np.zeros(F)), look), C['hw'][:, 0]); rel = qm(qi(W[:, 3]), tgt); ang = 2 * np.arccos(np.clip(np.abs(rel[:, 3]), 0, 1)); lim = np.minimum(1, 1.25 / np.maximum(ang, 1e-3)); I = np.zeros((F, 4)); I[:, 3] = 1; rel = slerp(I, rel, lim); half = slerp(I, rel, np.full(F, .45)); Q[:, 4] = half; W[:, 4] = qm(W[:, 3], half); Q[:, 5] = qm(qi(half), rel); W[:, 5] = qm(W[:, 3], rel); pos[:, 5] = pos[:, 4] + qr(W[:, 4], OFF[5]); neck = pos[:, 4]
    grip = {}
    def arm(side, tp, B, Bm, pole, roll, wrist, edge):
        sg = 1 if side == 'left' else -1; iS, iU, iL, iH = (IX[side + n] for n in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand')); X0 = X * sg
        pos[:, iS] = pos[:, 3] + qr(W[:, 3], OFF[iS]); sh0 = pos[:, iS] + qr(W[:, 3], OFF[iU]); d = qr(qi(W[:, 3]), tp - sh0); ln = np.linalg.norm(d, axis=1, keepdims=True); dn = d / np.maximum(ln, 1e-6); up = np.clip(dn[:, 1], -.2, 1) * .42; fw = np.clip(dn[:, 2], -.6, 1) * .30 + np.clip(-dn[:, 0] * sg, 0, 1) * .22
        cl = qm(qax(Z, up * sg), qax(Y, -fw * sg)); Q[:, iS] = cl; W[:, iS] = qm(W[:, 3], cl); S = pos[:, iS] + qr(W[:, iS], OFF[iU]); pos[:, iU] = S; a, b = np.linalg.norm(OFF[iL]), np.linalg.norm(OFF[iH]); v = tp - S; L = np.linalg.norm(v, axis=1, keepdims=True); n = v / np.maximum(L, 1e-6); L = np.clip(L, abs(a - b) + .03, (a + b) * .992); H = S + n * L
        p = qr(W[:, 3], pole); p = nrm(p - n * (p * n).sum(1, keepdims=True)); ca = (a * a + L * L - b * b) / (2 * a * L); E = S + n * a * ca + p * a * np.sqrt(np.maximum(1 - ca ** 2, 0)); u = nrm(E - S); f = nrm(H - E); ax = nrm(np.cross(u, p)); r0 = np.cross(X0, -Z)
        wu = align(nrm(OFF[iL]), r0, u, ax); wl = align(nrm(OFF[iH]), r0, f, ax)
        free = qm(wl, qm(qax(X0, roll * D2R), qax(Z, -wrist * sg * D2R))); e = f * 1. + edge * 3; e = nrm(e - B * (e * B).sum(1, keepdims=True)); held = align(np.broadcast_to(Z, B.shape), np.broadcast_to(X0, B.shape), B, e); wh = slerp(free, held, Bm)
        # let the forearm share the wrist's twist
        r = qm(qi(wl), wh); tw = np.concatenate([r[:, :1] * 1, np.zeros((F, 2)), r[:, 3:]], 1); tw = nrm(tw); wl2 = qm(wl, slerp(I, tw, np.full(F, .55)))
        Q[:, iU] = qm(qi(W[:, iS]), wu); Q[:, iL] = qm(qi(wu), wl2); Q[:, iH] = qm(qi(wl2), wh); W[:, iU], W[:, iL], W[:, iH] = wu, wl2, wh; pos[:, iL] = E; pos[:, iH] = H; return H, wh
    palm = np.array([.075, -.022, .012])
    B = C['B']; HR, WR = arm('right', neck + C['R'], B, C['Bm'][:, 0], C['eR'], C['rR'][:, 0], C['wR'][:, 0], C['edge']); gp = HR + qr(WR, palm * [-1, 1, 1]) - B * C['gd']; el = nrm(qr(W[:, 3], np.array([-.2, -.5, .8]))); lp = gp - .075 * nrm(gp - pos[:, IX['leftShoulder']]) ; tl = neck + C['L']; m = C['Lm']; arm('left', tl * (1 - m) + lp * m, B, C['Lm'][:, 0], C['eL'], C['rL'][:, 0], C['wL'][:, 0], C['edge'] * 0)
    for side, sg, fc in (('left', 1, 'fL'), ('right', -1, 'fR')):
        iU, iL, iF, iT = (IX[side + n] for n in ('UpperLeg', 'LowerLeg', 'Foot', 'Toes')); f = C[fc]; wf = qm(qax(Y, f[:, 2] * D2R), qax(X, f[:, 4] * D2R)); ball = np.stack([f[:, 0], f[:, 3] + P0[iT][1], f[:, 1]], 1); H = ball - qr(wf, OFF[iT]); S = pos[:, 0] + qr(W[:, 0], OFF[iU]); a, b = np.linalg.norm(OFF[iL]), np.linalg.norm(OFF[iF]); v = H - S; L = np.linalg.norm(v, axis=1, keepdims=True); n = v / np.maximum(L, 1e-6); L = np.clip(L, abs(a - b) + .05, (a + b) * .9985); H = S + n * L
        fy = qr(qax(Y, f[:, 2] * D2R), Z); hz = qr(W[:, 0], Z); p = nrm(fy * .7 + hz * .4) + X * sg * C['kn']; p = nrm(p - n * (p * n).sum(1, keepdims=True)); ca = (a * a + L * L - b * b) / (2 * a * L); K = S + n * a * ca + p * a * np.sqrt(np.maximum(1 - ca ** 2, 0)); u = nrm(K - S); g = nrm(H - K); ax = nrm(np.cross(u, p)); u0, g0 = nrm(OFF[iL]), nrm(OFF[iF]); r0 = nrm(np.cross(-Y, Z)); wu = align(u0, r0, u, ax); wl = align(g0, r0, g, ax)
        Q[:, iU] = qm(qi(W[:, 0]), wu); Q[:, iL] = qm(qi(wu), wl); Q[:, iF] = qm(qi(wl), wf); toe = -np.clip(f[:, 4], 0, 60) * D2R * np.clip(1 - f[:, 3] * 12, 0, 1); Q[:, iT] = qax(X, toe)
    return dict(q=Q, p=hp - HIP, curl=np.stack([C['cL'][:, 0], C['cR'][:, 0]], 1), fps=fps, loop=loop, dur=T)


SWAP = [IX[b.replace('left', '#').replace('right', 'left').replace('#', 'right')] for b in BONES]
def mirror(c): q = c['q'][:, SWAP] * np.array([1, -1, -1, 1]); p = c['p'] * np.array([-1, 1, 1]); return {**c, 'q': q, 'p': p, 'curl': c['curl'][:, ::-1]}
def fk(c, bones=None):
    q, p = c['q'], c['p']; W = np.zeros_like(q); P = np.zeros(q.shape[:2] + (3,)); W[:, 0] = q[:, 0]; P[:, 0] = p + HIP
    for i in range(1, 22): W[:, i] = qm(W[:, PAR[i]], q[:, i]); P[:, i] = P[:, PAR[i]] + qr(W[:, PAR[i]], OFF[i])
    return P, W


def ground(c, knee=.065, ankle=.055, toe=.03, s=3., rounds=16):
    """Knees, ankles and toes rest on the ground, not in it. Whoever kneels too deep is lifted, a little at a time and no more than it takes; the feet stay where they were, and the legs bend for it."""
    c = {**c, 'q': c['q'].copy(), 'p': c['p'].copy()}; legs = [(14, 15, 16, 17), (18, 19, 20, 21)]; r = int(np.ceil(s * 3)); w = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); w /= w.sum(); feet = None
    for _ in range(rounds):
        P, W = fk(c); deep = np.maximum.reduce([np.maximum.reduce([knee - P[:, k, 1], ankle - P[:, a, 1], toe - P[:, t, 1]]) for _, k, a, t in legs]).clip(0)
        if feet is None: feet = [P[:, a].copy() for _, _, a, _ in legs]
        if deep.max() < .006: break
        F = len(deep); wide = np.array([deep[max(0, i - r // 2):i + r // 2 + 1].max() for i in range(F)]); up = np.convolve(np.pad(wide, r, mode='edge'), w, 'valid') * .4; c['p'][:, 1] += up
        for (h, k, a, t), A in zip(legs, feet):
            H, K = P[:, h] + up[:, None] * Y, P[:, k] + up[:, None] * Y; A = np.stack([A[:, 0], np.maximum(A[:, 1], ankle), A[:, 2]], 1); l1, l2 = np.linalg.norm(OFF[k]), np.linalg.norm(OFF[a]); d = np.linalg.norm(A - H, axis=1); n = (A - H) / np.maximum(d, 1e-6)[:, None]; d = np.clip(d, abs(l1 - l2) + .01, l1 + l2 - .002); x = (l1 ** 2 - l2 ** 2 + d ** 2) / (2 * d); y = np.sqrt(np.maximum(l1 ** 2 - x ** 2, 0)); pole = (K - H) - ((K - H) * n).sum(-1, keepdims=True) * n; N = H + n * x[:, None] + nrm(pole) * y[:, None]; E = H + n * d[:, None]
            up1 = qm(between(K - H, N - H), W[:, h]); up2 = qm(between(P[:, a] - P[:, k], E - N), W[:, k]); c['q'][:, h] = qm(qi(W[:, 0]), up1); c['q'][:, k] = qm(qi(up1), up2); c['q'][:, a] = qm(qi(up2), W[:, a])
        c['q'] = nrm(c['q'])
    return c


def add(clips, out):
    """Put a few clips into the file that is there, and leave every other byte of it alone."""
    J = json.load(open(out + '.json')); old = open(out + '.bin', 'rb').read(); T = J['clips']; tmp = out + '.add'; write(clips, tmp); N = json.load(open(tmp + '.json'))['clips']; new = open(tmp + '.bin', 'rb').read(); os.remove(tmp + '.bin'); os.remove(tmp + '.json')
    blob = bytearray(); size = lambda c: c['n'] * (12 + 22 * 8 + 2); order = {**T, **N}
    for n, c in order.items():
        src = new if n in N else old; k = size(c); assert c['o'] + k <= len(src), n
        while len(blob) % 4: blob += b'\0'
        blob += src[c['o']:c['o'] + k]; order[n] = {**c, 'o': len(blob) - k}
    open(out + '.bin', 'wb').write(blob); J['clips'] = order; json.dump(J, open(out + '.json', 'w'), separators=(',', ':')); print('now', len(order), 'clips', round(len(blob) / 1e6, 2), 'MB')


def write(clips, out):
    """Everything in one file: int16 rotations (smallest set: x y z w), float32 root, uint8 finger curl."""
    idx = {}; blob = bytearray()
    for n, c in clips.items():
        F = len(c['q']); q = c['q'].copy()
        for i in range(1, F): f = (q[i] * q[i - 1]).sum(-1) < 0; q[i][f] *= -1
        while len(blob) % 4: blob += b'\0'
        idx[n] = dict(o=len(blob), n=F, f=c['fps'], d=round(float(c['dur']), 4), l=int(c['loop']), **({'e': c['ev']} if 'ev' in c else {}))
        blob += c['p'].astype(np.float32).tobytes() + np.round(q * 32767).astype(np.int16).tobytes() + np.round(np.clip(c['curl'], 0, 1) * 255).astype(np.uint8).tobytes()
    open(out + '.bin', 'wb').write(blob); json.dump(dict(bones=BONES, hip=round(float(HIP[1]), 4), clips=idx), open(out + '.json', 'w'), separators=(',', ':')); print(len(clips), 'clips', round(len(blob) / 1e6, 2), 'MB')
