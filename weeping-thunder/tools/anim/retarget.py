"""Bring library clips (Quaternius UAL, CC0; keyed + CMU clips from the sister game) onto the cast's skeleton."""
import json, struct, os, base64
import numpy as np
from solve import *
R = os.path.join(HERE, '../../..'); UAL = os.environ.get('UAL', '/home/user/j-ponzo/gltf-universal-animation-library/glTF/AnimationLibrary_Godot_Standard.gltf')
UE = dict(hips='pelvis', spine='spine_01', chest='spine_02', upperChest='spine_03', neck='neck_01', head='head', **{s + a: b + '_' + s[0] for s in ('left', 'right') for a, b in (('Shoulder', 'clavicle'), ('UpperArm', 'upperarm'), ('LowerArm', 'lowerarm'), ('Hand', 'hand'), ('UpperLeg', 'thigh'), ('LowerLeg', 'calf'), ('Foot', 'foot'), ('Toes', 'ball'))})
DF = dict(hips='DEF-hips', spine='DEF-spine.001', chest='DEF-spine.002', upperChest='DEF-spine.003', neck='DEF-neck', head='DEF-head', **{s + a: b + '.' + s[0].upper() for s in ('left', 'right') for a, b in (('Shoulder', 'DEF-shoulder'), ('UpperArm', 'DEF-upper_arm'), ('LowerArm', 'DEF-forearm'), ('Hand', 'DEF-hand'), ('UpperLeg', 'DEF-thigh'), ('LowerLeg', 'DEF-shin'), ('Foot', 'DEF-foot'), ('Toes', 'DEF-toe'))})
CT = {5126: np.float32, 5123: np.uint16, 5122: np.int16, 5121: np.uint8, 5120: np.int8, 5125: np.uint32}


