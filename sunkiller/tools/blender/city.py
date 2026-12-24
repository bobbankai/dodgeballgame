"""Everything Hearthdeep, the house and the lake need that the shared kits do not have.
   blender -b --factory-startup -P city.py -- houses <houses.glb> <out.glb>     far houses: a hundred triangles each, wearing a picture of the real ones
   blender -b --factory-startup -P city.py -- terraces <out.glb>                 the walls the city stands on, baked the same way
   blender -b --factory-startup -P city.py -- rock|deck|room <out.glb>           sculpted stone, painted per vertex
   blender -b --factory-startup -P city.py -- roof <out.glb>                     the roof that breaks: fractured, dropped by the rigid body solver, baked to tracks
   blender -b --factory-startup -P city.py -- people <chars dir> <out.glb>       the cast again, light enough to stand about by the dozen
Game axes in the text below: x right, y up, z towards the viewer. Blender sees (x, -z, y)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from giant import *
import bmesh
from mathutils import Matrix, Vector
ARG = sys.argv[sys.argv.index('--') + 1:]; WHAT, ARG = ARG[0], ARG[1:]; OUT = ARG[-1]; pi = math.pi; reset()
def B3(p): p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11
def srgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def ramp(x, stops):
    xs = [s for s, _ in stops]; cs = np.array([srgb(c) for _, c in stops]); return np.stack([np.interp(x, xs, cs[:, k]) for k in range(3)], -1)
def export(path, tex=False, q=86, attrs=False):
    kw = dict(filepath=path, export_format='GLB', export_animations=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_normals=True, export_texcoords=tex, export_materials='EXPORT', export_image_format='WEBP' if tex else 'NONE', export_image_quality=q, export_yup=True, export_extras=True, export_tangents=False, export_attributes=attrs)
    ok = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); log('wrote', path, os.path.getsize(path) // 1024, 'KB')
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

# ── simple shapes that wear a baked picture ─────────────────────────────────────────────────────────────────────────
class Low:
    """flat faces in game axes; each belongs to an island, a rectangle (in metres) of one shared atlas. `id` tells windows apart"""
    def __init__(self, name): self.name, self.v, self.f, self.uv, self.fi, self.id, self.isl = name, [], [], [], [], [], []
    def island(self, w, h, d=1.0): self.isl.append([w, h, d]); return len(self.isl) - 1
    def face(self, pts, uv, isl, id=0): b = len(self.v); self.v += [np.asarray(p, float) for p in pts]; self.uv += [tuple(q) for q in uv]; self.fi += [isl] * len(pts); self.id += [id] * len(pts); self.f.append(tuple(range(b, b + len(pts))))
    def rect(self, o, u, v, w, h, nu=1, nv=1, id0=0, d=1.0, isl=None, at=(0, 0)):
        """from corner o, w metres along u and h along v; looks along u x v"""
        o, u, v = (np.asarray(x, float) for x in (o, u, v)); isl = self.island(w, h, d) if isl is None else isl
        for i in range(nu):
            for j in range(nv): a, b, c, e = w * i / nu, w * (i + 1) / nu, h * j / nv, h * (j + 1) / nv; self.face([o + u * a + v * c, o + u * b + v * c, o + u * b + v * e, o + u * a + v * e], [(at[0] + a, at[1] + c), (at[0] + b, at[1] + c), (at[0] + b, at[1] + e), (at[0] + a, at[1] + e)], isl, id0 + i * nv + j + 1 if id0 else 0)
        return isl
    def poly(self, pts, u, v, d=1.0):
        """any flat polygon, mapped by its own axes"""
        P = np.asarray(pts, float); u, v = np.asarray(u, float), np.asarray(v, float); a, b = P @ u, P @ v; isl = self.island(a.max() - a.min(), b.max() - b.min(), d); self.face(P, list(zip(a - a.min(), b - b.min())), isl); return isl
    def box(self, lo, hi, faces='fblrt', d=1.0):
        (x0, y0, z0), (x1, y1, z1) = lo, hi; X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
        if 'f' in faces: self.rect((x0, y0, z1), X, Y, x1 - x0, y1 - y0, d=d)
        if 'b' in faces: self.rect((x1, y0, z0), -X, Y, x1 - x0, y1 - y0, d=d)
        if 'r' in faces: self.rect((x1, y0, z1), -Z, Y, z1 - z0, y1 - y0, d=d)
        if 'l' in faces: self.rect((x0, y0, z0), Z, Y, z1 - z0, y1 - y0, d=d)
        if 't' in faces: self.rect((x0, y1, z1), X, -Z, x1 - x0, z1 - z0, d=d)
        if 'u' in faces: self.rect((x0, y0, z0), X, Z, x1 - x0, z1 - z0, d=d)
def pack(lows, W, H, pad=4):
    """shelf packing at the finest scale that fits; returns pixels per metre"""
    def attempt(D):
        L = sorted(((h * d * D + pad, w * d * D + pad, l, i) for l, lo in enumerate(lows) for i, (w, h, d) in enumerate(lo.isl)), key=lambda q: (-q[0], -q[1])); shelves = []; y = 0; place = {}
        for hh, ww, l, i in L:
            if ww > W: return None
            for s in shelves:
                if s[1] + ww <= W and hh <= s[2]: place[(l, i)] = (s[1], s[0]); s[1] += ww; break
            else:
                if y + hh > H: return None
                shelves.append([y, ww, hh]); place[(l, i)] = (0, y); y += hh
        return place
    a, b = 2.0, 300.0
    for _ in range(26): m = (a + b) / 2; a, b = (m, b) if attempt(m) else (a, m)
    P = attempt(a)
    for l, lo in enumerate(lows): lo.px = [((P[(l, i)][0] + pad / 2 + u * lo.isl[i][2] * a) / W, (P[(l, i)][1] + pad / 2 + v * lo.isl[i][2] * a) / H) for (u, v), i in zip(lo.uv, lo.fi)]
    return a
def build(lo, mat, off=(0, 0, 0)):
    me = bpy.data.meshes.new(lo.name); me.from_pydata([tuple(p) for p in B3(np.array(lo.v) + V(off))], [], lo.f); uv = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); uv.data.foreach_set('uv', np.array(lo.px, np.float32)[vi].ravel()); at = me.attributes.new('_ID', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.array(lo.id, np.float32)); me.materials.append(mat); me.update(); o = bpy.data.objects.new(lo.name, me); bpy.context.scene.collection.objects.link(o); return o
def emitter(name, strength, color=(1, 0.62, 0.25)):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*color, 1); e.inputs['Strength'].default_value = strength; o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); return m
def bake_atlas(pairs, W, H, name, lamps=lambda i: [], ext=0.30, dist=0.95, samples=24, aod=2.2, ground=True, gain=1.0):
    """pairs: (real thing, stand-in), far apart. Returns two images: the paint, and (lamplight, openness, window) as rgb"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); sc.world.light_settings.distance = aod; bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = ext; bk.max_ray_distance = dist; bk.margin = 5; bk.margin_type = 'EXTEND'; bk.use_clear = False; out = {}; mat = pairs[0][1].data.materials[0]; nt = mat.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
    if ground: gm = material('ground', (0.25, 0.23, 0.2)); bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, -0.02)); bpy.context.object.data.materials.append(gm); fl = bpy.context.object
    for key, kind, filt, sm in (('paint', 'DIFFUSE', {'COLOR'}, 4), ('mask', 'EMIT', None, 6), ('ao', 'AO', None, samples), ('light', 'DIFFUSE', {'DIRECT', 'INDIRECT'}, samples * 3)):
        img = bpy.data.images.new(name + '_' + key, W, H, alpha=True, float_buffer=True); img.generated_color = (0, 0, 0, 0); node.image = img; sc.cycles.samples = sm; L = []
        for i, (hi, lo) in enumerate(pairs):
            if key == 'light': L = [bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT')) for _ in lamps(i)]; [(setattr(o.data, 'energy', e), setattr(o.data, 'color', (1, 0.62, 0.25)), setattr(o.data, 'shadow_soft_size', 0.12), setattr(o, 'location', tuple(B3(V(p)) + V(hi.location))), sc.collection.objects.link(o)) for o, (p, e) in zip(L, lamps(i))]
            bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; kw = dict(type=kind, use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=dist, margin=5, use_clear=False)
            if filt: kw['pass_filter'] = filt
            bpy.ops.object.bake(**kw)
            for o in L: bpy.data.objects.remove(o)
        a = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(a); out[key] = a.reshape(H, W, 4); log('baked', key, out[key][..., :3].mean().round(4))
    nt.nodes.remove(node)
    if ground: bpy.data.objects.remove(fl)
    return out
def finish_atlas(out, mat, W, H, name, gain=1.0, fill='#15110d'):
    """write the two pictures and hang them on the material (base colour, emissive)"""
    enc = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055); pa = out['paint']; al = np.clip(pa[..., 3:4], 0, 1); rgb = enc(np.clip(pa[..., :3], 0, 1)); rgb = rgb * al + srgb(fill) * (1 - al); lt = np.sqrt(np.clip(lum(out['light'][..., :3]) * gain, 0, 1)); mk = np.clip(lum(out['mask'][..., :3]) / 0.66, 0, 1); ao = np.clip(out['ao'][..., 0], 0, 1); ao = np.where(out['ao'][..., 3] > 0.01, ao, 0.35); nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
    for key, c, cs, sock in (('paint', rgb, 'sRGB', 'Base Color'), ('light', np.stack([lt, ao, mk], -1), 'Non-Color', 'Emission Color')):
        im = bpy.data.images.new(name + '_' + key + '8', W, H, alpha=False); im.colorspace_settings.name = cs; px = np.ones((H, W, 4), np.float32); px[..., :3] = c; im.pixels.foreach_set(px.ravel()); im.filepath_raw = f'/tmp/{name}_{key}.png'; im.file_format = 'PNG'; im.save(); n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; nt.links.new(n.outputs[0], bs.inputs[sock])
    bs.inputs['Emission Strength'].default_value = 1.0
