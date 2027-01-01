"""A standing pillar smashed to pieces: a fluted column broken into cells and knocked through as rigid bodies in Blender (Bullet) at real size,
baked so the game can play it on the graphics card (same file as rupture.py, units: metres; it stands at the origin, whatever hits it travels toward -z of the game).
  blender -b --factory-startup -P pillar.py -- public/fx/pillar.bin body 3      (a body flies through it at chest height; the last number is the seed)
  blender -b --factory-startup -P pillar.py -- public/fx/pillar_top.bin top 3   (something huge takes its upper half away)"""
import bpy, bmesh, sys, math, struct
import numpy as np
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]; out, kind = args[0], args[1]; seed = int(args[2]) if len(args) > 2 else 1; rng = np.random.default_rng(7); FPS = 60; T = 2.9; TOP = 4.7; RAD = 0.56
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.fps = FPS; sc.frame_start = 1; sc.frame_end = int(T * FPS) + 2
# ── the column: a square foot, a round shoulder, a fluted shaft that narrows, a top that broke off long ago ──
def ring(z, r, flute, square=0.0, n=30):
    o = []
    for k in range(n):
        a = math.tau * k / n; f = 1 - flute * (0.5 + 0.5 * math.cos(a * 10)) ** 2; x, y = math.cos(a) * r * f, math.sin(a) * r * f
        if square: s = r / max(abs(math.cos(a)), abs(math.sin(a))); x, y = x * (1 - square) + math.cos(a) * s * square, y * (1 - square) + math.sin(a) * s * square
        o.append((x, y, z))
    return o
rows = [ring(0, 0.74, 0, 1), ring(0.32, 0.74, 0, 1), ring(0.35, 0.70, 0, 1), ring(0.36, 0.66, 0), ring(0.46, 0.69, 0), ring(0.56, 0.64, 0), ring(0.60, 0.585, 0)]
for k in range(4): u = k / 3; rows.append(ring(0.68 + (TOP - 0.68) * u, RAD - 0.075 * u ** 1.5, 0.13))
rows[-1] = [(x, y, z - 0.30 * (0.5 + 0.5 * math.sin(math.atan2(y, x) * 1 + 0.8)) - 0.12 * math.sin(math.atan2(y, x) * 5) - rng.uniform(0, 0.07)) for x, y, z in rows[-1]]
bm0 = bmesh.new(); VV = [[bm0.verts.new(p) for p in r] for r in rows]; n = len(rows[0])
for a in range(len(rows) - 1):
    for k in range(n): bm0.faces.new((VV[a][k], VV[a][(k + 1) % n], VV[a + 1][(k + 1) % n], VV[a + 1][k]))
bm0.faces.new(VV[0][::-1]); c = bm0.verts.new((0.05, 0, TOP - 0.42))
for k in range(n): bm0.faces.new((VV[-1][k], VV[-1][(k + 1) % n], c))
bmesh.ops.recalc_face_normals(bm0, faces=bm0.faces)
# ── cells: small where it is hit, large elsewhere ──
HIT = 1.45 if kind == 'body' else 3.1
pts = []
def far(p): return 0.20 + 0.30 * min(1, abs(p[2] - HIT) / 1.5) ** 1.2
tries = 0
while tries < 20000 and len(pts) < 78:
    tries += 1; a = rng.uniform(0, math.tau); r = math.sqrt(rng.uniform(0, 1)) * 0.60; p = np.array([math.cos(a) * r, math.sin(a) * r, rng.uniform(0.05, TOP - 0.15)])
    if all(np.linalg.norm(p - q) > min(far(p), far(q)) for q in pts): pts.append(p)
