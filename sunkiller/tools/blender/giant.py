"""Shared pieces for the giants. Sculpts come from the repo's sdf.py; this adds a skeleton made from points (every bone
rests unrotated, so rotations mean the same thing here and in the game), weights from bone capsules, painted occlusion,
an animation evaluator with real weight (springs, follow-through, planted feet by IK) and the GLB export.
Blender's axes: x to the giant's left, -y ahead, z up. The game sees (x, z, -y)."""
import sys, os, math, json, time
import bpy, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.normpath(os.path.join(HERE, '../../../tools/blender')))
import sdf
from sdf import V, cone, tube, sphere, ellipsoid, box, torus, union, subtract, intersect, displace, noise, fbm, sculpt, rot, frame, smooth01

T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

# ── numbers ───────────────────────────────────────────────────────────────────────────────────────────────────────
def norm(v): v = np.asarray(v, float); return v / max(np.linalg.norm(v), 1e-9)
def Rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def Ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def Rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def pyr(p):
    """(pitch: nose down +, yaw: to its left +, roll: left side down +) in degrees"""
    a, b, c = (math.radians(x) for x in p); return Rz(b) @ Rx(a) @ Ry(c)
def quat(R):
    t = np.trace(R)
    if t > 0: s = math.sqrt(t + 1) * 2; q = (s / 4, (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s)
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]: s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; q = ((R[2, 1] - R[1, 2]) / s, s / 4, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s)
    elif R[1, 1] > R[2, 2]: s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; q = ((R[0, 2] - R[2, 0]) / s, (R[0, 1] + R[1, 0]) / s, s / 4, (R[1, 2] + R[2, 1]) / s)
    else: s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; q = ((R[1, 0] - R[0, 1]) / s, (R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, s / 4)
    return np.array(q)

# ── skeleton ──────────────────────────────────────────────────────────────────────────────────────────────────────
class Rig:
    def __init__(self): self.b = {}; self.order = []
    def add(self, name, parent, p): self.b[name] = dict(parent=parent, p=V(p)); self.order.append(name); return name
    def chain(self, prefix, parent, pts):
        out = []
        for i, p in enumerate(pts): parent = self.add(f'{prefix}{i}', parent, p); out.append(parent)
        return out
    def p(self, n): return self.b[n]['p']
    def build(self):
        arm = bpy.data.armatures.new('rig'); ob = bpy.data.objects.new('rig', arm); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
        for n in self.order:
            e = arm.edit_bones.new(n); e.head = self.b[n]['p']; e.tail = self.b[n]['p'] + V((0, 0.5, 0)); e.roll = 0
            if self.b[n]['parent']: e.parent = arm.edit_bones[self.b[n]['parent']]
        bpy.ops.object.mode_set(mode='OBJECT'); self.ob = ob
        for pb in ob.pose.bones: pb.rotation_mode = 'QUATERNION'
        return ob

def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); return np.linalg.norm(P - a - t[:, None] * ab, axis=1)
def capsule_weights(P, segs, power=5.0, top=4):
    """segs: (bone, a, b, radius): the closer to a bone (in units of its radius) the more it pulls"""
    names = [s[0] for s in segs]; W = np.stack([1.0 / (np.maximum(seg_dist(P, V(a), V(b)) / r, 0.05) ** power) for _, a, b, r in segs], 1)
    if W.shape[1] > top: th = np.sort(W, 1)[:, -top][:, None]; W = np.where(W >= th, W, 0)
    W /= W.sum(1, keepdims=True); W[W < 0.02] = 0; W /= W.sum(1, keepdims=True); return names, W
def points(ob): a = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)
def normals(ob): a = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3).astype(float)
def bind(ob, rig, names, W=None):
    n = len(ob.data.vertices)
    if W is None: names, W = [names], np.ones((n, 1))
    acc = {}
    for i, nm in enumerate(names): acc[nm] = acc.get(nm, 0) + W[:, i]
    for nm, w in acc.items():
        g = ob.vertex_groups.new(name=nm); q = np.round(w * 64).astype(int)
        for k in np.unique(q):
            if k > 0: g.add(np.nonzero(q == k)[0].tolist(), k / 64, 'REPLACE')
    ob.parent = rig.ob; m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig.ob
def paint(ob, rgb, ao):
    """linear rgb + occlusion in alpha"""
    me = ob.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(me.vertices), 4), np.float32); c[:, :3] = np.clip(rgb, 0, 1); c[:, 3] = np.clip(ao, 0, 1); at.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = at
