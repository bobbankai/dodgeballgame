"""Lior, seventeen. Base: VRoid "HairSample_Male" (free to modify and redistribute).
  python lior.py <raw dir> <out dir>
New: amber sun-ring eyes, charred right arm with gold cracks climbing to the jaw, torn sleeve, recoloured hooded
tunic with gold-thread hems, travelling boots, belts, bandolier, pouches, bracer, bandage, the bead bracelet,
the wrapped scarf and a brass sun brooch. The scarf tails and half cloak are cloth, simulated in the game."""
import sys, hands; from charlib import *; from sculpt import unwrap

RAW, OUT = sys.argv[1], sys.argv[2]
sk, P = load_vrm(f'{RAW}/hairsample_male/HairSample_Male.vrm')
P = [p for p in P if 'EyeExtra' not in p.name]
reproportion(sk, P, {'head': 1.05, 'upperLegL': (1, 1.03, 1), 'upperLegR': (1, 1.03, 1), 'lowerLegL': (1, 1.05, 1), 'lowerLegR': (1, 1.05, 1), 'spine': (0.98, 1, 1)})
get = lambda k: [p for p in P if k in p.name]
body, tops, bottoms, shoes = get('Body_00_SKIN'), get('Tops')[0], get('Bottoms')[0], get('Shoes')[0]
face, hair = [p for p in P if p.name.startswith('Face')], [p for p in P if p.name.startswith('Hair') or 'HairBack' in p.name]
hd, nk, hp = sk.p('head'), sk.p('neck'), sk.p('hips'); sh = sk.p('upperArmL'); wr = sk.p('handL'); kn = sk.p('lowerLegL')
print('head', hd.round(3), 'hips', hp.round(3), 'shoulder', sh.round(3), 'wrist', wr.round(3), 'knee', kn.round(3))

# ── skin: a boy who has not seen daylight for seven years, and the arm ─────
skin = body[0].img; sa = arr(skin); L = skin.size[0]
arm_len = lambda x: np.clip((-x - 0.10) / 0.68, 0, 1)            # 0 at the shoulder .. 1 at the fingertips (right arm is -X)
def paint_arm(part_list, size):
    base = arr(part_list[0].img.resize((size, size), Image.LANCZOS)); emi = np.zeros((size, size, 3), np.float32); cover = np.zeros((size, size), bool)
    for p in part_list:
        pos, nrm, m = bake_maps(p, size, size); x = pos[..., 0]; arm = m & (x < -0.06) & (pos[..., 1] > 1.2)
        q = pos * [34, 46, 46]; warp = np.stack([fbm(pos * 30 + k * 9, 3) for k in (0, 1, 2)], -1) - 0.5
        e1 = voronoi_edge(q * 0.62 + warp * 1.6); e2 = voronoi_edge(q * 1.5 + warp * 2.2 + 40); a = arm_len(x)
        edge = a + (fbm(pos * 16, 3) - 0.5) * 0.35; char = sstep(0.0, 0.2, edge)                    # skin gives way to char past the shoulder
        far = sstep(0.55, 0.75, a); big = sstep(0.11 - 0.045 * far, 0.012, e1) * (0.35 + 0.65 * a); fine = sstep(0.07 - 0.026 * far, 0.008, e2) * sstep(0.25, 0.8, a + fbm(pos * 9 + 5, 2) * 0.5) * 0.75
        crack = np.clip(big + fine, 0, 1) * sstep(0.02, 0.12, edge)
        grain = fbm(pos * 90, 4); coal = mixc(hexc('#17110f'), hexc('#3a2a25'), sstep(0.35, 0.75, grain)); coal = mixc(coal, hexc('#6b4a3a') * np.ones_like(coal), sstep(0.3, 0.0, e1) * 0.25)
        rim = sstep(0.0, 0.10, edge) * sstep(0.24, 0.10, edge); burn = mixc(base[..., :3], hexc('#7a3b2c') * np.ones_like(coal), rim * 0.65)
        c = mixc(burn, coal, char); c = mixc(c, hexc('#ffb040') * np.ones_like(c), crack * 0.55)
        base[..., :3] = np.where(arm[..., None], c, base[..., :3]); emi[..., 0] = np.where(arm, crack, emi[..., 0]); emi[..., 1] = np.where(arm, 1 - a, emi[..., 1]); cover |= m
    base[..., :3] = np.where((~cover)[..., None], dilate(base[..., :3], cover, 6), base[..., :3]); emi = np.where((~cover)[..., None], dilate(emi, cover, 6), emi)
    return base, emi
