"""CMU motion capture (free for all uses, mocap.cs.cmu.edu) -> acting clips on this game's skeleton.
  python -I acting.py <dir with NN_NN.glb files on the Unreal mannequin> <out dir> [act|duel]
Each entry: name: (file, from, to, options). loop=1 cross-fades the ends; walk=1 finds the cleanest gait cycle, removes the
travel and stores the ground speed (hip heights per second) so the mover can keep the feet planted; mirror swaps sides."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from retarget import Lib, UE, BONES, PAR, qm, qi, qv

ACT = {
    'KneelTo': ('23_03', 0.1, 3.3, {}), 'KneelRise': ('23_03', 3.3, 6.3, {}), 'ShoulderHand': ('23_04', 0.2, 4.2, {}), 'ShoulderBoth': ('22_05', 0.0, 4.2, {}), 'Shelter': ('22_10', 0.0, 3.6, {}), 'Sheltered': ('23_10', 0.3, 3.8, {}), 'PullUp': ('23_02', 0.6, 3.9, {}), 'PulledUp': ('22_02', 1.0, 3.9, {}),
    'HandInHandA': ('22_08', 0.0, 1.88, {'walk': 1}), 'HandInHandB': ('23_08', 0.0, 1.88, {'walk': 1}), 'Cradle': ('79_89', 3.4, 12.6, {'loop': 1}), 'Sorrow': ('79_71', 1.0, 9.0, {}), 'Weep': ('79_72', 1.2, 9.4, {}), 'WeepLoop': ('79_72', 5.4, 9.4, {'loop': 1}), 'CryStand': ('80_45', 5.0, 19.0, {'loop': 1}), 'Scared': ('79_73', 2.0, 10.6, {'loop': 1}), 'Cold': ('79_68', 4.0, 15.6, {'loop': 1}),
    'Argue': ('18_10', 1.2, 8.4, {}), 'ArgueB': ('19_10', 0.6, 7.4, {}), 'Tell': ('19_08', 0.6, 9.8, {}), 'Tell2': ('19_08', 9.8, 17.2, {}), 'Listen': ('18_08', 1.0, 9.0, {'loop': 1}), 'Pull': ('18_03', 0.4, 4.6, {}), 'Resist': ('19_03', 0.4, 4.6, {}),
    'SadWalk': ('105_13', 3.0, 9.0, {'walk': 1}), 'HeavyWalk': ('142_05', 4.0, 12.0, {'walk': 1}), 'ScaredWalk': ('142_16', 4.0, 13.0, {'walk': 1}), 'Sneak': ('142_22', 2.6, 11.0, {'walk': 1}), 'Limp': ('139_20', 1.0, 7.0, {'walk': 1}), 'ChildWalk': ('142_01', 4.0, 12.0, {'walk': 1}), 'Skip': ('104_11', 0.0, 4.4, {'walk': 1, 'min': 0.6}), 'SkipRun': ('104_11', 0.0, 4.4, {}), 'Joy': ('142_09', 1.6, 19.0, {}), 'Hopscotch': ('143_31', 0.5, 3.1, {}), 'CarryWalk': ('111_36', 2.0, 9.0, {'walk': 1}), 'Stairs': ('111_27', 1.0, 6.6, {'walk': 1, 'go': 0.12}),
    'Cower': ('77_09', 9.7, 12.6, {}), 'CowerHold': ('77_09', 11.0, 13.2, {'loop': 1}), 'Duck': ('77_09', 3.0, 7.7, {}), 'Evade': ('76_03', 2.4, 8.9, {}), 'GetUpSide': ('140_04', 2.0, 8.4, {}), 'GetUpBack': ('140_09', 0.9, 5.6, {}), 'FallFront': ('90_16', 2.1, 4.4, {}), 'FallBack': ('90_18', 0.55, 2.2, {}),
    'Lantern': ('77_05', 0.2, 8.4, {'loop': 1}), 'LookRound': ('77_04', 0.4, 9.0, {}), 'SpinKick': ('88_06', 0.3, 2.6, {}), 'Backflip': ('87_03', 1.7, 3.9, {}), 'Cartwheel': ('88_05', 0.0, 2.3, {}), 'KickSpin': ('87_01', 2.2, 6.6, {}), 'Wave': ('141_16', 0.05, 2.2, {}), 'PushHeavy': ('82_06', 1.7, 8.0, {'walk': 1}), 'Wait': ('137_28', 3.6, 14.6, {'loop': 1}), 'WaitHips': ('137_28', 17.0, 23.0, {'loop': 1}), 'OldWait': ('137_32', 6.0, 20.0, {'loop': 1}), 'Laugh': ('79_70', 2.0, 9.4, {}), 'ScoopUp': ('02_06', 0.2, 2.4, {}), 'Rise': ('05_12', 8.4, 11.2, {}), 'Yawn': ('143_30', 0.4, 2.8, {}), 'LiftUp': ('26_10', 0.7, 4.1, {}),
}
# a lance is swung the way a bat, a golf club and an axe are: captured from people who were really hitting something. grip=1: the right hand is closed round it, 2: both
DUEL = {
    'LSweep': ('124_07', 2.10, 4.10, {'grip': 2}), 'LSweepB': ('124_07', 7.95, 9.45, {'grip': 2}), 'LRise': ('64_03', 1.30, 3.50, {'grip': 2}), 'LChop': ('79_01', 4.90, 6.60, {'grip': 2}), 'LThrow': ('124_01', 2.10, 4.80, {'grip': 1}),
    'KickFront': ('135_04', 6.05, 7.60, {'grip': 1}), 'KickSide': ('135_01', 18.85, 20.40, {'grip': 1}), 'LungeLow': ('144_17', 6.2, 8.4, {'grip': 1}), 'LungeHigh': ('144_17', 0.9, 2.8, {'grip': 1}), 'SpinReach': ('144_28', 1.7, 3.9, {'grip': 1}),
    'JumpKick': ('90_05', 0.9, 3.4, {'grip': 1}), 'ScissorKick': ('75_16', 3.0, 5.0, {'grip': 1}), 'BlockHigh': ('144_07', 1.0, 2.2, {}), 'EnGarde': ('02_08', 0.2, 1.9, {'grip': 1}), 'SwordDown': ('02_09', 5.2, 6.8, {'grip': 1}),
}
FPS = 30

def smooth(q, s=1.0):
    r = int(3 * s); k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); p = np.pad(q, ((r, r), (0, 0)), 'edge'); return np.stack([np.convolve(p[:, i], k, 'valid') for i in range(q.shape[1])], 1)
def cont(q): s = np.where((q[1:] * q[:-1]).sum(1) < 0, -1, 1); q = q.copy(); q[1:] *= np.cumprod(s)[:, None]; return q
def norm(q): return q / np.linalg.norm(q, axis=1, keepdims=True)
def yawq(a): return np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])

def main():
    D, out = sys.argv[1], sys.argv[2]; which = sys.argv[3] if len(sys.argv) > 3 else 'act'; A = {'act': ACT, 'duel': DUEL}[which]; fist = None
    if which == 'duel': from perf import fist as F; fist = F(out)
    blob = bytearray(); head = {'bones': BONES, 'parents': [BONES.index(PAR[b]) if b in PAR else -1 for b in BONES], 'fps': FPS, 'clips': {}}; cache = {}
    for name, (f, a, b, o) in A.items():
        if f not in cache:
            L = Lib(f'{D}/{f}.glb'); cache.clear(); an = list(L.an)[0]; rR, rP, _, _ = L.world(an, 1) if False else rest(L); cache[f] = (L, *L.world(an, FPS), rR, rP)
        L, WR, WP, n, dur, rR, rP = cache[f]; i0, i1 = int(a * FPS), min(int(b * FPS), n - 1); I = {x: L.id[UE[x]] for x in BONES}; h = I['hips']; hipH = rP[h][1]
        W = {x: norm(smooth(cont(qm(WR[I[x]][i0:i1 + 1], np.tile(qi(rR[I[x]]), (i1 - i0 + 1, 1)))), 0.8)) for x in BONES}; p = smooth(WP[h][i0:i1 + 1], 0.8) / hipH
        fwd = qv(W['hips'], np.tile([0., 0, 1], (len(p), 1))); sp = None
        if o.get('walk'): # the two moments that match best, one or more strides apart, on a stretch that goes straight
            v = np.concatenate([W[x] for x in ('spine', 'upperArmL', 'upperArmR', 'lowerArmL', 'lowerArmR', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR')], 1); m = len(p); best = (1e9, 0, m - 1); dv = np.gradient(v, axis=0)
            for s in range(0, m - 14, 1):
                for e in range(s + int(FPS * o.get('min', 0.9)), min(m, s + int(FPS * 2.6))):
                    y0 = np.arctan2(fwd[s, 0], fwd[s, 2]); y1 = np.arctan2(fwd[e, 0], fwd[e, 2]); dy = abs((y1 - y0 + np.pi) % (2 * np.pi) - np.pi); r = yawq(-y0), yawq(-y1)
                    if dy > 0.5 or np.hypot(p[e, 0] - p[s, 0], p[e, 2] - p[s, 2]) < o.get('go', 0.3) * (e - s) / FPS: continue
                    A0 = [np.dot(qm(r[0], W[x][s]), qm(r[1], W[x][e])) for x in ('upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'upperArmL', 'upperArmR', 'chest')]; d = sum(1 - abs(q) for q in A0) * 10 + dy * 0.25 + 0.4 * abs(p[s, 1] - p[e, 1]) * 10 + 0.02 * abs((e - s) / FPS - 1.2)
                    if d < best[0]: best = (d, s, e)
            _, s, e = best; W = {x: W[x][s:e + 1] for x in W}; p = p[s:e + 1]; fwd = fwd[s:e + 1]
        m = len(p); y = np.arctan2(fwd[0, 0], fwd[0, 2])
        if o.get('walk'):
            tr = p[-1] - p[0]; y = np.arctan2(tr[0], tr[2]); sp = float(np.hypot(tr[0], tr[2]) / ((m - 1) / FPS)); yy = np.unwrap(np.arctan2(fwd[:, 0], fwd[:, 2])); turn = yy[-1] - yy[0]; ln = p[:1] + tr * np.linspace(0, 1, m)[:, None]; p = p - ln * [1, 0, 1]
            for x in W: W[x] = np.array([qm(yawq(-turn * k / (m - 1)), W[x][k]) for k in range(m)])
        else: p = p - p[0] * [1, 0, 1]
        R = np.tile(yawq(-y), (m, 1)); W = {x: qm(R, W[x]) for x in W}; p = qv(R, p)
        if o.get('loop') or o.get('walk'):
            w = min(int(FPS * (0.7 if o.get('loop') else 0.22)), m // 3); u = np.linspace(0, 1, w)[:, None]; u = u * u * (3 - 2 * u) # the end melts into the frames before the start
            def lp(q, quat):
                d = q[0] - (q[-1] if not quat else (q[-1] if np.dot(q[0], q[-1]) > 0 else -q[-1])); r = q.copy(); r[-w:] = r[-w:] * (1 if not quat or np.dot(q[0], q[-1]) > 0 else 1) + (d if not quat or np.dot(q[0], q[-1]) > 0 else -d) * u; return norm(r) if quat else r
            W = {x: lp(cont(W[x]), True) for x in W}; p = lp(p, False)
        clip = {'o': len(blob), 'n': m, 'd': round((m - 1) / FPS, 4), 'loop': int(bool(o.get('loop') or o.get('walk'))), 'st': []}
        if sp is not None: clip['v'] = round(sp, 4)
        blob += p.astype('<f4').tobytes()
        for x in BONES:
            q = W[x] if x not in PAR else qm(qi(W[PAR[x]]), W[x])
            if o.get('grip') and BONES.index(x) >= 22 and (x[-1] == 'R' or o['grip'] == 2): r = fist[x[:-1] + 'R']; q = np.tile(r if x[-1] == 'R' else r * [1, -1, -1, 1], (m, 1))
            q = cont(norm(q)); q = -q if q[0, 3] < 0 else q; st = np.abs(q - q[:1]).max() < 0.004; clip['st'].append(int(st)); blob += np.round((q[:1] if st else q) * 32767).astype('<i2').tobytes()
        blob += b'\0' * (-len(blob) % 4); head['clips'][name] = clip
    open(f'{out}/{which}.bin', 'wb').write(blob); json.dump(head, open(f'{out}/{which}.json', 'w'), separators=(',', ':')); print(len(head['clips']), 'clips', len(blob) // 1024, 'KB'); print(' '.join(f"{k}:{c['d']}{'@' + str(c['v']) if 'v' in c else ''}" for k, c in head['clips'].items()))

def rest(L):
    N = L.j['nodes']; R, P = {}, {}
    for i in L.order:
        x = N[i]; r = np.array(x.get('rotation', [0, 0, 0, 1]), float); t = np.array(x.get('translation', [0, 0, 0]), float); q = L.par.get(i)
        if q is None: R[i], P[i] = r, t
        else: R[i] = qm(R[q], r); P[i] = P[q] + qv(R[q][None], t[None])[0]
    return R, P, 0, 0
if __name__ == '__main__': main()
