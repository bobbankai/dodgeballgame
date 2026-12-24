"""Acting. Motions made from words with NVIDIA Kimodo (a person of its own size, 77 joints) are put onto the cast's skeleton so that hands and feet
arrive where they arrived: soles on the ground, a palm on the face, hands on the knees or in each other. Body turns are copied, limbs are solved."""
import os, sys, json
import numpy as np
from solve import *
NAMES = 'Hips Spine1 Spine2 Chest Neck1 Neck2 Head HeadEnd LeftShoulder LeftArm LeftForeArm LeftHand LeftHandMiddle1 RightShoulder RightArm RightForeArm RightHand RightHandMiddle1 LeftLeg LeftShin LeftFoot LeftToeBase RightLeg RightShin RightFoot RightToeBase'.split()
J = {n: i for i, n in enumerate(NAMES)}
ALL = dict(Hips=0, Spine1=1, Spine2=2, Chest=3, Neck1=4, Neck2=5, Head=6, HeadEnd=7, LeftShoulder=11, LeftArm=12, LeftForeArm=13, LeftHand=14, LeftHandMiddle1=24, RightShoulder=39, RightArm=40, RightForeArm=41, RightHand=42, RightHandMiddle1=52, LeftLeg=67, LeftShin=68, LeftFoot=69, LeftToeBase=70, RightLeg=72, RightShin=73, RightFoot=74, RightToeBase=75)
PICK = [ALL[n] for n in NAMES]
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
palmO = np.array([.075, -.012, .008])


def pack_source(npz):
    """What is needed of a generated motion: 26 joints, their turns and places (int16)."""
    z = np.load(npz) if isinstance(npz, str) else npz
    if 'q' in z: return dict(z)  # packed already (cmu.py)
    G = z['global_rot_mats'][:, PICK]; P = z['posed_joints'][:, PICK]; q = qmat(G)
    return dict(q=np.round(q * 32767).astype(np.int16), p=np.round(P * 4096).astype(np.int16), c=np.packbits(z['foot_contacts'][:, :4].astype(bool), axis=1) if 'foot_contacts' in z else np.zeros((len(G), 1), np.uint8))


def cont(q):
    q = q.copy()
    for i in range(1, len(q)): f = (q[i] * q[i - 1]).sum(-1) < 0; q[i][f] *= -1
    return q


def soften(x, s):
    """A light Gaussian over time: the generator trembles a little from frame to frame."""
    if s <= 0: return x
    r = int(np.ceil(s * 3)); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); y = np.concatenate([np.repeat(x[:1], r, 0), x, np.repeat(x[-1:], r, 0)]); return np.stack([np.tensordot(k, y[i:i + 2 * r + 1], (0, 0)) for i in range(len(x))])


def less(p, m):
    """The same movement, smaller: what goes far beyond `m` degrees is brought back in proportion to where it began, so that it keeps its rhythm, and only its peaks are rounded off."""
    r = p[0]; top = np.percentile(p, 90); q = r + (p - r) * min(1, (m - r) / max(1, top - r)); return np.where(q <= m - 4, q, m - 4 + 10 * (1 - np.exp(-(np.maximum(q, m - 4) - m + 4) / 10)))


