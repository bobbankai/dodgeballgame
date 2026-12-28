"""Character workshop: turns the CC0 / free-to-modify VRoid sample bases into this game's cast.

Everything happens in numpy on plain arrays. A character is a skeleton (every bone unrotated at rest, facing
+Z, left = +X) and a list of `Part`s (positions, normals, uvs, skin weights, optional morphs, a texture).
Tools here: load a base, change proportions, cut and offset surfaces, wrap bands / straps / scarves round the
body by ray casting, paint in 3D bind space (so patterns ignore uv seams), bake ambient occlusion, pack one
atlas, and write a small GLB.

Vertex colour carries shading data: r = outline width, g = gloss (hair / metal / wet), b = skin (warm shadow
side), a = baked occlusion.
"""
import json, math, struct, io
import numba
import numpy as np
from PIL import Image, ImageFilter
from scipy.spatial import cKDTree

BIP = {'C_Hips': 'hips', 'C_Spine': 'spine', 'C_Chest': 'chest', 'C_UpperChest': 'upperChest', 'C_Neck': 'neck', 'C_Head': 'head'}
for s in 'LR':
    BIP.update({f'{s}_Shoulder': f'shoulder{s}', f'{s}_UpperArm': f'upperArm{s}', f'{s}_LowerArm': f'lowerArm{s}', f'{s}_Hand': f'hand{s}',
                f'{s}_UpperLeg': f'upperLeg{s}', f'{s}_LowerLeg': f'lowerLeg{s}', f'{s}_Foot': f'foot{s}', f'{s}_ToeBase': f'toes{s}'})
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Little'):
        for k in (1, 2, 3):
            BIP[f'{s}_{f}{k}'] = f'{f.lower()}{k}{s}'

MORPHS = ['BRW_Fun', 'BRW_Sorrow', 'BRW_Angry', 'BRW_Joy', 'BRW_Surprised', 'EYE_Close', 'EYE_Close_R', 'EYE_Close_L', 'EYE_Fun', 'EYE_Joy',
          'EYE_Angry', 'EYE_Sorrow', 'EYE_Surprised', 'EYE_Spread', 'EYE_Iris_Hide', 'EYE_Highlight_Hide', 'MTH_Close', 'MTH_Up', 'MTH_Down',
          'MTH_A', 'MTH_I', 'MTH_U', 'MTH_E', 'MTH_O', 'MTH_Angry', 'MTH_Fun', 'MTH_Joy', 'MTH_Sorrow', 'MTH_Surprised']


def unit(v, axis=-1):
    return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-9)


class Skel:
    def __init__(self):
        self.names, self.parent, self.pos, self.chains, self.colliders = [], [], [], [], []

    def add(self, name, parent, pos):
        self.names.append(name); self.parent.append(self.names.index(parent) if parent else -1); self.pos.append(np.array(pos, float))
        return len(self.names) - 1

    def i(self, n): return self.names.index(n)
    def p(self, n): return self.pos[self.i(n)].copy()


class Part:
    def __init__(self, name, V, F, UV, J, W, N=None, morphs=None, img=None, aux=(1, 0, 0), layer='body', emi=None):
        self.name, self.V, self.F, self.UV, self.J, self.W = name, np.asarray(V, float), np.asarray(F, int), np.asarray(UV, float), np.asarray(J, int), np.asarray(W, float)
        self.N = np.asarray(N, float) if N is not None else self.calc_normals()
        self.morphs = morphs or {}; self.img = img; self.emi = emi; self.layer = layer
        self.C = np.tile(np.array([*aux, 1.0]), (len(self.V), 1))

    def calc_normals(self, weld=1e-5):
        fn = np.cross(self.V[self.F[:, 1]] - self.V[self.F[:, 0]], self.V[self.F[:, 2]] - self.V[self.F[:, 0]])
        key = np.round(self.V / weld).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
        acc = np.zeros((inv.max() + 1, 3))
        for k in range(3): np.add.at(acc, inv[self.F[:, k]], fn)
        return unit(acc[inv])

    def fix_winding(self):
        """turn the faces outward if most of them disagree with where the piece sits round its own middle"""
        t = self.V[self.F]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); c = t.mean(1) - self.V.mean(0)
        if (n * c).sum() < 0: self.F = self.F[:, [0, 2, 1]]; self.N = self.calc_normals()
        return self

    def compact(self):
        used = np.unique(self.F); m = -np.ones(len(self.V), int); m[used] = np.arange(len(used))
        for a in ('V', 'N', 'UV', 'J', 'W', 'C'): setattr(self, a, getattr(self, a)[used])
        self.F = m[self.F]; self.morphs = {k: d[used] for k, d in self.morphs.items()}
        return self

    def copy(self, name=None):
        p = Part(name or self.name, self.V.copy(), self.F.copy(), self.UV.copy(), self.J.copy(), self.W.copy(), self.N.copy(), {k: v.copy() for k, v in self.morphs.items()}, self.img, layer=self.layer, emi=self.emi)
        p.C = self.C.copy(); return p

    def keep(self, vmask, mode='all'):
        """keep faces whose vertices are all / any inside the mask"""
        m = vmask[self.F]; self.F = self.F[m.all(1) if mode == 'all' else m.any(1)]; return self.compact()

    def bone_w(self, skel, *names):
        idx = [skel.i(n) for n in names]; return (self.W * np.isin(self.J, idx)).sum(1)


