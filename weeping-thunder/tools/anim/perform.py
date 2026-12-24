"""The performances: one motion for every line on stage, as long as its voice, beginning and ending in the pose its speaker rests in (acting.txt).
     python tools/anim/perform.py jobs  <src dir> <jobs.json> [ids]     what NVIDIA Kimodo has to make (tools/anim/kimodo.py jobs.json <src dir>)
     python tools/anim/perform.py pack  <src dir>                       brings it onto the cast's skeleton: public/anims/acts_<rest|1..5>.bin and acts.json
   <src dir> holds what Kimodo made: q_<pose>_<seed>.npz, w_<walk>_<seed>.npz, v_<line>.npz.
   Stored: 15 poses a second; per pose the hip (3 x int16 / 4096 m), 22 turns (x y z as int16, w >= 0 is worked out), and four bytes for the hands."""
import os, sys, json, re
import numpy as np
from acted import *
from faces import acting
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '../../public'); HZ = 15
# resting pose: (made from, first frame, last frame, off its feet, hands). The frames before the first are how it got there.
POSES = json.load(open(os.path.join(HERE, 'poses.json')))
# what leads from one resting pose to another (kneeling down, getting up), and what somebody does who listens
MOVES = json.load(open(os.path.join(HERE, 'moves.json')))
CHAP = lambda i: {'a': '1', 'b': '2', 'c': '3', 'd': '4', 'e': '5', 'f': '5'}[i[1] if i[0] == 'm' else i[0]]


def spoken():
    """How long every line takes to say: from the pack, or from the takes in the folders of VOICES (<line>_<seed>.wav or <line>.wav; the last folder counts most)."""
    d = {k: x[3] for k, x in json.load(open(os.path.join(PUB, 'audio/voices.json'))).items()}
    for f in filter(None, os.environ.get('VOICES', '').split(',')):
        import soundfile as sf
        for w in os.listdir(f):
            if w.endswith('.wav'): x = sf.info(f'{f}/{w}'); d[w[:-4].rsplit('_', 1)[0] if re.search(r'_\d+\.wav$', w) else w[:-4]] = x.frames / x.samplerate
    return d


def aa(R):
    """Turn matrices to axis times angle."""
    q = qmat(R); q = np.where(q[..., 3:] < 0, -q, q); s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True); return q[..., :3] * np.where(s < 1e-7, 2., 2 * np.arctan2(s, q[..., 3:]) / np.maximum(s, 1e-9))


def tip(G, want):
    """How far a head has to be raised or lowered to look `want` degrees down, and about which level axis."""
    f = G[..., :, 2]; x = np.stack([f[..., 2], 0 * f[..., 0], -f[..., 0]], -1); x /= np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-6); return np.radians(want) - np.arcsin(np.clip(-f[..., 1], -1, 1)), x


def rot(x, a):
    a = np.asarray(a)[..., None]; q = np.concatenate([x * np.sin(a / 2), np.cos(a / 2) * np.ones_like(a)], -1); u, w = q[..., :3], q[..., 3]; K = np.zeros(q.shape[:-1] + (3, 3)); X, Y_, Z_ = u[..., 0], u[..., 1], u[..., 2]
    K[..., 0, 0] = 1 - 2 * (Y_ * Y_ + Z_ * Z_); K[..., 0, 1] = 2 * (X * Y_ - Z_ * w); K[..., 0, 2] = 2 * (X * Z_ + Y_ * w); K[..., 1, 0] = 2 * (X * Y_ + Z_ * w); K[..., 1, 1] = 1 - 2 * (X * X + Z_ * Z_); K[..., 1, 2] = 2 * (Y_ * Z_ - X * w); K[..., 2, 0] = 2 * (X * Z_ - Y_ * w); K[..., 2, 1] = 2 * (Y_ * Z_ + X * w); K[..., 2, 2] = 1 - 2 * (X * X + Y_ * Y_); return K


