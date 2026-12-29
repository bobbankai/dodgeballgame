# The relief of the building kits and of the painted stone, as pictures the game can read: which way every spot leans, how deep it lies, how smooth it is.
#   python tools/world/relief.py <folder of kits> <folder of scans> public/world/relief [preview.png]
#
# Every kind has four grey fields: lean x (0.5 = level, x to the right), lean y (up the picture), depth (1 = open, 0 = deep in a crack) and smoothness
# (0 .. 0.45 raw .. smooth, 0.55 .. 1 the same for metal). Grey, because a lossy colour picture would mix the fields.
#   kit0..3.webp      2048 x 2048, four kinds each, 512 a field: one row for each kind. Order: KIT below, the same list as in src/render/relief.ts
#   stone0..3.webp    2048 x 2048, one kind each, 1024 a field, two across and two down: cut, wild, cliff, wall (as in public/world/rock.webp)
# The kits are by Quaternius (CC0), the scans from Poly Haven (CC0). A scan's relief is all small noise; the same brush that paints the stone (tools/fx/paint.py)
# turns it into calm planes that meet at edges, the way a sculptor's chisel leaves them.
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fx')); from paint import G, brush, cracks, scan
V, F, N = 'medieval_village_megakitstandard/Textures/', 'fantasy_props_megakitstandard/Textures/', 'stylized_nature_megakitstandard/Textures/'
# name, relief (up is bright green), occlusion-roughness-metal, or roughness alone and its own guess
KIT = [('WoodTrim', V + 'Normals Godot-Unity/T_WoodTrim_Normal.png', V + 'T_WoodTrim_ORM.png'), ('Plaster', V + 'Normals Godot-Unity/T_Plaster_Normal.png', V + 'T_Plaster_ORM.png'), ('UnevenBrick', V + 'Normals Godot-Unity/T_UnevenBrick_Normal.png', V + 'T_UnevenBrick_Roughness.png'), ('Brick', V + 'Normals Godot-Unity/T_Brick_Normal.png', V + 'T_Brick_Roughness.png'),
       ('RoundTiles', V + 'Normals Godot-Unity/T_RoundTiles_Normal.png', V + 'T_RoundTiles_Roughness.png'), ('RockTrim', V + 'Normals Godot-Unity/T_RockTrim_Normal.png', V + 'T_RockTrim_ORM.png'), ('Trim_Cloth', F + 'T_Trim_Cloth_Normal.png', F + 'T_Trim_Cloth_ORM.png'), ('Trim_Furniture', F + 'T_Trim_Furniture_Normal.png', F + 'T_Trim_Furniture_ORM.png'),
       ('Trim_Metal', F + 'T_Trim_Metal_Normal.png', F + 'T_Trim_Metal_ORM.png'), ('Trim_Props', F + 'T_Trim_Props_Normal.png', F + 'T_Trim_Props_ORM.png'), ('Bark_NormalTree', N + 'Bark_NormalTree_Normal.png', None), ('Bark_DeadTree', N + 'Bark_DeadTree_Normal.png', None), ('Bark_TwistedTree', N + 'Bark_TwistedTree_Normal.png', None)]
# how smooth each kind is where it is worn, and in its raw parts; the kit's own roughness picture says where which
SMOOTH = dict(WoodTrim=(.12, .50), Plaster=(.08, .34), UnevenBrick=(.12, .44), Brick=(.10, .34), RoundTiles=(.30, .62), RockTrim=(.14, .42), Trim_Cloth=(.02, .10), Trim_Furniture=(.18, .62), Trim_Metal=(.36, .78), Trim_Props=(.12, .56), Bark_NormalTree=(.06, .30), Bark_DeadTree=(.10, .34), Bark_TwistedTree=(.06, .28))
low = lambda a, n: np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BOX), np.float64)
def deep(x, y, s=(3, 9, 24)):
    """from the leans alone: where the surface comes down from all sides it lies deep. (the leans' divergence, at three sizes)"""
    o = 0
    for k in s: a, b = G(x, k / 2), G(y, k / 2); d = (np.roll(a, -1, 1) - np.roll(a, 1, 1)) - (np.roll(b, -1, 0) - np.roll(b, 1, 0)); o = o + np.clip(-d * k, 0, 1.4) * .5    # x grows to the right, y up: a hollow is where they turn against each other
    return np.clip(1 - o, 0, 1)
