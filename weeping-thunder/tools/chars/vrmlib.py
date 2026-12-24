"""VRM 0.x (VRoid) -> game character. Pure numpy: load, edit parts, pack atlases, write GLB.

A character is a list of Parts over one skeleton. Bones keep identity rest rotations (T-pose), and the
model is turned to face +Z. `region` tells the shader what a vertex is made of (see REGION).
"""
import json, struct, io, os
import numpy as np
from PIL import Image

REGION = dict(skin=0, face=1, eye=2, line=3, mouth=4, hair=5, cloth=6, lining=7, metal=8, leather=9, glow=10)
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Part:
    def __init__(s, name, pos, nrm, uv, joints, weights, tris, image, region, morphs=None, mask=None, outline=1.0, group='body', ao=None):
        s.name, s.pos, s.nrm, s.uv, s.joints, s.weights, s.tris = name, pos, nrm, uv, joints, weights, tris
        s.image, s.region, s.morphs, s.mask, s.group = image, region, morphs or {}, mask, group
        n = len(pos)
        s.outline = np.full(n, outline, np.float32) if np.isscalar(outline) else outline
        s.ao = np.full(n, 1. if ao is None else ao, np.float32) if ao is None or np.isscalar(ao) else ao
        s.reg = None  # optional per-vertex region override

    def keep(s, tmask):
        s.tris = s.tris[tmask]
        used = np.unique(s.tris)
        re = np.full(len(s.pos), -1, np.int64); re[used] = np.arange(len(used))
        s.tris = re[s.tris]
        for k in ('pos', 'nrm', 'uv', 'joints', 'weights', 'outline', 'ao'):
            setattr(s, k, getattr(s, k)[used])
        s.morphs = {k: v[used] for k, v in s.morphs.items()}
        if s.reg is not None: s.reg = s.reg[used]
        return s


class Char:
    def __init__(s):
        s.bones = []    # name, parent, world pos
        s.parts = []
        s.springs = []  # {name, bones:[...], stiffness, drag, gravity, radius}
        s.colliders = []

    def bi(s, name):
        for i, b in enumerate(s.bones):
            if b[0] == name: return i
        raise KeyError(name)

    def bp(s, name): return s.bones[s.bi(name)][2]

    def add_bone(s, name, parent, pos):
        s.bones.append([name, s.bi(parent) if isinstance(parent, str) else parent, np.array(pos, float)])
        return len(s.bones) - 1

    def part(s, sub):
        return next(p for p in s.parts if sub in p.name)


def _acc(g, B, i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); n = NC[a['type']]; d = np.dtype(CT[a['componentType']])
    st = bv.get('byteStride', 0)
    if st and st != d.itemsize * n:
        raw = np.frombuffer(B, np.uint8, st * (a['count'] - 1) + d.itemsize * n, o)
        idx = np.arange(a['count'])[:, None] * st + np.arange(d.itemsize * n)[None]
        x = raw[idx].copy().view(d).reshape(-1, n)
    else:
        x = np.frombuffer(B, d, a['count'] * n, o).reshape(-1, n)
    return x[:, 0] if n == 1 else x


REG_RULES = [('FaceBrow', 'line'), ('FaceMouth', 'mouth'), ('EyeIris', 'eye'), ('EyeHighlight', 'eye'), ('EyeWhite', 'eye'), ('_Face_', 'face'),
             ('Eyelash', 'line'), ('Eyeline', 'line'), ('EyeExtra', 'line'), ('_Body_', 'skin'), ('Shoes', 'leather'), ('HAIR', 'hair'), ('Hair', 'hair')]