def upright(c, P):
    """A resting pose looks at somebody, not at the floor: neck and head are turned until it does, and only a part of their wandering is kept."""
    q = c['q'].copy(); k = P.get('still', 1.)
    if k < 1: q0 = q[:1, 4:6] * np.sign((q[:1, 4:6] * q[:, 4:6]).sum(-1, keepdims=True)); q[:, 4:6] = slerp(np.broadcast_to(q0, q[:, 4:6].shape), q[:, 4:6], np.full((len(q), 2), k))
    pos, W = fk({**c, 'q': q}); f = qr(W[:, 5], Z); a = np.radians(P.get('down', 3)) - np.arcsin(np.clip(-f[0, 1], -1, 1)); x = np.stack([f[:, 2], 0 * f[:, 0], -f[:, 0]], -1); x /= np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-6); t = lambda u: np.concatenate([x * np.sin(a * u / 2), np.full((len(q), 1), np.cos(a * u / 2))], 1); w4, w5 = qm(t(.5), W[:, 4]), qm(t(1.), W[:, 5]); q[:, 4] = qm(qi(W[:, 3]), w4); q[:, 5] = qm(qi(w4), w5); return {**c, 'q': cont(nrm(q))}


def sway(c, k):
    """There and back again, slowing down at both ends: a stretch too short to be a loop by itself."""
    F = len(c['q']); n = int(k * F); t = (F - 1) * (1 - np.cos(2 * np.pi * np.arange(n + 1) / n)) / 2; i = np.minimum(t.astype(int), F - 2); u = (t - i)[:, None]; return {**c, 'q': nrm(slerp(c['q'][i], c['q'][i + 1], np.repeat(u, 22, 1))), 'p': c['p'][i] * (1 - u) + c['p'][i + 1] * u, 'fps': 30}


def bow(pose, body, own=None):
    """How deep a line may bow (see unbow): a face is there to be seen, unless the words want it hidden. `own`: what acting.txt says for this line, trunk/head."""
    if own: return own
    if re.search(r'bows? (the head )?deep|stays bowed', body): return 60, 60
    return (34, 31) if POSES[pose].get('low') else (46, 38)


def pin(src, pose, frames, last=None):
    """First and last picture are the resting pose, exactly (or the last one another: `last`; or free: `last` is '')."""
    k = [still(src, p) for p in ((pose,) if last == '' else (pose, last or pose))]; return [dict(type='fullbody', frame_indices=[0, frames - 1][:len(k)], local_joints_rot=[a[0] for a in k], root_positions=[a[1] for a in k], smooth_root_2d=[[0., 0.]] * len(k))]


def still(src, pose):
    P = POSES[pose]; z = np.load(f"{src}/{P['from']}.npz"); i = P['a']; L = z['local_rot_mats'][i].copy(); G = z['global_rot_mats'][i]; a, x = tip(G[6], P.get('down', 3)); n1, n2, h = (rot(x, a * u) @ G[j] for u, j in ((1 / 3, 4), (2 / 3, 5), (1, 6))); L[4], L[5], L[6] = G[3].T @ n1, n1.T @ n2, n2.T @ h; r = aa(L); t = z['root_positions'][i].copy(); s = z['smooth_root_pos'][i].copy(); t[[0, 2]] -= s[[0, 2]]; return r.round(5).tolist(), t.round(5).tolist()


def seconds(id, D): return min(9.9, max(2.4, D.get(id, 3) + .55))


def jobs(src, out, ids=None):
    A = acting(); D = spoken(); J = []
    for i, (pose, f, body) in A.items():
        if ids and i not in ids: continue
        if pose not in POSES: print('no pose', pose, i); continue
        t = seconds(i, D); n = int(round(t * 30)); J.append(dict(id='v_' + i, prompt=body, t=n / 30, seed=int.from_bytes(i.encode(), 'little') % 9973, cons=pin(src, pose, n)))
    for i, m in MOVES.items():
        if ids and 'm_' + i not in ids or 'parts' in m or 'from' in m or i.startswith('v_'): continue
        n = int(round(m['t'] * 30)); J.append(dict(id='m_' + i, prompt=m['say'], t=n / 30, seed=m.get('seed', 5), cons=pin(src, m['a'], n, m.get('b', ''))))
    json.dump(J, open(out, 'w')); print(len(J), 'motions,', round(sum(j['t'] for j in J)), 's')