# ── loading ────────────────────────────────────────────────────────────────
class Gltf:
    T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.b = b; self.off = 20 + n + 8

    def view(self, bv, off, dt, cnt, comp):
        v = self.j['bufferViews'][bv]; s = self.off + v.get('byteOffset', 0) + off; st = v.get('byteStride', 0); sz = np.dtype(dt).itemsize * comp
        if st and st != sz:
            raw = np.frombuffer(self.b, np.uint8, count=st * (cnt - 1) + sz, offset=s)
            return np.lib.stride_tricks.as_strided(raw, (cnt, sz), (st, 1)).copy().view(dt).reshape(cnt, comp)
        return np.frombuffer(self.b, dt, count=cnt * comp, offset=s).reshape(cnt, comp).copy()

    def acc(self, i):
        a = self.j['accessors'][i]; dt, comp, cnt = self.T[a['componentType']], self.C[a['type']], a['count']
        x = self.view(a['bufferView'], a.get('byteOffset', 0), dt, cnt, comp) if 'bufferView' in a else np.zeros((cnt, comp), dt)
        if 'sparse' in a:
            s = a['sparse']; ii = self.view(s['indices']['bufferView'], s['indices'].get('byteOffset', 0), self.T[s['indices']['componentType']], s['count'], 1).ravel()
            x[ii] = self.view(s['values']['bufferView'], s['values'].get('byteOffset', 0), dt, s['count'], comp)
        if a.get('normalized'): x = x.astype(np.float32) / np.iinfo(dt).max
        return x

    def image(self, i):
        v = self.j['bufferViews'][self.j['images'][i]['bufferView']]; s = self.off + v.get('byteOffset', 0)
        return Image.open(io.BytesIO(self.b[s:s + v['byteLength']]))


def load_vrm(path):
    g = Gltf(path); j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    wpos = {}
    def wp(i):
        if i not in wpos: wpos[i] = np.array(nodes[i].get('translation', [0, 0, 0]), float) + (wp(par[i]) if i in par else 0)
        return wpos[i]
    sk = Skel(); idx = {}; vrm = j['extensions']['VRM']; hair_n = 0
    eyes = {h['node']: ('eyeL' if h['bone'] == 'leftEye' else 'eyeR') for h in vrm['humanoid']['humanBones'] if h['bone'] in ('leftEye', 'rightEye')}
    used = set()
    for s in j['skins']: used |= set(s['joints'])
    order = []
    def walk(i): order.append(i); [walk(c) for c in nodes[i].get('children', [])]
    for i in range(len(nodes)):
        if i not in par: walk(i)
    for i in order:
        nm = nodes[i]['name']; out = None
        if i in eyes: out = eyes[i]
        elif nm.startswith('J_Bip_') and nm[6:] in BIP: out = BIP[nm[6:]]
        elif nm.startswith('J_Sec_'): out = 'sec_' + nm[6:]
        elif nm.startswith('HairJoint'): out = f'hair{hair_n}'; hair_n += 1
        elif i in used: out = nm
        if out is None: continue
        p = par.get(i)
        while p is not None and p not in idx: p = par.get(p)
        q = wp(i); idx[i] = len(sk.names); sk.names.append(out); sk.parent.append(idx[p] if p is not None else -1); sk.pos.append(np.array([-q[0], q[1], -q[2]]))
    for grp in vrm['secondaryAnimation']['boneGroups']:
        for r in grp['bones']:
            if r in idx: sk.chains.append(dict(root=sk.names[idx[r]], stiff=grp['stiffiness'], drag=grp['dragForce'], grav=grp['gravityPower'], r=grp['hitRadius'], tag=grp.get('comment') or 'hair'))
    for cg in vrm['secondaryAnimation']['colliderGroups']:
        if cg['node'] in idx:
            for c in cg['colliders']:
                o = c['offset']; sk.colliders.append(dict(bone=sk.names[idx[cg['node']]], p=[-o['x'], o['y'], o['z']], r=c['radius']))
    parts = []; skin_of = {n['mesh']: n.get('skin') for n in nodes if 'mesh' in n}
    for mi, m in enumerate(j['meshes']):
        joints = j['skins'][skin_of[mi]]['joints'] if skin_of.get(mi) is not None else None
        for k, pr in enumerate(m['primitives']):
            at = pr['attributes']; mat = j['materials'][pr['material']]; V = g.acc(at['POSITION']) * [-1, 1, -1]; N = g.acc(at['NORMAL']) * [-1, 1, -1]
            F = g.acc(pr['indices']).reshape(-1, 3).astype(int); JJ = g.acc(at['JOINTS_0']); W = g.acc(at['WEIGHTS_0']).astype(float)
            def res(n):
                while n not in idx: n = par[n]
                return idx[n]
            lut = np.array([res(n) for n in joints]); JJ = lut[JJ]; W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
            names = (pr.get('extras') or {}).get('targetNames') or (m.get('extras') or {}).get('targetNames') or []; mo = {}
            for t, nm in zip(pr.get('targets', []), names):
                nm = nm.split('Fcl_')[-1].replace('EYE_Extra', 'X').replace('Eye_', 'EYE_')
                if nm in MORPHS: mo[nm] = g.acc(t['POSITION']) * [-1, 1, -1]
            tx = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
            img = g.image(j['textures'][tx['index']]['source']).convert('RGBA') if tx else None
            nm = mat['name']; parts.append(Part(f"{m['name'].split('.')[0]}:{nm}", V, F, g.acc(at['TEXCOORD_0']), JJ, W, N, mo, img).compact())
    return sk, parts