def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n]); B = b[20 + n + 8:]
    v = g['extensions']['VRM']; N = g['nodes']
    par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}
    hb = {h['node']: h['bone'] for h in v['humanoid']['humanBones']}
    wp = {}

    def world(i):
        if i not in wp:
            t = np.array(N[i].get('translation', [0, 0, 0]), float)
            wp[i] = t + (world(par[i]) if i in par else 0)
        return wp[i]
    skins = g['skins']; used = set()
    for s in skins: used |= set(s['joints'])
    used |= set(hb)
    for i in list(used):
        while i in par and i != next(k for k, x in hb.items() if x == 'hips'):
            i = par[i]
            used.add(i)
    hips = next(k for k, x in hb.items() if x == 'hips')
    c = Char(); mp = {}
    names = set()

    def visit(i, p):
        if i not in used: return
        nm = hb.get(i) or N[i]['name'].replace('J_Bip_', '').replace('J_Sec_', 's_').replace('J_Adj_', 'a_')
        if nm.startswith('HairJoint'): nm = f'h_{len(names)}'
        while nm in names: nm += '_'
        names.add(nm)
        w = world(i) * np.array([-1, 1, -1])
        mp[i] = len(c.bones); c.bones.append([nm, p, w])
        for k in N[i].get('children', []): visit(k, mp[i])
    visit(hips, -1)
    imgs = {}

    def image(t):
        if t is None: return None
        k = g['textures'][t]['source']
        if k not in imgs:
            bv = g['bufferViews'][g['images'][k]['bufferView']]; o = bv.get('byteOffset', 0)
            imgs[k] = Image.open(io.BytesIO(B[o:o + bv['byteLength']])).convert('RGBA')
        return imgs[k]
    tcache = {}

    def tinted(t, mc):
        k = (t, tuple(mc[:3]))
        if k not in tcache:
            im = image(t); a = np.asarray(im).astype(np.float32).copy()
            if min(mc[:3]) < .999: a[..., :3] *= np.clip(np.array(mc[:3], np.float32), 0, 1)
            tcache[k] = Image.fromarray(a.astype(np.uint8), 'RGBA')
        return tcache[k]
    skin_of = {x['mesh']: x.get('skin') for x in N if 'mesh' in x}
    for mi, m in enumerate(g['meshes']):
        jl = skins[skin_of[mi]]['joints']; jm = np.array([mp.get(j, mp.get(par.get(j), 0)) for j in jl])
        bymat = {}
        for pr in m['primitives']: bymat.setdefault((pr['material'], tuple(sorted(pr['attributes'].items()))), []).append(pr)
        for (mat, _), prs in bymat.items():
            pr = prs[0]; at = pr['attributes']
            tris = np.concatenate([_acc(g, B, q['indices']).reshape(-1, 3) for q in prs]).astype(np.int64)
            f = np.array([-1, 1, -1], np.float32)
            pos = _acc(g, B, at['POSITION']) * f; nrm = _acc(g, B, at['NORMAL']) * f
            w = _acc(g, B, at['WEIGHTS_0']).astype(np.float32)
            j = jm[_acc(g, B, at['JOINTS_0']).astype(int)]; j = np.where(w > 0, j, 0)
            mo = {}
            tn = (pr.get('extras') or {}).get('targetNames') or (m.get('extras') or {}).get('targetNames') or []
            for k, t in enumerate(pr.get('targets', [])): mo[tn[k].split('Fcl_')[-1]] = _acc(g, B, t['POSITION']) * f
            name = g['materials'][mat]['name']; tp = v['materialProperties'][mat]['textureProperties']; mc = v['materialProperties'][mat]['vectorProperties'].get('_Color', [1, 1, 1, 1])
            reg = next((r for s, r in REG_RULES if s in name), 'cloth')
            spe = tp.get('_EmissionMap') if reg == 'hair' else None
            p = Part(name, pos, nrm, _acc(g, B, at['TEXCOORD_0']).astype(np.float64), j, w, tris, tinted(tp['_MainTex'], mc), REGION[reg], mo,
                     mask=image(spe), group='face' if 'Face' in m['name'] else 'body')
            p.outkey = image(tp.get('_OutlineWidthTexture')) if reg == 'face' else None
            c.parts.append(p.keep(np.ones(len(tris), bool)))
    seen = set()
    for s in v['secondaryAnimation']['boneGroups']:
        for r in s['bones']:
            if r not in mp: continue
            def chain(i, acc):
                acc = acc + [c.bones[mp[i]][0]]
                kids = [k for k in N[i].get('children', []) if k in mp]
                if not kids:
                    c.springs.append(dict(bones=acc, stiffness=round(min(s['stiffiness'], 2), 3), drag=round(s['dragForce'], 3), gravity=round(s['gravityPower'], 3),
                                          radius=round(s.get('hitRadius', .02), 3), kind='hair' if acc[0].startswith('h_') else 'cloth'))
                for k in kids: chain(k, acc)
            if r in seen: continue
            seen.add(r); chain(r, [])
    return c