# both arms from the elbow down are sculpted (hands.py); of the old skin only the neck and the bare right shoulder can be seen
class Had: pass
had = Had(); had.sk, had.skin = sk, body; armL, armR = hands.arms(had, 0.172, young=0.10, slim=0.97, bony=0.5, tris=3000, dirt=0.35); cut = abs(sk.p('lowerArmR')[0]) + 0.30 * (abs(sk.p('handR')[0]) - abs(sk.p('lowerArmR')[0]))
old = [q for q in (b.keep(((b.V[:, 0] < -0.14) & (b.V[:, 1] > 1.25)) | ((b.V[:, 1] > nk[1] - 0.07) & (np.abs(b.V[:, 0]) < 0.12)), 'any') for b in had.skin) if len(q.F)]
off = np.cumsum([0] + [len(q.V) for q in old]); jn = lambda k: np.concatenate([getattr(q, k) for q in old]); J0, W0, U0 = jn('J'), jn('W'), jn('UV')
rest = unwrap('skin', jn('V'), np.concatenate([q.F + o for q, o in zip(old, off)]), np.arange(off[-1])[:, None], np.zeros((off[-1], 1)), pad=6, res=512, N=jn('N')); vm = rest.J[:, 0]; rest.J, rest.W = J0[vm], W0[vm]   # a plan of its own: most of the old picture was hidden under clothes
t = rest.copy(); t.V = np.concatenate([U0[vm], np.zeros((len(vm), 1))], 1); at, _, m = bake_maps(t, 512, 512); from scipy.ndimage import map_coordinates; T = np.ones((512, 512, 4), np.float32); T[..., :3] = np.median(sa[..., :3][sa[..., 3] > 0.5], 0); T[m, :3] = np.stack([map_coordinates(sa[..., c], [at[m][:, 1] * L - 0.5, at[m][:, 0] * L - 0.5], order=1, mode='nearest') for c in range(3)], 1); T[..., :3] = np.where(m[..., None], T[..., :3], dilate(np.where(m[..., None], T[..., :3], 0), m, 8)); rest.img = im(T)
for b, n in ((rest, 512), (armR, 1024), (armL, 0)):
    a, e = paint_arm([b], n) if n else (arr(b.img), None); a[..., :3] = np.clip(a[..., :3] * [0.985, 0.955, 0.965], 0, 1); a[..., 3] = 1; b.img, b.emi = im(a), (im(e) if n else None); b.C[:, 2] = 1; b.C[:, 1] = 0.12
armR = armR.keep(np.abs(armR.V[:, 0]) > cut - 0.02, 'any'); armL = armL.keep(armL.V[:, 0] > wr[0] - 0.05, 'any'); body = [rest, armR, armL]

# ── tunic ──────────────────────────────────────────────────────────────────
T = regrade(arr(tops.img.resize((1024, 1024), Image.LANCZOS)), [(0, '#0a1013'), (0.35, '#16232a'), (0.7, '#2b3f47'), (1, '#57707a')], 1.15)
pos, nrm, m = bake_maps(tops, 1024, 1024); x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
n1 = fbm(pos * 22, 4); n2 = fbm(pos * 70, 3); hem = y - tops.V[:, 1].min()
dust = sstep(0.16, 0.0, hem) * (0.35 + 0.65 * n1); T[..., :3] = mixc(T[..., :3], hexc('#4a4238') * (0.7 + 0.6 * n2)[..., None], dust * 0.55 * m)
def trim(mask, u, col='#c08a35'):                                                          # gold thread: a zig-zag ray pattern between two lines
    k = np.abs((u * 1.0) % 1 - 0.5) * 2; lines = sstep(0.10, 0.04, np.abs(mask - 0.12)) + sstep(0.10, 0.04, np.abs(mask - 0.88)); rays = sstep(0.14, 0.04, np.abs(mask - 0.18 - 0.62 * k)); g = np.clip(lines + rays, 0, 1) * ((mask > 0) & (mask < 1)) * (0.65 + 0.6 * n2)
    T[..., :3] = mixc(T[..., :3], hexc(col) * (0.75 + 0.5 * n2)[..., None], np.clip(g, 0, 1) * m)