def hands(c, body, base):
    """Fingers are not in the source. A hand at rest is half open; a hand that goes out to somebody opens, points, or is a fist: whatever the words say."""
    pos, W = fk(c); F = len(W); o = np.zeros((F, 4)); t = body.lower(); fist = re.search(r'fist|clench|grips?|grab|clutch|punch|hits the', t); point = re.search(r'\bpoint', t); op = re.search(r'palm|open hand|open arms|both arms|wide|wav|reach|stretch|stroke|caress|offer|spread|toward', t)
    for k, sd in enumerate(('left', 'right')):
        s, h, e = pos[:, IX[sd + 'UpperArm']], pos[:, IX[sd + 'Hand']], pos[:, IX[sd + 'LowerArm']]; L = np.linalg.norm(OFF[IX[sd + 'LowerArm']]) + np.linalg.norm(OFF[IX[sd + 'Hand']]); away = np.linalg.norm((h - s) * [1, .6, 1], axis=1) / L; up = smooth(-.42, -.18, (h - s)[:, 1]); g = smooth(.34, .62, away) * up; v = np.linalg.norm(np.gradient(h, axis=0), axis=1) * 30; g = np.maximum(g, smooth(.5, 1.4, v) * up * .7); g = soften(g[:, None], 3)[:, 0]
        to = .92 if fist and not op else .12 if op else .2; o[:, k] = base + (to - base) * g
        if point: p = smooth(.5, .8, g); o[:, k] = o[:, k] * (1 - p) + .82 * p; o[:, 2 + k] = p * .6  # up to .6: the first finger; beyond it a pair of scissors
        if fist and op: o[:, k] = np.maximum(o[:, k], .0)
    return np.clip(o, 0, 1)


def walk(c):
    """Whole strides, on the spot, and how fast it went."""
    q, p = c['q'], c['p'].copy(); F = len(q); sw = lambda b: -2 * np.arctan2(q[:, b, 0], q[:, b, 3]); d = soften((sw(14) - sw(18))[:, None], 1.5)[:, 0]; d = d - d.mean(); up = [i for i in range(24, F - 8) if d[i - 1] < 0 <= d[i]]; best = None
    for a in up:
        for b in up:
            if not 40 <= b - a <= 130: continue
            e = np.abs(q[a] * np.sign((q[a] * q[b]).sum(-1, keepdims=True)) - q[b]).sum() + 4 * abs(p[a, 1] - p[b, 1]) + 5 * np.abs(p[a:b + 1, 2] - np.linspace(p[a, 2], p[b, 2], b - a + 1)).max() + .15 / (b - a) * 60
            if best is None or e < best[0]: best = (e, a, b)
    e, a, b = best; T = (b - a) / 30; v = np.linalg.norm((p[b] - p[a])[[0, 2]]) / T; yaw = np.arctan2(p[b, 0] - p[a, 0], p[b, 2] - p[a, 2]); r = np.array([0, np.sin(-yaw / 2), 0, np.cos(-yaw / 2)]); q = q[a:b + 1].copy(); p = p[a:b + 1] - p[a] * [1, 0, 1]; q[:, 0] = qm(np.broadcast_to(r, (len(q), 4)), q[:, 0]); p = qr(np.broadcast_to(r, (len(p), 4)), p); u = np.arange(len(p)) / (len(p) - 1); p[:, 2] -= u * p[-1, 2]; p[:, 0] -= u * p[-1, 0]; p[:, [0, 2]] -= p[:, [0, 2]].mean(0); m = 9; k = smooth(0, 1, (np.arange(m) + 1) / m); q0 = q[0] * np.sign((q[0] * q[-1]).sum(-1, keepdims=True)); q[-m:] = slerp(q[-m:], np.broadcast_to(q0, q[-m:].shape), np.repeat(k[:, None], 22, 1)); p[-m:] = p[-m:] * (1 - k[:, None]) + p[0] * k[:, None]
    return dict(q=nrm(cont(q)), p=p, curl=np.tile([.36, .36, 0, 0], (len(q), 1)), fps=30, loop=True, dur=(len(q) - 1) / 30, v=float(v))


