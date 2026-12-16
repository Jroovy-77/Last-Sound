"""Key the green (#00FF00) background off the AI cutscene art and save WebP into public/cutscene/.
Run: python -I tools/cutscene-key.py   (sources in tools/cutscene-src/<ID>.jpeg)"""
import sys, glob, os
import numpy as np
from PIL import Image

SRC = os.path.join(os.path.dirname(__file__), 'cutscene-src')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'cutscene')
OPAQUE = {'A1', 'B1', 'B2'}  # skies: no key

def key(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = g - np.maximum(r, b)              # how much greener than the other channels
    alpha = 1 - np.clip((spill - 40) / 110, 0, 1)
    g2 = np.minimum(g, np.maximum(r, b) + 8)  # despill: pull green back toward r/b
    rgb = np.stack([r, g2, b], -1)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')

for f in sorted(glob.glob(os.path.join(SRC, '*.jpeg'))):
    id_ = os.path.splitext(os.path.basename(f))[0]
    im = Image.open(f)
    out = im.convert('RGB') if id_ in OPAQUE else key(im)
    out.save(os.path.join(OUT, id_ + '.webp'), quality=82, method=6)
    print(id_, out.size, out.mode)
