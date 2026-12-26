"""Four legs and a great deal of weight. A clip is a set of keyed channels (giant.Track); this turns it into bone rotations:
hooves stay where they are put, the spine and neck trail behind the body, and every sudden stop runs up the neck into the head.
Channels: p body offset · r body (pitch yaw roll) · hp hips · sp spine · n neck · nc neck curl · h head · j jaw · js jaw halves apart
· t tail · fl fr hl hr hooves (x out, y, z) from where they stand · flp … hoof pitch · br breath · nw inertia of the neck (0..1.5)"""
from giant import *
NECK = ['neck1', 'neck2', 'neck3', 'neck4']; NW = [0.20, 0.25, 0.27, 0.28]

class Quad:
    def __init__(self, ob):
        self.ob = ob; self.rest = {k: (p, V(q)) for k, (p, q) in json.loads(ob['rest']).items()}; self.order = json.loads(ob['order']); L = json.loads(ob['legs']); self.fps = 30; self.legs = {}
        for k, S, s in (('fl', 'L', 1), ('fr', 'R', -1), ('hl', 'L', 1), ('hr', 'R', -1)): pts = [V((p[0] * s, p[1], p[2])) for p in L[k[0]]]; self.legs[k] = dict(names=[f'{k[0]}{i}{S}' for i in range(4)], pts=pts, s=s, hoof=V((pts[4][0], pts[4][1], 0.0)), par='chest' if k[0] == 'f' else 'hips')
        self.report = {}
    def arrays(self, tr):
        n = int(round(tr.dur * self.fps)) + 1; T = np.arange(n) / self.fps; D = dict(p=(0, 0, 0), r=(0, 0, 0), hp=(0, 0, 0), sp=(0, 0, 0), n=(0, 0, 0), nc=(0,), h=(0, 0, 0), j=(3,), js=(0,), t=(0, 0, 0), br=(1,), nw=(1,)); D.update({k: (0, 0, 0) for k in self.legs}); D.update({k + 'p': (0,) for k in self.legs}); A = {c: np.array([tr.at(c, t, d) for t in T]) for c, d in D.items()}
        for c, f in getattr(tr, 'fn', {}).items(): A[c] = A[c] + np.array([np.atleast_1d(f(t)) for t in T], float)
        return T, A
    def inertia(self, acc, f, z, gain, loop):
        w = 2 * math.pi * f; dt = 1 / self.fps; x = np.zeros(acc.shape[1:]); v = np.zeros_like(x); out = []
        for rep in range(3 if loop else 1):
            out = []
            for a in acc:
                for _ in range(4): v = v + (gain * a - 2 * z * w * v - w * w * x) * dt / 4; x = x + v * dt / 4
                out.append(np.copy(x))
        return np.array(out)
    def bake(self, name, tr, f_body=2.4):
        dt = 1 / self.fps; T, A = self.arrays(tr); n = len(T); loop = tr.loop; per = tr.dur
        A['p'] = spring(A['p'], dt, f_body, 0.62, 1.0, loop); A['r'] = spring(A['r'], dt, f_body * 0.95, 0.55, 1.0, loop)
        # breath, at a whole number of cycles in a loop
        k = max(1, round(per / 4.2)) / per if loop else 0.24; b = np.sin(2 * math.pi * k * T) * A['br'][:, 0]; A['sp'][:, 0] += b * 0.7; A['n'][:, 0] += np.sin(2 * math.pi * k * T - 0.7) * A['br'][:, 0] * 1.6; A['p'][:, 2] += b * 0.05
        A['hp'] = spring(A['hp'], dt, 2.0, 0.5, 0.8, loop); A['sp'] = spring(A['sp'], dt, 1.9, 0.48, 0.8, loop); A['n'] = spring(A['n'], dt, 1.7, 0.50, 0.9, loop); A['nc'] = spring(A['nc'], dt, 1.7, 0.50, 0.9, loop); A['h'] = spring(A['h'], dt, 2.2, 0.48, 0.9, loop); A['j'] = spring(A['j'], dt, 4.5, 0.45, 1.0, loop); A['js'] = spring(A['js'], dt, 3.5, 0.40, 1.0, loop); A['t'] = spring(A['t'], dt, 1.2, 0.35, 0.8, loop)
        # what the base of the neck feels
        base = np.array([A['p'][i] + pyr(A['r'][i]) @ (self.rest['neck1'][1] - self.rest['body'][1]) for i in range(n)]); acc = np.zeros_like(base); ext = np.concatenate([base[-3:-1], base, base[1:3]]) if loop else np.concatenate([base[:1], base[:1], base, base[-1:], base[-1:]]); acc = (ext[3:-1] - 2 * ext[2:-2] + ext[1:-3]) / dt ** 2; acc = np.clip(acc, -90, 90); ker = np.array([1, 2, 3, 2, 1]) / 9; acc = np.stack([np.convolve(np.pad(acc[:, c], 2, mode='wrap' if loop else 'edge'), ker, 'valid') for c in range(3)], 1); nw = A['nw'][:, 0]
        ip = self.inertia((acc[:, 2] + acc[:, 1] * 0.45) * nw, 1.15, 0.30, 5.0, loop); iy = self.inertia(-acc[:, 0] * nw, 1.0, 0.30, 6.0, loop); ip = 22 * np.tanh(ip / 22); iy = 26 * np.tanh(iy / 26); lag = max(1, int(0.07 / dt)); sh = lambda x: np.roll(x, lag) if loop else np.concatenate([np.repeat(x[:1], lag), x[:-lag]]); ipH, iyH = sh(ip) * 0.7, sh(iy) * 0.6
        Q = {b: [] for b in self.order}; P = {'body': []}; slip = {k: [] for k in self.legs}; feet = {k: [] for k in self.legs}
        for i in range(n):
            R, X = {}, {}; R['root'] = np.eye(3); X['root'] = V((0, 0, 0)); R['body'] = pyr(A['r'][i]); X['body'] = self.rest['body'][1] + A['p'][i]
            def child(b, local): par, q = self.rest[b]; R[b] = R[par] @ local; X[b] = X[par] + R[par] @ (q - self.rest[par][1])
            child('hips', pyr(A['hp'][i])); child('tail', pyr(A['t'][i])); child('spine2', pyr(A['sp'][i] * 0.5)); child('chest', pyr(A['sp'][i] * 0.5)); child('heart', np.eye(3)); nn, c = A['n'][i], A['nc'][i, 0]
            for q, (b, w) in enumerate(zip(NECK, NW)): child(b, pyr((nn[0] * w + c * (0.55, 0.45, -0.45, -0.55)[q] + ip[i] * w, nn[1] * w + iy[i] * w, nn[2] * w)))
            child('head', pyr((A['h'][i][0] + ipH[i], A['h'][i][1] + iyH[i], A['h'][i][2] + iyH[i] * 0.35))); child('jaw', Rx(math.radians(max(A['j'][i, 0], -1)))); js = max(A['js'][i, 0], -0.5); child('jawL', pyr((0, js, -js * 0.5))); child('jawR', pyr((0, -js, js * 0.5)))
            for k, L in self.legs.items():
                par = L['par']; off = A[k][i]; hoof = L['hoof'] + V((off[0] * L['s'], off[1], off[2])); yaw = math.radians(A['r'][i][1]) * 0.6; Rh = Rz(yaw) @ Rx(math.radians(A[k + 'p'][i, 0])); tgt = hoof + Rh @ (L['pts'][3] - L['hoof']); root = X[par] + R[par] @ (L['pts'][0] - self.rest[par][1]); p = fabrik(root, L['pts'][:4], tgt); slip[k].append(np.linalg.norm(p[-1] - tgt)); feet[k].append(hoof); side = R[par] @ V((1, 0, 0)); rp = par
                for q in range(3): b = L['names'][q]; R[b] = limb(L['pts'][q], L['pts'][q + 1], p[q], p[q + 1], (1, 0, 0), side)
                R[L['names'][3]] = Rh
            for b in self.order: 
                if b == 'root': continue
                par = self.rest[b][0]
                if b in R: Q[b].append(quat(R[par].T @ R[b]))
            P['body'].append(X['body'] - self.rest['body'][1])
        if loop:
            for b in Q:
                if len(Q[b]): Q[b][-1] = Q[b][0]
            P['body'][-1] = P['body'][0]
        fr = {b: (np.array(q), np.array(P[b]) if b in P else None) for b, q in Q.items() if len(q)}; write_action(self, name, fr, self.fps, loop); bad = {k: round(float(np.max(v)), 2) for k, v in slip.items() if np.max(v) > 0.12}; self.report[name] = (round(per, 2), bad or 'ok'); return fr
    # ── gaits ──
    def gait(self, dur, phase, duty, stride, lift, body, toe=28):
        """a cycle in place: hooves slide back under it at the speed it should be moved. returns the track, footfalls and m/s"""
        tr = Track(dur, True); tr.fn = {}; ev = []
        for k, ph in phase.items():
            def path(t, ph=ph):
                u = (t / dur - ph) % 1.0
                if u < duty: s = u / duty; return (0, -stride / 2 + stride * s, 0, 0)
                s = (u - duty) / (1 - duty); e = float(ez('soft', s)); return (0.12 * math.sin(math.pi * s), stride / 2 - stride * e, lift * math.sin(math.pi * s ** 0.8) ** 1.25, toe * (math.sin(math.pi * min(s * 1.7, 1)) - 0.75 * math.sin(math.pi * max(0, (s - 0.45) / 0.55))))
            tr.fn[k] = lambda t, p=path: p(t)[:3]; tr.fn[k + 'p'] = lambda t, p=path: (p(t)[3],); ev.append((round(ph % 1 * dur, 3), k[0] + '3' + k[1].upper()))
        w = 2 * math.pi / dur
        for c, f in body.items(): tr.fn[c] = lambda t, f=f: f(w * t)
        return tr, sorted(ev), stride / (duty * dur)
