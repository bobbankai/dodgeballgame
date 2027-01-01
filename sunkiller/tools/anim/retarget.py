"""Quaternius Universal Animation Library 1 + 2 (CC0) -> one compact file for this game's skeleton.
  python -I retarget.py <UAL1.glb> <UAL2.glb> <out dir>
Every bone of ours is unrotated in its T-pose, so a clip is: world rotation now * inverse(world rotation in the
library's T-pose), rewritten relative to our parents. Hips travel is stored in units of hip height. Bones that do
not move in a clip are stored once. Quaternions are int16."""
import json, struct, sys, math
import numpy as np

BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PAR = {'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
SRC = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
for s in 'LR':
    for a, p, q in (('shoulder', 'upperChest', 'shoulder'), ('upperArm', 'shoulder' + s, 'upper_arm'), ('lowerArm', 'upperArm' + s, 'forearm'), ('hand', 'lowerArm' + s, 'hand')): BONES.append(a + s); PAR[a + s] = p; SRC[a + s] = f'DEF-{q}.{s}'
for s in 'LR':
    for a, p, q in (('upperLeg', 'hips', 'thigh'), ('lowerLeg', 'upperLeg' + s, 'shin'), ('foot', 'lowerLeg' + s, 'foot'), ('toes', 'foot' + s, 'toe')): BONES.append(a + s); PAR[a + s] = p; SRC[a + s] = f'DEF-{q}.{s}'
for s in 'LR':
    for a, q in (('thumb', 'thumb'), ('index', 'f_index'), ('middle', 'f_middle'), ('ring', 'f_ring'), ('little', 'f_pinky')):
        for k in (1, 2, 3): BONES.append(f'{a}{k}{s}'); PAR[f'{a}{k}{s}'] = 'hand' + s if k == 1 else f'{a}{k - 1}{s}'; SRC[f'{a}{k}{s}'] = f'DEF-{q}.0{k}.{s}'

UE = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}  # the second library uses Unreal names for the same skeleton
for s in 'LR':
    for a, q in (('shoulder', 'clavicle'), ('upperArm', 'upperarm'), ('lowerArm', 'lowerarm'), ('hand', 'hand'), ('upperLeg', 'thigh'), ('lowerLeg', 'calf'), ('foot', 'foot'), ('toes', 'ball')): UE[a + s] = f'{q}_{s.lower()}'
    for a, q in (('thumb', 'thumb'), ('index', 'index'), ('middle', 'middle'), ('ring', 'ring'), ('little', 'pinky')):
        for k in (1, 2, 3): UE[f'{a}{k}{s}'] = f'{q}_0{k}_{s.lower()}'

T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5126: np.float32}; C = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}
def qm(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qi(a): return a * [-1, -1, -1, 1]
def qv(q, v): p = np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1); return qm(qm(q, p), qi(q))[..., :3]

class Lib:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; self.j = json.loads(b[20:20 + n]); self.b = b[28 + n:]; N = self.j['nodes']; self.par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; self.id = {x['name']: i for i, x in enumerate(N)}
        self.order = []; [self.walk(i) for i in range(len(N)) if i not in self.par]; self.an = {a['name']: a for a in self.j['animations']}
    def walk(self, i): self.order.append(i); [self.walk(c) for c in self.j['nodes'][i].get('children', [])]
    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; dt = T[a['componentType']]; k = C[a['type']]; x = np.frombuffer(self.b, dt, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], k).astype(np.float64)
        return x / np.iinfo(dt).max if a.get('normalized') else x
    def world(self, name, fps=30):
        a = self.an[name]; dur = max(self.j['accessors'][s['input']]['max'][0] for s in a['samplers']); n = max(1, int(round(dur * fps)) + 1); t = np.linspace(0, dur, n); N = self.j['nodes']
        R = {i: np.tile(np.array(x.get('rotation', [0, 0, 0, 1]), float), (n, 1)) for i, x in enumerate(N)}; P = {i: np.tile(np.array(x.get('translation', [0, 0, 0]), float), (n, 1)) for i, x in enumerate(N)}
        for c in a['channels']:
            s = a['samplers'][c['sampler']]; ti = self.acc(s['input'])[:, 0]; v = self.acc(s['output']); i = c['target']['node']; p = c['target']['path']
            if p == 'scale': continue
            if s.get('interpolation') == 'CUBICSPLINE': v = v[1::3]
            k = np.clip(np.searchsorted(ti, t, 'right') - 1, 0, max(len(ti) - 2, 0)); k1 = np.minimum(k + 1, len(ti) - 1); u = np.clip((t - ti[k]) / np.maximum(ti[k1] - ti[k], 1e-6), 0, 1)[:, None]; A, B = v[k], v[k1]
            if p == 'rotation': B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B); x = A + (B - A) * u; R[i] = x / np.linalg.norm(x, axis=1, keepdims=True)
            elif p == 'translation': P[i] = A + (B - A) * u
        WR, WP = {}, {}
        for i in self.order:
            q = self.par.get(i)
            if q is None: WR[i], WP[i] = R[i], P[i]
            else: WR[i] = qm(WR[q], R[i]); WP[i] = WP[q] + qv(WR[q], P[i])
        return WR, WP, n, dur

def main():
    libs = [Lib(sys.argv[1]), Lib(sys.argv[2])]; out = sys.argv[3]; blob = bytearray(); head = {'bones': BONES, 'parents': [BONES.index(PAR[b]) if b in PAR else -1 for b in BONES], 'fps': 30, 'clips': {}}
    for L in libs:
        SR = SRC if 'DEF-hips' in L.id else UE; rR, rP, _, _ = L.world('A_TPose'); h = L.id[SR['hips']]; hipH = rP[h][0, 1]
        for name in L.an:
            if 'TPose' in name or name in head['clips']: continue
            WR, WP, n, dur = L.world(name); D = {b: qm(WR[L.id[SR[b]]], qi(rR[L.id[SR[b]]][:1])) for b in BONES}
            p = (WP[h] - rP[h][:1] * [1, 0, 1]) / hipH; clip = {'o': len(blob), 'n': n, 'd': round(dur, 4), 'loop': int('Loop' in name or name.split('|')[-1] in ('Sword_Idle', 'Fixing_Kneeling')), 'st': []}; blob += p.astype('<f4').tobytes()
            for b in BONES:
                q = D[b] if b not in PAR else qm(qi(D[PAR[b]]), D[b]); q = q / np.linalg.norm(q, axis=1, keepdims=True); s = np.where((q[1:] * q[:-1]).sum(1) < 0, -1, 1); q[1:] *= np.cumprod(s)[:, None]
                if q[0, 3] < 0: q = -q
                st = np.abs(q - q[:1]).max() < 0.004; clip['st'].append(int(st)); blob += np.round((q[:1] if st else q) * 32767).astype('<i2').tobytes()
            blob += b'\0' * (-len(blob) % 4); head['clips'][name.replace('_Loop', '')] = clip
    open(out + '/lib.bin', 'wb').write(blob); json.dump(head, open(out + '/lib.json', 'w'), separators=(',', ':')); print(len(head['clips']), 'clips', len(blob) // 1024, 'KB', 'frames', sum(c['n'] for c in head['clips'].values()))
if __name__ == '__main__': main()