def rows(c, half=2):
    F = len(c['q']); n = max(3, int(round((F - 1) / half)) + 1); at = np.linspace(0, F - 1, n); i = np.minimum(at.astype(int), F - 2); u = (at - i)[:, None]; q = slerp(c['q'][i], c['q'][i + 1], np.repeat(u, 22, 1)); q = np.where(q[..., 3:] < 0, -q, q); p = c['p'][i] * (1 - u) + c['p'][i + 1] * u; h = c['curl'][i] * (1 - u) + c['curl'][i + 1] * u
    b = np.zeros(n, dtype=[('p', '<i2', 3), ('q', '<i2', (22, 3)), ('c', 'u1', 4)]); b['p'] = np.round(np.clip(p, -7.9, 7.9) * 4096); b['q'] = np.round(q[..., :3] * 32767); b['c'] = np.round(np.clip(h, 0, 1) * 255); return b.tobytes(), n


def join(c, a, b, m=7):
    """The pins hold to a hair; the last hair is taken here."""
    u = 1 - smooth(0, 1, np.arange(m) / (m - 1))
    for z, ix in ((a, np.arange(m)), (b, len(c['q']) - 1 - np.arange(m))):
        if z is None: continue
        q0 = np.broadcast_to(z['q'][0], c['q'][ix].shape); q0 = q0 * np.where((q0 * c['q'][ix]).sum(-1, keepdims=True) < 0, -1, 1); c['q'][ix] = slerp(c['q'][ix], q0, np.repeat(u[:, None], 22, 1)); c['p'][ix] = c['p'][ix] * (1 - u[:, None]) + z['p'][0] * u[:, None]
    return c


def calm(c, a, b, most=.55):
    """No line begins or ends with a jerk: the tie to the resting pose is made as long as it takes until the head sets off slowly (`most`: metres a second), or as slowly as it can."""
    F = len(c['q']); pace = lambda k: (lambda P: np.linalg.norm(np.diff(P[:, IX['head']], axis=0), axis=1) * 30)(fk(k)[0]); best = [7, 7]
    for e in (0, 1):
        slow = 99.
        for m in (7, 10, 13, 16, 20, 24, 28):
            if m > F * .4: break
            v = pace(join({**c, 'q': c['q'].copy(), 'p': c['p'].copy()}, a if not e else None, b if e else None, m)); n = min(32, F - 1); v = (v[:n] if not e else v[-n:]).max()
            if v < slow - .03: slow, best[e] = v, m
            if v < most: break
    c = join(c, a, None, best[0]); return join(c, None, b, best[1])


def about(q0, p, a):
    """A whole motion turned by angle `a` about the upright axis."""
    r = np.array([0, np.sin(a / 2), 0, np.cos(a / 2)]); r = np.broadcast_to(r, q0.shape); return qm(r, q0), qr(r, p)


