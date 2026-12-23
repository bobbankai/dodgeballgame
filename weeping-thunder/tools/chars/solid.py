"""Sorts the triangles of every figure: first those without a hole that carry an outline, then those without one, last those whose picture has holes in it (lashes, frayed
hems, the tips of hair). A phone's chip works out only the nearest of several solid layers, but every layer that might have a hole. So the game draws the solid part with a
shader that never lets anything through, and only the last few hundred triangles with one that asks. The counts go into the primitive's `extras`;
`charm` = how many at the end of the solid ones are the bell on Kaito's sash, which is left out while he holds it in his hand.
   python3 tools/chars/solid.py            (after cast.py; it may be run twice)"""
import sys, os, json, struct, io, glob, numpy as np; from PIL import Image
D = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/chars/')
def view(J, B, i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = np.dtype(D[a['componentType']]); k = N[a['type']]; s = v.get('byteStride', 0) or t.itemsize * k
    raw = np.frombuffer(B, np.uint8, count=s * (a['count'] - 1) + t.itemsize * k, offset=o); x = raw[np.arange(a['count'])[:, None] * s + np.arange(t.itemsize * k)[None]].reshape(-1).view(t).reshape(a['count'], k)
    return (x / np.iinfo(t).max if a.get('normalized') else x.astype(np.float64)), o, t
def sort(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = bytearray(b[28 + n:]); said = []; done = {}
    for m in J['meshes']:
        for p in m['primitives']:
            ti = J['materials'][p['material']].get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if not ti: continue
            tx = J['textures'][ti['index']]; src = tx.get('extensions', {}).get('EXT_texture_webp', {}).get('source', tx.get('source')); v = J['bufferViews'][J['images'][src]['bufferView']]; o = v.get('byteOffset', 0)
            A = np.asarray(Image.open(io.BytesIO(bytes(B[o:o + v['byteLength']]))).convert('RGBA'))[..., 3]; h, w = A.shape; uv = view(J, B, p['attributes']['TEXCOORD_0'])[0]; col = view(J, B, p['attributes']['COLOR_0'])[0]
            I, at, t = view(J, B, p['indices']); I = I.astype(int).reshape(-1, 3); low = np.full(len(I), 255); k = np.linspace(-.03, 1.03, 10) # a little past the edge, since pictures are read smoothly
            for a in k:
                for c in k:
                    if a + c > 1.04: continue
                    q = uv[I[:, 0]] * (1 - a - c) + uv[I[:, 1]] * a + uv[I[:, 2]] * c
                    for dx, dy in ((0, 0), (1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5)): low = np.minimum(low, A[np.clip((q[:, 1] * h + dy).astype(int), 0, h - 1), np.clip((q[:, 0] * w + dx).astype(int), 0, w - 1)])
            holes = low < 128; ink = (col[I, 1] > .015).any(1); key = np.where(holes, 2, np.where(ink, 0, 1)); order = np.argsort(key, kind='stable'); new = I[order].reshape(-1).astype(t).tobytes(); B[at:at + len(new)] = new
            if os.path.basename(f) == 'kaito.glb' and m['name'] == 'body': # the last little closed piece
                P = view(J, B, p['attributes']['POSITION'])[0]; S = I[order][:int((~holes & ink).sum())]; c = P[S[-1]].mean(0); near = np.linalg.norm(P[S].mean(1) - c, axis=1) < .06; k = len(S) - 1 - np.nonzero(~near)[0][-1]; p['extras'] = {**p.get('extras', {}), 'charm': int(k) * 3}; said.append(f'bell {k}')
            p['extras'] = {**p.get('extras', {}), 'solid': int((~holes).sum()) * 3, 'ink': int((~holes & ink).sum()) * 3}; said.append(f"{m['name']} {len(I)}: {int((~holes & ink).sum())} inked, {int((~holes & ~ink).sum())} plain, {int(holes.sum())} with holes")
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B)); print(os.path.basename(f), '|', ' | '.join(said))
for f in sys.argv[1:] or sorted(x for x in glob.glob(OUT + '*.glb') if not os.path.basename(x).startswith('_')): sort(f)
