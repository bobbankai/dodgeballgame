"""Fire, smoke and dust, simulated in Blender (Mantaflow) and packed into flipbooks for the game.
  blender -b --factory-startup -P fluid.py -- <kind> <cache dir> <out dir> [res]
The voxel grids are read straight from the solver and marched here, so each texel holds data rather than a picture:
  r = light reaching the smoke from the upper left, g = heat, b = density edge softness (for erosion), a = opacity.
Kinds: burst (explosion), ring (ground dust thrown outwards), puff (one soft puff), flame (looping fire), wisp (looping dark smoke)."""
import bpy, sys, os, math
import numpy as np
kind, cache, out = sys.argv[sys.argv.index('--') + 1:][:3]; rest = sys.argv[sys.argv.index('--') + 4:]; RES = int(rest[0]) if rest else 72
K = {'burst': dict(size=(3, 3, 3.4), end=72, take=64, start=2), 'ring': dict(size=(4, 4, 1.5), end=60, take=36, start=2), 'puff': dict(size=(2.4, 2.4, 2.4), end=52, take=36, start=2), 'flame': dict(size=(1.4, 1.4, 2.4), end=110, take=36, start=54, loop=1), 'wisp': dict(size=(1.6, 1.6, 2.6), end=120, take=36, start=60, loop=1)}[kind]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = K['end']; sx, sy, sz = K['size']; os.makedirs(cache, exist_ok=True)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, sz / 2)); dom = bpy.context.object; dom.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
m = dom.modifiers.new('f', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings; d.domain_type = 'GAS'; d.resolution_max = RES; d.cache_directory = cache; d.cache_type = 'ALL'; d.cache_frame_start = 1; d.cache_frame_end = K['end']; d.use_adaptive_domain = False; d.time_scale = {'burst': 1.0, 'ring': 1.1, 'puff': 1.0}.get(kind, 1.0); d.vorticity = {'burst': 0.18, 'flame': 0.10, 'wisp': 0.12}.get(kind, 0.12); d.beta = {'burst': 1.6, 'flame': 2.2, 'wisp': 0.2, 'puff': 0.12, 'ring': 0.03}[kind]; d.alpha = {'burst': 0.35, 'wisp': -0.45, 'ring': -0.05}.get(kind, 0.1); d.burning_rate = 0.95 if kind == 'burst' else 0.75; d.flame_smoke = 1.2 if kind == 'burst' else 0.35; d.flame_vorticity = 0.6; d.flame_max_temp = 3.0; d.use_dissolve_smoke = True; d.dissolve_speed = {'burst': 46, 'ring': 34, 'puff': 34, 'flame': 14, 'wisp': 30}[kind]
for s in ('front', 'back', 'left', 'right', 'top', 'bottom'): setattr(d, 'use_collision_border_' + s, s == 'bottom' and kind in ('burst', 'ring', 'puff'))
def flow(loc, r, scale=(1, 1, 1), typ='BOTH', vel=(0, 0, 0), frames=(1, 6), dens=1.0, fuel=1.0, temp=1.0, normal=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=16); o = bpy.context.object; o.scale = scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); q = o.modifiers.new('f', 'FLUID'); q.fluid_type = 'FLOW'; f = q.flow_settings; f.flow_type = typ; f.flow_behavior = 'INFLOW'; f.density = dens; f.fuel_amount = fuel; f.temperature = temp; f.surface_distance = 0.4; f.use_initial_velocity = True; f.velocity_normal = normal; f.velocity_coord = vel
    f.use_inflow = True; f.keyframe_insert('use_inflow', frame=1); f.use_inflow = False; f.keyframe_insert('use_inflow', frame=frames[1]); return o
rng = np.random.default_rng(3)
if kind == 'burst':
    flow((0, 0, .55), .34, frames=(1, 5), fuel=1.5, normal=2.6, vel=(0, 0, 1.0))
    for i in range(7): a = i * 2.4; e = rng.uniform(.1, 1.1); v = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)]); flow(tuple(v * .28 + [0, 0, .5]), .13, frames=(1, 5), fuel=1.3, vel=tuple(v * rng.uniform(3.4, 6.0)), normal=.4)
elif kind == 'ring':
    for i in range(18): a = i * math.tau / 18 + rng.uniform(-.1, .1); s = rng.uniform(3.6, 5.6); flow((math.cos(a) * .32, math.sin(a) * .32, .12), .12, typ='SMOKE', frames=(1, 5), vel=(math.cos(a) * s, math.sin(a) * s, rng.uniform(.2, 1.0)), temp=.1)
elif kind == 'puff':
    flow((0, 0, .9), .36, typ='SMOKE', frames=(1, 4), normal=2.2, temp=.6)
    for i in range(5): a = i * 1.26; flow((math.cos(a) * .22, math.sin(a) * .22, .9 + rng.uniform(-.15, .2)), .16, typ='SMOKE', frames=(1, 4), vel=(math.cos(a) * 2.2, math.sin(a) * 2.2, rng.uniform(-.2, 1.2)), temp=.4)