def recolour():
    """Hearthdeep's own colours on the village kit: green copper roofs, tarred timber, plaster yellowed by lamp smoke"""
    for im in bpy.data.images:
        if im.size[0] == 0: continue
        n = im.name; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); c = a[..., :3]; l = lum(c)
        if 'RoundTiles' in n: c = ramp(np.clip((l - 0.18) * 1.5, 0, 1), [(0, '#0e1714'), (0.35, '#27443b'), (0.7, '#4d7565'), (1, '#8fb099')]) * 0.86 + c * 0.14
        elif 'WoodTrim' in n: c = ramp(l, [(0, '#0d0806'), (0.3, '#2c1d13'), (0.6, '#5a4029'), (1, '#94734a')]) * 0.8 + c * 0.2
        elif 'Plaster' in n: c = ramp(l, [(0, '#2a241a'), (0.5, '#6f6348'), (0.8, '#a8966a'), (1, '#cdb988')]) * 0.8 + c * 0.2
        elif 'Brick' in n: c = ramp(l, [(0, '#12130f'), (0.4, '#3d3c33'), (0.75, '#78725f'), (1, '#aaa184')]) * 0.8 + c * 0.2
        a[..., :3] = np.clip(c, 0, 1); im.pixels.foreach_set(a.ravel()); im.update()