def unbow(W, m, hm):
    """A face that is to be seen. Whoever kneels and grieves is bent to the floor by the generator, line after line. The trunk goes no further forward than about `m` degrees
    and the head no lower than `hm`; what is left of the bow is still a bow. Gives back how far the trunk was raised."""
    F = len(W); f = qr(W[:, 0], Z) * [1, 0, 1]; f = soften(nrm(f), 6); f = nrm(f); x = np.stack([f[:, 2], 0 * f[:, 0], -f[:, 0]], 1); T = lambda t: np.concatenate([x * np.sin(t / 2)[:, None], np.cos(t / 2)[:, None]], 1)
    lean = lambda k: np.degrees(np.arctan2((qr(W[:, k], Y) * f).sum(1), qr(W[:, k], Y)[:, 1])); d = np.radians(soften((less(lean(3), m) - lean(3))[:, None], 2)[:, 0])
    for k, u in ((1, .40), (2, .75), (3, 1.), (4, 1.), (5, 1.)): W[:, k] = qm(T(d * u), W[:, k])
    # the head: turned about the body's own axis first and only then to the side, or a face bent past the floor looks over its own shoulder when it is raised again
    A = lambda k, t: np.stack([np.sin(t / 2) * (k == 0), np.sin(t / 2) * (k == 1), np.sin(t / 2) * (k == 2), np.cos(t / 2)], 1); h = A(1, np.arctan2(f[:, 0], f[:, 2])); r = qm(qi(h), W[:, 5]); v = qr(r, Z); p = np.unwrap(np.arctan2(-v[:, 1], v[:, 2])); p -= 2 * np.pi * np.round(p[0] / 2 / np.pi); y = np.arcsin(np.clip(v[:, 0], -1, 1)); z = qm(qi(qm(A(0, p), A(1, y))), r); z = 2 * np.arctan2(z[:, 2] * np.sign(z[:, 3]), np.abs(z[:, 3]))
    def part(v, m): v = np.degrees(v); q = v * min(1, m / max(1, np.percentile(np.abs(v), 92))); a = np.abs(q); return np.radians(np.where(a < m, q, np.sign(q) * (m + 8 * (1 - np.exp(-(a - m) / 8)))))
    n = qm(h, qm(A(0, np.radians(less(np.degrees(p), hm))), qm(A(1, part(y, 34)), A(2, part(z, 18))))); d5 = nrm(soften(cont(qm(n, qi(W[:, 5]))), 1.)); d5 = np.where(d5[:, 3:] < 0, -d5, d5); I = np.zeros((F, 4)); I[:, 3] = 1; W[:, 4] = qm(slerp(I, d5, np.full(F, .5)), W[:, 4]); W[:, 5] = qm(d5, W[:, 5]); return -np.degrees(d)


def slope(W, f):
    """How far the trunk leans, hips to neck, in degrees: below 0 it hangs back."""
    v = qr(W[:, 0], OFF[1]) + qr(W[:, 1], OFF[2]) + qr(W[:, 2], OFF[3]) + qr(W[:, 3], OFF[4]); return np.degrees(np.arctan2((v * f).sum(1), v[:, 1]))


def ahead(W):
    f = qr(W[:, 0], Z) * [1, 0, 1]; return nrm(soften(nrm(f), 6))


def situp(W, rest, at=9, k=.4, most=15):
    """The generator learned to sit on chairs, and hangs back as if there were one. Here people sit on the edge of a porch, with nothing behind them: the trunk is brought over the hips, `at` degrees back
    when it rests (`rest`: how far it leaned then), and what it does backwards is made smaller (`k`, hardly ever beyond `most`). The head goes on looking where it looked; hands and feet are placed later."""
    f = ahead(W); x = np.stack([f[:, 2], 0 * f[:, 0], -f[:, 0]], 1); T = lambda t: np.concatenate([x * np.sin(t / 2)[:, None], np.cos(t / 2)[:, None]], 1)
    d = slope(W, f) - rest; w = np.where(d < 0, d * k, d) - at; w = np.where(w > 4 - most, w, 4 - most - 4 * (1 - np.exp((w + most - 4) / 4)))
    for _ in range(3):
        a = np.radians(soften((w - slope(W, f))[:, None], 1.5)[:, 0])
        for b, u in ((0, .62), (1, .86), (2, 1.), (3, 1.), (4, .4)): W[:, b] = qm(T(a * u), W[:, b])


