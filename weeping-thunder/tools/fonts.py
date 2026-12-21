"""Cut the display fonts (all SIL Open Font License) down to the characters the game shows.
   python tools/fonts.py <dir with the downloaded ttfs>"""
import re, subprocess, sys, glob, os
from fontTools import subset
src = sys.argv[1]; txt = ''.join(open(f, encoding='utf8').read() for f in glob.glob('src/**/*.ts', recursive=True) + glob.glob('src/**/*.css', recursive=True) + glob.glob('*.html'))
jp = ''.join(sorted(set(c for c in txt if ord(c) > 0x2e7f) | set('哭雷雨糸散葉天鼓晴空零式序章一二三四五終完燈籠九日舞汽車手放人家果追憶水無瀬灯奈黒瀬樹傘母狐澪黒雷影鬼鎧破聴鎮連撃極守見切の、。・「」…')))
lat = ''.join(chr(c) for c in range(32, 127)) + '’‘“”–—…·×♪←→↑↓°éōūā'
for name, j, l in (('brush', 'yuji-boku-japanese', 'yuji-boku-latin'), ('mincho', 'shippori-mincho-b1-japanese', 'shippori-mincho-b1-latin'), ('gothic', 'zen-kaku-gothic-new-japanese', 'zen-kaku-gothic-new-latin')):
    for part, f, t in (('jp', j, jp), ('lat', l, lat)):
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; F = subset.load_font(f'{src}/{f}.ttf', o); s = subset.Subsetter(o); s.populate(text=t); s.subset(F); p = f'src/ui/fonts/{name}-{part}.woff2'; subset.save_font(F, p, o); print(p, os.path.getsize(p))