elif kind == 'flame':
    f = flow((0, 0, .26), .26, scale=(1, 1, .5), frames=(1, 400), fuel=1.0, vel=(0, 0, .5)); 
elif kind == 'wisp':
    f = flow((0, 0, 2.1), .2, typ='SMOKE', frames=(1, 400), vel=(0, 0, -.6), temp=-.4)
if kind in ('flame', 'wisp'):
    for k in range(0, 130, 5): f.location.x = .05 * math.sin(k * .9); f.location.y = .05 * math.cos(k * .7); f.keyframe_insert('location', frame=k + 1)
bpy.context.view_layer.objects.active = dom; dom.select_set(True); print('bake', kind, RES, flush=True); bpy.ops.fluid.bake_all()
dg = bpy.context.evaluated_depsgraph_get(); N = K['take']; CELL = 128 if N > 40 else 160; frames = []; fr = [K['start'] + i for i in range(N + (12 if K.get('loop') else 0))]; stats = []
L = np.array([-.5, -.35, .8]); L /= np.linalg.norm(L)
def shift(a, v): # sample the grid one step toward the light (trilinear by fractional rolls)
    for ax in range(3):
        f = v[ax]; i = int(math.floor(f)); u = f - i; a = np.roll(a, -i, ax) * (1 - u) + np.roll(a, -i - 1, ax) * u
    return a
for f in fr:
    sc.frame_set(min(f, K['end'])); e = dom.evaluated_get(bpy.context.evaluated_depsgraph_get()); s = e.modifiers[0].domain_settings; nx, ny, nz = s.domain_resolution; D = np.array(s.density_grid, np.float32); 
    if D.size != nx * ny * nz: print('grid', D.size, (nx, ny, nz)); D = np.zeros(nx * ny * nz, np.float32)
    D = D.reshape(nz, ny, nx).transpose(2, 1, 0); H = np.array(s.flame_grid, np.float32); H = H.reshape(nz, ny, nx).transpose(2, 1, 0) if H.size == D.size else np.zeros_like(D)
    vox = sz / nz; occ = np.zeros_like(D); a = D
    for k in range(9): a = shift(a, L * 1.6); occ += a
    lit = np.exp(-occ * vox * 1.6 * 5.5); 
    # orthographic march along +y (camera looks from -y)
    k = {'burst': 9, 'ring': 11, 'puff': 9, 'flame': 6, 'wisp': 11}[kind]; tau = D * vox * k; T = np.exp(-np.cumsum(np.concatenate([np.zeros((nx, 1, nz)), tau[:, :-1]], 1), 1)); w = T * (1 - np.exp(-tau)); A = w.sum(1); lum = (w * lit).sum(1) / np.maximum(A, 1e-4); 
    if kind == 'ring': pass
    heat = 1 - np.exp(-(H * T).sum(1) * vox * (7 if kind == 'burst' else 4.5)); img = np.stack([lum, heat, np.clip(tau.sum(1) / 3, 0, 1), np.maximum(A, heat)], -1); frames.append(img); stats.append((float(D.max()), float(H.max())))
print('stats', stats[::9], flush=True)
F = np.stack(frames)
if K.get('loop'): n = 12; u = np.linspace(0, 1, n)[:, None, None, None]; F[:n] = F[:n] * u + F[N:N + n] * (1 - u); F = F[:N]
def resize(im, w, h):
    H0, W0 = im.shape[:2]; y = np.clip((np.arange(h) + .5) * H0 / h - .5, 0, H0 - 1); x = np.clip((np.arange(w) + .5) * W0 / w - .5, 0, W0 - 1); y0 = y.astype(int); x0 = x.astype(int); y1 = np.minimum(y0 + 1, H0 - 1); x1 = np.minimum(x0 + 1, W0 - 1); fy = (y - y0)[:, None, None]; fx = (x - x0)[None, :, None]
    return (im[y0][:, x0] * (1 - fx) + im[y0][:, x1] * fx) * (1 - fy) + (im[y1][:, x0] * (1 - fx) + im[y1][:, x1] * fx) * fy
n = int(math.sqrt(N)); sheet = np.zeros((n * CELL, n * CELL, 4), np.float32); ex = max(sx, sz)
for i in range(N):
    im = F[i].transpose(1, 0, 2)[::-1] # rows from the top
    w = int(CELL * sx / ex); h = int(CELL * sz / ex); c = resize(im, w, h); X = (CELL - w) // 2; Y = CELL - h; cell = np.zeros((CELL, CELL, 4)); cell[Y:Y + h, X:X + w] = c; q = np.linspace(-1, 1, CELL); e = np.clip((1 - np.abs(q)) * 9, 0, 1); cell[..., 3] *= e[None] * np.where(np.arange(CELL) < CELL / 2, e, 1)[:, None]; r, cc = divmod(i, n); sheet[r * CELL:(r + 1) * CELL, cc * CELL:(cc + 1) * CELL] = cell
np.save(f'{out}/{kind}.npy', (np.clip(sheet, 0, 1) * 255).astype(np.uint8)); print('saved', kind, sheet.shape, flush=True)