def lin(h): h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def mixc(a, b, t): t = np.clip(np.asarray(t, float), 0, 1)[:, None]; return a * (1 - t) + b * t
def material(name, color=(0.8, 0.8, 0.8)):
    m = bpy.data.materials.new(name); m.use_nodes = True
    try: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*color, 1)
    except Exception: pass
    return m
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o
def mesh(name, verts, faces, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return o
class Shells:
    """many swept tubes gathered into one mesh: clean where a sculpt would shatter (antlers, tears, claws)"""
    def __init__(self): self.v, self.f, self.tag = [], [], []
    def sweep(self, pts, radii, sides=7, rough=0.0, seed=0, flat=None, tag=0.0, ridges=0):
        pts = np.asarray(pts, float); n = len(pts); rng = np.random.default_rng(seed); T = np.gradient(pts, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]; u = norm(np.cross(T[0], (0.31, 0.2, 0.93) if abs(T[0][2]) < 0.9 else (1, 0, 0))); base = len(self.v); ph = rng.uniform(0, 6.28)
        for i in range(n):
            u = norm(u - T[i] * (u @ T[i])); w = np.cross(T[i], u)
            for j in range(sides):
                a = 2 * math.pi * j / sides; r = radii[i] * (1 + rough * (math.sin(a * 2 + ph + i * 0.9) * 0.5 + rng.uniform(-0.5, 0.5)) + (0.12 * math.cos(a * ridges + ph) if ridges else 0)); d = u * math.cos(a) + w * math.sin(a)
                if flat is not None: d = d - np.asarray(flat) * (d @ np.asarray(flat)) * 0.55
                self.v.append(pts[i] + d * r); self.tag.append(tag if np.isscalar(tag) else tag[i])
        for i in range(n - 1):
            for j in range(sides): k = (j + 1) % sides; self.f.append((base + i * sides + j, base + i * sides + k, base + (i + 1) * sides + k, base + (i + 1) * sides + j))
        self.f.append(tuple(base + j for j in reversed(range(sides)))); self.f.append(tuple(base + (n - 1) * sides + j for j in range(sides)))
    def make(self, name, mat): return mesh(name, self.v, self.f, mat)
def rag(name, pts, width, side, mat=None, seg=7, seed=0, k=4, jag=0.42, length=1.0, shift=(0, 0, 0)):
    """a torn hanging piece of hide along pts, its hem in tatters: returns the object and, per vertex, how far down it is"""
    rng = np.random.default_rng(seed); pts = np.array(pts, float) + V(shift); n = len(pts); T = np.linspace(0, n - 1, (n - 1) * k + 1); side = norm(side); out = np.cross(side, (0, 0, 1)); v, f, down = [], [], []; hem = np.array([1 - jag * rng.random() ** 0.8 for _ in range(seg + 1)]) * length; P = lambda t: np.array([np.interp(t, range(n), pts[:, c]) for c in range(3)])
    for i, t0 in enumerate(T):
        for j in range(seg + 1): u = j / seg * 2 - 1; t = t0 * hem[j]; fold = math.sin(u * 4.4 + seed * 1.7 + t * 0.7) * width * 0.20 * (0.3 + t / n); w = width * (1.0 - 0.10 * t) * (1 + rng.uniform(-0.10, 0.10) * (abs(u) > 0.9)); v.append(P(t) + side * u * w + out * fold); down.append(t)
    for i in range(len(T) - 1):
        for j in range(seg): a = i * (seg + 1) + j; f.append((a, a + 1, a + seg + 2, a + seg + 1))
    return mesh(name, v, f, mat), np.array(down)

# ── animation ─────────────────────────────────────────────────────────────────────────────────────────────────────
def ez(kind, t):
    t = np.clip(t, 0, 1)
    return {'io': t * t * t * (t * (6 * t - 15) + 10), 'lin': t, 'in': t ** 2.6, 'out': 1 - (1 - t) ** 2.6, 'fast': 1 - (1 - t) ** 5, 'slam': t ** 4, 'soft': t * t * (3 - 2 * t), 'hold': np.where(t < 1, 0.0, 1.0)}[kind]
class Track:
    """named channels keyed over time. a key only needs to mention what changes. ease belongs to the arrival"""
    def __init__(self, dur, loop=False): self.dur, self.loop, self.k = dur, loop, {}
    def key(self, t, ease='io', /, **ch):
        for c, v in ch.items(): self.k.setdefault(c, []).append((t, np.atleast_1d(np.array(v, float)), ease))
        return self
    def at(self, c, t, default):
        K = self.k.get(c)
        if not K: return np.atleast_1d(np.array(default, float))
        if t <= K[0][0]: return K[0][1]
        for (t0, a, _), (t1, b, e) in zip(K, K[1:]):
            if t < t1: return a + (b - a) * float(ez(e, (t - t0) / max(t1 - t0, 1e-6)))
        return K[-1][1]
def spring(x, dt, f=1.2, z=0.45, r=1.0, loop=False):
    """second-order follow: f how quick (Hz), z how damped, r how eager. x (frames, channels)"""
    k1, k2, k3 = z / (math.pi * f), 1 / (2 * math.pi * f) ** 2, r * z / (2 * math.pi * f); x = np.asarray(x, float); y, v, out, sub = x[0].copy(), np.zeros_like(x[0]), [], 4; h = dt / sub; k2 = max(k2, 1.1 * (h * h / 4 + h * k1 / 2))
    for rep in range(3 if loop else 1):
        out, prev = [], (x[-1] if loop and rep else x[0])
        for i in range(len(x)):
            xd = (x[i] - prev) / dt
            for _ in range(sub): y = y + h * v; v = v + h * (x[i] + k3 * xd - y - k1 * v) / k2
            prev = x[i]; out.append(y.copy())
    return np.array(out)
def fabrik(root, pts, target, it=14):
    """keep the rest shape's bends: turn it to the target, fold or straighten, then settle lengths"""
    rest = np.array(pts, float); L = np.linalg.norm(np.diff(rest, axis=0), axis=1); d0 = rest[-1] - rest[0]; D0 = np.linalg.norm(d0); d1 = target - root; D1 = np.linalg.norm(d1); mx = L.sum() * 0.997
    if D1 > mx: target = root + d1 / D1 * mx; d1 = target - root; D1 = mx
    a, b = d0 / D0, d1 / max(D1, 1e-6); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); R = np.eye(3) + K + K @ K / max(1 + c, 1e-6); s = D1 / D0; q = (rest - rest[0]) @ R.T; al = q @ b; pe = q - al[:, None] * b; grow = math.sqrt(max((1.06 - min(s, 1.055) ** 2) / 0.06, 0.02)) if s > 0.97 else 1 + (0.97 - s) * 3.4 + 0.62; p = root + al[:, None] * b * s + pe * grow
    for _ in range(it):
        p[-1] = target
        for i in range(len(p) - 2, -1, -1): d = p[i] - p[i + 1]; p[i] = p[i + 1] + d / max(np.linalg.norm(d), 1e-9) * L[i]
        p[0] = root
        for i in range(1, len(p)): d = p[i] - p[i - 1]; p[i] = p[i - 1] + d / max(np.linalg.norm(d), 1e-9) * L[i - 1]
    return p
