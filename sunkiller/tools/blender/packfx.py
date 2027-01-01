"""npy sheets from fluid.py -> small WebP pictures (r light, g heat, b opacity; no alpha channel, so nothing is premultiplied)"""
import sys, os, numpy as np
from PIL import Image
for f in sys.argv[2:]:
    a = np.load(f); Image.fromarray(np.stack([a[..., 0], a[..., 1], a[..., 3]], -1)).save(os.path.join(sys.argv[1], os.path.basename(f)[:-4] + '.webp'), quality=82, method=6)