ang = np.arctan2(x, z); trim((hem - 0.045) / 0.045, ang * 9 / math.pi)
trim((x - (wr[0] - 0.115)) / 0.035, np.arctan2(y - wr[1], z) * 5 / math.pi)
T[..., :3] = mixc(T[..., :3], hexc('#6d5a3f') * (0.6 + 0.5 * T[..., 0:1] * 3) , sstep(0.60, 0.66, n1) * 0.35 * sstep(0.35, 0.0, hem) * m)   # worn patches
hood = (y > nk[1] - 0.10) & (z < 0.02) & m; T[..., :3] = mixc(T[..., :3], T[..., :3] * [1.12, 0.9, 0.72], hood * 0.5)
ragged = 0.265 + 0.035 * np.sin(np.arctan2(y - sh[1], z) * 5) + 0.05 * (fbm(pos * [6, 40, 40], 3) - 0.5); cut = (x < -ragged) & (y > 1.15)
T[..., 3] = np.where(cut, 0, T[..., 3]); fray = sstep(0.03, 0.0, x + ragged) * (x < 0) * (y > 1.15) * m; T[..., :3] = mixc(T[..., :3], hexc('#8a7a5e') * np.ones_like(T[..., :3]), fray * 0.55 * n2 * 1.4)
tops.img = im(T); tops = tops.keep(~((tops.V[:, 0] < -0.34) & (tops.V[:, 1] > 1.15)), 'any'); tops.C[:, 1] = 0.05

# ── trousers and boots ─────────────────────────────────────────────────────
B = regrade(arr(bottoms.img.resize((512, 512), Image.LANCZOS)), [(0, '#0b0a0a'), (0.4, '#1d1a1a'), (0.8, '#3a322d'), (1, '#6a5b4c')], 1.1); pos, nrm, m = bake_maps(bottoms, 512, 512)
n1 = fbm(pos * 26, 4); B[..., :3] = mixc(B[..., :3], hexc('#5b4d3d') * (0.6 + 0.6 * n1)[..., None], sstep(0.09, 0.0, np.abs(pos[..., 1] - kn[1] - 0.02)) * (pos[..., 2] > 0) * 0.45 * m); bottoms.img = im(B)
leather = lambda s, n=0: regrade(s, [(0, '#120b08'), (0.4, '#2c1b13'), (0.8, '#5a3a26'), (1, '#93683f')], 1.1)
shoes.img = im(leather(arr(shoes.img.resize((256, 256), Image.LANCZOS)))); shoes.C[:, 1] = 0.35

leg = bottoms.V[:, 1] < kn[1] - 0.03
shaft = bottoms.copy('shaft').keep(leg & (bottoms.V[:, 1] > 0.10)); shaft.V = shaft.V + shaft.calc_normals(2e-4) * 0.010; shaft.C[:, 1] = 0.3
bottoms = bottoms.keep(bottoms.V[:, 1] > 0.16, 'any')
SW = 512
def swatch(fn): g = np.stack(np.meshgrid(np.linspace(0, 1, SW), np.linspace(0, 1, SW)), -1); return im(np.concatenate([np.clip(fn(g[..., 0], g[..., 1]), 0, 1), np.ones((SW, SW, 1))], -1))
def sw_leather(u, v):
    p = np.stack([u * 9, v * 9, u * 0], -1); n = fbm(p * 3, 5); c = mixc(hexc('#24150e'), hexc('#6b442a'), np.clip(n * 1.3 - 0.15, 0, 1)); edge = sstep(0.10, 0.0, np.minimum(v, 1 - v)); c = mixc(c, hexc('#a4774a') * np.ones_like(c), edge * 0.55)
    st = (np.abs(np.minimum(v, 1 - v) - 0.16) < 0.022) & ((u * 40) % 1 < 0.6); return np.where(st[..., None], hexc('#c9a877'), c)
def sw_metal(u, v):
    p = np.stack([u * 6, v * 6, u * 0 + 3], -1); n = fbm(p * 4, 4); c = mixc(hexc('#4a2f12'), hexc('#e3b04e'), np.clip(0.25 + 0.75 * v + (n - 0.5) * 0.5, 0, 1)); return mixc(c, hexc('#2b2417') * np.ones_like(c), sstep(0.62, 0.72, n) * 0.6)
def sw_cloth(u, v):
    w = 0.5 + 0.25 * np.sin(u * 260) + 0.25 * np.sin(v * 260); n = fbm(np.stack([u * 8, v * 8, u * 0 + 7], -1), 4); c = mixc(hexc('#6e5f4b'), hexc('#d9c9a6'), np.clip(0.2 + n * 0.8, 0, 1)); c = c * (0.86 + 0.14 * w)[..., None]; return mixc(c, hexc('#4b2c1e') * np.ones_like(c), sstep(0.60, 0.74, n) * 0.5)
def sw_knit(u, v):                                                                        # chunky ribbed knit in the scarf's yellow
    ru = u * 14; rv = v * 34; k = np.abs((ru % 1) - 0.5) * 2; st = np.abs(((rv + k * 0.9) % 1) - 0.5) * 2; shade = 0.55 + 0.45 * np.clip(1.15 - k ** 2, 0, 1) * (0.55 + 0.45 * st); n = fbm(np.stack([u * 6, v * 6, u * 0 + 1], -1), 3)
    c = mixc(hexc('#7a4a0c'), hexc('#ffc33c'), np.clip(shade * (0.75 + 0.5 * n), 0, 1)); return c