def splice(src, parts, m=.7):
    """Several stretches of recorded motion in one: [file, from second, to second]. Each goes on where, and facing where, the one before it was;
    what is left over of turning and travelling at the end is taken back while the body turns and travels anyway."""
    heading = lambda q: np.unwrap(np.arctan2(qr(q[:, 0], Z)[:, 0], qr(q[:, 0], Z)[:, 2])); Q = P = None; m = int(m * 30)
    for f, a, b in parts:
        c = retarget(pack_source(f"{src}/{f}.npz")); q, p = c['q'][int(a * 30):int(b * 30) + 1].copy(), c['p'][int(a * 30):int(b * 30) + 1].copy(); p[:, [0, 2]] -= p[0, [0, 2]]
        if Q is None: q[:, 0], p = about(q[:, 0], p, -heading(q)[0]); Q, P = q, p; continue
        h = m // 2; q[:, 0], p = about(q[:, 0], p, heading(Q)[-m + h] - heading(q)[h]); p[:, [0, 2]] += P[-m + h, [0, 2]] - p[h, [0, 2]]; u = smooth(0, 1, np.arange(m) / (m - 1)); q[:m] *= np.sign((Q[-m:] * q[:m]).sum(-1, keepdims=True)); Q = np.concatenate([Q[:-m], slerp(Q[-m:], q[:m], np.repeat(u[:, None], 22, 1)), q[m:]]); P = np.concatenate([P[:-m], P[-m:] * (1 - u[:, None]) + p[:m] * u[:, None], p[m:]])
    y = heading(Q); left = (y[-1] + np.pi) % (2 * np.pi) - np.pi; w = np.abs(np.gradient(soften(y[:, None], 4)[:, 0])) ** 1.5; w = np.cumsum(w) / w.sum(); a = -left * w; r = np.zeros((len(Q), 4)); r[:, 1], r[:, 3] = np.sin(a / 2), np.cos(a / 2); Q[:, 0] = qm(r, Q[:, 0])
    v = np.linalg.norm(np.gradient(soften(P[:, [0, 2]], 4), axis=0), axis=1); v = np.cumsum(v) / v.sum(); P[:, [0, 2]] -= P[-1, [0, 2]] * v[:, None]; return dict(q=nrm(cont(Q)), p=P, fps=30, loop=False)


def gesture(o, z):
    """Something small done by somebody who stands and waits, or (named v_<line>) what one hand does while a line is spoken. The breathing body and its feet stay as they are; the head, the trunk and the left hand (the right one may hold
    a sword) do what the `keys` say, in the solver's own words (solve.py), or what a motion does seen in a mirror (`mirror`). `both`: the right hand too. `pL`, `pR`: a finger that points (.6), or scissors, shut (.8) and open (1)."""
    if 'mirror' in o: c = mirror(o['mirror']); n = len(c['q']); s = c['q']; up = [1, 2, 3, 4, 5, 6, 7, 8, 9]; arm = np.ones(n)
    else:
        n = int(round(o['t'] * 30)) + 1; k = solve([(t, {a: tuple(v) if isinstance(v, list) else v for a, v in d.items()}) for t, d in o['keys']], dur=o['t'], fps=30); s = k['q']; up = [6, 7, 8, 9] + ([10, 11, 12, 13] if o.get('both') else []); t = np.arange(n) / 30; a = o.get('arm'); arm = smooth(a[0], a[1], t) * (1 - smooth(a[2], a[3], t)) if a else np.full(n, 1. if o.get('both') else 0.)
    i = np.arange(n) % (len(z['q']) - 1); q, p = z['q'][i].copy(), z['p'][i].copy(); same = lambda u, v: v * np.where((u * v).sum(-1, keepdims=True) < 0, -1, 1)
    for b in up: q[:, b] = slerp(q[:, b], same(q[:, b], s[:, b]), arm)
    if 'keys' in o:
        ch = lambda c, d: np.stack([PchipInterpolator([x[0] for x in o['keys'] if c in x[1]], [x[1][c][j] for x in o['keys'] if c in x[1]])(np.clip(t, *[[x[0] for x in o['keys'] if c in x[1]][e] for e in (0, -1)])) for j in range(d)], 1) * np.pi / 180 if sum(c in x[1] for x in o['keys']) > 1 else np.zeros((n, d))
        y, tr = ch('look', 2), ch('s', 3); half = ypr(y[:, 0] * .42, y[:, 1] * .42, tr[:, 2] * 0); full = ypr(y[:, 0] * .58, y[:, 1] * .58, tr[:, 2] * 0); th = ypr(tr[:, 0] / 3, tr[:, 1] / 3, tr[:, 2] / 3)
        for b in (1, 2, 3): q[:, b] = qm(q[:, b], th)
        q[:, 4] = qm(half, q[:, 4]); q[:, 5] = qm(full, q[:, 5])
        if 'heave' in o: h = o['heave']; r = np.radians(h[1]) * (1 - np.cos(2 * np.pi * t / h[0])) / 2 * (1 - smooth(o['t'] - 1.4, o['t'] - .2, t)) * smooth(0, .5, t); q[:, 6] = qm(qax(Z, r), q[:, 6]); q[:, 10] = qm(qax(Z, -r), q[:, 10]); q[:, 2] = qm(q[:, 2], qax(X, -r * .5))
        c = k
    e = dict(q=nrm(cont(q)), p=p, fps=30, loop=False); e['open'] = c['curl'][:n, 0] if 'keys' in o else None; e['arm'] = arm
    if o.get('both'):
        f = np.zeros((n, 4)); f[:, :2] = c['curl'][:n, :2]
        for j, m in ((2, 'pL'), (3, 'pR')):
            x = [(u, d[m]) for u, d in o['keys'] if m in d]
            if x: f[:, j] = PchipInterpolator(*zip(*x))(np.clip(t, x[0][0], x[-1][0])) if len(x) > 1 else x[0][1]
        e['fingers'] = f
    return e


