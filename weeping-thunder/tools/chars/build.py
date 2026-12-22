"""Build the cast: python tools/chars/build.py [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vrmlib as V
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); RAW = ROOT + '/raw/vrm/'; OUT = ROOT + '/public/chars/'
FACE = {'_Face_': (1024, 1024), 'EyeIris': (1024, 512), 'EyeHighlight': (512, 256), 'EyeWhite': (512, 256), 'Mouth': (512, 512), 'Eyeline': (1024, 256), 'Eyelash': (256, 64), 'FaceBrow': (1024, 256)}
BODY = {'_Body_': (1024, 1024), 'Tops': (1024, 1024), 'Bottoms': (1024, 1024), 'HAIR': (512, 1024), 'Hair': (512, 1024), 'Shoes': (512, 512), 'Onepiece': (1024, 1024), 'Accessory': (256, 256)}
MORPHS = ['ALL_Fun', 'ALL_Sorrow', 'ALL_Angry', 'ALL_Joy', 'ALL_Surprised', 'BRW_Fun', 'BRW_Sorrow', 'BRW_Angry', 'BRW_Joy', 'BRW_Surprised', 'EYE_Close', 'EYE_Close_R', 'EYE_Close_L', 'EYE_Joy', 'EYE_Angry', 'EYE_Sorrow', 'EYE_Surprised', 'EYE_Fun', 'MTH_A', 'MTH_I', 'MTH_U', 'MTH_E', 'MTH_O', 'MTH_Angry', 'MTH_Fun', 'MTH_Joy', 'MTH_Sorrow', 'MTH_Surprised', 'MTH_Up', 'MTH_Down']


import numpy as np


def base(f, flat=.55):
    c = V.load(RAW + f + '.vrm'); c.parts = [p for p in c.parts if 'EyeExtra' not in p.name]
    # the source models hang the chest on springs of its own: here it is simply part of the chest, for everyone
    names = [b[0] for b in c.bones]; dead = [i for i, n in enumerate(names) if 'Bust' in n]
    if dead:  # and clothes hang straight from it: the front is drawn back toward the line between collarbone and waist
        body = [p for p in c.parts if p.region == V.REGION['skin'] and p.group == 'body']; W = [(p.weights * np.isin(p.joints, dead)).sum(1) for p in body]; P = np.concatenate([p.pos for p in body]); w = np.concatenate(W); y1, y0 = P[w > .25][:, 1].max() + .012, P[w > .25][:, 1].min() - .012; xs = np.linspace(0, .15, 9)
        def line(y):
            o = []
            for x in xs:
                m = np.zeros(len(P), bool); e = .014
                while not m.any(): e *= 1.3; m = (np.abs(P[:, 1] - y) < e) & (np.abs(np.abs(P[:, 0]) - x) < e) & (np.abs(P[:, 0]) < .2)
                o.append(P[m][:, 2].max())
            return np.array(o)
        hi, lo = line(y1), line(y0)
        for p in c.parts:
            q = (p.weights * np.isin(p.joints, dead)).sum(1)
            if not (q > .01).any(): continue
            t = np.clip((p.pos[:, 1] - y0) / (y1 - y0), 0, 1); wall = np.interp(np.abs(p.pos[:, 0]), xs, lo) * (1 - t) + np.interp(np.abs(p.pos[:, 0]), xs, hi) * t; over = np.maximum(p.pos[:, 2] - wall, 0); p.pos[:, 2] -= (over * flat * np.clip(q * 1.6, 0, 1)).astype(p.pos.dtype)
    for p in c.parts: p.joints = np.where(np.isin(p.joints, dead), names.index('upperChest'), p.joints)
    c.springs = [q for q in c.springs if not any('Bust' in b for b in q['bones'])]; return c


if __name__ == '__main__':
    for n, f in dict(male='HairSample_Male', fumi='Sakurada_Fumiriya', vivi='Vivi', kage='Darkness_Shibu', shino='Sendagaya_Shino', fox='HairSample_Female', rubin='Victoria_Rubin', vita='Vita').items():
        if len(sys.argv) > 1 and n not in sys.argv[1:]: continue
        c = base(f); print(n, [(p.name, p.image.size) for p in c.parts if p.group == 'body'])
        V.write_char(c, OUT + f'_raw_{n}.glb', FACE, BODY, body_atlas=4096, morph_keep=MORPHS)