LEA, MET, CLO, KNI = map(swatch, (sw_leather, sw_metal, sw_cloth, sw_knit))
_u = shaft.V; shaft.UV = np.stack([(np.arctan2(_u[:, 0] - np.sign(_u[:, 0]) * abs(kn[0]), _u[:, 2]) / (2 * math.pi) + 0.5) * 0.42 + 0.29, 0.24 + 0.5 * np.clip((_u[:, 1] - 0.08) / 0.4, 0, 1)], 1); shaft.img = LEA

la, lw = sk.p('lowerArmL'), sk.p('handL'); ax = unit(lw - la); d = tops.V - la; s_ = d @ ax; rad = d - s_[:, None] * ax; rn = np.linalg.norm(rad, axis=1); sel = (tops.V[:, 0] > la[0] - 0.03)
want = np.interp(s_, [-0.03, 0.03, 0.065, 0.185, 0.215, 0.26], [0.2, 0.066, 0.043, 0.038, 0.047, 0.050]); k = np.where(sel, np.minimum(1, (want + 0.30 * np.clip(rn - want, 0, None) * sstep(0.05, 0.0, np.minimum(np.abs(s_ - 0.125) - 0.06, 0.05) + 0.0) * 0) / np.maximum(rn, 1e-6)), 1)
tops.V = np.where(sel[:, None], la + s_[:, None] * ax + rad * k[:, None], tops.V); tops.N = tops.calc_normals()
surf = Surface([tops, bottoms, shaft] + body); pieces = [shaft]
def add(name, V, F, UV, img, gloss=0.1, bone=None, tile=(1, 1), outline=1.0, skin=0, k=6, sf=None):
    UV = np.stack([(UV[:, 0] * tile[0]) % 1.0001, UV[:, 1] * tile[1]], 1); J, W = rigid(sk, len(V), bone) if bone else (sf or surf).weights(V, k); p = Part(name, V, F, UV, J, W, img=img); p.C[:, 0] = outline; p.C[:, 1] = gloss; p.C[:, 2] = skin; pieces.append(p); return p

yb = hp[1] - 0.035
add('belt', *band(surf, (0, yb, 0.0), (0.03, 1, 0.05), (0, 0, 1), 0.046, 0.009), LEA, 0.35)
add('belt2', *band(surf, (0.0, yb - 0.035, 0.0), (-0.26, 1, 0.06), (0, 0, 1), 0.030, 0.008, lift=0.008), LEA, 0.35)
def front(yy, xx=0.0, zdir=1, extra=0.012):
    t = surf.hit([[xx, yy, 0.5 * zdir]], [[0, 0, -zdir]])[0]; return np.array([xx, yy, zdir * (0.5 - t + extra)])
b0 = front(yb + 0.002, 0.012); ring = [(math.cos(a) * 0.027, math.sin(a) * 0.030, 0) for a in np.linspace(0, 2 * math.pi, 21)]
V, F, U = sweep(np.array(ring) + b0 + [0, 0, 0.006], 0.0055, 8, up=(0, 0, 1), caps=False); add('buckle', V, F, U, MET, 0.9, 'hips'); V, F, U = rbox((0.006, 0.05, 0.007)); add('tongue', V + b0 + [0.004, 0, 0.010], F, U, MET, 0.9, 'hips')
# bandolier from the left shoulder to the right hip
d1 = unit(np.array([0.085, 1.45, 0.0]) - np.array([-0.15, 1.02, 0.0])); add('strap', *band(surf, (-0.030, 1.225, 0.0), np.cross(d1, [0, 0, 1]), (0, 0, 1), 0.040, 0.008, lift=0.003, n=64, hull=0.45), LEA, 0.35)
b1 = front(1.20, -0.050, extra=0.016); R = rot((0, 0, 1), -30); V, F, U = sweep(np.array([(math.cos(a) * 0.026, math.sin(a) * 0.021, 0) for a in np.linspace(0, 2 * math.pi, 19)]) @ R.T + b1, 0.0045, 8, up=(0, 0, 1), caps=False); add('strapring', V, F, U, MET, 0.9, 'chest')
# pouches on the belts
def pouch(ang, yy, s=(0.075, 0.075, 0.036), tilt=0):
    d = np.array([math.sin(ang), 0, math.cos(ang)]); t = surf.hit([d * 0.5 + [0, yy, 0]], [-d])[0]; c = d * (0.5 - t + s[2] * 0.42) + [0, yy, 0]; X = np.array([math.cos(ang), 0, -math.sin(ang)]); M = np.stack([X, [0, 1, 0], d], 1) @ rot((0, 0, 1), tilt)
    V, F, U = rbox(s, 0.28); add('pouch', V @ M.T + c, F, U, LEA, 0.25, 'hips'); fl = (s[0] * 1.08, s[1] * 0.55, s[2] * 1.12); V, F, U = rbox(fl, 0.25); add('flap', (V + [0, s[1] * 0.26, 0.002]) @ M.T + c, F, U, LEA, 0.3, 'hips'); V, F, U = lathe([(0, 0.004), (0.006, 0.003), (0.008, 0), (0.0, -0.002)], 10, 2); add('stud', (V + [0, 0.0, s[2] * 0.60]) @ M.T + c, F, U, MET, 0.9, 'hips')