def retarget(src, fps=30, smoothq=.8, loop=False, curl=(.3, .3), keep_xz=True, head=1., arms=1., bow=None, sit=None):
    G = nrm(soften(cont(src['q'] / 32767.), smoothq)); P = soften(src['p'] / 4096., smoothq); F = len(G); g = lambda n: G[:, J[n]]; p = lambda n: P[:, J[n]]
    # ---- the trunk: turns are copied, the size of a step follows the legs
    s = .99; I = np.zeros((F, 4)); I[:, 3] = 1; Q = np.zeros((F, 22, 4)); Q[..., 3] = 1; W = Q.copy(); pos = np.zeros((F, 22, 3))
    hipc = (p('LeftLeg') + p('RightLeg')) / 2; lift = .066 * smooth(.30, .80, hipc[:, 1]); W[:, 0] = g('Hips')
    for b, n in ((1, 'Spine1'), (2, 'Spine2'), (3, 'Chest'), (4, 'Neck1'), (5, 'Head')): W[:, b] = g(n)
    if sit is not None: situp(W, sit)
    hc = hipc * s; hc[:, 1] += lift; mid = (OFF[14] + OFF[18]) / 2; pos[:, 0] = hc - qr(W[:, 0], mid)
    up = unbow(W, *bow) if bow else np.zeros(F)
    for b in range(1, 6): pos[:, b] = pos[:, PAR[b]] + qr(W[:, PAR[b]], OFF[b])
    if head != 1:
        for b in (4, 5): W[:, b] = slerp(W[:, 3], W[:, b], np.full(F, head))
    # ---- the arms: where a hand is, seen from whatever it is near
    hs = p('Head'); fc = qr(g('Head'), np.array([0, .075, .035])) + hs; myfc = qr(W[:, 5], np.array([0, .085, .02])) + pos[:, 5]; palm = {}; ours = {}; wt = {}
    for sd, sg in (('Left', 1), ('Right', -1)):
        wh = g(sd + 'Hand'); palm[sd] = p(sd + 'Hand') + qr(wh, palmO * [sg, 1, 1]); iS, iU = IX[sd.lower() + 'Shoulder'], IX[sd.lower() + 'UpperArm']; W[:, iS] = slerp(W[:, 3], g(sd + 'Shoulder'), np.full(F, .9)); pos[:, iS] = pos[:, 3] + qr(W[:, 3], OFF[iS]); pos[:, iU] = pos[:, iS] + qr(W[:, iS], OFF[iU])
        S0 = p(sd + 'Arm'); free = pos[:, iU] + (palm[sd] - S0) * .85; T = free.copy(); w = np.zeros(F)
        d = np.linalg.norm(palm[sd] - fc, axis=1); k = smooth(.30, .14, d); o = qr(qi(g('Head')), palm[sd] - fc) * np.array([1.22, 1.12, 1.16]); T = T + (myfc + qr(W[:, 5], o) - T) * k[:, None]; w = np.maximum(w, k)
        c0 = p('Chest') + qr(g('Chest'), np.array([0, .10, .10])); c1 = pos[:, 3] + qr(W[:, 3], np.array([0, .03, .085])); d = np.linalg.norm(palm[sd] - c0, axis=1); k = smooth(.30, .12, d) * (1 - w); T = T + (c1 + qr(W[:, 3], qr(qi(g('Chest')), palm[sd] - c0) * np.array([.88, .95, 1.])) - T) * k[:, None]
        for ls, lg in (('Left', 1), ('Right', -1)):  # a hand on a thigh or a knee
            a0, b0 = p(ls + 'Leg'), p(ls + 'Shin'); ab = b0 - a0; t = np.clip(((palm[sd] - a0) * ab).sum(1) / (ab * ab).sum(1), 0, 1); q0 = a0 + ab * t[:, None]; d = np.linalg.norm(palm[sd] - q0, axis=1); wt[(sd, ls)] = (t, qr(qi(g(ls + 'Leg')), palm[sd] - q0), smooth(.24, .13, d) * (1 - w))
        ours[sd] = T
    d = np.linalg.norm(palm['Left'] - palm['Right'], axis=1); k = smooth(.26, .12, d)[:, None]; m0 = (palm['Left'] + palm['Right']) / 2; m1 = (ours['Left'] + ours['Right']) / 2
    for sd in ('Left', 'Right'): ours[sd] = ours[sd] + (m1 + (palm[sd] - m0) - ours[sd]) * k
    # ---- the legs: the ball of the foot goes where it went
    for sd, sg in (('left', 1), ('right', -1)):
        N = sd.capitalize(); iU, iL, iF, iT = (IX[sd + n] for n in ('UpperLeg', 'LowerLeg', 'Foot', 'Toes')); wf = g(N + 'Foot'); ball = p(N + 'ToeBase') * s; ball[:, 1] = p(N + 'ToeBase')[:, 1] + (P0[iT][1] - .016); up = qr(wf, Y)[:, 1]; H = ball - qr(wf, OFF[iT]); S = pos[:, 0] + qr(W[:, 0], OFF[iU]); a, b = np.linalg.norm(OFF[iL]), np.linalg.norm(OFF[iF]); v = H - S; L = np.linalg.norm(v, axis=1, keepdims=True); n = v / np.maximum(L, 1e-6); L = np.clip(L, abs(a - b) + .05, (a + b) * .9985); H = S + n * L
        S0, K0, H0 = p(N + 'Leg'), p(N + 'Shin'), p(N + 'Foot'); n0 = nrm(H0 - S0); pe = K0 - S0; pe = pe - n0 * (pe * n0).sum(1, keepdims=True); amt = np.linalg.norm(pe, axis=1, keepdims=True); hinge = np.cross(n0, qr(g(N + 'Shin'), X)); pole = pe / np.maximum(amt, 1e-4) * smooth(.02, .07, amt) + nrm(hinge) * (1 - smooth(.02, .07, amt)); pl = nrm(pole - n * (pole * n).sum(1, keepdims=True))
        ca = (a * a + L * L - b * b) / (2 * a * L); K = S + n * a * ca + pl * a * np.sqrt(np.maximum(1 - ca ** 2, 0)); u = nrm(K - S); f = nrm(H - K); ax = nrm(np.cross(u, pl)); u0, g0 = nrm(OFF[iL]), nrm(OFF[iF]); r0 = nrm(np.cross(-Y, Z)); W[:, iU] = align(u0, r0, u, ax); W[:, iL] = align(g0, r0, f, ax); W[:, iF] = wf; W[:, iT] = g(N + 'ToeBase'); pos[:, iU], pos[:, iL], pos[:, iF] = S, K, H; pos[:, iT] = H + qr(wf, OFF[iT])
    for sd in ('Left', 'Right'):
        for ls in ('Left', 'Right'): t, o, k = wt[(sd, ls)]; a, b = pos[:, IX[ls.lower() + 'UpperLeg']], pos[:, IX[ls.lower() + 'LowerLeg']]; q0 = a + (b - a) * t[:, None]; ours[sd] = ours[sd] + (q0 + qr(W[:, IX[ls.lower() + 'UpperLeg']], o * 1.05) - ours[sd]) * k[:, None]
        gy = palm[sd][:, 1]; k = smooth(.22, .08, gy); r = smooth(4, 22, up); ours[sd][:, 1] += (gy + .012 - ours[sd][:, 1]) * k * (1 - r)
        if bow:  # raised from the floor: a hand that lay there now lies in the lap, and none goes through a leg
            a, b = pos[:, IX[sd.lower() + 'UpperLeg']], pos[:, IX[sd.lower() + 'LowerLeg']]; c = (pos[:, IX['leftLowerLeg']] + pos[:, IX['rightLowerLeg']]) / 2; lap = a + (b - a) * .58 + (c - b) * .22 + np.array([0, .085, 0]); ours[sd] = ours[sd] + (lap - ours[sd]) * (smooth(.34, .14, gy) * r)[:, None]
            for ls in ('left', 'right'): a, b = pos[:, IX[ls + 'UpperLeg']], pos[:, IX[ls + 'LowerLeg']]; ab = b - a; t = np.clip(((ours[sd] - a) * ab).sum(1) / (ab * ab).sum(1), 0, 1); o = ours[sd] - a - ab * t[:, None]; l = np.linalg.norm(o, axis=1, keepdims=True); ours[sd] = ours[sd] + o / np.maximum(l, 1e-4) * np.maximum(0, .078 - l) * smooth(2, 12, up)[:, None]
            ours[sd] = soften(ours[sd], 1.)
    for sd, sg in (('left', 1), ('right', -1)):
        N = sd.capitalize(); iS, iU, iL, iH = (IX[sd + n] for n in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand')); X0 = X * sg; wh = g(N + 'Hand'); tp = ours[N] - qr(wh, palmO * [sg, 1, 1]); S = pos[:, iU]; a, b = np.linalg.norm(OFF[iL]), np.linalg.norm(OFF[iH]); v = tp - S; L = np.linalg.norm(v, axis=1, keepdims=True); n = v / np.maximum(L, 1e-6); L0 = L; L = np.clip(L, abs(a - b) + .05, (a + b) * .995); H = S + n * L
        S0, E0, H0 = p(N + 'Arm'), p(N + 'ForeArm'), p(N + 'Hand'); n0 = nrm(H0 - S0); pe = E0 - S0; pe = pe - n0 * (pe * n0).sum(1, keepdims=True); amt = np.linalg.norm(pe, axis=1, keepdims=True); back = -qr(g(N + 'ForeArm'), Z); k = smooth(.015, .06, amt); pole = pe / np.maximum(amt, 1e-4) * k + back * (1 - k); pl = nrm(pole - n * (pole * n).sum(1, keepdims=True))
        ca = (a * a + L * L - b * b) / (2 * a * L); E = S + n * a * ca + pl * a * np.sqrt(np.maximum(1 - ca ** 2, 0)); u = nrm(E - S); f = nrm(H - E); ax = nrm(np.cross(u, pl)); r0 = np.cross(X0, -Z); wu = align(nrm(OFF[iL]), r0, u, ax); wl = align(nrm(OFF[iH]), r0, f, ax)
        r = qm(qi(wl), wh); tw = nrm(np.concatenate([r[:, :1], np.zeros((F, 2)), r[:, 3:]], 1)); tw = np.where(tw[:, 3:] < 0, -tw, tw); wl2 = qm(wl, slerp(I, tw, np.full(F, .55))); W[:, iU], W[:, iL], W[:, iH] = wu, wl2, wh; pos[:, iL], pos[:, iH] = E, H
    Q[:, 0] = W[:, 0]
    for i in range(1, 22): Q[:, i] = qm(qi(W[:, PAR[i]]), W[:, i])
    h = pos[:, 0] - HIP
    if not keep_xz: h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    else: h[:, [0, 2]] -= h[0, [0, 2]]
    c = np.asarray(curl, float); c = np.tile(c, (F, 1)) if c.ndim == 1 else c; o = dict(q=nrm(cont(Q)), p=h, curl=c, fps=fps, loop=loop, dur=(F - 1) / fps)
    if loop: o = close(o)
    return o


def close(c, m=10):
    """The end runs into the beginning."""
    q, p = c['q'].copy(), c['p'].copy(); F = len(q); m = min(m, F // 3); u = smooth(0, 1, (np.arange(m) + 1) / m); q[-m:] = slerp(q[-m:], np.broadcast_to(q[0], q[-m:].shape), np.repeat(u[:, None], 22, 1)); p[-m:] = p[-m:] * (1 - u[:, None]) + p[0] * u[:, None]; return {**c, 'q': nrm(cont(q)), 'p': p, 'loop': True}


if __name__ == '__main__':
    import clips  # noqa
