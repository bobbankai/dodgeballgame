"""What False Dawn and Nadir share: sculpting helpers, a performance evaluator for things with no legs (everything is a
curve with weight, solved for all frames at once and simulated at 120 Hz), a motion check, and a compact GLB export.
Blender's axes: x to the giant's left, -y ahead, z up. The game sees (x, z, -y)."""
import struct
from giant import *

FPS, SUB = 30, 4; DT = 1 / (FPS * SUB)
pi, sin, cos = math.pi, math.sin, math.cos

# ── sculpting ─────────────────────────────────────────────────────────────────────────────────────────────────────
def prof(*pts):
    """smooth y(x) through (x, y) pairs"""
    xs, ys = zip(*sorted(pts)); ev = sdf.curve(xs, ys); return lambda x: ev(np.asarray(x, float))[0]
def loft(a, zt, zb, p, q, y0, y1):
    """a hull: at each y a section between zb and zt, half as wide as a(y) at the bottom, closing to a keel at the top.
    p, q shape the flank: 1, 1 is a tent, 2, 2 an ellipse"""
    def f(P):
        y = np.clip(P[:, 1], y0, y1); A, T, B = a(y), zt(y), zb(y); H = np.maximum(T - B, 0.05); s = np.clip((P[:, 2] - B) / H, 0, 1); pp, qq = p(y), q(y)
        w = A * np.maximum(1 - s ** pp, 0) ** (1 / qq); ds = 0.02; w2 = A * np.maximum(1 - np.clip(s + ds, 0, 1) ** pp, 0) ** (1 / qq); dw = np.clip((w2 - w) / (ds * H), -6, 6); side = (np.abs(P[:, 0]) - w) / np.sqrt(1 + dw * dw)
        over = np.hypot(np.abs(P[:, 0]), np.maximum(P[:, 2] - T, 0)); d = np.where(P[:, 2] > T, over, side); d = np.maximum(d, B - P[:, 2]); return np.maximum(d, np.abs(P[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2)
    return f
def near(f, lo, hi, pad=2.0):
    """only pay for a shape near its box"""
    lo, hi = V(lo), V(hi)
    def g(P):
        d = np.max(np.maximum(lo - P, P - hi), axis=1); out = np.maximum(d, 0) + pad; m = d < pad
        if m.any(): out[m] = f(P[m])
        return out
    return g
def boxed(pts, radii, k=0.0, pad=2.0):
    pts = [V(p) for p in pts]; r = max(radii); return near(tube(pts, radii, k), np.min(pts, 0) - r, np.max(pts, 0) + r, pad)
def smooth_path(pts, n, it=0):
    """n points along a smooth curve through pts (centripetal Catmull-Rom), evenly spaced"""
    P = np.array(pts, float)
    if len(P) == 2: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, n)[:, None]
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1:i + 3]; t0 = 0; t1 = t0 + max(np.linalg.norm(p1 - p0) ** 0.5, 1e-4); t2 = t1 + max(np.linalg.norm(p2 - p1) ** 0.5, 1e-4); t3 = t2 + max(np.linalg.norm(p3 - p2) ** 0.5, 1e-4); t = np.linspace(t1, t2, 25)[:-1, None]
        A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3; B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    C = np.vstack(out + [P[-1:]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); s = np.linspace(0, L[-1], n); return np.stack([np.interp(s, L, C[:, k]) for k in range(3)], 1)
def data(ob, thin=0.0, inner=0.0):
    """what the shaders need to know besides colour: how much light passes through (u), how much of the cold light within shows (v)"""
    me = ob.data; n = len(me.vertices); t = np.broadcast_to(np.asarray(thin, float), (n,)); i = np.broadcast_to(np.asarray(inner, float), (n,))
    for l in list(me.uv_layers): me.uv_layers.remove(l)
    uv = me.uv_layers.new(name='data'); ix = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', ix); a = np.empty(len(ix) * 2, np.float32); a[0::2] = np.clip(t[ix], 0, 1); a[1::2] = 1 - np.clip(i[ix], 0, 1); uv.data.foreach_set('uv', a)
def sheet(name, grid, mat, both=False):
    """a skin stretched over a grid of points (rows, cols, 3)"""
    G = np.asarray(grid, float); r, c = G.shape[:2]; f = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(r - 1) for j in range(c - 1)]; return mesh(name, G.reshape(-1, 3), f, mat)
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def render(path, cam, at, size=(900, 600), lens=35, samples=24, sun=(50, 0, 30), strength=3.0, world=(0.10, 0.12, 0.16), extra=()):
    """a quick look while sculpting: vertex colours under a plain sun"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = 100
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True; bg = sc.world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (*world, 1); bg.inputs[1].default_value = 1
    for m in bpy.data.materials:
        if m.get('vc') or not m.use_nodes: continue
        nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
        if b is None: continue
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.6; m['vc'] = 1
    for o in list(bpy.data.objects):
        if o.name.startswith('_pv'): bpy.data.objects.remove(o)
    l = bpy.data.lights.new('_pvS', 'SUN'); l.energy = strength; l.angle = 0.02; lo = bpy.data.objects.new('_pvS', l); lo.rotation_euler = [math.radians(a) for a in sun]; sc.collection.objects.link(lo)
    c = bpy.data.cameras.new('_pvC'); c.lens = lens; c.clip_end = 2000; co = bpy.data.objects.new('_pvC', c); sc.collection.objects.link(co); d = V(at) - V(cam); co.location = cam; import mathutils; co.rotation_euler = mathutils.Vector(d).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)

# ── frames of reference, for every moment at once: positions (T, 3), rotations (T, 3, 3) ────────────────────────────
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def eye(n): return np.broadcast_to(np.eye(3), (n, 3, 3)).copy()
def _r(a, i, j): c, s = np.cos(a), np.sin(a); R = np.zeros(a.shape + (3, 3)); k = 3 - i - j; R[..., k, k] = 1; R[..., i, i] = c; R[..., j, j] = c; R[..., i, j] = -s; R[..., j, i] = s; return R
def RX(d): return _r(np.radians(d), 1, 2)
def RY(d): return _r(-np.radians(d), 0, 2)
def RZ(d): return _r(np.radians(d), 0, 1)
def PYR(p):
    """(pitch: nose down +, yaw: to its left +, roll) in degrees, (T, 3)"""
    p = np.asarray(p, float); return RZ(p[..., 1]) @ RX(p[..., 0]) @ RY(p[..., 2])
def ap(R, v): return np.einsum('...ij,...j->...i', R, np.asarray(v, float))
def T_(R): return np.swapaxes(R, -1, -2)
def between(a, b):
    """the shortest turn that carries direction a onto b"""
    a, b = unit(a), unit(b); v = np.cross(a, b); c = np.sum(a * b, -1); K = np.zeros(a.shape + (3,)); K[..., 0, 1] = -v[..., 2]; K[..., 0, 2] = v[..., 1]; K[..., 1, 0] = v[..., 2]; K[..., 1, 2] = -v[..., 0]; K[..., 2, 0] = -v[..., 1]; K[..., 2, 1] = v[..., 0]; return np.eye(3) + K + K @ K / np.maximum(1 + c, 1e-4)[..., None, None]
def basis(z, x):
    """rotation whose z is `z` and whose x is as near `x` as it can be"""
    z = unit(z); x = unit(x - z * np.sum(x * z, -1, keepdims=True)); return np.stack([x, np.cross(z, x), z], -1)
def quats(R):
    """(T, 3, 3) -> (T, 4) w x y z, continuous"""
    m = R; t = np.stack([1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2]], 1); k = np.argmax(t, 1); s = 0.5 / np.sqrt(np.maximum(t[np.arange(len(k)), k], 1e-12)); a, b, c = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]; d, e, f = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]; big = t[np.arange(len(k)), k]
    cand = np.stack([np.stack([big, a, b, c], 1), np.stack([a, big, d, e], 1), np.stack([b, d, big, f], 1), np.stack([c, e, f, big], 1)], 1); q = cand[np.arange(len(k)), k] * s[:, None]; q /= np.linalg.norm(q, axis=1, keepdims=True); sg = np.sign(np.sum(q[1:] * q[:-1], 1)); sg[sg == 0] = 1; q[1:] *= np.cumprod(sg)[:, None]; return q
def slerpv(R0, R1, w):
    """from R0 to R1 by w (T,)"""
    D = T_(R0) @ R1; q = quats(D); q *= np.where(q[:, :1] < 0, -1, 1); a = 2 * np.arccos(np.clip(q[:, 0], -1, 1)); ax = unit(q[:, 1:] + 1e-12); return R0 @ axis(ax, a * w)
def axis(u, a):
    c, s = np.cos(a), np.sin(a); K = np.zeros(u.shape + (3,)); K[..., 0, 1] = -u[..., 2]; K[..., 0, 2] = u[..., 1]; K[..., 1, 0] = u[..., 2]; K[..., 1, 2] = -u[..., 0]; K[..., 2, 0] = -u[..., 1]; K[..., 2, 1] = u[..., 0]; return np.eye(3) + s[..., None, None] * K + (1 - c)[..., None, None] * (K @ K)

# ── performance: keys that flow through each other ─────────────────────────────────────────────────────────────────
class Perf:
    """key(t, how, channel=value...): a key mentions only what changes. The curve runs through the keys without stopping
    ('auto'), rests on them ('stop'), strikes them at speed ('hit': arrives fast, then is stopped by what it hit), or
    leaves them reluctantly ('coil')."""
    def __init__(s, dur, loop=False): s.dur, s.loop, s.k, s.fn, s.ev = dur, loop, {}, {}, []
    def key(s, t, how='auto', /, **ch):
        for c, v in ch.items(): s.k.setdefault(c, []).append((float(t), np.atleast_1d(np.array(v, float)), how))
        return s
    def add(s, **fn):
        """extra movement: channel=f(T) -> (T, n)"""
        for c, f in fn.items(): s.fn.setdefault(c, []).append(f)
        return s
    def event(s, *ev): s.ev += [[round(float(t), 3), n] for t, n in ev]; return s
    def curve(s, c, T, default):
        K = sorted(s.k.get(c, []), key=lambda k: k[0]); d = np.atleast_1d(np.array(default, float))
        if not K: out = np.tile(d, (len(T), 1))
        elif len(K) == 1 and not s.loop: out = np.tile(K[0][1], (len(T), 1))
        else:
            t = np.array([k[0] for k in K]); x = np.array([np.broadcast_to(k[1], d.shape) for k in K]); how = [k[2] for k in K]
            if s.loop:
                if t[-1] - t[0] > s.dur - 1e-6: t, x, how = t[:-1], x[:-1], how[:-1]
                n = len(t); t = np.concatenate([t - s.dur, t, t + s.dur]); x = np.concatenate([x, x, x]); how = how * 3; u = np.mod(T, s.dur)
            else: u = np.clip(T, t[0], t[-1])
            if len(t) == 1: out = np.tile(x[0], (len(T), 1))
            else:
                h = np.maximum(np.diff(t), 1e-6)[:, None]; g = np.diff(x, axis=0) / h; m = np.zeros_like(x); w0, w1 = h[1:], h[:-1]; mid = (g[:-1] * w0 + g[1:] * w1) / (w0 + w1); mono = np.where(g[:-1] * g[1:] > 0, mid, 0); lim = 2.6 * np.minimum(np.abs(g[:-1]), np.abs(g[1:])); m[1:-1] = np.clip(mono, -lim, lim); mi, mo = m.copy(), m.copy()
                for i, k in enumerate(how):
                    if k == 'stop': mi[i] = mo[i] = 0
                    elif k == 'hit': mi[i] = g[i - 1] * 2.7 if i else 0; mo[i] = 0
                    elif k == 'coil': mo[i] = 0
                i = np.clip(np.searchsorted(t, u, 'right') - 1, 0, len(t) - 2); q = ((u - t[i]) / h[i, 0])[:, None]; q2, q3 = q * q, q * q * q; out = (2 * q3 - 3 * q2 + 1) * x[i] + (q3 - 2 * q2 + q) * h[i] * mo[i] + (3 * q2 - 2 * q3) * x[i + 1] + (q3 - q2) * h[i] * mi[i + 1]
        for f in s.fn.get(c, []): out = out + np.asarray(f(T), float).reshape(len(T), -1)
        return out
class Clock:
    """the moments a clip is worked out at: a run-up first, so nothing starts from a dead stop, then the clip itself"""
    def __init__(s, tr): s.tr = tr; s.pre = (tr.dur * max(1, math.ceil(4 / tr.dur)) if tr.loop else 1.0); n0 = int(round(s.pre * FPS)) * SUB; n = int(round(tr.dur * FPS)) * SUB; s.T = (np.arange(n0 + n + 1) - n0) * DT; s.i0, s.n = n0, n
    def cut(s, x): return x[s.i0::SUB]
def follow(x, f=1.2, z=0.5, r=1.0, dt=DT):
    """second-order follow: f how quick (Hz), z how damped (under 1 overshoots), r how eager"""
    x = np.asarray(x, float); k1, k2, k3 = z / (pi * f), 1 / (2 * pi * f) ** 2, r * z / (2 * pi * f); k2 = max(k2, dt * dt / 4 + dt * k1 / 2, dt * k1); y, v, out, prev = x[0].copy(), np.zeros_like(x[0]), np.empty_like(x), x[0]
    for i in range(len(x)): xd = (x[i] - prev) / dt; prev = x[i]; y = y + dt * v; v = v + dt * (x[i] + k3 * xd - y - k1 * v) / k2; out[i] = y
    return out
def lag(x, s):
    """the same movement, s seconds later"""
    n = int(round(s / DT)); return x if n <= 0 else np.concatenate([np.repeat(x[:1], n, 0), x[:-n]])
def vel(x): return np.gradient(x, DT, axis=0)
def low(x, f=1.0):
    """critically damped smoothing"""
    return follow(x, f, 1.0, 0.0)
def drift(T, dur, loop, seed, amp, f=0.25, n=3):
    """slow wandering that never repeats (or repeats exactly, in a loop)"""
    r = np.random.default_rng(seed); amp = np.atleast_1d(np.array(amp, float)); out = np.zeros((len(T), len(amp)))
    for k in range(n):
        for c in range(len(amp)): w = f * (0.6 + 0.8 * r.random()) * (1 + k * 0.9); w = max(1, round(w * dur)) / dur if loop else w; out[:, c] += amp[c] / (1 + k * 0.8) * np.sin(2 * pi * w * T + r.uniform(0, 6.283))
    return out / 1.5

# ── curves with weight ────────────────────────────────────────────────────────────────────────────────────────────
def bez(P0, P1, P2, P3, u):
    u = u[None, :, None]; a = 1 - u; return a ** 3 * P0[:, None] + 3 * a * a * u * P1[:, None] + 3 * a * u * u * P2[:, None] + u ** 3 * P3[:, None]
def along(C, s):
    """points at distances s (k,) along curves C (T, m, 3); past the end they carry straight on"""
    d = np.linalg.norm(np.diff(C, axis=1), axis=2); L = np.concatenate([np.zeros((len(C), 1)), np.cumsum(d, 1)], 1); out = np.empty((len(C), len(s), 3)); e = unit(C[:, -1] - C[:, -2]); T = len(C)
    for j, q in enumerate(s):
        i = np.clip(np.sum(L <= q, 1) - 1, 0, C.shape[1] - 2); r = np.arange(T); u = (q - L[r, i]) / np.maximum(d[r, i], 1e-9); p = C[r, i] + (C[r, i + 1] - C[r, i]) * u[:, None]; o = q > L[:, -1]; out[:, j] = np.where(o[:, None], C[:, -1] + e * (q - L[:, -1])[:, None], p)
    return out
def length(C): return np.sum(np.linalg.norm(np.diff(C, axis=1), axis=2), 1)
def rod(A, da, B, db, L, m=33, lo=0.05, hi=6.0, k=1.0):
    """a rod of length L from A (leaving along da) to B (arriving along db): the slack goes into the bend. (T, m, 3)"""
    u = np.linspace(0, 1, m); a = np.full(len(A), lo); b = np.full(len(A), hi); D = np.linalg.norm(B - A, axis=1)
    for _ in range(26): c = (a + b) / 2; g = (c * D)[:, None]; W = length(bez(A, A + da * g, B - db * g * k, B, u)); s = W < L; a = np.where(s, c, a); b = np.where(s, b, c)
    g = ((a + b) / 2 * D)[:, None]; return bez(A, A + da * g, B - db * g * k, B, u)
def frames(P, x0, x1, back=False):
    """orientations for a run of points (T, k, 3): z along each segment, x carried from x0 to x1 without twisting on the way"""
    k = P.shape[1] - 1; out = []
    for j in range(k): w = j / max(k - 1, 1); out.append(basis(P[:, j + 1] - P[:, j], x0 * (1 - w) + x1 * w))
    return out
class Jiggle:
    """bones that trail behind what carries them. Each link is a weight on a spring: f Hz, z damping, water: how much the
    air or water holds it back"""
    def __init__(s, f=1.4, z=0.35, water=0.0, limit=50, grav=0.0): s.f, s.z, s.water, s.limit, s.grav = f, z, water, math.radians(limit), grav
    def run(s, X, R, tip, push=None):
        """X (T, 3) joint, R (T, 3, 3) where the clip wants the bone, tip: rest vector to the next joint. -> R as it really moves"""
        tip = V(tip); L = np.linalg.norm(tip); want = X + ap(R, tip); n = len(X); p = want[0].copy(); v = np.zeros(3); w = 2 * pi * s.f; out = np.empty((n, 3)); wv = vel(want); g = V((0, 0, -9.8 * s.grav)); cl = math.tan(s.limit)
        for i in range(n):
            a = w * w * (want[i] - p) - 2 * s.z * w * (v - wv[i] * (1 - s.water)) + g
            if push is not None: a = a + push[i]
            v = v + a * DT; p = p + v * DT; d = p - X[i]; q = d / max(math.sqrt(d @ d), 1e-9); t = (want[i] - X[i]) / L; c = q @ t
            if c < math.cos(s.limit): o = q - t * c; q = t * math.cos(s.limit) + o / max(math.sqrt(o @ o), 1e-9) * math.sin(s.limit)
            np_ = X[i] + q * L; v = v + (np_ - p) * 0.0; v = v - q * (v @ q) + q * (wv[i] @ q); p = np_; out[i] = q
        return between(unit(want - X), out) @ R

# ── from poses to clips ───────────────────────────────────────────────────────────────────────────────────────────
class Stagehand:
    """holds the skeleton, collects each bone's global rotation and position, and writes the clip"""
    def __init__(s, ob): s.ob = ob; s.rest = {k: (p, V(q)) for k, (p, q) in json.loads(ob['rest']).items()}; s.order = json.loads(ob['order']); s.report = []; s.clips = {}
    def p(s, b): return s.rest[b][1]
    def begin(s, tr): s.tr = tr; s.ck = Clock(tr); s.T = s.ck.T; s.R = {'root': eye(len(s.T))}; s.X = {'root': np.zeros((len(s.T), 3))}; s.moved = set(); return s.T
    def ch(s, c, default): return s.tr.curve(c, s.T, default)
    def child(s, b, local=None, world=None, at=None):
        """place a bone: by a turn relative to its parent, or a turn in the world; `at` moves its joint as well"""
        par, q = s.rest[b]; base = s.X[par] + ap(s.R[par], q - s.p(par)); s.X[b] = base if at is None else at; s.R[b] = world if world is not None else s.R[par] if local is None else s.R[par] @ local
        if at is not None: s.moved.add(b)
    def local(s, b): par = s.rest[b][0]; return T_(s.R[par]) @ s.R[b]
    def loc(s, b): par, q = s.rest[b]; return ap(T_(s.R[par]), s.X[b] - s.X[par]) - (q - s.p(par))
    def finish(s, name, checks=(), still=(), write=True):
        ck, tr = s.ck, s.tr; fr = {}; n = ck.n // SUB + 1
        for b in s.order:
            if b not in s.R or s.rest[b][0] is None: continue
            q = quats(ck.cut(s.local(b))); l = ck.cut(s.loc(b)) if b in s.moved else None
            if tr.loop: w = smooth01(0.72, 1.0, np.linspace(0, 1, n))[:, None]; e = q[0] if q[0] @ q[-1] > 0 else -q[0]; q = q + (e - q[-1]) * w; q /= np.linalg.norm(q, axis=1, keepdims=True); l = None if l is None else l + (l[0] - l[-1]) * w
            fr[b] = (q, l)
        s.report.append(measure(s, name, tr, fr, checks, still)); s.clips[name] = fr
        if write: write_action(s, name, fr, FPS, tr.loop)
        return fr