pouch(-1.9, yb - 0.055); pouch(-2.45, yb - 0.05, (0.062, 0.085, 0.034), 4); pouch(2.6, yb - 0.02, (0.07, 0.06, 0.034), -5)
# boots: a fitted leather upper from the welt to the shaft, a cuff, straps with buckles
for s, sg in (('L', 1), ('R', -1)):
    k = sk.p('lowerLeg' + s); f = sk.p('foot' + s); at = lambda yy: k + (f - k) * ((k[1] - yy) / (k[1] - f[1])); mine = lambda p: (p.W * np.isin(p.J, [sk.i(n + s) for n in ('upperLeg', 'lowerLeg', 'foot', 'toes')])).sum(1) > 0.6; side = lambda p: Part('t', p.V, p.F[mine(p)[p.F].all(1)], p.UV, p.J, p.W).compact()
    one = Surface([side(shaft)]); low = Surface([side(shaft), side(shoes)]); ys = np.array([0.036, 0.041, 0.047, 0.053, 0.059, 0.065, 0.071, 0.077, 0.083, 0.090, 0.098, 0.108, 0.124, 0.144, 0.166, 0.190])
    cs = [[f[0], yy, f[2] + 0.034 * sstep(0.12, 0.03, yy)] for yy in ys]; V, F, U = shell(low, cs, (0, 1, 0), (0, 0, 1), np.interp(ys, [0.036, 0.046, 0.10, 0.19], [0.002, 0.007, 0.008, 0.0035]), 36, 0.3, 1, 2); up = add('upper', V, F, np.stack([0.29 + 0.42 * U[:, 0], 0.26 + 0.4 * U[:, 1]], 1), LEA, 0.4, sf=low); up.fix_winding()
    c = at(kn[1] - 0.060); add('cuff', *band(one, c, (0, 1, 0), (0, 0, 1), 0.050, 0.011, lift=0.001, n=24, rmax=0.16), LEA, 0.3, sf=one)
    boot = Surface([side(shaft), up])
    for yy, tl in ((0.135, 0.42), (0.20, 0.10), (0.285, 0.10)):
        c = at(yy) if yy > 0.15 else np.array([f[0], yy, f[2] + 0.004]); ax_ = unit(np.array([0, 1, tl])); add('bstrap', *band(boot, c, ax_, (0, 0, 1), 0.021, 0.006, lift=0.001, n=24, rmax=0.2, hull=0.6), LEA, 0.35, sf=boot)
        d = unit(np.array([sg * 0.85, 0, 0.5])); d = unit(d - ax_ * d.dot(ax_)); t = boot.hit([c + d * 0.2], [-d])[0]; q = c + d * (0.2 - t + 0.010); X = unit(np.cross(ax_, d)); M = np.stack([X, ax_, d], 1)
        V, F, U = sweep(np.array([(-0.012, -0.014, 0), (-0.012, 0.014, 0), (0.012, 0.014, 0), (0.012, -0.014, 0), (-0.012, -0.014, 0), (-0.012, 0.0, 0)]), 0.0026, 6, up=(0, 0, 1), caps=False); add('bbuckle', V @ M.T + q, F, U, MET, 0.9, sf=boot, outline=0.5)
# left bracer over the gathered sleeve, bandage round the burnt forearm, the bead bracelet
arm = Surface([tops] + body)
c = la + ax * 0.125; add('bracer', *band(arm, c, ax, (0, 1, 0), 0.115, 0.007, lift=0.001, n=28, rmax=0.2, hull=True), LEA, 0.3, sf=arm)
for o in (0.078, 0.172): add('bracerstrap', *band(arm, la + ax * o, ax, (0, 1, 0), 0.014, 0.012, lift=0.002, n=24, rmax=0.2), MET, 0.6, sf=arm)
ra, rw = sk.p('lowerArmR'), sk.p('handR'); rx = unit(rw - ra); rl = np.linalg.norm(rw - ra); arms = Surface(body); turns = 5; n = turns * 18; hv = []; hu = []
up = np.array([0, 1.0, 0]); sd = np.cross(rx, up)
for i in range(n + 1):
    a = 2 * math.pi * i / 18; s = 0.055 + (rl - 0.085) * i / n; d = up * math.cos(a) + sd * math.sin(a)
    for k, w in enumerate((-0.5, 0.0, 0.5)):
        o = ra + rx * (s + w * 0.026 + 0.003 * math.sin(i * 0.9)); t = arms.hit([o + d * 0.15], [-d])[0]; r = 0.15 - (t if t == t else 0.115); hv.append(o + d * (r + 0.0035 + (0.0012 if k == 1 else 0))); hu.append([i / 18, w + 0.5])