if WHAT == 'houses':
    bpy.ops.import_scene.gltf(filepath=ARG[0]); recolour(); HI = {o.name.split('.')[0]: o for o in bpy.context.scene.objects if o.type == 'MESH'}; glass = emitter('glass', 1.0); inner = emitter('inner', 0.7)
    SPEC = {'houseA': (6, 8, 2, 0), 'houseB': (4, 6, 2, 1), 'houseC': (6, 6, 1, 0), 'houseD': (8, 10, 2, 1), 'houseE': (4, 8, 3, 0), 'houseF': (4, 4, 1, 0), 'tower': (4, 4, 3, 0)}; lows, pairs = [], []; X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1)); e = 0.05
    for k, (n, (w, d, fl, bal)) in enumerate(SPEC.items()):
        o = HI[n]; o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
        for i, m in enumerate(o.data.materials):
            if 'WindowGlass' in m.name: o.data.materials[i] = glass
        # a lit room behind the lattices
        me = o.data; bm = bmesh.new(); bm.from_mesh(me); me.materials.append(inner); mi = len(me.materials) - 1; hw, hd, H = w / 2, d / 2, fl * 3.0; q = 0.42
        for f in range(fl):
            c = [(-hw + q, f * 3 + 0.25, hd - q), (hw - q, f * 3 + 0.25, hd - q), (hw - q, f * 3 + 0.25, -hd + q), (-hw + q, f * 3 + 0.25, -hd + q)]
            for i in range(4): a, b = V(c[i]), V(c[(i + 1) % 4]); vs = [bm.verts.new(tuple(B3(p))) for p in (a, b, b + Y * 2.5, a + Y * 2.5)]; fc = bm.faces.new(vs); fc.material_index = mi
        bm.to_mesh(me); bm.free(); L = Low(n); hw += e; hd += e; ID = 1
        for (ox, oz), u, ww, cnt in (((-hw, hd), X, 2 * hw, w // 2), ((hw, -hd), -X, 2 * hw, w // 2), ((hw, hd), -Z, 2 * hd, d // 2), ((-hw, -hd), Z, 2 * hd, d // 2)): L.rect((ox, 0, oz), u, Y, ww, H, cnt, fl, ID, d=0.55 if u is not X and (u == -X).all() else 1.0); ID += cnt * fl
        if n != 'tower':
            P = B3(points(o)); mt = np.empty(len(o.data.polygons), int); o.data.polygons.foreach_get('material_index', mt); ti = [i for i, m in enumerate(o.data.materials) if m and 'RoundTiles' in m.name][0]; vi = np.unique([v for p in o.data.polygons if p.material_index == ti for v in p.vertices]).astype(int); Q = points(o)[vi]; gx, gy, gz = np.abs(Q[:, 0]), Q[:, 2], -Q[:, 1]; ex, top = gx.max(), gy.max() - 0.12; zf, zb = gz.max() - 0.08, gz.min() + 0.08; ey = gy[gx > ex - 0.12].mean(); sl = V((0, top, 0)) - V((ex, ey, 0)); LN = float(np.linalg.norm(sl)); sl = sl / LN; D = zf - zb; nn = V((sl[1], -sl[0], 0)) * 0.03
            L.rect(V((ex, ey, zf)) + nn, -Z, sl, D, LN, 2, 2); L.rect(V((-ex, ey, zb)) + nn * V((-1, 1, 1)), Z, sl * V((-1, 1, 1)), D, LN, 2, 2)
            for s, zz in ((1, hd + 0.05), (-1, -hd - 0.05)): gb = [(-hw * s, H, zz), (hw * s, H, zz), (0, top - 0.35, zz)]; L.poly(gb, X * s, Y, d=1.0 if s > 0 else 0.55)
            for s, zz in ((1, zf), (-1, zb)): t = 0.34; L.poly([(ex * s, ey - 0.05, zz), (0, top, zz), (0, top - t * 1.35, zz), ((ex - 0.15) * s, ey - t, zz)], X * s, Y, d=0.8); L.poly([(-ex * s, ey - 0.05, zz), (-(ex - 0.15) * s, ey - t, zz), (0, top - t * 1.35, zz), (0, top, zz)], X * s, Y, d=0.8)
            for s in (1, -1): # the dark underside of the eaves
                a = [(ex * s, ey - 0.16, zf), (ex * s, ey - 0.16, zb), (hw * s, H + 0.02, zb), (hw * s, H + 0.02, zf)]; L.poly(a if s > 0 else a[::-1], Z, X * s, d=0.35)
            cx, cy, cz = hw * 0.5, H + 0.6, -hd * 0.35; cb = Q[(np.abs(Q[:, 0] - cx) < 0.1)]; L.box((cx - 0.40, H + 0.9, cz - 0.42), (cx + 0.40, H + 3.32, cz + 0.42), 'fblrt', 0.9)
        else:
            top, ey, ex = 13.6, 8.75, 2.83
            for i in range(4): a = i * pi / 2; R = lambda p, a=a: V((p[0] * math.cos(a) + p[2] * math.sin(a), p[1], -p[0] * math.sin(a) + p[2] * math.cos(a))); prof = [(ex, ey), (2.15, 10.15), (1.4, 11.6), (0.62, 12.9), (0.12, 14.2)]; pp = [R((r, y, r)) for r, y in prof] + [R((-r, y, r)) for r, y in prof[::-1]]; u = R((1, 0, 0)); isl = L.island(2 * ex, 7.5); vv = 0
            for i in range(4):
                a = i * pi / 2; R = lambda p, a=a: V((p[0] * math.cos(a) + p[2] * math.sin(a), p[1], -p[0] * math.sin(a) + p[2] * math.cos(a))); vv = 0
                for (r0, y0), (r1, y1) in zip(prof, prof[1:]): h = math.hypot(r1 - r0, y1 - y0); L.face([R((-r0, y0, r0)), R((r0, y0, r0)), R((r1, y1, r1)), R((-r1, y1, r1))], [(ex - r0, vv), (ex + r0, vv), (ex + r1, vv + h), (ex - r1, vv + h)], isl if i == 0 else isl); vv += h
        if bal:
            L.box((-hw, 2.72, hd), (hw, 3.05, hd + 1.95), 'flru', 0.8); L.rect((-hw, 3.0, hd + 1.95), X, Y, 2 * hw, 1.1); L.rect((hw, 3.0, hd + 1.95), -Z, Y, 1.95, 1.1, d=0.7); L.rect((-hw, 3.0, hd), Z, Y, 1.95, 1.1, d=0.7); L.rect((-hw, 3.06, hd + 1.95), X, -Z, 2 * hw, 1.95, d=0.5)
        lows.append(L); o.location = (k * 60 - 180, 0, 0); pairs.append([o, L])
    W, H = 2048, 1024; D = pack(lows, W, H); log('pixels per metre', round(D, 1)); mat = material('city'); objs = [build(L, mat) for L in lows]
    for p, o in zip(pairs, objs): o.location = p[0].location; p[1] = o
    doors = {'houseA': 0, 'houseB': -1, 'houseC': 2, 'houseD': -1, 'houseE': 1, 'houseF': -1, 'tower': 0}
    lamps = lambda i: [((doors[lows[i].name], 2.75, SPEC[lows[i].name][1] / 2 + 0.55), 34), ((SPEC[lows[i].name][0] / 2 + 0.6, 3.1, 0.5), 20), ((-SPEC[lows[i].name][0] / 2 - 0.6, 3.1, -0.5), 20)]
    for m in (glass, inner): pass
    out = bake_atlas(pairs, W, H, 'cityhouse', lamps, samples=20); finish_atlas(out, mat, W, H, 'cityhouse', gain=0.55)
    for hi, lo in pairs: bpy.data.objects.remove(hi); lo.location = (0, 0, 0)
    print({o.name: tris(o) for _, o in pairs}); export(OUT, True, 84, True)