def world_of(s, fr):
    """positions and rotations of every bone from what was written"""
    n = len(next(iter(fr.values()))[0]); R, X = {'root': eye(n)}, {'root': np.zeros((n, 3))}
    for b in s.order:
        par, q = s.rest[b]
        if par is None: continue
        o = q - s.p(par); l = fr[b][1] if b in fr else None; X[b] = X[par] + ap(R[par], o + (0 if l is None else l)); R[b] = R[par] @ qmat(fr[b][0]) if b in fr else R[par]
    return R, X
def qmat(q): w, x, y, z = q.T; return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], -1), np.stack([2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], -1), np.stack([2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], -1)], -2)
HITS = ('slam', 'crash', 'splash', 'clap', 'snap', 'recoil')
def measure(s, name, tr, fr, checks, still):
    """pops (angular acceleration out of keeping with its neighbours), seams, and anything that freezes"""
    R, X = world_of(s, fr); d = 1 / FPS; bad = []; hits = [t for t, n in tr.ev if n.startswith(HITS)]; n = len(next(iter(fr.values()))[0]); tt = np.arange(n) * d; calm = np.ones(n, bool)
    for h in hits: calm &= np.abs(tt - h) > 0.20
    worst = (0, '', 0); fast = 0
    for b in fr:
        dq = T_(R[b][:-1]) @ R[b][1:]; w = np.stack([dq[:, 2, 1] - dq[:, 1, 2], dq[:, 0, 2] - dq[:, 2, 0], dq[:, 1, 0] - dq[:, 0, 1]], 1) / 2 / d
        if tr.loop: w = np.concatenate([w, w[:3]])
        a = np.linalg.norm(np.diff(w, axis=0), axis=1) / d; j = np.linalg.norm(np.diff(w, 2, axis=0), axis=1) / d / d; c = calm[np.minimum(np.arange(len(a)) + 1, n - 1)]; fast = max(fast, float(np.max(np.linalg.norm(w, axis=1))))
        if (a * c).max() > worst[0]: i = int((a * c).argmax()); worst = (float(a[i]), b, round((i + 1) * d, 2))
    froz = 0; run = 0; where = 0
    for i in range(n - 1):
        mv = max(np.linalg.norm(X[b][i + 1] - X[b][i]) for b in checks) / d if checks else 1; run = run + 1 if mv < 0.12 else 0
        if run * d > froz: froz = run * d; where = (i - run) * d
    slide = 0
    for b, a, e in still: ia, ie = int(a * FPS), int(e * FPS); q = X[b][ia:ie + 1]; slide = max(slide, float(np.linalg.norm(q - q.mean(0), axis=1).max()))
    seam = max(float(np.linalg.norm(X[b][0] - X[b][-1])) for b in fr) if tr.loop else 0
    if worst[0] > LIMIT: bad.append(f'jerk {worst[0]:.0f} rad/s2 at {worst[2]}s in {worst[1]}')
    if froz > 0.4: bad.append(f'frozen {froz:.2f}s from {where:.2f}')
    if seam > 0.02: bad.append(f'seam {seam:.2f}m')
    if slide > 0.05: bad.append(f'slides {slide:.2f}m')
    return f"{'!' if bad else ' '} {name:12s} {tr.dur:5.1f}s  top {fast:4.1f} rad/s  accel {worst[0]:5.1f} ({worst[1]} {worst[2]}s)  still {froz:.2f}s  " + '; '.join(bad)
