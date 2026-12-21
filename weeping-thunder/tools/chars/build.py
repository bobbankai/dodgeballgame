"""Build the cast: python tools/chars/build.py [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vrmlib as V
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); RAW = ROOT + '/raw/vrm/'; OUT = ROOT + '/public/chars/'
FACE = {'_Face_': (1024, 1024), 'EyeIris': (1024, 512), 'EyeHighlight': (512, 256), 'EyeWhite': (512, 256), 'Mouth': (512, 512), 'Eyeline': (1024, 256), 'Eyelash': (256, 64), 'FaceBrow': (1024, 256)}
BODY = {'_Body_': (1024, 1024), 'Tops': (1024, 1024), 'Bottoms': (1024, 1024), 'HAIR': (512, 1024), 'Hair': (512, 1024), 'Shoes': (512, 512), 'Onepiece': (1024, 1024), 'Accessory': (256, 256)}
MORPHS = ['ALL_Fun', 'ALL_Sorrow', 'ALL_Angry', 'ALL_Joy', 'ALL_Surprised', 'BRW_Fun', 'BRW_Sorrow', 'BRW_Angry', 'BRW_Joy', 'BRW_Surprised', 'EYE_Close', 'EYE_Close_R', 'EYE_Close_L', 'EYE_Joy', 'EYE_Angry', 'EYE_Sorrow', 'EYE_Surprised', 'EYE_Fun', 'MTH_A', 'MTH_I', 'MTH_U', 'MTH_E', 'MTH_O', 'MTH_Angry', 'MTH_Fun', 'MTH_Joy', 'MTH_Sorrow', 'MTH_Surprised', 'MTH_Up', 'MTH_Down']


def base(f):
    c = V.load(RAW + f + '.vrm'); c.parts = [p for p in c.parts if 'EyeExtra' not in p.name]; return c


if __name__ == '__main__':
    for n, f in dict(male='HairSample_Male', fumi='Sakurada_Fumiriya', vivi='Vivi', kage='Darkness_Shibu', shino='Sendagaya_Shino', fox='HairSample_Female', rubin='Victoria_Rubin', vita='Vita').items():
        if len(sys.argv) > 1 and n not in sys.argv[1:]: continue
        c = base(f); print(n, [(p.name, p.image.size) for p in c.parts if p.group == 'body'])
        V.write_char(c, OUT + f'_raw_{n}.glb', FACE, BODY, body_atlas=4096, morph_keep=MORPHS)
