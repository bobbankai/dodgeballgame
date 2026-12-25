"""The ground breaking open: a slab of earth shattered into pieces, thrown up by a blow from below or above, simulated as rigid bodies
in Blender (Bullet) at real size (3 m across the middle), and baked so the game can play it on the graphics card.
  blender -b --factory-startup -P rupture.py -- public/fx/rupture.bin - 9   (the seed changes the throw, not the pieces; some throws jam and fire a piece away: it says 'wild')
File: 'RUPT', then uint32 vertices, indices, pieces, frames, fps; then float32 position(3) normal(3) for every vertex, float32
[piece, inner] for every vertex (inner: 0 the old surface, 1 torn stone), float32 home(3) for every piece, uint32 indices, float32
[x y z, qx qy qz qw] for every frame and piece. Units: 1 = the radius. Axes are the game's (y up)."""
import bpy, sys, math, struct
import numpy as np
from mathutils import Quaternion, Vector
args = sys.argv[sys.argv.index('--') + 1:]; out = args[0]; rng = np.random.default_rng(19); R = 3.0; N = 60; FPS = 60; T = 2.3
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.fps = FPS; sc.frame_start = 1; sc.frame_end = int(T * FPS) + 2
# ── cells ──
pts = []
while len(pts) < N:
    r = rng.uniform(0, 1) ** 0.60 * 0.97; a = rng.uniform(0, math.tau); p = np.array([r * math.cos(a), r * math.sin(a)])
    if all(np.linalg.norm(p - q) > 0.085 + 0.095 * r for q in pts): pts.append(p)
rim = [np.array([math.cos(k * math.tau / 34), math.sin(k * math.tau / 34)]) * rng.uniform(0.90, 1.08) for k in range(34)]
def clip(poly, n, d):  # keep dot(n, p) <= d
    o = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; da, db = np.dot(n, a) - d, np.dot(n, b) - d
        if da <= 0: o.append(a)
        if da * db < 0: o.append(a + (b - a) * (da / (da - db)))
    return o
def tidy(poly, eps=0.02):
    o = []
    for p in poly:
        if not o or np.linalg.norm(p - o[-1]) > eps: o.append(p)
    if len(o) > 3 and np.linalg.norm(o[0] - o[-1]) <= eps: o.pop()
    return o
cells = []
for i, p in enumerate(pts):
    poly = rim
    for j, q in enumerate(pts):
        if i != j and np.linalg.norm(p - q) < 1.2: n = q - p; n = n / np.linalg.norm(n); poly = clip(poly, n, np.dot(n, (p + q) / 2) - 0.004)
        if len(poly) < 3: break
    poly = tidy(poly)
    if len(poly) >= 3: cells.append(poly)
print('pieces', len(cells))
# ── pieces: a worn top, shoulders, torn sides, a smaller underside ──
P, NN, PI, IX, homes, obs = [], [], [], [], [], []
def quad(vs, piece, inner):
    vs = [np.array(v) for v in vs]; n = np.cross(vs[1] - vs[0], vs[2] - vs[0]); l = np.linalg.norm(n); n = n / l if l > 1e-9 else np.array([0, 0, 1.]); b = len(P)
    for v in vs: P.append(v); NN.append(n); PI.append((piece, inner))
    for k in range(1, len(vs) - 1): IX.extend([b, b + k, b + k + 1])
for i, poly in enumerate(cells):
    A = np.array(poly); c = A.mean(0); r = np.linalg.norm(c); th = 0.10 + 0.10 * (1 - r) + rng.uniform(0, 0.05); m = len(A); J = lambda k: rng.uniform(-k, k, (m, 1))
    rings = [np.c_[c + (A - c) * 0.90, np.full(m, 0.010) + rng.uniform(-.004, .006, m)], np.c_[c + (A - c) * (1 + J(0.0)), np.full(m, -0.016)], np.c_[c + (A - c) * (0.93 + J(0.07)), -th * (0.5 + J(0.12)[:, 0])], np.c_[c + (A - c) * (0.58 + J(0.12)), -th * (1 + J(0.14)[:, 0])]]
    home = np.array([c[0], c[1], -th * 0.42]); homes.append(home); rings = [q - home for q in rings]
    quad(list(rings[0]), i, 0)
    for a in range(3):
        for k in range(m): l = (k + 1) % m; quad([rings[a][k], rings[a + 1][k], rings[a + 1][l], rings[a][l]], i, 0.0 if a == 0 else 1.0)
    quad(list(rings[3][::-1]), i, 1)
    me = bpy.data.meshes.new(f'p{i}'); V = np.concatenate(rings) * R; F = [list(range(m))] + [[a * m + k, (a + 1) * m + k, (a + 1) * m + (k + 1) % m, a * m + (k + 1) % m] for a in range(3) for k in range(m)] + [list(range(3 * m, 4 * m))[::-1]]; me.from_pydata([tuple(v) for v in V], [], F); me.update(); o = bpy.data.objects.new(f'p{i}', me); sc.collection.objects.link(o); o.location = Vector(home * R); o.rotation_mode = 'QUATERNION'; obs.append((o, home, r, th, A))