def kit(root, name, rel, orm, n=512):
    A = np.asarray(Image.open(root + '/' + rel).convert('RGB'), np.float64) / 255 * 2 - 1; x, y, z = A[..., 0], A[..., 1], np.maximum(A[..., 2], .2); s = A.shape[0]
    lo, hi = SMOOTH[name]; cav = deep(x, y, (max(2, s // 340), s // 110, s // 48)); metal = np.zeros_like(x); r = None
    if orm:
        O = np.asarray(Image.open(root + '/' + orm).convert('RGB').resize((s, s), Image.LANCZOS), np.float64) / 255
        if orm.endswith('ORM.png'): cav = cav * (1 - (1 - O[..., 0]) * .9); metal = (O[..., 2] > .5).astype(float); r = O[..., 1]
        else: r = O[..., 0]
    flat = np.clip(1 - np.hypot(x, y) * 1.4, 0, 1); own = np.zeros_like(x) if r is None else np.clip((np.percentile(r, 97) - r) / max(np.ptp(np.percentile(r, [3, 97])), .12), 0, 1); worn = np.clip((G(cav, 1) - G(cav, s / 60)) * 4 + .45, 0, 1)                                       # what stands out is rubbed smooth
    sm = lo + (hi - lo) * np.clip(own * .45 + worn * .40 + flat * .15, 0, 1); sm = np.where(metal > .5, .55 + .45 * np.clip(.42 + sm * .5, 0, 1), .45 * np.clip(sm / .9, 0, 1))
    k = max(1, s // n); x, y, z, cav, sm = [low(q, n) for q in (x, y, z, cav, sm)]; l = np.sqrt(x * x + y * y + z * z); return np.stack([x / l * .5 + .5, y / l * .5 + .5, cav, sm], 0)
def stone(d, k=1.0, R=6, line=(.13, .30, 160), smooth=(.10, .46)):
    """calm planes with edges, cracks that go in"""
    D, H, A, Nn = scan(d); L = D.mean(-1); L = L / G(L, 60) - 1; x, y = Nn[..., 0], Nn[..., 1]; x, y = x - G(x, 90), y - G(y, 90); q = np.stack([x, y, np.zeros_like(x)], -1) * .5 + .5; q = brush(np.clip(q, 0, 1), R, 8.0); q = brush(q, max(3, R - 2), 8.0); x, y = (q[..., 0] - .5) * 2 * k, (q[..., 1] - .5) * 2 * k
    ink = cracks(L * .5 + .5, A, *line); w = G(ink, 1.6); gx, gy = (np.roll(w, -1, 1) - np.roll(w, 1, 1)), (np.roll(w, -1, 0) - np.roll(w, 1, 0)); x, y = x + gx * 1.5, y - gy * 1.5              # the walls of a crack face each other
    h = H - G(H, 50); h = h / (h.std() + 1e-6); cav = np.clip(1 - .85 * ink - np.clip(-G(h, 1.5) - .5, 0, 2) * .22 - (1 - G(A, .8)) * .6, 0, 1); rough = np.asarray(Image.open(next(p for p in (f'{d}/Rough.jpg', f'{d}/Rough.png') if os.path.exists(p))).convert('L').resize((1024, 1024), Image.LANCZOS), np.float64) / 255; rough = G(rough, 1.2); own = np.clip((np.percentile(rough, 97) - rough) / max(np.ptp(np.percentile(rough, [3, 97])), .05), 0, 1)
    lo, hi = smooth; sm = lo + (hi - lo) * np.clip(own * .5 + np.clip(G(h, 2) * .25 + .4, 0, 1) * .5 - ink * .6, 0, 1); z = 1.0; l = np.sqrt(x * x + y * y + z); return np.stack([np.clip(x / l, -1, 1) * .5 + .5, np.clip(y / l, -1, 1) * .5 + .5, cav, .45 * np.clip(sm / .9, 0, 1)], 0)
def see(L, base=(.62, .58, .54), at=(-.5, .62, .6)):
    """lit from the upper left, to look at"""
    x, y = L[0] * 2 - 1, L[1] * 2 - 1; z = np.sqrt(np.maximum(1 - x * x - y * y, .05)); a = np.array(at) / np.linalg.norm(at); lam = np.clip(x * a[0] + y * a[1] + z * a[2], 0, 1); h = a + np.array([0, 0, 1]); h /= np.linalg.norm(h); me = L[3] > .5; s = np.where(me, (L[3] - .55) / .45, L[3] / .45); p = 2 / np.maximum((1 - s) ** 4, 1e-3); sp = np.clip(x * h[0] + y * h[1] + z * h[2], 0, 1) ** p * (p + 2) / 8 * np.where(me, .5, .04)
    return np.clip((np.array(base) * (lam * .85 + .22)[..., None] * (L[2] * .75 + .25)[..., None]) + sp[..., None], 0, 1) ** (1 / 2.2)
if __name__ == '__main__':
    root, src, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); g8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'L'); K = [kit(root, *k) for k in KIT]
    for i in range(0, len(K), 4): row = [np.concatenate(list(k), 1) for k in K[i:i + 4]]; row += [np.full((512, 2048), .5)] * (4 - len(row)); g8(np.concatenate(row, 0)).save(f'{out}/kit{i // 4}.webp', quality=86, method=6)
    ST = [stone(f'{src}/marble_cliff_05', 1.0, 6, (.13, .30, 160), (.16, .56)), stone(f'{src}/rock_face_03', 1.1, 7, (.13, .27, 130), (.08, .40)), stone(f'{src}/marble_cliff_03', 1.1, 7, (.14, .27, 160), (.08, .44)), stone(f'{src}/rock_wall_08', 1.0, 6, (.10, .2, 60), (.10, .42))]
    for i, a in enumerate(ST): g8(np.concatenate([np.concatenate([a[0], a[1]], 1), np.concatenate([a[2], a[3]], 1)], 0)).save(f'{out}/stone{i}.webp', quality=84, method=6)
    for (n, *_), k in zip(KIT + [('cut',), ('wild',), ('cliff',), ('wall',)], K + ST): print(f'{n:18s} lean {np.hypot(k[0] - .5, k[1] - .5).mean() * 2:.3f}  deep {(k[2] < .5).mean():.3f}  smooth', np.percentile(k[3], [5, 50, 95]).round(2))
    if len(sys.argv) > 4:
        T = [see(k) for k in K] + [see(np.stack([low(q, 512) for q in a])) for a in ST]; T += [np.zeros((512, 512, 3))] * (-len(T) % 6); Image.fromarray((np.concatenate([np.concatenate(T[i:i + 6], 1) for i in range(0, len(T), 6)], 0) * 255).astype(np.uint8)).save(sys.argv[4])
