"""Performances made by NVIDIA Kimodo (a motion model trained on 700 hours of captured actors) -> clips on this game's skeleton.
  python perf.py <dir with name_k.npz takes, made by kimodo/gen.py from kimodo/jobs*.json> <out dir>
name: (take, from s, to s, options). grip=1: the right hand holds a sword. swap=1: left and right change places.
Each clip starts at the middle of the floor facing ahead. `P` lists what was asked for and what we kept."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kimodo'))
import numpy as np
from retarget import BONES, PAR, qm, qi, qv
from acting import smooth, cont, norm, yawq
from kim import load

P = {
    'RollFwd': ('ev_roll_0', 0.5, 2.9, {}), 'RollFast': ('dive_2', 0.5, 2.8, {}),
    'LeapA': ('leap_0', 0.0, 2.9, {'grip': 1}), 'LeapB': ('leap_1', 0.0, 2.9, {'grip': 1}), 'LeapC': ('leap_2', 0.0, 2.9, {'grip': 1}),
    'LandDeep': ('land_0', 0.9, 2.5, {'grip': 1}), 'LandStep': ('land_1', 1.0, 2.5, {'grip': 1}),
    'ThrownBack': ('hit_back_0', 1.0, 3.2, {}), 'Blasted': ('blast_1', 0.7, 2.8, {}), 'RiseTired': ('gu_slow_0', 0.8, 5.9, {}), 'CrawlOn': ('crawl_1', 0.0, 4.9, {}),
    'Lunge': ('sw_lunge_0', 0.4, 2.6, {'grip': 1}), 'LungeCut': ('sw_combo_1', 0.2, 2.0, {'grip': 1}), 'SpinCut': ('sw_spin_0', 0.6, 2.6, {'grip': 1}), 'Flurry': ('sw_spin_1', 1.0, 2.9, {'grip': 1}),
    'SkidStop': ('skid_0', 0.0, 2.1, {'grip': 1}), 'SkidRun': ('skid_2', 0.0, 2.0, {'grip': 1}), 'DrawLow': ('draw_2', 0.3, 2.9, {'grip': 1}), 'DrawStep': ('draw_1', 0.0, 2.9, {'grip': 1}), 'RaiseTwo': ('raise_0', 0.0, 2.4, {'grip': 1}),
    'ClimbRun': ('upslope_0', 1.0, 3.1, {'grip': 1}), 'ClimbRun2': ('upslope_2', 1.0, 3.1, {'grip': 1}),
    'JumpOff': ('jumpoff_0', 0.0, 2.7, {'grip': 1}), 'HopBack': ('hopback_0', 0.0, 2.3, {'grip': 1}),
    'SpearThrust': ('sp_thrust_0', 0.0, 2.5, {'grip': 1}), 'SpearSpin': ('sp_spin_0', 0.0, 3.9, {'grip': 1}), 'SpearSweep': ('sp_sweep_0', 0.0, 2.7, {'grip': 1}),
}
FPS = 30

def fist(lib):  # the fingers of a hand round a hilt, from the sword stance of the other library
    h = json.load(open(lib + '/lib.json')); b = open(lib + '/lib.bin', 'rb').read(); c = h['clips']['Sword_Idle']; o = c['o'] + c['n'] * 12; out = {}
    for k, x in enumerate(BONES):
        m = 1 if c['st'][k] else c['n']; q = np.frombuffer(b, '<i2', m * 4, o).reshape(m, 4)[0] / 32767; o += m * 8
        if k >= 22 and x.endswith('R'): out[x] = q / np.linalg.norm(q)
    return out

def main():
    D, out = sys.argv[1], sys.argv[2]; blob = bytearray(); head = {'bones': BONES, 'parents': [BONES.index(PAR[b]) if b in PAR else -1 for b in BONES], 'fps': FPS, 'clips': {}}; grip = fist(out); miss = []
    for name, (f, a, b, o) in P.items():
        if not os.path.exists(f'{D}/{f}.npz'): miss.append(f); continue
        W, p, con, text = load(f'{D}/{f}.npz'); i0, i1 = int(a * FPS), min(int(b * FPS), len(p) - 1)
        W = {x: norm(smooth(cont(W[x][i0:i1 + 1]), 0.7)) for x in BONES if x in W}; p = smooth(p[i0:i1 + 1], 0.7); m = len(p)
        if o.get('swap'):
            s = lambda x: x[:-1] + ('R' if x[-1] == 'L' else 'L') if x[-1] in 'LR' else x; W = {x: W[s(x)] * [1, -1, -1, 1] for x in W}; p = p * [-1, 1, 1]
        fwd = qv(W['hips'], np.tile([0., 0, 1], (m, 1))); y = np.arctan2(fwd[0, 0], fwd[0, 2]) if 'yaw' not in o else np.radians(o['yaw']); R = np.tile(yawq(-y), (m, 1)); W = {x: qm(R, W[x]) for x in W}; p = qv(R, p - p[0] * [1, 0, 1])
        c = {'o': len(blob), 'n': m, 'd': round((m - 1) / FPS, 4), 'loop': 0, 'st': []}; blob += p.astype('<f4').tobytes()
        for x in BONES:
            if x in grip and o.get('grip'): q = np.tile(grip[x], (m, 1))
            elif x not in W: q = np.tile([0., 0, 0, 1], (m, 1))
            else: q = W[x] if x not in PAR else qm(qi(W[PAR[x]]), W[x])
            q = cont(norm(q)); q = -q if q[0, 3] < 0 else q; st = np.abs(q - q[:1]).max() < 0.004; c['st'].append(int(st)); blob += np.round((q[:1] if st else q) * 32767).astype('<i2').tobytes()
        blob += b'\0' * (-len(blob) % 4); head['clips'][name] = c
    open(out + '/perf.bin', 'wb').write(blob); json.dump(head, open(out + '/perf.json', 'w'), separators=(',', ':')); print(len(head['clips']), 'clips', len(blob) // 1024, 'KB', 'missing: ' + ' '.join(miss) if miss else ''); print(' '.join(f"{k}:{c['d']}" for k, c in head['clips'].items()))
if __name__ == '__main__': main()
