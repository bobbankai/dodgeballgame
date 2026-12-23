"""A recording from the CMU Graphics Lab Motion Capture Database (as a bare skeleton in a GLB file) made to look like something tools/anim/kimodo.py made,
so that the same road brings it onto the cast (acted.py): the turns are kept, the places are worked out again for a body of the size that road expects.
     python tools/anim/cmu.py <skeleton.glb> <some motion of kimodo.npz> <out.npz> [seconds from] [seconds to]
The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."""
import sys, json, struct
import numpy as np
from acted import NAMES, J, pack_source
from solve import *
OF = dict(Hips='root', Spine1='lowerback', Spine2='upperback', Chest='thorax', Neck1='lowerneck', Neck2='upperneck', Head='head', HeadEnd='head_end',
          **{S + n: s + m for S, s in (('Left', 'l'), ('Right', 'r')) for n, m in dict(Shoulder='clavicle', Arm='humerus', ForeArm='radius', Hand='hand', HandMiddle1='fingers', Leg='femur', Shin='tibia', Foot='foot', ToeBase='toes').items()})
UP = {'Spine1': 'Hips', 'Spine2': 'Spine1', 'Chest': 'Spine2', 'Neck1': 'Chest', 'Neck2': 'Neck1', 'Head': 'Neck2', 'HeadEnd': 'Head', **{S + a: b if b in ('Chest', 'Hips') else S + b for S in ('Left', 'Right') for a, b in dict(Shoulder='Chest', Arm='Shoulder', ForeArm='Arm', Hand='ForeArm', HandMiddle1='Hand', Leg='Hips', Shin='Leg', Foot='Shin', ToeBase='Foot').items()}}


def read(p):
    """Turns (as x y z w) and places of every joint, 60 pictures a second."""
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; N = j['nodes']
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return np.frombuffer(B, '<f4', a['count'] * k, o).reshape(-1, k)
    A = j['animations'][0]; F = max(j['accessors'][s['output']]['count'] for s in A['samplers']); up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; r = np.zeros((F, len(N), 4)); r[..., 3] = 1; t = np.stack([np.tile(x.get('translation', [0, 0, 0]), (F, 1)) for x in N], 1).astype(float)
    for c in A['channels']:
        v = acc(A['samplers'][c['sampler']]['output']); i = c['target']['node']
        if c['target']['path'] == 'rotation': r[:, i] = v
        elif c['target']['path'] == 'translation': t[:, i] = v
    W = r.copy(); P = t.copy()
    for i in range(len(N)):
        if i in up: u = up[i]; W[:, i] = nrm(qm(W[:, u], r[:, i])); P[:, i] = P[:, u] + qr(W[:, u], t[:, i])
    return {x['name']: (W[:, i], P[:, i], np.array(x.get('translation', [0, 0, 0]), float)) for i, x in enumerate(N)}


def turn(a, b):
    """The shortest turn that brings direction a to b."""
    a, b = nrm(np.asarray(a, float)), nrm(np.asarray(b, float)); return nrm(np.concatenate([np.cross(a, b), [1 + a @ b]]))


def make(glb, like, t0=0., t1=1e9):
    R = read(glb); z = pack_source(like); q, p = z['q'] / 32767., z['p'] / 4096.; off = {n: qr(qi(nrm(q[0, J[u]])), p[0, J[n]] - p[0, J[u]]) for n, u in UP.items()}  # the body the road expects
    F = len(R['root'][0]); s = slice(int(t0 * 60), int(min(t1 * 60, F)), 2); W = {}; P = {}
    for n in NAMES: W[n] = R[OF[n]][0][s]
    for S, m in (('Left', 'l'), ('Right', 'r')):  # its legs stand apart in the pose everything is measured from, ours hang straight
        W[S + 'Leg'] = qm(W[S + 'Leg'], turn(off[S + 'Shin'], R[m + 'tibia'][2])); W[S + 'Shin'] = qm(W[S + 'Shin'], turn(off[S + 'Foot'], R[m + 'foot'][2]))
    leg = lambda f: np.linalg.norm(f(0)) + np.linalg.norm(f(1)); k = leg(lambda i: off[('LeftShin', 'LeftFoot')[i]]) / leg(lambda i: R[('ltibia', 'lfoot')[i]][2]); P['Hips'] = R['root'][1][s] * k; P['Hips'][:, [0, 2]] -= P['Hips'][0, [0, 2]]
    for n in NAMES[1:]: P[n] = P[UP[n]] + qr(W[UP[n]], off[n])
    toe = np.minimum(P['LeftToeBase'][:, 1], P['RightToeBase'][:, 1]); flat = min(p[:, J['LeftToeBase'], 1].min(), p[:, J['RightToeBase'], 1].min()); d = flat - np.percentile(toe, 4)
    P = np.stack([P[n] for n in NAMES], 1); P[..., 1] += d; W = np.stack([W[n] for n in NAMES], 1); W = np.where(W[..., 3:] < 0, -W, W); return dict(q=np.round(nrm(W) * 32767).astype(np.int16), p=np.round(P * 4096).astype(np.int16), c=np.zeros((len(P), 1), np.uint8))


if __name__ == '__main__':
    a = sys.argv; o = make(a[1], a[2], *map(float, a[4:6])); np.savez(a[3], **o); print(a[3], len(o['q']), 'pictures')