add('bandage', np.array(hv), grid_faces(n + 1, 3), np.array(hu), CLO, 0.0, outline=0.6, sf=arms)
c = lw + ax * -0.006; V, F, U = band(arms, c, ax, (0, 1, 0), 0.0035, 0.0035, lift=0.003, n=26, rmax=0.12); add('cord', V, F, U, LEA, 0.0, 'handL', outline=0.3)
for i, a in enumerate((0.62, 0.22, -0.18, -0.58)):                                         # L I O R across the back of the wrist
    d = up * math.cos(a) + np.cross(ax, up) * math.sin(a); t = arms.hit([c + d * 0.12], [-d])[0]; q = c + d * (0.12 - t + 0.008); M = np.stack([ax, np.cross(d, ax), d], 1); V, F, U = rbox((0.013, 0.013, 0.012), 0.3); add('bead', V @ M.T + q, F, U * 0.25 + [0.7, 0.7], CLO, 0.4, 'handL', outline=0.35)
# the scarf: a wide loop resting on the collar, a tighter one above it, and the knot the tails hang from
def knit(name, V, F, U, lobes=5, amp=0.006):
    a = U[:, 0] * 2 * math.pi; s = add(name, V, F, np.stack([U[:, 0], U[:, 1] * 3], 1), KNI, 0.0); s.V = s.V + s.N * (amp * (fbm(V * 30, 3) - 0.5) * 2 + 0.0022 * np.sin(a * lobes + U[:, 1] * 6 * math.pi))[:, None]; s.N = s.calc_normals(2e-4); s.UV[:, 1] = (U[:, 1] * 2.98) % 1
    n = len(s.V); s.J = np.tile([sk.i('neck'), sk.i('upperChest'), sk.i('head'), 0], (n, 1)); lift = sstep(nk[1] - 0.02, nk[1] + 0.07, s.V[:, 1]); s.W = np.stack([0.35 + 0.25 * lift, 0.65 - 0.40 * lift, 0.15 * lift, 0 * lift], 1); s.W /= s.W.sum(1, keepdims=True); return s
for name, r0, y0, droop, r1, seed in (('scarf_low', 0.094, 0.004, 0.030, 0.037, 0.0), ('scarf_high', 0.077, 0.034, 0.026, 0.030, 2.1)):
    th = np.linspace(math.pi, 3 * math.pi, 57); pth = np.array([[math.sin(a) * (r0 + 0.004 * math.sin(2 * a + seed)), nk[1] + y0 - droop * math.cos(a) + 0.005 * math.sin(2 * a + 1 + seed), 0.014 + math.cos(a) * (r0 + (0.020 if name == 'scarf_low' else 0.010))] for a in th]); rad = np.array([r1 * (1 + 0.10 * math.sin(2 * a + seed) + 0.06 * math.sin(5 * a + seed)) for a in th]); pth[-1] = pth[0]; rad[-1] = rad[0]
    knit(name, *sweep(pth, rad, 14, squash=0.78, closed=False, caps=False))
kp = np.array([0.060, nk[1] - 0.034, 0.122]); V, F, U = lathe([(0.0, 0.026), (0.014, 0.022), (0.025, 0.010), (0.027, -0.004), (0.020, -0.020), (0.0, -0.026)], 14); knit('knot', V @ rot((0, 0, 1), 28).T + kp, F, U * [1, 0.3], 4, 0.004)
# sun brooch at the left collarbone holds the half cloak
bp = front(1.372, 0.052, extra=0.026); disc = lathe([(0, 0.010), (0.010, 0.009), (0.013, 0.005), (0.019, 0.005), (0.022, 0.0), (0.0, -0.004)], 24, 2); rays = []
for i in range(12):
    a = 2 * math.pi * i / 12; ln = 0.040 if i % 2 == 0 else 0.031; d = np.array([math.cos(a), math.sin(a), 0]); q = np.array([-d[1], d[0], 0]); rv = np.array([d * 0.018 + q * 0.0048, d * 0.018 - q * 0.0048, d * ln, d * 0.020 + [0, 0, 0.006]]); rays.append((rv, np.array([[0, 3, 2], [3, 1, 2], [0, 2, 1]]) if True else 0, np.array([[0, 0.3], [1, 0.3], [0.5, 1], [0.5, 0.9]])))
