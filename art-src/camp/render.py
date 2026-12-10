"""Render cut layers in a few build states to check the cut.  Usage: python render.py <layer dir>
Writes r_full.png (all layers, compared against full.png) and r_states.png (early / mid game side by side)."""
import json
import sys

import numpy as np
from PIL import Image

from plan import LAYER_ORDER

D = sys.argv[1]
lay = json.load(open(f'{D}/layers.json'))


def render(ids, out):
    base = Image.open(f'{D}/base.webp').convert('RGBA')
    W, H = base.size
    sc = base.copy()
    for k in LAYER_ORDER:
        if k not in ids:
            continue
        x, y, w = lay[k]
        im = Image.open(f'{D}/{k}.webp').convert('RGBA')
        pw = round(W * w / 100)
        im = im.resize((pw, round(im.height * pw / im.width)), Image.LANCZOS)
        sc.alpha_composite(im, (round(W * x / 100), round(H * y / 100)))
    sc.convert('RGB').save(out)
    return sc


f = render(LAYER_ORDER, 'r_full.png')
d = np.abs(np.asarray(f.convert('RGB')).astype(int) - np.asarray(Image.open('full.png').convert('RGB').resize(f.size)).astype(int)).sum(2)
print('max diff vs painting', d.max(), 'mean', round(d.mean(), 2))
a = render(['hut1', 'hut2', 'field1'], 'r_early.png'); render([], 'r_base.png')
b = render(['hut1', 'hut2', 'hut3', 'hut4', 'field1', 'lumber', 'kitchen', 'mine', 'array'], 'r_mid.png')
W, H = a.size
s = Image.new('RGB', (W * 2 + 10, H), (0, 0, 0))
s.paste(a, (0, 0))
s.paste(b, (W + 10, 0))
s.save('r_states.png')