class Src:
    def __init__(s, path, names):
        b = open(path, 'rb').read(); s.names = names
        if b[:4] == b'glTF': L = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + L]); s.bufs = [b[28 + L:]]
        else: s.j = json.loads(b); s.bufs = [base64.b64decode(x['uri'].split(',')[1]) if x['uri'].startswith('data:') else open(os.path.join(os.path.dirname(path), x['uri']), 'rb').read() for x in s.j['buffers']]
        N = s.j['nodes']; s.par = [-1] * len(N)
        for i, n in enumerate(N):
            for c in n.get('children', []): s.par[c] = i
        s.ix = {n.get('name'): i for i, n in enumerate(N)}; s.t0 = np.array([n.get('translation', [0, 0, 0]) for n in N], float); s.q0 = np.array([n.get('rotation', [0, 0, 0, 1]) for n in N], float); s.order = []
        def go(i): s.order.append(i); [go(c) for c in N[i].get('children', [])]
        [go(i) for i in range(len(N)) if s.par[i] < 0]; P, W = s.fk(s.t0[None], s.q0[None]); s.rp, s.rw = P[0], W[0]; s.map = [s.ix[names[b]] for b in BONES]; d = s.rp[s.map]; s.scale = HIP[1] / (d[0][1] - min(d[17][1], d[21][1]) + P0[17][1]); s.anims = {a['name']: a for a in s.j['animations']}
        C = np.zeros((22, 4)); C[:, 3] = 1; tgt = {}; nx = {IX[a + b]: IX[a + c] for a in ('left', 'right') for b, c in (('UpperArm', 'LowerArm'), ('LowerArm', 'Hand'), ('UpperLeg', 'LowerLeg'), ('LowerLeg', 'Foot'))}
        for a, b in nx.items(): C[a] = between(d[b] - d[a], P0[b] - P0[a])
        for side in ('left', 'right'):
            h = IX[side + 'Hand']; mid = s.ix.get({'left': 'middle_01_l', 'right': 'middle_01_r'}[side] if names is UE else {'left': 'DEF-f_middle.01.L', 'right': 'DEF-f_middle.01.R'}[side]); C[h] = between(s.rp[mid] - d[h], X * (1 if side == 'left' else -1))
        s.corr = qi(qm(C, s.rw[s.map])); s.d = d
    def acc(s, i):
        a = s.j['accessors'][i]; bv = s.j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = CT[a['componentType']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride'); buf = s.bufs[bv['buffer']]
        x = np.frombuffer(buf, t, a['count'] * n, o).reshape(-1, n) if not st or st == n * t().nbytes else np.stack([np.frombuffer(buf, t, n, o + st * k) for k in range(a['count'])]); x = x.astype(float)
        return x / np.iinfo(t).max if a.get('normalized') else x
    def fk(s, T, Q):
        P, W = np.zeros_like(T), np.zeros_like(Q)
        for i in s.order:
            p = s.par[i]
            if p < 0: P[:, i], W[:, i] = T[:, i], Q[:, i]
            else: P[:, i] = P[:, p] + qr(W[:, p], T[:, i]); W[:, i] = qm(W[:, p], Q[:, i])
        return P, W
    def clip(s, name, dur=None, fps=30, loop=False, inplace=True, t0=0., t1=None, curl=(.3, .3), fix=False):
        a = s.anims[name]; end = max(s.acc(x['input']).max() for x in a['samplers']); k = (end / dur) if dur else 1.; A = t0 * k; B = (t1 * k) if t1 else end; D = (B - A) / k; F = max(2, int(round(D * fps)) + 1); tt = np.linspace(A, B, F); T = np.repeat(s.t0[None], F, 0); Q = np.repeat(s.q0[None], F, 0)
        for c in a['channels']:
            sm = a['samplers'][c['sampler']]; x = s.acc(sm['input'])[:, 0]; v = s.acc(sm['output']); n = c['target'].get('node'); pt = c['target']['path']
            if sm.get('interpolation') == 'CUBICSPLINE': v = v.reshape(len(x), 3, -1)[:, 1]
            if pt == 'scale' or n is None: continue
            if len(x) == 1: o = np.repeat(v[:1], F, 0)
            else:
                i = np.clip(np.searchsorted(x, tt, 'right') - 1, 0, len(x) - 2); u = np.clip((tt - x[i]) / np.maximum(x[i + 1] - x[i], 1e-6), 0, 1)
                o = slerp(v[i], v[i + 1], u) if pt == 'rotation' else v[i] + (v[i + 1] - v[i]) * u[:, None]
            if pt == 'rotation': Q[:, n] = nrm(o)
            else: T[:, n] = o
        P, W = s.fk(T, Q); D_ = qm(W[:, s.map], np.broadcast_to(s.corr, (F, 22, 4))); L = np.zeros_like(D_); L[:, 0] = D_[:, 0]
        for i in range(1, 22): L[:, i] = qm(qi(D_[:, PAR[i]]), D_[:, i])
        p = (P[:, s.map[0]] - s.d[0]) * s.scale
        if fix:  # motion capture arrives with its own heading and height
            f = qr(D_[:, 0], Z)[:, [0, 2]].mean(0); y = qax(Y, -np.arctan2(f[0], f[1])); L[:, 0] = qm(np.broadcast_to(y, (F, 4)), L[:, 0]); p = qr(np.broadcast_to(y, (F, 4)), p); pp, _ = fk(dict(q=nrm(L), p=p)); p[:, 1] -= np.percentile(np.minimum(pp[:, 17, 1], pp[:, 21, 1]), 8) - P0[17][1]
        if inplace == 'net': u = np.linspace(0, 1, F)[:, None]; dr = p[-1] - p[0]; dr[1] = 0; p = p - dr * u; p[:, [0, 2]] -= p[:, [0, 2]].mean(0)
        elif inplace: p[:, [0, 2]] -= p[0, [0, 2]]
        if loop: m = min(6, F // 4); u = (np.arange(m) + 1) / m; L[-m:] = slerp(L[-m:], np.broadcast_to(L[0], L[-m:].shape), np.repeat(u[:, None], 22, 1)); p[-m:] = p[-m:] * (1 - u[:, None]) + p[0] * u[:, None]
        return dict(q=nrm(L), p=p, curl=np.tile(np.array(curl, float), (F, 1)), fps=fps, loop=loop, dur=D)


def library():
    e = Src(os.path.join(HERE, '../../raw/human_plain.glb'), UE); u = Src(UAL, DF); J = json.load(open(os.path.join(R, 'emberfall/public/assets/anims/human.json'))); o = {}
    print('ue left hand', e.d[9].round(2), 'toe', (e.d[17] - e.d[16]).round(2), 'scale', round(e.scale, 3), '| ual', u.d[9].round(2), (u.d[17] - u.d[16]).round(2), round(u.scale, 3))
    E = lambda n, src, **k: o.__setitem__(n, e.clip(src, dur=J[src]['dur'], **k)); V = lambda n, src, **k: o.__setitem__(n, u.clip(src, **k)); LP = dict(loop=True, inplace='net')
    V('stand', 'Idle_Loop', loop=True); V('talk', 'Idle_Talking_Loop', loop=True); V('walk', 'Walk_Loop', **LP); V('walk_formal', 'Walk_Formal_Loop', **LP); V('jog', 'Jog_Fwd_Loop', curl=(.7, .7), **LP); V('sprint', 'Sprint_Loop', curl=(.8, .8), **LP); V('jump_start', 'Jump_Start'); V('fall', 'Jump_Loop', loop=True); V('land', 'Jump_Land'); V('sit', 'Sitting_Idle_Loop', loop=True); V('sit_talk', 'Sitting_Talking_Loop', loop=True); V('sit_down', 'Sitting_Enter'); V('stand_up', 'Sitting_Exit'); V('crouch', 'Crouch_Idle_Loop', loop=True); V('crouch_walk', 'Crouch_Fwd_Loop', **LP); V('roll', 'Roll', inplace='net'); V('interact', 'Interact'); V('push', 'Push_Loop', **LP); V('dance_pop', 'Dance_Loop', loop=True)
    E('relaxed', 'idle_relaxed', fix=True, loop=True, t1=5.); E('stand_calm', 'stand_relaxed', loop=True); E('walk_sad', 'walk_sad', fix=True, **LP); E('walk_old', 'walk_old', fix=True, **LP); E('walk_shamble', 'walk_zombie', fix=True, curl=(.45, .45), **LP); E('kneel_still', 'kneel_hold', loop=True); E('bow', 'bow', fix=True); E('gesture', 'gesture', loop=True); E('point', 'point'); E('look_around', 'look_around', fix=True, loop=True); E('cower', 'cower', loop=True); E('hurt_sit', 'sit_wounded', loop=True); E('fall_back', 'knockdown'); E('lie', 'down_hold', loop=True); E('die', 'death'); E('rise', 'getup', fix=True); E('march', 'march', fix=True, **LP); E('roar', 'b_roar'); E('carried', 'carried', loop=True)
    return o