V, F, U = merge_geo(disc, *rays); M = rot((0, 1, 0), 18) @ rot((1, 0, 0), -22); add('brooch', V @ M.T + bp, F, U, MET, 1.0, 'upperChest', outline=0.7)

# ── face ───────────────────────────────────────────────────────────────────
fa = arr(get('Face_00_SKIN')[0].img); fpos = np.zeros((1024, 1024, 3), np.float32); fm = np.zeros((1024, 1024), bool)
for p in get('Face_00_SKIN'): q, _, mm = bake_maps(p, 1024, 1024); fpos[mm] = q[mm]; fm |= mm
eyeL = sk.p('eyeL'); x, y, z = fpos[..., 0], fpos[..., 1], fpos[..., 2]
fa[..., :3] = np.clip(fa[..., :3] * [0.985, 0.955, 0.965], 0, 1)
under = np.exp(-(((np.abs(x) - 0.034) / 0.022) ** 2 + ((y - (hd[1] + 0.047)) / 0.007) ** 2)) * (z > 0.05) * fm; fa[..., :3] = mixc(fa[..., :3], fa[..., :3] * [0.86, 0.76, 0.82], under * 0.5)     # tired
sc = np.exp(-(((y - (hd[1] + 0.036)) - (x - 0.045) * 0.55) / 0.0011) ** 2) * sstep(0.026, 0.032, x) * sstep(0.066, 0.058, x) * (z > 0.03) * fm; fa[..., :3] = mixc(fa[..., :3], hexc('#b96a5a') * np.ones_like(fa[..., :3]), sc * 0.8)    # old scar on the left cheek
warp = np.stack([fbm(fpos * 40 + k * 9, 3) for k in (0, 1, 2)], -1) - 0.5; e = voronoi_edge(fpos * 30 + warp * 1.5); reach = sstep(0.115, 0.0, np.linalg.norm(fpos - np.array([-0.075, hd[1] - 0.045, 0.02]), axis=-1)); crack = sstep(0.085, 0.01, e) * sstep(0.05, 0.45, reach) * fm
fe = np.zeros((1024, 1024, 3), np.float32); fe[..., 0] = crack; fe[..., 1] = 1.0 + 0 * crack; fe[..., 2] = reach     # g > 1 means "only when the power climbs"
face_skin = im(np.concatenate([fa[..., :3], np.ones_like(fa[..., :1])], -1)); face_emi = im(fe)
for p in get('Face_00_SKIN'): p.img, p.emi = face_skin, face_emi