pts = np.array(pts); P, NN, PI, IX, homes, obs = [], [], [], [], [], []
for i, p in enumerate(pts):
    bm = bm0.copy(); d = np.linalg.norm(pts - p, axis=1); order = np.argsort(d); reach = 9
    for j in order[1:]:
        if d[j] / 2 > reach or not bm.verts: break
        nrm = (pts[j] - p) / d[j]; mid = (pts[j] + p) / 2 - nrm * 0.0015; g = bm.verts[:] + bm.edges[:] + bm.faces[:]; r = bmesh.ops.bisect_plane(bm, geom=g, dist=1e-5, plane_co=mid, plane_no=nrm, clear_outer=True); ed = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if ed:
            f0 = set(bm.faces); bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=ed, normal=Vector(nrm))
            for f in bm.faces:
                if f not in f0: f.material_index = 1
        if bm.verts: reach = max((v.co - Vector(p)).length for v in bm.verts)
    if len(bm.verts) < 4: bm.free(); continue
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # torn faces are never quite flat
    inner = {v for f in bm.faces if f.material_index == 1 for v in f.verts}; outer = {v for f in bm.faces if f.material_index == 0 for v in f.verts}
    vol = abs(bm.calc_volume()); home = np.mean([v.co[:] for v in bm.verts], axis=0)
    if vol < 0.0012: bm.free(); continue
    k = len(obs); homes.append(home); me = bpy.data.meshes.new(f'p{k}')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    for f in bm.faces:
        b = len(P); nr = np.array(f.normal[:]); inn = float(f.material_index)
        for v in f.verts:
            P.append(np.array(v.co[:]) - home); q = nr
            if not inn: h = np.array([v.co.x, v.co.y, 0]); h = h / max(np.linalg.norm(h), 1e-6); q = nr * 0.72 + h * 0.28 if v.co.z > 0.62 and abs(nr[2]) < 0.6 else nr; q = q / np.linalg.norm(q)
            NN.append(q); PI.append((k, inn))
        for a in range(1, len(f.verts) - 1): IX.extend([b, b + a, b + a + 1])
    for v in bm.verts: v.co -= Vector(home)
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(f'p{k}', me); o.location = home; o.rotation_mode = 'QUATERNION'; sc.collection.objects.link(o); obs.append((o, home, vol))
print('pieces', len(obs), 'tris', len(IX) // 3)
# ── the blow ──
bpy.ops.rigidbody.world_add(); W = sc.rigidbody_world; W.substeps_per_frame = 16; W.solver_iterations = 40; W.point_cache.frame_start = 1; W.point_cache.frame_end = sc.frame_end
bpy.ops.mesh.primitive_plane_add(size=80); fl = bpy.context.object; bpy.ops.rigidbody.object_add(type='PASSIVE'); fl.rigid_body.friction = 0.95; fl.rigid_body.restitution = 0.08; fl.rigid_body.collision_margin = 0.004
rg = np.random.default_rng(seed)
for o, home, vol in obs:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.rigidbody.object_add(type='ACTIVE'); b = o.rigid_body; b.collision_shape = 'CONVEX_HULL'; b.use_margin = True; b.collision_margin = 0.0015; b.mass = max(1.0, vol * 2300); b.friction = 0.8; b.restitution = 0.08; b.linear_damping = 0.03; b.angular_damping = 0.15; b.use_deactivation = True; b.use_start_deactivated = True; b.deactivate_linear_velocity = 0.25; b.deactivate_angular_velocity = 0.3
    if kind == 'top' and home[2] < 1.5: b.type = 'PASSIVE'
    if kind == 'body' and home[2] < 0.62: b.type = 'PASSIVE'
if kind == 'body': bpy.ops.mesh.primitive_uv_sphere_add(radius=0.40, segments=16, ring_count=10, location=(0.06, -3, HIT)); h = bpy.context.object; h.scale = (1.0, 1.2, 1.25); v = 14.0; dz = -0.55; M = 1800
else: bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=3.4, location=(0, -6, HIT + 0.9), rotation=(math.radians(14), math.radians(8), 0)); h = bpy.context.object; v = 15.0; dz = 0.10; M = 5000
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); bpy.ops.rigidbody.object_add(type='ACTIVE'); h.rigid_body.kinematic = True; h.rigid_body.collision_shape = 'CONVEX_HULL'; h.rigid_body.friction = 0.35; h.rigid_body.restitution = 0.0
# in the game it travels toward -z = Blender +y; the first frame is the moment it touches
R0 = RAD + (0.48 if kind == 'body' else 0.55); z0 = h.location.z; x0 = h.location.x
# led up to the stone, then let go: it has only its own weight to break it with
for f in range(1, 9): t = (f - 4) / FPS; h.location = (x0, -R0 + v * t, z0 + dz * t); h.keyframe_insert('location', frame=f)
b = h.rigid_body; b.mass = M; b.linear_damping = 0; b.angular_damping = 0.6; b.keyframe_insert('kinematic', frame=1); b.keyframe_insert('kinematic', frame=3); b.kinematic = False; b.keyframe_insert('kinematic', frame=4)
# ── bake ──
F = int(T * 30) + 1; D = np.zeros((F, len(obs), 7), np.float32); prev = [None] * len(obs)
for f in range(1, sc.frame_end + 1):
    sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
    if (f - 1) % 2 or (f - 1) // 2 >= F: continue
    for i, (o, *_) in enumerate(obs):
        M = o.evaluated_get(dg).matrix_world; l, q, _s = M.decompose()
        if prev[i] is not None and q.dot(prev[i]) < 0: q = -q
        prev[i] = q.copy(); D[(f - 1) // 2, i] = (l.x, l.z, -l.y, q.x, q.z, -q.y, q.w)
P = np.array(P, np.float32); NN = np.array(NN, np.float32); PI = np.array(PI, np.float32); H = np.array(homes, np.float32); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
# corners that agree in everything are one corner
key = np.round(np.concatenate([P * 2000, NN * 60, PI], 1)).astype(np.int32); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.reshape(-1); IX = back[np.array(IX)]; P, NN, PI = P[first], NN[first], PI[first]
with open(out, 'wb') as fo: fo.write(b'RUPT' + struct.pack('<5I', len(P), len(IX), len(obs), F, 30)); [fo.write(np.asarray(a, t).tobytes()) for a, t in ((np.concatenate([sw(P), sw(NN)], 1), '<f4'), (PI, '<f4'), (sw(H), '<f4'), (np.array(IX), '<u4'), (D, '<f4'))]
v = np.linalg.norm(np.diff(D[:, :, :3], axis=0), axis=2) * 30; print('verts', len(P), 'frames', F, '| quickest', round(float(v.max()), 1), 'm/s, piece', int(v.max(0).argmax()), '| at the end', round(float(v[-1].max()), 2), 'm/s | highest', round(float(D[:, :, 1].max()), 2), '| furthest', round(float(np.linalg.norm(D[-1][:, [0, 2]], axis=1).max()), 1), '| still standing', int((np.linalg.norm(D[-1, :, :3] - D[0, :, :3], axis=1) < 0.02).sum()))
