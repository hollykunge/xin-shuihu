"""Cut the second batch of buildings (plan2.PLAN2) out of the repainted panoramas and add them to the game's layer sets.

Every set has its own pair: full[-<season>[-night]].png (before) and add[-...].png (the same picture with the new
buildings painted inside the guide boxes, nothing else touched), so a building's layer is the pixels that changed near
its footprint. The old layers and base.webp in src/assets/camp* are left alone; new layers are written next to them and
layers.json is extended.  Usage: python cut2.py [variant ...]   (no args = every variant whose add-*.png exists)"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

from plan2 import PLAN2

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets')
W, H = 1536, 1024
VARIANTS = ['summer', 'spring', 'autumn', 'winter', 'summer-night', 'spring-night', 'autumn-night', 'winter-night']


def load(name):
    return np.asarray(Image.open(os.path.join(HERE, name)).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.int16)


def px(r):
    x0, y0, x1, y1 = r
    return round(x0 * W / 100), round(y0 * H / 100), round(x1 * W / 100), round(y1 * H / 100)


def masks(new, old):
    """每座建筑的透明度：这一套里新旧两张图在它地块附近变了的像素"""
    diff = np.abs(new - old).sum(axis=2).astype(np.float32)
    soft = np.clip((diff - 24) / 60, 0, 1)
    ids = list(PLAN2)
    cores = []
    for k in ids:
        m = np.zeros((H, W), bool)
        for r in PLAN2[k]:
            x0, y0, x1, y1 = px(r)
            m[y0:y1, x0:x1] = True
        cores.append(m)
    dist = np.stack([distance_transform_edt(~c) for c in cores])
    owner = dist.argmin(axis=0)
    out = {}
    for i, k in enumerate(ids):
        am = Image.fromarray((soft * ((owner == i) & (dist[i] < 10)) * 255).astype(np.uint8))
        out[k] = np.asarray(am.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5)))
    return out


def main():
    want = sys.argv[1:] or VARIANTS
    for v in want:
        src = 'add.png' if v == 'summer' else f'add-{v}.png'
        old = 'full.png' if v == 'summer' else f'full-{v}.png'
        if not os.path.exists(os.path.join(HERE, src)):
            print('skip', v)
            continue
        new = load(src)
        ms = masks(new, load(old))
        rgb = new.astype(np.uint8)
        out = os.path.join(ASSETS, 'camp' if v == 'summer' else f'camp-{v}')
        lj = os.path.join(out, 'layers.json')
        layout = json.load(open(lj))
        for k, a in ms.items():
            ys, xs = np.nonzero(a > 8)
            if not len(xs):
                print('  EMPTY', v, k)
                continue
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            Image.fromarray(np.dstack([rgb, a])[y0:y1, x0:x1], 'RGBA').save(
                os.path.join(out, k + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
            layout[k] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2)]
        json.dump({k: layout[k] for k in sorted(layout)}, open(lj, 'w'), indent=1)
        print(v, 'ok')


if __name__ == '__main__':
    main()