ir = get('EyeIris')[0]; ia = arr(ir.img); al = ia[..., 3]; H, Wd = al.shape; ie = np.zeros((H, Wd, 3), np.float32); out = np.zeros_like(ia); yy, xx = np.mgrid[0:H, 0:Wd]
for lo, hi in ((0, Wd // 2), (Wd // 2, Wd)):
    mm = al[:, lo:hi] > 0.5; ys, xs = np.where(mm); cx, cy, rx_, ry_ = xs.mean() + lo, ys.mean(), (xs.max() - xs.min()) / 2, (ys.max() - ys.min()) / 2; u, v = (xx - cx) / rx_, (yy - cy) / ry_; r = np.hypot(u, v); a = np.arctan2(v, u); sel = (xx >= lo) & (xx < hi)
    fib = fbm(np.stack([np.cos(a) * 5, np.sin(a) * 5, r * 1.5], -1) * 1.6, 4); c = mixc(hexc('#3a1504'), hexc('#d98312'), sstep(-0.65, 0.75, v + (fib - 0.5) * 0.7)); c = mixc(c, hexc('#ffd35c') * np.ones_like(c), sstep(0.35, 0.95, v) * sstep(1.0, 0.72, r) * 0.9)
    c = mixc(c, hexc('#1a0803') * np.ones_like(c), np.maximum(sstep(0.80, 0.98, r), sstep(-0.30, -0.95, v) * 0.85)); c = mixc(c, hexc('#140603') * np.ones_like(c), sstep(0.34, 0.26, np.hypot(u, v * 0.86)))
    ring = sstep(0.05, 0.015, np.abs(r - 0.46)); c = mixc(c, hexc('#ffb52e') * np.ones_like(c), ring * 0.55)
    ry2 = 0.5 + 0.5 * np.cos(a * 12); rays = sstep(0.50, 0.56, r) * sstep(0.62 + 0.26 * ry2, 0.56 + 0.22 * ry2, r); core = sstep(0.30, 0.22, r)                              # the sun ring that lights when the power wakes
    em = np.clip(sstep(0.075, 0.02, np.abs(r - 0.46)) + rays * 0.9 + 0.25 * sstep(1.0, 0.5, r) * (0.4 + fib), 0, 1); ie[..., 0] = np.where(sel, em, ie[..., 0]); ie[..., 2] = np.where(sel, core, ie[..., 2])
    out[..., :3] = np.where(sel[..., None], c, out[..., :3])
out[..., 3] = al; ir.img, ir.emi = im(out), im(ie)
wt = get('EyeWhite')[0]; mo = get('FaceMouth')[0]
for p in (ir, wt, mo): p.C[:, 0] = 0
opaque = get('Face_00_SKIN') + [wt, mo, ir]
for p in opaque: p.C[:, 2] = 1
for p in get('Face_00_SKIN'): p.slot = 'face'; p.C[:, 0] = 0.8
wt.slot, mo.slot, ir.slot = 'white', 'mouth', 'iris'
black = Image.new('RGB', (64, 64)); wt.emi = mo.emi = black
ov = [get(k)[0] for k in ('FaceEyeline', 'FaceEyelash', 'FaceBrow', 'EyeHighlight')]
for p, s in zip(ov, ('line', 'lash', 'brow', 'high')):
    p.slot = s; p.emi = None; p.C[:, 0] = 0
    if s == 'brow': a = arr(p.img); a[..., :3] = hexc('#1a1518'); p.img = im(a)
    if s == 'high': p.C[:, 1] = 1                                                          # tells the shader this is the eye light

# ── hair: soot black, tips burnt to straw ──────────────────────────────────
from charlib import Part as _P
hi = regrade(arr(hair[-1].img), [(0, '#07070b'), (0.5, '#15151d'), (0.85, '#33343f'), (1, '#6a6c7a')], 1.1); hi[..., 3] = arr(hair[-1].img)[..., 3]; hv = []
for p in hair:
    back = 'HairBack' in p.name; tip = strand_tips(p); p.C[:, 2] = 0 if back else tip; p.C[:, 1] = 0.6; p.C[:, 0] = 0 if back else 0.9 * (1 - 0.75 * tip)
    if back: p.UV = np.tile([0.3, 0.02], (len(p.V), 1))
    hv.append(p)

# ── assemble ───────────────────────────────────────────────────────────────
for b, n in zip(body, ('skin', 'armR', 'armL')): b.slot = n
tops.slot, bottoms.slot, shoes.slot = 'tops', 'bottoms', 'shoes'
for p in pieces: p.slot = {id(LEA): 'leather', id(MET): 'metal', id(CLO): 'cloth', id(KNI): 'knit'}[id(p.img)]
allp = body + [tops, bottoms, shoes] + pieces + opaque + ov + hv; bake_ao(allp)
for p in ov + [ir, wt]: p.C[:, 3] = 1
bod = body + [tops, bottoms, shoes] + pieces
A, E = pack(bod, dict(armR=(0, 0, 1024, 1024), skin=(1024, 1536, 512, 512), armL=(1536, 1536, 512, 512), tops=(1024, 0, 1024, 1024), bottoms=(0, 1024, 512, 512), shoes=(0, 1536, 256, 256), leather=(512, 1024, 512, 512), metal=(1024, 1024, 256, 256), cloth=(1024, 1280, 256, 256), knit=(1280, 1024, 512, 512)))
FA, FE = pack(opaque, dict(face=(0, 0, 1024, 1024), iris=(1024, 0, 1024, 512), white=(1024, 512, 512, 256), mouth=(1024, 768, 256, 256)))
FA, FE = FA.crop((0, 0, 2048, 1024)), FE.crop((0, 0, 1024, 512)); [setattr(p, 'UV', p.UV * [1, 2]) for p in opaque]
OA, _ = pack(ov, dict(line=(0, 0, 512, 256), lash=(512, 0, 512, 256), brow=(0, 256, 512, 256), high=(512, 256, 512, 256)), 1024); OA = OA.crop((0, 0, 1024, 512)); [setattr(p, 'UV', p.UV * [1, 2]) for p in ov]
nb = write_char(f'{OUT}/lior.glb', sk, [('body', bod, 'body'), ('face', opaque, 'face'), ('face_overlay', ov, 'overlay'), ('hair', hv, 'hair')], dict(body=A, body_emi=E, face=FA, face_emi=FE, overlay=OA, hair=im(hi)), dict(cloak=dict(brooch=bp.tolist()), scarf=dict(knot=kp.tolist()), HL=0.172))
print('lior.glb', nb // 1024, 'KB', 'tris', sum(len(p.F) for p in allp), {k: v.size for k, v in dict(body=A, face=FA, overlay=OA).items()})