def limb(rest_a, rest_b, a, b, side0, side1):
    """rotation that carries a rest segment onto a new one, keeping the limb's side axis steady"""
    def fr(d, s): z = norm(d); x = norm(np.asarray(s, float) - z * (np.asarray(s, float) @ z)); return np.stack([x, np.cross(z, x), z], 1)
    return fr(V(b) - V(a), side1) @ fr(V(rest_b) - V(rest_a), side0).T

def write_action(rig, name, frames, fps, loop=False):
    """frames: {bone: (quats (F,4), locs (F,3) or None)}"""
    act = bpy.data.actions.new(name); slot = act.slots.new(id_type='OBJECT', name='rig'); st = act.layers.new('base').strips.new(type='KEYFRAME'); bag = st.channelbag(slot, ensure=True); act.use_fake_user = True
    for bone, (q, l) in frames.items():
        q = np.array(q)
        for i in range(1, len(q)):
            if q[i] @ q[i - 1] < 0: q[i] = -q[i]
        chans = [(f'pose.bones["{bone}"].rotation_quaternion', q)] + ([(f'pose.bones["{bone}"].location', np.array(l))] if l is not None else [])
        for path, data in chans:
            for c in range(data.shape[1]):
                fc = bag.fcurves.new(path, index=c); fc.keyframe_points.add(len(data)); co = np.empty(len(data) * 2, np.float32); co[0::2] = np.arange(len(data)); co[1::2] = data[:, c]; fc.keyframe_points.foreach_set('co', co)
                for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
                fc.update()
    ad = rig.ob.animation_data or rig.ob.animation_data_create(); tr = ad.nla_tracks.new(); tr.name = name; s = tr.strips.new(name, 0, act); s.name = name; ad.action = None
    try: s.action_slot = slot
    except Exception as e: print('slot', e)
    return act
def export(path, fps, extras=None):
    bpy.context.scene.render.fps = fps
    for o in bpy.context.scene.objects:
        if o.type == 'ARMATURE' and extras: o['info'] = json.dumps(extras)
    kw = dict(filepath=path, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_extras=True, export_yup=True, export_skins=True, export_all_influences=False, export_normals=True, export_texcoords=False, export_materials='EXPORT', export_def_bones=False)
    ok = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); log('wrote', path, os.path.getsize(path) // 1024, 'KB', [k for k in kw if k not in ok])
