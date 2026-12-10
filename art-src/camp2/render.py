"""Render a layer set the way the game does, with some buildings built.  Usage: python render.py <set> <out.png> [id ...]"""
import json
import os
import sys

from PIL import Image

from plan import LAYER_ORDER

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'assets')
v, out, ids = sys.argv[1], sys.argv[2], set(sys.argv[3:]) or set(LAYER_ORDER)
D = os.path.join(A, 'camp' if v == 'summer' else f'camp-{v}')
lay = json.load(open(os.path.join(D, 'layers.json')))
sc = Image.open(os.path.join(D, 'base.webp')).convert('RGBA')
W, H = sc.size
for k in LAYER_ORDER:
    if k not in ids:
        continue
    x, y, w = lay[k]
    im = Image.open(os.path.join(D, k + '.webp')).convert('RGBA')
    pw = max(1, round(W * w / 100))
    sc.alpha_composite(im.resize((pw, max(1, round(im.height * pw / im.width)))), (round(W * x / 100), round(H * y / 100)))
sc.convert('RGB').save(out)