def smooth_normals(pos, tris, eps=1e-4):
    fn = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
    key = np.round(pos / eps).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    acc = np.zeros((inv.max() + 1, 3))
    # angle weighted
    for k in range(3):
        a = pos[tris[:, (k + 1) % 3]] - pos[tris[:, k]]; b = pos[tris[:, (k + 2) % 3]] - pos[tris[:, k]]
        cs = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-12)
        ang = np.arccos(np.clip(cs, -1, 1))[:, None]
        nn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        np.add.at(acc, inv[tris[:, k]], nn * ang)
    r = acc[inv]; l = np.linalg.norm(r, axis=1, keepdims=True)
    return np.where(l > 1e-6, r / np.maximum(l, 1e-6), [0, 1, 0]).astype(np.float32)


def bleed(im, it=6):
    """Spread colour under transparent texels so mipmaps and alpha edges stay clean."""
    a = np.asarray(im).astype(np.float32).copy()
    if a[..., 3].min() > 250: return im
    rgb = a[..., :3]; al = (a[..., 3:] > 24).astype(np.float32)
    small = [(rgb * al, al)]
    while min(small[-1][0].shape[:2]) > 2:
        c, w = small[-1]; h, wd = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2
        c = c[:h, :wd].reshape(h // 2, 2, wd // 2, 2, 3).sum((1, 3)); w = w[:h, :wd].reshape(h // 2, 2, wd // 2, 2, 1).sum((1, 3))
        small.append((c, w))
    c, w = small[-1]; cur = c / np.maximum(w, 1e-6)
    for c, w in reversed(small[:-1]):
        up = np.asarray(Image.fromarray(np.clip(cur, 0, 255).astype(np.uint8)).resize((c.shape[1], c.shape[0]), Image.BILINEAR)).astype(np.float32)
        cur = np.where(w > 0, c / np.maximum(w, 1e-6), up)
    a[..., :3] = np.where(al > 0, rgb, cur)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def bias_of(p):
    """How far (m) a layer is pushed away from the eye, so what is worn over it always wins."""
    if getattr(p, 'bias', None) is not None: return p.bias
    n = p.name
    if p.group != 'body': return 0.
    if n == 'suit': return .024
    if n in ('hak_top', 'hak_left', 'hak_right'): return .030
    if n == 'coat': return .010
    if p.region == REGION['skin']: return .018
    return 0.


def relief_of(im, k=1.):
    """Relief read back out of a painted texture: what is darker than its surroundings lies lower."""
    from scipy.ndimage import gaussian_filter
    a = np.asarray(im.convert('RGB').resize((min(im.width, 1024), min(im.height, 1024)), Image.LANCZOS)).astype(np.float32).mean(-1); h = gaussian_filter(a, .8) - gaussian_filter(a, a.shape[0] / 60); h = np.tanh(h / (np.percentile(np.abs(h), 97) + 1e-3)) * 1.6; gy, gx = np.gradient(h); return Image.fromarray((np.clip(np.stack([.5 - gx * k * .5, .5 - gy * k * .5, np.full_like(gx, .1)], -1), 0, 1) * 255).astype(np.uint8), 'RGB')


INK = .45  # how far the middle of an inner line lowers the fourth number


def inside(uv, tris):
    """Hair looks the same wherever one takes it from its picture: every lock that hangs over the right edge is moved to the left until it is inside, instead of being smeared along the edge."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n = len(uv); k, lab = connected_components(coo_matrix((np.ones(len(tris) * 2), (np.r_[tris[:, 0], tris[:, 1]], np.r_[tris[:, 1], tris[:, 2]])), (n, n)), False); hi, lo = np.full(k, -9.), np.full(k, 9.); np.maximum.at(hi, lab, uv[:, 0]); np.minimum.at(lo, lab, uv[:, 0]); uv = uv.copy(); uv[:, 0] -= np.maximum(0, np.minimum(hi - 1, lo))[lab]; return uv


def pack(parts, size, sizes, pad=6):
    """Shelf-pack every distinct part image; remap UVs. sizes: {name substring: (w,h)}."""
    items = {}
    for p in parts:
        k = id(p.image)
        if k not in items:
            wh = next((s for n, s in sizes.items() if n in p.name), (256, 256)); rl = getattr(p.image, 'relief', None); rl = rl if rl is not None else relief_of(p.image, {5: .9, 6: .55, 9: .5}.get(p.region, .2)) if p.region in (5, 6, 7, 9) and min(p.image.size) > 100 else None; items[k] = [p.image, wh, p.mask, None, p.name, rl]
    order = sorted(items.values(), key=lambda x: (-x[1][1], -x[1][0])); x = y = sh = 0
    atlas = Image.new('RGBA', (size, size), (0, 0, 0, 0)); mask = Image.new('RGB', (size, size), (0, 0, 0)); relief = Image.new('RGB', (size, size), (128, 128, 15))
    skyline = np.zeros(size, int)
    for it in order:
        w, h = it[1]; best = None
        for xx in range(0, size - w + 1, 16):
            yy = skyline[xx:xx + w].max()
            if yy + h <= size and (best is None or yy < best[1]): best = (xx, yy)
        assert best, f'atlas full at {it[4]}'
        x, y = best; skyline[x:x + w] = y + h; it[3] = (x, y)
        im = bleed(it[0]).resize((w - 2 * pad, h - 2 * pad), Image.LANCZOS); a = np.asarray(im); ink = getattr(it[0], 'ink', None)
        if ink is not None: from scipy.ndimage import gaussian_filter; q = np.asarray(Image.fromarray(gaussian_filter(ink.astype(np.float32), .75 * ink.shape[1] / w), 'F').resize((w - 2 * pad, h - 2 * pad), Image.BILINEAR)); a = a.copy(); a[..., 3] = (a[..., 3] * (1 - INK * np.clip(q, 0, 1))).astype(np.uint8)  # lines drawn inside the figure (see paint.py)
        a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'edge'); atlas.paste(Image.fromarray(a, 'RGBA'), (x, y))
        if it[2] is not None:
            m = np.asarray(it[2].convert('RGB').resize((w - 2 * pad, h - 2 * pad), Image.LANCZOS)); m = np.pad(m, ((pad, pad), (pad, pad), (0, 0)), 'edge')
            mask.paste(Image.fromarray(m), (x, y))
        if it[5] is not None: m = np.pad(np.asarray(it[5].resize((w - 2 * pad, h - 2 * pad), Image.LANCZOS)), ((pad, pad), (pad, pad), (0, 0)), 'edge'); relief.paste(Image.fromarray(m), (x, y))
    for p in parts:
        it = items[id(p.image)]; (w, h), (x, y) = it[1], it[3]
        uv = p.uv - np.floor(p.uv.min(0)) if (p.uv.min() < -.01 or p.uv.max() > 1.01) else p.uv
        if p.region == 5 and uv[:, 0].max() > 1.01: uv = inside(uv, p.tris)  # locks that lie past the edge of the picture
        uv = np.clip(uv, 0, 1)
        p.auv = np.stack([(x + pad + uv[:, 0] * (w - 2 * pad)) / size, (y + pad + uv[:, 1] * (h - 2 * pad)) / size], 1)
    return atlas, mask, relief


def face_normals(c, parts):
    """Clean anime face shading: blend real normals toward an egg around the head, keep a hint of nose and jaw."""
    head = c.bp('head')
    f = next(p for p in parts if p.region == REGION['face'])
    ctr = np.array([head[0], f.pos[:, 1].mean() - 0.01, head[2] - 0.015])
    for p in parts:
        d = (p.pos - ctr) / np.array([.95, 1.35, 1.0]); e = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
        e[:, 1] *= .55; e /= np.linalg.norm(e, axis=1, keepdims=True)
        k = .84 if p.region == REGION['face'] else 1.
        # ears and neck keep their own shape
        side = np.clip((np.abs(p.pos[:, 0] - ctr[0]) - .066) / .012, 0, 1)[:, None] * (p.region == REGION['face'])
        low = np.clip((f.pos[:, 1].min() + .03 - p.pos[:, 1]) / .03, 0, 1)[:, None]
        k = k * (1 - side) * (1 - .8 * low)
        n = p.nrm * (1 - k) + e * k
        p.nrm = (n / np.linalg.norm(n, axis=1, keepdims=True)).astype(np.float32)


class GLB:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='weeping-thunder'), accessors=[], bufferViews=[], buffers=[{}], meshes=[], nodes=[], skins=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], scenes=[dict(nodes=[])], scene=0); s.b = bytearray()

    def view(s, data, target=None, stride=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(data))
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        s.b += data; s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1

    def acc(s, a, norm=False, target=34962, mm=False):
        ct = {np.dtype(v): k for k, v in CT.items()}[a.dtype]; n = 1 if a.ndim == 1 else a.shape[1]
        sz = a.dtype.itemsize * n; st = None
        if target == 34962 and sz % 4:
            pad = (4 - sz % 4) // a.dtype.itemsize; a2 = np.concatenate([a, np.zeros((len(a), pad), a.dtype)], 1); st = a2.dtype.itemsize * a2.shape[1]
            v = s.view(a2.tobytes(), target, st)
        else: v = s.view(a.tobytes(), target)
        d = dict(bufferView=v, componentType=ct, count=len(a), type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[n])
        if norm: d['normalized'] = True
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1

    def image(s, im, q=90, lossless=False):
        f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6, lossless=lossless, exact=False)
        s.j['images'].append(dict(bufferView=s.view(f.getvalue()), mimeType='image/webp'))
        s.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(s.j['images']) - 1))))
        s.j['extensionsUsed'] = sorted(set(s.j.get('extensionsUsed', []) + ['EXT_texture_webp']))
        return len(s.j['textures']) - 1

    def jpeg(s, im, q=90):
        f = io.BytesIO(); im.save(f, 'JPEG', quality=q, subsampling=0, optimize=True); s.j['images'].append(dict(bufferView=s.view(f.getvalue()), mimeType='image/jpeg')); s.j['textures'].append(dict(sampler=0, source=len(s.j['images']) - 1)); return len(s.j['textures']) - 1

    def save(s, path):
        s.j['buffers'][0]['byteLength'] = len(s.b)
        for k in ('skins', 'materials', 'textures', 'images', 'samplers', 'meshes'):
            if not s.j[k]: del s.j[k]
        j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); b = bytes(s.b) + b'\0' * (-len(s.b) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
        return 28 + len(j) + len(b)


def write_char(c, path, face_sizes, body_sizes, face_atlas=2048, body_atlas=2048, morph_keep=None, quality=90, extras=None):
    face = [p for p in c.parts if p.group == 'face']; body = [p for p in c.parts if p.group == 'body']
    g = GLB(); G = g.j
    for p in c.parts: p.onrm = smooth_normals(p.pos, p.tris)
    if face: face_normals(c, face)
    order = ['face', 'mouth', 'eyewhite', 'iris', 'highlight', 'eyeline', 'lash', 'brow']
    face.sort(key=lambda p: next((i for i, o in enumerate(['_Face_', 'Mouth', 'EyeWhite', 'EyeIris', 'EyeHighlight', 'Eyeline', 'Eyelash', 'FaceBrow']) if o in p.name), 9))
    # nodes
    for i, (nm, p, w) in enumerate(c.bones):
        t = w - (c.bones[p][2] if p >= 0 else 0); G['nodes'].append(dict(name=nm, translation=[round(float(x), 5) for x in t]))
    for i, (nm, p, w) in enumerate(c.bones):
        if p >= 0: G['nodes'][p].setdefault('children', []).append(i)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(c.bones), 1, 1))
    for i, b in enumerate(c.bones): ibm[i, 3, :3] = -b[2]
    G['skins'].append(dict(joints=list(range(len(c.bones))), inverseBindMatrices=g.acc(ibm.reshape(-1, 16), target=None), skeleton=0))
    stats = {}
    for gname, parts, sizes, asz in (('face', face, face_sizes, face_atlas), ('body', body, body_sizes, body_atlas)):
        if not parts: continue
        atlas, mask, relief = pack(parts, asz, sizes)
        off = 0; T = []; cat = lambda k: np.concatenate([getattr(p, k) for p in parts])
        for p in parts: T.append(p.tris + off); off += len(p.pos)
        T = np.concatenate(T); nv = off
        col = np.zeros((nv, 4), np.uint8); o = 0
        for p in parts:
            n = len(p.pos); col[o:o + n, 0] = (7 if p.region == 6 and not p.name.startswith(('coat', 'sleeve')) else p.region) * 20 if p.reg is None else p.reg * 20  # 7 = cloth with no separate lining
            ol = p.outline.copy()
            if getattr(p, 'outkey', None) is not None:
                k = np.asarray(p.outkey.convert('L')); h, w = k.shape; ol = ol * k[np.clip((p.uv[:, 1] * h).astype(int), 0, h - 1), np.clip((p.uv[:, 0] * w).astype(int), 0, w - 1)] / 255
            if p.region in (REGION['eye'], REGION['line'], REGION['mouth']): ol = ol * 0
            col[o:o + n, 1] = np.clip(ol * 127, 0, 255); col[o:o + n, 2] = np.clip(p.ao * 255, 0, 255); col[o:o + n, 3] = np.clip(255 - bias_of(p) / .08 * 255, 0, 255); o += n
        w = cat('weights').astype(np.float64); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); wq = np.round(w * 255).astype(int); wq[np.arange(nv), wq.argmax(1)] += 255 - wq.sum(1)
        qn = lambda a: np.clip(np.round(a * 127), -127, 127).astype(np.int8)
        at = dict(POSITION=g.acc(cat('pos').astype(np.float32), mm=True), NORMAL=g.acc(qn(cat('nrm')), True), TEXCOORD_0=g.acc(np.round(cat('auv') * 65535).astype(np.uint16), True),
                  JOINTS_0=g.acc(cat('joints').astype(np.uint8)), WEIGHTS_0=g.acc(wq.astype(np.uint8), True), COLOR_0=g.acc(col, True), _ONRM=g.acc(qn(cat('onrm')), True))
        pr = dict(attributes=at, indices=g.acc(T.ravel().astype(np.uint16 if nv < 65536 else np.uint32), target=34963), material=len(G['materials']))
        me = dict(name=gname, primitives=[pr])
        if gname == 'face':
            names = [k for k in parts[0].morphs if morph_keep is None or k in morph_keep]
            pr['targets'] = []
            for k in names:
                d = np.concatenate([p.morphs.get(k, np.zeros_like(p.pos)) for p in parts]).astype(np.float32); pr['targets'].append(dict(POSITION=g.acc(d, mm=True)))
            me['extras'] = dict(targetNames=names); me['weights'] = [0] * len(names)
        ti = g.image(atlas, quality); tm = g.image(mask.resize((asz // 2, asz // 2)), 80); tr = g.jpeg(relief.resize((asz // 2, asz // 2), Image.LANCZOS)) if gname == 'body' else None
        G['materials'].append(dict(name=gname, pbrMetallicRoughness=dict(baseColorTexture=dict(index=ti), metallicFactor=0, roughnessFactor=1), emissiveTexture=dict(index=tm), **(dict(normalTexture=dict(index=tr)) if tr is not None else {}), alphaMode='MASK', alphaCutoff=.5, doubleSided=True))
        G['meshes'].append(me); G['nodes'].append(dict(name=gname, mesh=len(G['meshes']) - 1, skin=0)); G['scenes'][0]['nodes'].append(len(G['nodes']) - 1)
        stats[gname] = (len(T), nv)
    G['scenes'][0]['nodes'].append(0)
    G['scenes'][0]['extras'] = dict(springs=c.springs, colliders=c.colliders, height=float(max(p.pos[:, 1].max() for p in c.parts)), hips=float(c.bp('hips')[1]), **(extras or {}))
    sz = g.save(path); print(os.path.basename(path), {k: v for k, v in stats.items()}, 'bones', len(c.bones), 'springs', len(c.springs), f'{sz/1e6:.2f} MB')