# ── proportions ────────────────────────────────────────────────────────────
def reproportion(sk, parts, scale):
    """scale: {bone: s or (sx, sy, sz)}; children follow their parent's scaled offset, vertices follow by skinning"""
    S = [np.ones(3) * np.array(scale.get(n, 1.0)) for n in sk.names]; new = []
    for i, p in enumerate(sk.pos):
        q = sk.parent[i]; new.append(p.copy() if q < 0 else new[q] + (p - sk.pos[q]) * S[q])
    old = np.array(sk.pos); new = np.array(new); Sa = np.array(S)
    lo = 1e9
    for pt in parts:
        out = np.zeros_like(pt.V); nn = np.zeros_like(pt.N); ms = {k: np.zeros_like(v) for k, v in pt.morphs.items()}
        for k in range(4):
            b = pt.J[:, k]; w = pt.W[:, k:k + 1]
            out += w * ((pt.V - old[b]) * Sa[b] + new[b]); nn += w * pt.N / Sa[b]
            for n in ms: ms[n] += w * pt.morphs[n] * Sa[b]
        pt.V, pt.N, pt.morphs = out, unit(nn), ms; lo = min(lo, out[:, 1].min())
    for pt in parts: pt.V[:, 1] -= lo
    sk.pos = [p - [0, lo, 0] for p in new]


# ── surfaces ───────────────────────────────────────────────────────────────
class Surface:
    """ray casting and nearest weights against a set of parts"""
    def __init__(self, parts):
        import trimesh
        self.V = np.concatenate([p.V for p in parts]); o = 0; F = []
        for p in parts: F.append(p.F + o); o += len(p.V)
        self.F = np.concatenate(F); self.N = np.concatenate([p.N for p in parts])
        self.J = np.concatenate([p.J for p in parts]); self.W = np.concatenate([p.W for p in parts])
        self.mesh = trimesh.Trimesh(self.V, self.F, process=False); self.tree = cKDTree(self.V)
        self.ray = self.mesh.ray

    def hit(self, o, d, far=False):
        """distance along each ray to the first (or last) surface; nan if none"""
        o, d = np.atleast_2d(o).astype(float), unit(np.atleast_2d(d).astype(float)); loc, ri, _ = self.ray.intersects_location(o, d, multiple_hits=True)
        out = np.full(len(o), np.nan)
        if len(loc):
            t = ((loc - o[ri]) * d[ri]).sum(1)
            best = np.full(len(o), -np.inf if far else np.inf); (np.maximum if far else np.minimum).at(best, ri, t); out = np.where(np.isfinite(best), best, np.nan)
        return out

    def weights(self, P, k=6):
        d, i = self.tree.query(P, k=k); w = 1 / np.maximum(d, 1e-4) ** 2; w /= w.sum(1, keepdims=True)
        nb = int(self.J.max()) + 1; J = np.zeros((len(P), 4), int); W = np.zeros((len(P), 4))
        for n in range(len(P)):
            a = np.bincount(self.J[i[n]].ravel(), (self.W[i[n]] * w[n][:, None]).ravel(), nb); t = np.argsort(-a)[:4]; J[n] = t; W[n] = a[t]
        return J, W / W.sum(1, keepdims=True)


