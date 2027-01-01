"""Houses put together from the CC0 Quaternius village kit, and the furniture that goes in them, packed into one GLB.
Every prop becomes one node; textures are shared and shrunk; occlusion is baked into vertex alpha.
   blender -b --factory-startup -P village.py -- <raw dir> <out.glb> <houses|props|nature>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from giant import *
from mathutils import Matrix, Euler
import bmesh
RAW, OUT, WHAT = sys.argv[sys.argv.index('--') + 1:][:3]; reset(); K = {'v': f'{RAW}/medieval_village_megakitstandard/glTF/', 'p': f'{RAW}/fantasy_props_megakitstandard/Exports/glTF/', 'n': f'{RAW}/stylized_nature_megakitstandard/glTF/'}; cache = {}; MATS = {}
def src(kit, name):
    if (kit, name) in cache: return cache[(kit, name)]
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=K[kit] + name + '.gltf'); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update(); ms = [o for o in new if o.type == 'MESH']
    for o in ms:
        me = o.data = o.data.copy(); me.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); o.parent = None
        for i, m in enumerate(me.materials):
            b = m.name.split('.')[0]; MATS.setdefault(b, m); me.materials[i] = MATS[b]
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    o = join(ms, 'src_' + name) if len(ms) > 1 else ms[0]; bpy.context.scene.collection.objects.unlink(o) if o.name in bpy.context.scene.collection.objects else None
    for c in list(o.users_collection): c.objects.unlink(o)
    cache[(kit, name)] = o; return o
def put(kit, name, p=(0, 0, 0), yaw=0.0, s=1.0, pr=(0, 0)):
    """game axes: x right, y up, z towards the viewer; yaw in degrees"""
    o = src(kit, name); n = o.copy(); n.data = o.data.copy(); bpy.context.scene.collection.objects.link(n); x, y, z = p; sc = s if isinstance(s, tuple) else (s, s, s); M = Matrix.Translation((x, -z, y)) @ Euler((math.radians(pr[0]), math.radians(pr[1]), math.radians(yaw))).to_matrix().to_4x4() @ Matrix.Diagonal((sc[0], sc[2], sc[1], 1)); n.data.transform(M); 
    if M.determinant() < 0: n.data.flip_normals()
    return n
def finish(obs, name, tris=None, sub=0.0, ao=True, dist=1.2):
    o = join(obs, name) if len(obs) > 1 else obs[0]; o.name = o.data.name = name; bpy.context.view_layer.objects.active = o
    if tris and sum(len(p.vertices) - 2 for p in o.data.polygons) > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons); m.use_collapse_triangulate = True; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    if sub:
        bm = bmesh.new(); bm.from_mesh(o.data)
        for _ in range(2):
            es = [e for e in bm.edges if e.calc_length() > sub]
            if es: bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=False)
        bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return o
def shade(obs, dist=1.2, samples=24, floor=True):
    fl = None
    vc = {}
    for o in obs:
        a = o.data.color_attributes; vc[o.name] = None
        if len(a): at = a.active_color or a[0]; n = len(o.data.vertices); c = np.ones((n, 4), np.float32)
        else: continue
        if at.domain == 'POINT': at.data.foreach_get('color', c.ravel())
        else:
            L = np.empty(len(o.data.loops) * 4, np.float32); at.data.foreach_get('color', L); L = L.reshape(-1, 4); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); acc = np.zeros((n, 4)); cn = np.zeros(n); np.add.at(acc, vi, L); np.add.at(cn, vi, 1); c = (acc / np.maximum(cn, 1)[:, None]).astype(np.float32)
        vc[o.name] = c[:, :3]
    # one at a time, spread out so nothing shades its neighbour
    x = 0.0; off = []
    for o in obs: P = points(o); w = P[:, 0].max() - P[:, 0].min() + 30; o.data.transform(Matrix.Translation((x - P[:, 0].min(), 0, 0))); off.append(x - P[:, 0].min()); x += w
    if floor: bpy.ops.mesh.primitive_plane_add(size=1, location=(x / 2, 0, -0.01)); fl = bpy.context.object; fl.scale = (x + 100, 100, 1); bpy.ops.object.transform_apply(scale=True)
    aos = sdf.bake_ao(obs, distance=dist, samples=samples)
    for o, dx in zip(obs, off): o.data.transform(Matrix.Translation((-dx, 0, 0))); paint(o, vc[o.name] if vc[o.name] is not None else np.ones((len(o.data.vertices), 3)), aos[o.name])
    if fl: bpy.data.objects.remove(fl)
def slim(maxpx):
    """one small base-colour image per material, nothing else"""
    done = {}
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        for k in ('Normal', 'Roughness', 'Metallic', 'Emission Color'):
            for l in list(b.inputs[k].links) if k in b.inputs else []: nt.links.remove(l)
        for n in nt.nodes:
            if n.type == 'TEX_IMAGE' and n.image and n.image.name not in done and n.image.size[0] > maxpx: w, h = n.image.size; k = maxpx / max(w, h); n.image.scale(int(w * k), int(h * k)); done[n.image.name] = 1
def write(path, q=78):
    for o in bpy.context.scene.objects:  # the exporter takes the colours the *render* index points at
        if o.type == 'MESH' and 'Color' in o.data.color_attributes: at = o.data.color_attributes; at.active_color = at['Color']; at.render_color_index = list(at.keys()).index('Color')
    slim(512); bpy.ops.object.select_all(action='SELECT'); kw = dict(filepath=path, export_format='GLB', export_animations=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_normals=True, export_texcoords=True, export_materials='EXPORT', export_image_format='WEBP', export_image_quality=q, export_yup=True, export_extras=True, export_tangents=False)
    ok = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); log('wrote', path, os.path.getsize(path) // 1024, 'KB')

def house(name, w, d, floors, base='UnevenBrick', up='Plaster', door=0, chim=True, seed=0, balcony=False, tris=1700, roof=True):
    """w across the front, d deep, in metres (multiples of 2). front faces +z"""
    r = np.random.default_rng(seed); ob = []; hw, hd = w / 2, d / 2
    for f in range(floors):
        y = f * 3.0; mat = base if f == 0 else up
        def wall(x, z, yaw, front, i):
            if front and f == 0 and i == door: ob.append(put('v', f'Wall_{mat}_Door_Round', (x, y, z), yaw)); a = math.radians(yaw); ob.append(put('v', 'DoorFrame_Round_WoodDark', (x, y, z), yaw)); ob.append(put('v', 'Door_1_Round', (x - 0.5 * math.cos(a), y, z + 0.5 * math.sin(a)), yaw)); return
            k = r.random(); win = k < (0.62 if front else 0.42)
            if win and r.random() < 0.6: ob.append(put('v', f'Wall_{mat}_Window_Wide_Flat', (x, y, z), yaw)); ob.append(put('v', 'Window_Wide_Flat1', (x, y, z), yaw)); (ob.append(put('v', 'WindowShutters_Wide_Flat_Open', (x, y, z), yaw)) if r.random() < 0.6 else None)
            elif win: ob.append(put('v', f'Wall_{mat}_Window_Thin_Round', (x, y, z), yaw)); ob.append(finish([put('v', 'Window_Thin_Round1', (x, y, z), yaw)], 'w', 200))
            elif mat == 'Plaster' and r.random() < 0.5: ob.append(put('v', 'Wall_Plaster_WoodGrid', (x, y, z), yaw))
            else: ob.append(put('v', f'Wall_{mat}_Straight', (x, y, z), yaw))
        n, m = int(w // 2), int(d // 2)
        for i in range(n): wall(-hw + 1 + 2 * i, hd, 0, True, i); wall(-hw + 1 + 2 * i, -hd, 180, False, i)
        for i in range(m): wall(hw, -hd + 1 + 2 * i, 90, False, 9); wall(-hw, -hd + 1 + 2 * i, -90, False, 9)
        for sx in (1, -1):
            for sz in (1, -1): ob.append(put('v', 'Corner_ExteriorWide_Wood', (sx * hw, y, sz * hd)))
        if f == 1 and balcony:
            for i in range(n): ob.append(put('v', 'Balcony_Cross_Straight', (-hw + 1 + 2 * i, y, hd + 0.9))); ob.append(put('v', 'Floor_WoodDark', (-hw + 1 + 2 * i, y, hd + 1.0))); ob.append(put('v', 'Prop_Support', (-hw + 1 + 2 * i, y - 3, hd)))
    y = floors * 3.0
    if roof:
        # ridge runs along z in the kit; the front gable faces +z
        ob.append(finish([put('v', f'Roof_RoundTiles_{int(w)}x{int(d)}', (0, y, 0))], 'roof', tris)); ob.append(put('v', f'Roof_Front_Brick{int(w)}', (0, y, hd))); ob.append(put('v', f'Roof_Front_Brick{int(w)}', (0, y, -hd), 180))
        if chim: ob.append(put('v', 'Prop_Chimney2', (hw * 0.5, y + 0.6, -hd * 0.35), 0, 0.9))
    return finish(ob, name, None, 2.05)
if WHAT == 'houses':
    H = [house('houseA', 6, 8, 2, door=1, seed=1), house('houseB', 4, 6, 2, door=0, seed=2, up='Plaster', balcony=True), house('houseC', 6, 6, 1, door=2, seed=3), house('houseD', 8, 10, 2, door=1, seed=4, balcony=True), house('houseE', 4, 8, 3, door=1, seed=5), house('houseF', 4, 4, 1, base='Plaster', door=0, seed=6)]
    T = [put('v', 'Roof_Tower_RoundTiles', (0, 9, 0), 0)] 
    for f in range(3):
        for i, (x, z, yw) in enumerate(((0, 2, 0), (2, 0, 90), (0, -2, 180), (-2, 0, -90))):
            for k in (-1, 1): a = math.radians(yw); ob = 'Wall_UnevenBrick_Window_Thin_Round' if (f + i + k) % 3 == 0 else 'Wall_UnevenBrick_Straight'; T.append(put('v', ob, (x + k * math.cos(a), f * 3, z - k * math.sin(a)), yw))
        for sx in (1, -1):
            for sz in (1, -1): T.append(put('v', 'Corner_ExteriorWide_Wood', (sx * 2, f * 3, sz * 2)))
    H.append(finish(T, 'tower', None, 1.3)); shade(H, 1.6, 20); print({o.name: len(o.data.polygons) for o in H}); write(OUT)
elif WHAT == 'props':
    L = [('v', n, None) for n in ('Prop_Crate', 'Prop_Wagon', 'Prop_WoodenFence_Single', 'Prop_WoodenFence_Extension1', 'Prop_Brick1', 'Prop_Brick3', 'Stairs_Exterior_Straight', 'Stairs_Exterior_Platform', 'Floor_WoodDark', 'Floor_UnevenBrick', 'Balcony_Cross_Straight', 'Wall_Plaster_Straight', 'Wall_Plaster_WoodGrid', 'Wall_Plaster_Window_Wide_Round', 'Window_Wide_Round1', 'Wall_UnevenBrick_Straight', 'Wall_UnevenBrick_Door_Round', 'DoorFrame_Round_WoodDark', 'Door_1_Round', 'Corner_ExteriorWide_Wood', 'Prop_Support', 'Roof_Log', 'Prop_Vine1', 'Prop_Vine5', 'Prop_Vine6', 'Prop_MetalFence_Simple', 'Prop_Chimney2')] + [('p', n, t) for n, t in (('Barrel', 500), ('Bed_Twin1', None), ('Bench', None), ('BookGroup_Medium_1', None), ('Bucket_Wooden_1', 400), ('Bookcase_2', None), ('Cabinet', 1200), ('CandleStick', 400), ('CandleStick_Stand', 1500), ('CandleStick_Triple', 800), ('Candle_1', None), ('Candle_2', None), ('Cauldron', 900), ('Chair_1', None), ('Chandelier', 1800), ('Chest_Wood', 1200), ('Crate_Wooden', 700), ('FarmCrate_Empty', 600), ('Lantern_Wall', 1000), ('Mug', None), ('Nightstand_Shelf', None), ('Pot_1', 500), ('Shelf_Arch', None), ('Shelf_Simple', None), ('Stall_Cart_Empty', 2000), ('Stall_Empty', None), ('Stool', None), ('Table_Large', None), ('Table_Plate', None), ('Torch_Metal', 500), ('Vase_2', None), ('Vase_4', None), ('Rope_1', 500), ('Banner_1', None), ('Banner_2', None), ('Bag', None), ('Workbench', 800), ('Shield_Wooden', 700), ('WeaponStand', 1000), ('Cage_Small', 1200))]
    O = [finish([put(k, n)], n, t, 1.2) for k, n, t in L]; shade(O, 0.5, 16, False); write(OUT)
else:
    L = [('DeadTree_1', 2600), ('DeadTree_2', 2800), ('DeadTree_3', 2600), ('DeadTree_4', 2400), ('DeadTree_5', 2600), ('CommonTree_1', 3600), ('CommonTree_3', 2600), ('CommonTree_4', 2800), ('TwistedTree_1', 5200), ('Pine_4', 2600), ('Pine_5', None), ('Rock_Medium_1', None), ('Rock_Medium_2', None), ('Rock_Medium_3', None), ('Bush_Common', None), ('Bush_Common_Flowers', None), ('Fern_1', None), ('Pebble_Round_1', None), ('Pebble_Round_3', None), ('Pebble_Square_1', None), ('Pebble_Square_5', None), ('RockPath_Square_Wide', 900), ('RockPath_Round_Wide', 900), ('Flower_3_Group', None), ('Flower_4_Group', 900), ('Clover_1', None), ('Mushroom_Common', 400)]
    O = [finish([put('n', n)], n, t) for n, t in L]; shade(O, 1.2, 16, False); write(OUT)
