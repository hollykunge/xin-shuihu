"""Cut one set of the new panorama into layers for the game.
full[-<set>].png is the whole camp, empty[-<set>].png the same picture with the buildings taken away (pixel-aligned).
Every changed pixel near a building's boxes goes to that building's layer; every other change (the paths, 断金亭,
the flagpole) is baked into the base, which is otherwise the bare island.
Usage: python cut.py [set ...]   set = summer | spring | autumn | winter | summer-night | ...   (no args = all found)
Writes src/assets/camp[-<set>]/: base.webp, <layer>.webp, layers.json (old files there are removed first)."""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

from plan import LAYERS

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets')
W, H = 1536, 1024
SETS = ['summer', 'spring', 'autumn', 'winter', 'summer-night', 'spring-night', 'autumn-night', 'winter-night']
REACH = {'hall': 24}  # 离自己的地块多远以内的变化还算这座建筑（px）


def load(name):
    return np.asarray(Image.open(os.path.join(HERE, name)).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.int16)


ids = list(LAYERS)
cores = []
for k in ids:
    m = np.zeros((H, W), bool)
    for x0, y0, x1, y1 in LAYERS[k]:
        m[y0:y1, x0:x1] = True
    cores.append(m)
dist = np.stack([distance_transform_edt(~c) for c in cores])
owner = dist.argmin(axis=0)
mine = [(owner == i) & (dist[i] < REACH.get(k, 12)) for i, k in enumerate(ids)]


def smooth(a):
    im = Image.fromarray((a * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5)))


def cut(v):
    suffix = '' if v == 'summer' else f'-{v}'
    full, empty = load(f'full{suffix}.png'), load(f'empty{suffix}.png')
    diff = np.abs(full - empty).sum(axis=2).astype(np.float32)
    soft = np.clip((diff - 24) / 60, 0, 1)
    out = os.path.join(ASSETS, 'camp' + suffix)
    os.makedirs(out, exist_ok=True)
    for f in glob.glob(os.path.join(out, '*.webp')):
        os.remove(f)
    layout = {}
    for i, k in enumerate(ids):
        a = smooth(soft * mine[i])
        ys, xs = np.nonzero(a > 8)
        if not len(xs):
            print('  EMPTY', v, k)
            Image.new('RGBA', (1, 1)).save(os.path.join(out, k + '.webp'), 'WEBP')
            layout[k] = [0, 0, 0.1]
            continue
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        Image.fromarray(np.dstack([full.astype(np.uint8), a])[y0:y1, x0:x1], 'RGBA').save(
            os.path.join(out, k + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
        layout[k] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2)]
    site = smooth(soft * ~np.any(mine, axis=0)).astype(np.float32)[..., None] / 255
    base = empty * (1 - site) + full * site
    Image.fromarray(base.round().astype(np.uint8)).save(os.path.join(out, 'base.webp'), 'WEBP', quality=88, method=6)
    json.dump({k: layout[k] for k in sorted(layout)}, open(os.path.join(out, 'layers.json'), 'w'), indent=1)
    print(v, 'ok', f'unchanged {(diff < 12).mean():.1%}')


for v in sys.argv[1:] or SETS:
    if os.path.exists(os.path.join(HERE, 'full.png' if v == 'summer' else f'full-{v}.png')):
        cut(v)
    else:
        print('skip', v)