# ── the throw ──
seed = int(args[2]) if len(args) > 2 else 1; rng = np.random.default_rng(seed)
bpy.ops.rigidbody.world_add(); W = sc.rigidbody_world; W.substeps_per_frame = 12; W.solver_iterations = 30; W.point_cache.frame_start = 1; W.point_cache.frame_end = sc.frame_end
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.055 * R)); fl = bpy.context.object; bpy.ops.rigidbody.object_add(type='PASSIVE'); fl.rigid_body.friction = 0.9; fl.rigid_body.restitution = 0.12
G = 9.8; K = {}  # every piece's planned path: t -> place, turn
def plan(i, thrown, lift=1.0):
    o, home, r, th, A = obs[i]; rg = np.random.default_rng(seed * 1000 + i); d = home[:2] / max(r, 1e-6); dv = Vector((d[0], d[1], 0)); L0 = Vector(home * R); wait = r * R / 14; area = 0.5 * abs(sum(A[k][0] * A[(k + 1) % len(A)][1] - A[(k + 1) % len(A)][0] * A[k][1] for k in range(len(A))))
    if thrown:  # hardest in the middle
        k = max(0.25, 1 - r * 1.15); vz = min(8.6, (3.0 + 4.6 * k) * rg.uniform(0.72, 1.18) * lift); vr = (1.1 + 1.5 * r + rg.uniform(0, 1.1)); v = dv * vr + Vector((*rg.uniform(-.5, .5, 2), vz)); ax = Vector((-d[1], d[0], 0)) * rg.uniform(0.5, 1) + Vector(rg.uniform(-.5, .5, 3)); ax.normalize(); w = rg.uniform(1.6, 5.2) / (0.7 + area * 14)
        def path(t): s = max(0, t - wait); return L0 + v * s - Vector((0, 0, G * s * s / 2)), Quaternion(ax, w * s)
        return ('thrown', path, area * th, wait, vz)
    # prised up: hinged on its far edge, it jerks up, rocks and stays
    an = math.radians(rg.uniform(16, 44) * (1.25 - 0.55 * r)); hinge = L0 + dv * (max(np.dot(A - home[:2], d)) * R * 0.9) + Vector((0, 0, -th * R * 0.35)); ax = Vector((-d[1], d[0], 0)); tw = Quaternion((0, 0, 1), rg.uniform(-.16, .16)); w0 = rg.uniform(17, 23); z = 0.30; up = rg.uniform(0.01, 0.05) * R
    def path(t): t = max(0, t - wait); s = 1 - math.exp(-z * w0 * t) * (math.cos(w0 * t) + z * math.sin(w0 * t)); q = Quaternion(ax, an * s) @ Quaternion().slerp(tw, min(1, s)); return hinge + q @ (L0 - hinge) + Vector((0, 0, up * s)) + dv * 0.05 * R * s, q
    return ('prised', path, area * th, wait, 0)