LIMIT = 16.0

# ── export ────────────────────────────────────────────────────────────────────────────────────────────────────────
def keep(rig, info):
    """what the animation script needs to find again in the .blend"""
    rig.ob['rest'] = json.dumps({k: [v['parent'], [float(x) for x in v['p']]] for k, v in rig.b.items()}); rig.ob['order'] = json.dumps(rig.order); rig.ob['info'] = json.dumps(info)
def ship(path, info):
    """GLB with the data channel, then packed: directions and turns as small integers, one clock per clip"""
    bpy.context.scene.render.fps = FPS
    for o in bpy.context.scene.objects:
        if o.type == 'ARMATURE': o['info'] = json.dumps(info); [o.pop(k, None) for k in ('rest', 'order', 'legs')]
    raw = path.replace('.glb', '_raw.glb'); kw = dict(filepath=raw, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_extras=True, export_yup=True, export_skins=True, export_all_influences=False, export_normals=True, export_texcoords=True, export_materials='EXPORT', export_def_bones=False)
    ok = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); a = os.path.getsize(raw); pack(raw, path); os.remove(raw); log('wrote', path, f'{a // 1024} -> {os.path.getsize(path) // 1024} KB')
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def pack(src, dst):
    b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + jl]); B = b[20 + jl + 8:]; bv = J['bufferViews']; acc = J['accessors']
    def read(i): a = acc[i]; v = bv[a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = COMP[a['componentType']]; k = NUM[a['type']]; st = v.get('byteStride') or k * np.dtype(t).itemsize; n = a['count']; return np.frombuffer(B, np.uint8, count=(n - 1) * st + k * np.dtype(t).itemsize, offset=o) if False else np.lib.stride_tricks.as_strided(np.frombuffer(B, np.uint8, offset=o), (n, k * np.dtype(t).itemsize), (st, 1)).copy().reshape(-1).view(t).reshape(n, k)
    out, views, A2, same = bytearray(), [], [], {}
    def put(arr, typ, comp, norm=False, target=None, mm=None, stride=None):
        while len(out) % 4: out.append(0)
        raw = arr.tobytes(); key = (raw, typ, comp, norm)
        if key in same: return same[key]
        v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw))
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        out.extend(raw); views.append(v); a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr), type=typ)
        if norm: a['normalized'] = True
        if mm is not None: a['min'], a['max'] = mm
        A2.append(a); same[key] = len(A2) - 1; return same[key]
    pad4 = lambda q, n: np.concatenate([q, np.zeros((len(q), n), q.dtype)], 1)
    for m in J.get('meshes', []):
        for p in m['primitives']:
            at = p['attributes']; new = {}
            for k, i in at.items():
                x = read(i); norm_in = acc[i].get('normalized')
                if k == 'POSITION': x = x.astype(np.float32); new[k] = put(x, 'VEC3', 5126, target=34962, mm=(x.min(0).tolist(), x.max(0).tolist()))
                elif k == 'NORMAL': new[k] = put(pad4(np.round(np.clip(x, -1, 1) * 127).astype(np.int8), 1), 'VEC3', 5120, True, 34962, stride=4)
                elif k == 'TEXCOORD_0': new[k] = put(np.round(np.clip(x, 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True, 34962)
                elif k == 'COLOR_0': f = x / np.iinfo(x.dtype).max if x.dtype != np.float32 else x; f = f if f.shape[1] == 4 else np.concatenate([f, np.ones((len(f), 1))], 1); new[k] = put(np.round(np.clip(f, 0, 1) * 65535).astype(np.uint16), 'VEC4', 5123, True, 34962)
                elif k == 'JOINTS_0': new[k] = put(x.astype(np.uint8), 'VEC4', 5121, False, 34962)
                elif k == 'WEIGHTS_0':
                    w = x / np.maximum(x.sum(1, keepdims=True), 1e-9) * 255; q = np.floor(w); r = (255 - q.sum(1)).astype(int); o = np.argsort(-(w - q), 1); add = np.arange(4)[None] < r[:, None]; qq = np.take_along_axis(q, o, 1) + add; q2 = np.empty_like(q); np.put_along_axis(q2, o, qq, 1); new[k] = put(q2.astype(np.uint8), 'VEC4', 5121, True, 34962)
            p['attributes'] = new; ix = read(p['indices'])[:, 0]; big = ix.max() > 65534; p['indices'] = put(ix.astype(np.uint32 if big else np.uint16)[:, None], 'SCALAR', 5125 if big else 5123, target=34963)
    for s in J.get('skins', []):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = put(read(s['inverseBindMatrices']).astype(np.float32), 'MAT4', 5126)
    for an in J.get('animations', []):
        sm = []; ch = []
        for c in an['channels']:
            q = an['samplers'][c['sampler']]; t, v = read(q['input']).astype(np.float32), read(q['output']).astype(np.float32); path = c['target']['path']
            if path == 'scale' and np.abs(v - 1).max() < 1e-4: continue
            it = put(t, 'SCALAR', 5126, mm=(t.min(0).tolist(), t.max(0).tolist())); ot = put(np.round(np.clip(v, -1, 1) * 32767).astype(np.int16), 'VEC4', 5122, True) if path == 'rotation' else put(v, NAME[v.shape[1]], 5126); sm.append(dict(input=it, output=ot, interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=c['target']))
        an['samplers'], an['channels'] = sm, ch
    J['accessors'], J['bufferViews'] = A2, views; J['buffers'] = [dict(byteLength=len(out))]; J['extensionsUsed'] = sorted(set(J.get('extensionsUsed', []) + ['KHR_mesh_quantization'])); J['extensionsRequired'] = sorted(set(J.get('extensionsRequired', []) + ['KHR_mesh_quantization'])); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
    with open(dst, 'wb') as f: f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out))
NAME = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}