def strand_tips(p):
    """0 at the root .. 1 at the tip of every hair strand (each connected piece of the mesh on its own)"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, w = np.unique(np.round(p.V / 1e-5).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); F = w[p.F]; n = w.max() + 1; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); lab = lab[w]
    out = np.zeros(len(p.V)); top = p.V[:, 1].max() - 0.05
    for c in np.unique(lab):
        m = lab == c; v = p.UV[m, 1]; r = np.ptp(v)
        if r < 1e-4: continue
        t = (v - v.min()) / r; lo, hi = p.V[m][t < 0.2].mean(0), p.V[m][t > 0.8].mean(0); mid = np.array([0, top - 0.05, p.V[:, 2].mean()])
        out[m] = t if np.linalg.norm(hi - mid) >= np.linalg.norm(lo - mid) else 1 - t
    return out


def rigid(sk, n, bone): return np.tile([sk.i(bone), 0, 0, 0], (n, 1)), np.tile([1.0, 0, 0, 0], (n, 1))


def grid_faces(nu, nv, wrap_u=False, wrap_v=False, flip=False):
    F = []
    for i in range(nu - (0 if wrap_u else 1)):
        for k in range(nv - (0 if wrap_v else 1)):
            a, b, c, d = i * nv + k, ((i + 1) % nu) * nv + k, ((i + 1) % nu) * nv + (k + 1) % nv, i * nv + (k + 1) % nv
            F += [[a, b, c], [a, c, d]] if not flip else [[a, c, b], [a, d, c]]
    return np.array(F)


def smooth_ring(r, n=3):
    for _ in range(n): r = 0.25 * np.roll(r, 1, 0) + 0.5 * r + 0.25 * np.roll(r, -1, 0)
    return r


def band(surf, centre, axis, ref, width, thick, lift=0.002, n=40, rmax=0.5, prof=None, wave=0.0, hull=1.0):
    """a strap round the body: rays from outside toward `centre` in the plane across `axis`. Returns V, F, UV (u along
    the length 0..1, v across 0..1). `hull` bridges hollows the way a tight strap would."""
    axis = unit(np.array(axis, float)); ref = unit(np.array(ref, float) - axis * np.dot(ref, axis)); side = np.cross(axis, ref)
    a = np.linspace(0, 2 * math.pi, n, endpoint=False); D = np.cos(a)[:, None] * ref + np.sin(a)[:, None] * side; centre = np.array(centre, float)
    rs = []
    for off in (-0.5, 0, 0.5):
        o = centre + axis * width * off + D * rmax; t = surf.hit(o, -D); r = rmax - t; bad = np.isnan(r)
        if bad.all(): continue
        if bad.any(): r[bad] = np.interp(a[bad], a[~bad], r[~bad], period=2 * math.pi)
        rs.append(r)
    if not rs: raise ValueError('band misses the body')
    r = np.max(rs, 0); r0 = r.copy()
    if hull:
        P = np.stack([np.cos(a) * r, np.sin(a) * r], 1); from scipy.spatial import ConvexHull
        hv = P[ConvexHull(P).vertices]; ha = np.arctan2(hv[:, 1], hv[:, 0]) % (2 * math.pi); o = np.argsort(ha); hv, ha = hv[o], ha[o]
        for i in range(n):
            k = np.searchsorted(ha, a[i]) % len(ha); p0, p1 = hv[k - 1], hv[k]; d = np.array([math.cos(a[i]), math.sin(a[i])]); e = p1 - p0
            den = d[0] * e[1] - d[1] * e[0]
            if abs(den) > 1e-9: r[i] = max(r[i], (p0[0] * e[1] - p0[1] * e[0]) / den)
        r = r0 + (r - r0) * float(hull)
    r = smooth_ring(r, 2) + lift
    prof = prof if prof is not None else [(-0.5, 0), (-0.5, 0.75), (-0.4, 1), (0.4, 1), (0.5, 0.75), (0.5, 0)]
    V, UV = [], []
    for i in range(n + 1):
        k = i % n
        for (w, h) in prof:
            V.append(centre + D[k] * (r[k] + h * thick) + axis * (w * width + wave * math.sin(a[k] * 3))); UV.append([i / n, w + 0.5])
    V = np.array(V); F = grid_faces(n + 1, len(prof)); return V, outward(V, F, np.tile(centre, (len(F), 1))), np.array(UV)


def shell(surf, centres, axis, ref, lift=0.003, n=28, rmax=0.3, smooth=2, vsmooth=2, hull=0.0):
    """a fitted skin over whatever is underneath: one ray-cast ring per centre, smoothed round and along"""
    axis = unit(np.array(axis, float)); ref = unit(np.array(ref, float) - axis * np.dot(ref, axis)); side = np.cross(axis, ref); a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    D = np.cos(a)[:, None] * ref + np.sin(a)[:, None] * side; C = np.array(centres, float); R = []
    for c in C:
        t = surf.hit(c + D * rmax, -D); r = rmax - t; bad = np.isnan(r)
        if bad.any() and not bad.all(): r[bad] = np.interp(a[bad], a[~bad], r[~bad], period=2 * math.pi)
        R.append(smooth_ring(r, smooth) if not bad.all() else np.full(n, np.nan))
    R = np.array(R); ok = ~np.isnan(R[:, 0]); idx = np.arange(len(R)); R = np.stack([np.interp(idx, idx[ok], R[ok, k]) for k in range(n)], 1)
    raw = R.copy()
    for _ in range(vsmooth): Q = R.copy(); Q[1:-1] = 0.25 * R[:-2] + 0.5 * R[1:-1] + 0.25 * R[2:]; R = np.maximum(Q, raw)
    V, UV = [], []; m = len(C); lift = np.broadcast_to(lift, m)
    for k in range(m):
        for i in range(n + 1): V.append(C[k] + D[i % n] * (R[k, i % n] + lift[k])); UV.append([i / n, k / (m - 1)])
    V = np.array(V); F = grid_faces(m, n + 1); return V, outward(V, F, C[np.minimum(F // (n + 1), m - 1)].mean(1)), np.array(UV)


def outward(V, F, C):
    """flip the faces if, on the whole, they point toward the points C (one per face) instead of away"""
    t = V[F]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); return F if (n * (t.mean(1) - C)).sum() >= 0 else F[:, [0, 2, 1]]


def sweep(path, radii, nu=10, up=(0, 1, 0), squash=1.0, closed=False, twist=0.0, caps=True):
    """tube along a path; radii per point; squash flattens across `up`. uv: u round, v along"""
    P = np.asarray(path, float); n = len(P); T = unit(np.gradient(P, axis=0)) if not closed else unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    if not closed and np.allclose(P[0], P[-1], atol=1e-6): T[0] = T[-1] = unit(P[1] - P[-2])       # a ring laid as a path: both ends lie in the same plane, or a gap shows between them
    V, UV = [], []; up = np.array(up, float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); L /= L[-1]
    for i in range(n):
        s = unit(np.cross(T[i], up)); b = np.cross(s, T[i]); r = radii[i] if np.ndim(radii) else radii
        for k in range(nu + 1):
            a = 2 * math.pi * k / nu + twist * L[i]; V.append(P[i] + (s * math.cos(a) * squash + b * math.sin(a)) * r); UV.append([k / nu, L[i]])
    V, UV = np.array(V), np.array(UV); F = grid_faces(n, nu + 1, flip=True); mid = P[np.minimum(F // (nu + 1), n - 1)].mean(1); G = outward(V, F, mid); flip = G is not F; F = G
    if caps and not closed:
        for e, fl in ((0, False), (n - 1, True)):
            c = len(V); V = np.vstack([V, P[e]]); UV = np.vstack([UV, [0.5, L[e]]]); ring = np.arange(nu) + e * (nu + 1)
            F = np.vstack([F, outward(V, np.array([[c, x, x + 1] if fl else [c, x + 1, x] for x in ring]), np.tile(P[1 if e == 0 else n - 2], (nu, 1)))])
    return V, F, UV


def rbox(size, bevel=0.15, seg=2):
    """rounded box centred on the origin, uv by dominant face"""
    s = np.array(size, float) / 2; b = min(s) * bevel * 2; V, F, UV = [], [], []
    n = 4 + seg
    ts = np.concatenate([np.linspace(-1, -1 + 0.25, seg + 1)[:-1], [-0.75, 0.75], np.linspace(1 - 0.25, 1, seg + 1)[1:]])
    for ax in range(3):
        for sg in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; base = len(V); m = len(ts)
            for i in range(m):
                for k in range(m):
                    p = np.zeros(3); p[ax] = sg * s[ax]; p[u] = ts[i] * s[u]; p[v] = ts[k] * s[v]
                    inner = np.clip(p, -(s - b), s - b); d = p - inner; q = inner + (unit(d) * b if np.linalg.norm(d) > 1e-9 else 0); V.append(q); UV.append([(ts[i] + 1) / 2, (ts[k] + 1) / 2])
            f = grid_faces(m, m) + base; F.append(outward(np.array(V), f, np.zeros((len(f), 3))))
    return np.array(V), np.concatenate(F), np.array(UV)


def lathe(profile, n=20, axis=1):
    P = np.array(profile, float); V, UV = [], []
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        for k, (r, h) in enumerate(P): V.append([math.cos(a) * r, h, math.sin(a) * r]); UV.append([i / n, k / (len(P) - 1)])
    V = np.array(V); V = V[:, [0, 2, 1]] if axis == 2 else V; F = grid_faces(n + 1, len(P)); return V, outward(V, F, np.tile(V.mean(0), (len(F), 1))), np.array(UV)


def merge_geo(*gs):
    V, F, U, o = [], [], [], 0
    for v, f, u in gs: V.append(v); F.append(np.asarray(f) + o); U.append(u); o += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(U)


def rot(axis, deg):
    a = unit(np.array(axis, float)); t = math.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


# ── painting in 3D ─────────────────────────────────────────────────────────
@numba.njit(cache=True)
def _raster(uv, F, V, N, w, h, P, Q, M):
    for f in F:
        ax, ay = uv[f[0]]; bx, by = uv[f[1]]; cx, cy = uv[f[2]]; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        x0 = max(int(math.floor(min(ax, bx, cx))) - 1, 0); y0 = max(int(math.floor(min(ay, by, cy))) - 1, 0); x1 = min(int(math.ceil(max(ax, bx, cx))) + 1, w); y1 = min(int(math.ceil(max(ay, by, cy))) + 1, h)
        if x1 <= x0 or y1 <= y0 or (x1 - x0) * (y1 - y0) > w * h * 0.5: continue
        e = 1.2 / max(math.sqrt(abs(d)), 1.0)
        for y in range(y0, y1):
            for x in range(x0, x1):
                gx, gy = x + 0.5, y + 0.5; l0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d; l1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d; l2 = 1 - l0 - l1
                if l0 >= -e and l1 >= -e and l2 >= -e:
                    for k in range(3):
                        P[y, x, k] = l0 * V[f[0], k] + l1 * V[f[1], k] + l2 * V[f[2], k]; Q[y, x, k] = l0 * N[f[0], k] + l1 * N[f[1], k] + l2 * N[f[2], k]
                    M[y, x] = True


def bake_maps(part, w, h):
    """per-texel bind-space position and normal, and coverage"""
    P = np.zeros((h, w, 3), np.float32); N = np.zeros((h, w, 3), np.float32); M = np.zeros((h, w), np.bool_)
    _raster((part.UV * [w, h]).astype(np.float64), part.F.astype(np.int64), part.V.astype(np.float64), part.N.astype(np.float64), w, h, P, N, M)
    return P, unit(N), M


@numba.njit(cache=True)
def _h(x, y, z):
    v = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791); v = (v ^ (v >> 13)) * 1274126177
    return ((v ^ (v >> 16)) & 0xFFFFFF) / 0xFFFFFF


@numba.njit(cache=True, parallel=True)
def _fbm(p, o):
    out = np.empty(len(p))
    for n in numba.prange(len(p)):
        x, y, z = p[n, 0], p[n, 1], p[n, 2]; s = 0.0; a = 0.5; t = 0.0
        for _ in range(o):
            ix, iy, iz = math.floor(x), math.floor(y), math.floor(z); fx, fy, fz = x - ix, y - iy, z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); ix, iy, iz = int(ix), int(iy), int(iz)
            a00 = _h(ix, iy, iz) * (1 - fx) + _h(ix + 1, iy, iz) * fx; a10 = _h(ix, iy + 1, iz) * (1 - fx) + _h(ix + 1, iy + 1, iz) * fx; a01 = _h(ix, iy, iz + 1) * (1 - fx) + _h(ix + 1, iy, iz + 1) * fx; a11 = _h(ix, iy + 1, iz + 1) * (1 - fx) + _h(ix + 1, iy + 1, iz + 1) * fx
            s += a * ((a00 * (1 - fy) + a10 * fy) * (1 - fz) + (a01 * (1 - fy) + a11 * fy) * fz); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 17.1; z = z * 2.03 + 17.1
        out[n] = s / t
    return out


def fbm(p, o=4):
    p = np.asarray(p, np.float64); return _fbm(np.ascontiguousarray(p.reshape(-1, 3)), o).reshape(p.shape[:-1])


@numba.njit(cache=True, parallel=True)
def _vor(p):
    out = np.empty(len(p))
    for n in numba.prange(len(p)):
        x, y, z = p[n, 0], p[n, 1], p[n, 2]; ix, iy, iz = int(math.floor(x)), int(math.floor(y)), int(math.floor(z)); q = np.empty((27, 3)); best = 9e9; b = 0; k = 0
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    cx, cy, cz = ix + dx, iy + dy, iz + dz; q[k, 0] = cx + _h(cx, cy, cz); q[k, 1] = cy + _h(cx + 91, cy + 91, cz + 91); q[k, 2] = cz + _h(cx + 173, cy + 173, cz + 173)
                    d = (q[k, 0] - x) ** 2 + (q[k, 1] - y) ** 2 + (q[k, 2] - z) ** 2
                    if d < best: best = d; b = k
                    k += 1
        e = 9.0
        for k in range(27):
            vx, vy, vz = q[k, 0] - q[b, 0], q[k, 1] - q[b, 1], q[k, 2] - q[b, 2]; L = math.sqrt(vx * vx + vy * vy + vz * vz)
            if L > 1e-6: e = min(e, ((0.5 * (q[k, 0] + q[b, 0]) - x) * vx + (0.5 * (q[k, 1] + q[b, 1]) - y) * vy + (0.5 * (q[k, 2] + q[b, 2]) - z) * vz) / L)
        out[n] = e
    return out


def voronoi_edge(p):
    """distance to the nearest cell border (3D)"""
    p = np.asarray(p, np.float64); return _vor(np.ascontiguousarray(p.reshape(-1, 3))).reshape(p.shape[:-1])


def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def hexc(s): s = s.lstrip('#'); return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], float) / 255
def mixc(a, b, t): return a + (b - a) * np.asarray(t)[..., None]


def arr(img): return np.asarray(img.convert('RGBA'), np.float32) / 255
def im(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA' if a.shape[-1] == 4 else 'RGB')


def regrade(a, stops, contrast=1.0, lo=None, hi=None):
    """recolour a painted texture by its own light and shade. stops: [(luma, '#hex'), ...]"""
    l = a[..., :3] @ [0.3, 0.55, 0.15]; m = a[..., 3] > 0.5; lo = np.percentile(l[m], 2) if lo is None else lo; hi = np.percentile(l[m], 98) if hi is None else hi
    l = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1); l = np.clip((l - 0.5) * contrast + 0.5, 0, 1); xs = [s[0] for s in stops]; cs = np.array([hexc(s[1]) for s in stops])
    out = a.copy(); [out.__setitem__((..., k), np.interp(l, xs, cs[:, k])) for k in range(3)]; return out


def dilate(a, mask, n=6):
    a = a.copy(); m = mask.copy()
    for _ in range(n):
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(m, sh, ax); fill = r & ~m; a[fill] = np.roll(a, sh, ax)[fill]; m = m | fill
    return a


# ── baking and output ──────────────────────────────────────────────────────
def bake_ao(parts, rays=40, dist=0.22, floor=0.35):
    import trimesh
    V = np.concatenate([p.V for p in parts]); o = 0; F = []
    for p in parts: F.append(p.F + o); o += len(p.V)
    F = np.concatenate(F); N = np.concatenate([p.N for p in parts]); mesh = trimesh.Trimesh(V, F, process=False); rng = np.random.default_rng(3); D = unit(rng.normal(size=(rays, 3)))
    key = np.round(np.concatenate([V * 2e3, N * 4], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); P, Q = V[first], N[first]; occ = np.zeros(len(P)); tot = np.zeros(len(P))
    tri = mesh.triangles.astype(np.float32)
    for d in D:
        c = Q @ d; dd = d[None] * np.where(c < 0, -1, 1)[:, None]; w = np.abs(c); org = P + Q * 0.004; ti = mesh.ray.intersects_first(org, dd); h = ti >= 0
        if h.any():
            A = tri[ti[h]]; n = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); den = (n * dd[h]).sum(1); t = ((A[:, 0] - org[h]) * n).sum(1) / np.where(np.abs(den) < 1e-12, 1e-12, den); occ[h] += w[h] * np.clip(1 - np.abs(t) / dist, 0, 1)
        tot += w
    ao = np.clip(1 - 1.25 * occ / np.maximum(tot, 1e-6), floor, 1)[inv]; o = 0
    for p in parts: p.C[:, 3] = ao[o:o + len(p.V)]; o += len(p.V)


def pack(parts, layout, size=2048):
    """layout: {image id: (x, y, w, h)} in pixels; parts carry .img; returns atlas image and remapped uvs"""
    A = Image.new('RGBA', (size, size), (0, 0, 0, 0)); E = Image.new('RGB', (size // 2, size // 2)); done = set()
    for p in parts:
        x, y, w, h = layout[p.slot]
        if p.slot not in done:
            done.add(p.slot); A.paste(p.img.resize((w, h), Image.LANCZOS), (x, y))
            if p.emi is not None: E.paste(p.emi.resize((w // 2, h // 2), Image.LANCZOS), (x // 2, y // 2))
        e = 0.75; p.UV = (np.clip(p.UV, 0, 1) * [w - 2 * e, h - 2 * e] + [x + e, y + e]) / size
    return A, E


class GlbWriter:
    def __init__(self): self.j = dict(asset=dict(version='2.0', generator='sunkiller charlib'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987)], skins=[]); self.b = bytearray()

    def bv(self, data, target=None):
        while len(self.b) % 4: self.b.append(0)
        v = dict(buffer=0, byteOffset=len(self.b), byteLength=len(data)); self.b += data
        if target: v['target'] = target
        self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, a, comp, typ, target=None, norm=False, minmax=False, stride=None):
        a = np.ascontiguousarray(a); d = dict(bufferView=self.bv(a.tobytes(), target), componentType=comp, count=len(a), type=typ)
        if stride: self.j['bufferViews'][d['bufferView']]['byteStride'] = stride; d['count'] = len(a)
        if norm: d['normalized'] = True
        if minmax: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1

    def sparse(self, a, eps=1e-6):
        a = a.astype(np.float32); nz = np.where(np.abs(a).max(1) > eps)[0]
        if not len(nz): nz = np.array([0])
        d = dict(componentType=5126, count=len(a), type='VEC3', min=np.minimum(a.min(0), 0).tolist(), max=np.maximum(a.max(0), 0).tolist(),
                 sparse=dict(count=len(nz), indices=dict(bufferView=self.bv(nz.astype(np.uint16).tobytes()), componentType=5123), values=dict(bufferView=self.bv(a[nz].tobytes()))))
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1

    def image(self, img, q=88, fmt='WEBP'):
        b = io.BytesIO(); img.save(b, fmt, quality=q, method=6); self.j['images'].append(dict(bufferView=self.bv(b.getvalue()), mimeType='image/webp')); k = len(self.j['images']) - 1
        self.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=k)))); return len(self.j['textures']) - 1

    def save(self, path):
        self.j['buffers'] = [dict(byteLength=len(self.b))]; self.j['extensionsUsed'] = ['EXT_texture_webp', 'KHR_mesh_quantization']; self.j['extensionsRequired'] = ['EXT_texture_webp', 'KHR_mesh_quantization']
        for k in [k for k, v in self.j.items() if isinstance(v, list) and not v]: del self.j[k]
        js = json.dumps(self.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); self.b += b'\0' * (-len(self.b) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(self.b))); f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js); f.write(struct.pack('<I4s', len(self.b), b'BIN\0')); f.write(self.b)


def write_char(path, sk, meshes, textures, extras=None):
    """meshes: [(name, [parts], texture name)]; textures: {name: PIL image}"""
    g = GlbWriter(); tex = {k: g.image(v, 90 if v.mode == 'RGBA' else 82) for k, v in textures.items()}
    used = set(i for _, ps, _ in meshes for p in ps for i in np.unique(p.J[p.W > 1e-4]))
    keep = set()
    for i in used:
        while i >= 0 and i not in keep: keep.add(i); i = sk.parent[i]
    chained = {c['root'] for c in sk.chains}
    for i, n in enumerate(sk.names):  # keep tips of spring chains and all body bones
        q = sk.parent[i]
        if not n.startswith(('hair', 'sec_')) or (q in keep and (n.endswith('_end') or n.startswith('hair'))): keep.add(i)
    ids = [i for i in range(len(sk.names)) if i in keep]; m = {i: k for k, i in enumerate(ids)}
    for i in ids:
        q = sk.parent[i]; t = sk.pos[i] - (sk.pos[q] if q >= 0 else 0); g.j['nodes'].append(dict(name=sk.names[i], translation=[round(float(x), 6) for x in t]))
    for i in ids:
        q = sk.parent[i]
        if q >= 0: g.j['nodes'][m[q]].setdefault('children', []).append(m[i])
        else: g.j['scenes'][0]['nodes'].append(m[i])
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(ids), 1, 1)); ibm[:, 3, :3] = -np.array([sk.pos[i] for i in ids]); g.j['skins'].append(dict(joints=list(range(len(ids))), inverseBindMatrices=g.acc(ibm.reshape(-1, 16), 5126, 'MAT4')))
    lut = np.zeros(len(sk.names), int); [lut.__setitem__(i, k) for i, k in m.items()]
    for name, ps, tx in meshes:
        V = np.concatenate([p.V for p in ps]).astype(np.float32); N = np.concatenate([p.N for p in ps]); UV = np.concatenate([p.UV for p in ps]); J = lut[np.concatenate([p.J for p in ps])]; W = np.concatenate([p.W for p in ps]); C = np.concatenate([p.C for p in ps]); o = 0; F = []
        for p in ps: F.append(p.F + o); o += len(p.V)
        F = np.concatenate(F); J = np.where(W > 1e-4, J, 0); wq = np.round(W / W.sum(1, keepdims=True) * 255).astype(int); wq[np.arange(len(wq)), wq.argmax(1)] += 255 - wq.sum(1)
        nq = np.zeros((len(N), 4), np.int8); nq[:, :3] = np.round(unit(N) * 127)
        at = dict(POSITION=g.acc(V, 5126, 'VEC3', 34962, minmax=True), NORMAL=g.acc(nq, 5120, 'VEC3', 34962, norm=True, stride=4), TEXCOORD_0=(g.acc(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', 34962, norm=True) if UV.max() <= 1.001 else g.acc(UV.astype(np.float32), 5126, 'VEC2', 34962)),
                  JOINTS_0=g.acc(J.astype(np.uint8), 5121, 'VEC4', 34962), WEIGHTS_0=g.acc(wq.astype(np.uint8), 5121, 'VEC4', 34962, norm=True), COLOR_0=g.acc(np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', 34962, norm=True))
        mat = dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=dict(index=tex[tx]), metallicFactor=0), extras={})
        if name.endswith('_overlay'): mat['alphaMode'] = 'BLEND'
        g.j['materials'].append(mat); pr = dict(attributes=at, indices=g.acc(F.astype(np.uint32 if len(V) > 65535 else np.uint16).ravel(), 5125 if len(V) > 65535 else 5123, 'SCALAR', 34963), material=len(g.j['materials']) - 1); me = dict(name=name, primitives=[pr])
        mo = [k for k in MORPHS if any(k in p.morphs and np.abs(p.morphs[k]).max() > 1e-5 for p in ps)]
        if mo: pr['targets'] = [dict(POSITION=g.sparse(np.concatenate([p.morphs.get(k, np.zeros_like(p.V)) for p in ps]))) for k in mo]; me['extras'] = dict(targetNames=mo); me['weights'] = [0] * len(mo)
        g.j['meshes'].append(me); g.j['nodes'].append(dict(name=name, mesh=len(g.j['meshes']) - 1, skin=0)); g.j['scenes'][0]['nodes'].append(len(g.j['nodes']) - 1)
    ex = dict(chains=[c for c in sk.chains if sk.names.index(c['root']) in keep], colliders=sk.colliders, extraTextures={k: v for k, v in tex.items()}); ex.update(extras or {}); g.j['scenes'][0]['extras'] = ex
    g.save(path); return len(g.b)