lift = [1.0] * len(obs)
for i in range(len(obs)): K[i] = plan(i, obs[i][2] < 0.58 or rng.uniform() < 0.14)
# a thrown piece is let go in the first frame in which it touches nothing: its path is the same, and nothing is shot apart. One that never
# gets clear on the way up is thrown harder, or left standing as a slab if it is far out
k = np.arange(300) + 0.5; ph = np.arccos(1 - 2 * k / 300); an = math.pi * (1 + 5 ** 0.5) * k; DIR = np.c_[np.cos(an) * np.sin(ph), np.sin(an) * np.sin(ph), np.cos(ph)]; VS = [np.array([v.co[:] for v in o.data.vertices]) for o, *_ in obs]
for turn in range(14):
    free, stuck = {}, []
    for f in range(1, 80):
        t = (f - 1) / FPS; W_ = [(lambda lq: VS[i] @ np.array(lq[1].to_matrix()).T + np.array(lq[0]))(K[i][1](t)) for i in range(len(obs))]; s = [w @ DIR.T for w in W_]; lo, hi = np.array([q.min(0) for q in s]) - 0.012, np.array([q.max(0) for q in s]) + 0.012; hit = ((lo[:, None] < hi[None]) & (lo[None] < hi[:, None])).all(2); np.fill_diagonal(hit, False)
        for i in range(len(obs)):
            if K[i][0] == 'thrown' and i not in free and i not in stuck:
                if not hit[i].any() and W_[i][:, 2].min() > -0.055 * R + 0.02: free[i] = f
                elif t > K[i][3] + K[i][4] / G: stuck.append(i)
    if not stuck: break
    for i in stuck:
        if obs[i][2] > 0.42 or lift[i] > 1.6: K[i] = plan(i, False)
        else: lift[i] *= 1.18; K[i] = plan(i, True, lift[i])
print('settled after', turn + 1, 'tries, stuck', len(stuck))
still = [i for i in K if K[i][0] == 'prised']
for i, (o, *_) in enumerate(obs):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.rigidbody.object_add(type='ACTIVE'); b = o.rigid_body; b.collision_shape = 'CONVEX_HULL'; b.use_margin = True; b.collision_margin = 0.004; b.mass = max(0.5, K[i][2] * R ** 3 * 2200); b.friction = 0.85; b.restitution = 0.10; b.linear_damping = 0.02; b.angular_damping = 0.12
    rel = free.get(i)
    for f in range(1, (rel + 4 if rel else sc.frame_end) + 1): o.location, o.rotation_quaternion = K[i][1]((f - 1) / FPS); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_quaternion', frame=f)
    b.kinematic = True
    if rel: b.keyframe_insert('kinematic', frame=1); b.keyframe_insert('kinematic', frame=rel); b.kinematic = False; b.keyframe_insert('kinematic', frame=rel + 1)
# ── bake ──
F = int(T * 30) + 1; D = np.zeros((F, len(obs), 7), np.float32); prev = [None] * len(obs)
for f in range(1, sc.frame_end + 1):
    sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
    if (f - 1) % 2 or (f - 1) // 2 >= F: continue
    for i, (o, *_) in enumerate(obs):
        M = o.evaluated_get(dg).matrix_world; l, q, _s = M.decompose()
        if prev[i] is not None and q.dot(prev[i]) < 0: q = -q
        prev[i] = q.copy(); D[(f - 1) // 2, i] = (l.x / R, l.z / R, -l.y / R, q.x, q.z, -q.y, q.w)
P = np.array(P, np.float32); NN = np.array(NN, np.float32); PI = np.array(PI, np.float32); H = np.array(homes, np.float32); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
with open(out, 'wb') as fo: fo.write(b'RUPT' + struct.pack('<5I', len(P), len(IX), len(obs), F, 30)); [fo.write(np.asarray(a, t).tobytes()) for a, t in ((np.concatenate([sw(P), sw(NN)], 1), '<f4'), (PI, '<f4'), (sw(H), '<f4'), (np.array(IX), '<u4'), (D, '<f4'))]
sp = np.linalg.norm(np.diff(D[:, :, :3], axis=0), axis=2) * 30 * R
for i in np.where(sp.max(0) > 13)[0]: print('wild', i, 'prised' if i in still else 'thrown', 'r', round(obs[i][2], 2), 'first', int(np.argmax(sp[:, i] > 13)), 'rel', free.get(i))
v = np.linalg.norm(np.diff(D[:, :, :3], axis=0), axis=2) * 30 * R; print('verts', len(P), 'tris', len(IX) // 3, 'frames', F, 'prised', len(still), '| top', round(float(D[:, :, 1].max()) * R, 2), 'm | speed at the end', round(float(v[-1].max()), 2), 'm/s | below ground at the end', int((D[-1, :, 1] < -0.02).sum()), '| furthest', round(float(np.linalg.norm(D[-1][:, [0, 2]], axis=1).max()), 2))