def pack(src):
    A = acting(); D = spoken(); P = {k: (bytearray(), {}) for k in ('rest', '1', '2', '3', '4', '5')}; lines = {}; rest = {}; lean = {}
    def add(k, name, c, **o): b, n = rows(c); B, R = P[k]; R[name] = dict(o=len(B), n=n, d=round(o.pop('d', c['dur']), 3), **o); B.extend(b)
    for n, o in POSES.items():
        f = f"{src}/{o['from']}.npz"
        if not os.path.exists(f): print('missing', f); continue
        c = retarget(pack_source(f)); lean[n] = None
        if o.get('open'): W = fk(c)[1]; lean[n] = float(slope(W, ahead(W))[o['a']]); c = retarget(pack_source(f), sit=lean[n])  # there is nothing to lean against
        if 'walk' in o: c = walk(c); r = np.median(c['q'][:, 4:6], 0); r /= np.linalg.norm(r, axis=1, keepdims=True); add('rest', 'q_' + n, c, l=1, r=r.round(4).reshape(-1).tolist(), v=round(c['v'], 3)); print(n, 'walks', round(c['v'], 2), 'm/s', round(c['dur'], 2), 's'); continue
        a, b = o['a'], o.get('b', len(c['q'])); c = {**c, 'q': c['q'][a:b], 'p': c['p'][a:b] - c['p'][a] * [1, 0, 1]}; c = sway(upright(c, o), o['sway']) if o.get('sway') else close(upright(c, o), 24); c['dur'] = (len(c['q']) - 1) / 30; g = o.get('hands', .34); c['curl'] = np.tile([g, g, 0, 0], (len(c['q']), 1)); rest[n] = c; r = c['q'][0, 4:6].round(4).reshape(-1).tolist(); add('rest', 'q_' + n, c, l=1, r=r, **({'low': 1} if o.get('low') else {}))
    for n, o in MOVES.items():
        if n.startswith('v_'): continue
        p = f"{src}/{o['parts'][0][0] if 'parts' in o else o.get('from', 'm_' + n)}.npz"
        if 'keys' in o or o.get('mirror'):
            z = rest[o['a']]
            if o.get('loop'):  # a pose somebody stays in for a while, breathing
                T = (len(z['q']) - 1) / 30; c = gesture({**o, 't': T, 'keys': [*o['keys'], [T, o['keys'][0][1]]]}, z); add(o.get('pack', 'rest'), 'q_' + n, {**c, 'curl': c['fingers'], 'dur': T}, l=1, r=z['q'][0, 4:6].round(4).reshape(-1).tolist(), **({'low': 1} if POSES[o['a']].get('low') else {})); rest[n] = {**c, 'curl': c['fingers']}; continue
            c = gesture({**o, 'mirror': retarget(pack_source(p))} if o.get('mirror') else o, z); c = join(c, z, z, 12); c['dur'] = (len(c['q']) - 1) / 30; g = POSES[o['a']].get('hands', .34); c['curl'] = np.tile([g, g, 0, 0], (len(c['q']), 1)).astype(float)
            if c['open'] is not None: c['curl'][:, 0] = g + (c['open'] - g) * c['arm']
            add('rest', 'q_' + n, c, r=z['q'][0, 4:6].round(4).reshape(-1).tolist(), to='q_' + o['a']); continue
        if not os.path.exists(p) or o['a'] not in rest or o.get('b', o['a']) not in rest: print('missing move', n); continue
        B = o.get('b'); a, b = rest[o['a']], rest[B] if B else None; c = splice(src, o['parts'], o.get('blend', .7)) if 'parts' in o else retarget(pack_source(p)); f0, F = o.get('from_frame', 0), o.get('cut', len(c['q'])); c = join(ground({**c, 'q': c['q'][f0:F], 'p': c['p'][f0:F]}), a if not f0 else None, b, *([18] if o.get('soft') else [])); c['dur'] = (len(c['q']) - 1) / 30; g, h = (POSES[o[k] if k in o else o['a']].get('hands', .34) for k in 'ab'); c['curl'] = hands(c, o['say'], (g + h) / 2)
        add(o.get('pack', 'rest'), 'q_' + n, c, r=(b['q'][0] if b else c['q'][-1])[4:6].round(4).reshape(-1).tolist(), **({'to': 'q_' + B} if B else {}), **({'low': 1} if POSES[o['a']].get('low') or B and POSES[B].get('low') or o.get('low') else {}))
    for i, (pose, f, body) in A.items():
        lines[i] = f"{pose}|{round(D.get(i, 3), 2)}|{','.join(n if not at else f'{n}@{at:g}' for n, at in f)}"; p = f'{src}/v_{i}.npz'
        if not os.path.exists(p) or pose not in rest: continue
        o = POSES[pose]; z = rest[pose]; c = calm(ground(retarget(pack_source(p), bow=bow(pose, body), sit=lean[pose])), z, z); g = o.get('hands', .34)
        if 'v_' + i in MOVES: # the body is the recorded one; what the left hand and the eyes do is written down (moves.json)
            m = MOVES['v_' + i]; e = gesture({**m, 't': (len(c['q']) - 1) / 30}, z if m.get('both') else dict(q=np.concatenate([c['q'], c['q'][-1:]]), p=np.concatenate([c['p'], c['p'][-1:]]))); c = join({**c, **e}, rest[m['from']] if 'from' in m else z, rest[m['to']] if 'to' in m else z, 12)
        c['curl'] = hands(c, body, g)
        if c.get('fingers') is not None: u = np.minimum(1, np.arange(len(c['q'])) / 9)[:, None]; u = u if 'to' in MOVES['v_' + i] else np.minimum(u, u[::-1]); c['curl'] = np.array([g, g, 0, 0]) * (1 - u) + c['fingers'] * u
        elif 'v_' + i in MOVES: c['curl'][:, 0] = g + (c['open'][:len(c['curl'])] - g) * c['arm'][:len(c['curl'])]
        add(CHAP(i), 'v_' + i, c, d=D.get(i, 3) + .55 if D.get(i, 3) + .55 >= 2.4 else 2.4, s=pose, r=z['q'][0, 4:6].round(4).reshape(-1).tolist(), **({'low': 1} if o.get('low') else {}), **({'to': 'q_' + MOVES['v_' + i]['to']} if 'to' in MOVES.get('v_' + i, {}) else {}))
    for k, (B, R) in P.items():
        if not R: continue
        open(f'{PUB}/anims/acts_{k}.bin', 'wb').write(bytes(B)); print(k, len(R), 'clips', round(len(B) / 1e3), 'KB')
    json.dump(dict(packs={k: R for k, (B, R) in P.items()}, lines=lines), open(f'{PUB}/anims/acts.json', 'w'), separators=(',', ':'))


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], sys.argv[3], sys.argv[4].split(',') if len(sys.argv) > 4 else None)
    else: pack(sys.argv[2])
