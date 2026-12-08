"""Cut camp layers from full.png / empty.png (pixel-aligned), using the layout plan as building footprints.
Every changed pixel goes to the nearest planned building. Writes layers + base + layers.json into OUT."""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

from plan import PLAN, px

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
full = np.asarray(Image.open('full.png').convert('RGB')).astype(np.int16)
empty = np.asarray(Image.open('empty.png').convert('RGB')).astype(np.int16)
H, W, _ = full.shape
diff = np.abs(full - empty).sum(axis=2).astype(np.float32)
print('unchanged pixels:', f'{(diff == 0).mean():.1%}')

ids = list(PLAN)
cores = []
for k in ids:
    m = np.zeros((H, W), bool)
    x0, y0, x1, y1 = px(PLAN[k])
    m[y0:y1, x0:x1] = True
    cores.append(m)
dist = np.stack([distance_transform_edt(~c) for c in cores])
# hand-checked limits (px): x0, y0, x1, y1 a layer may own
LIMIT = {'kitchen': (1013, None, None, 298), 'hut2': (None, 300, None, None), 'hut6': (None, None, None, 680)}
for i, k in enumerate(ids):
    x0, y0, x1, y1 = LIMIT.get(k, (None,) * 4)
    if x0 is not None: dist[i][:, :x0] = 1e9
    if y0 is not None: dist[i][:y0, :] = 1e9
    if x1 is not None: dist[i][:, x1:] = 1e9
    if y1 is not None: dist[i][y1:, :] = 1e9
owner = dist.argmin(axis=0)
soft = np.clip((diff - 6) / 40, 0, 1)
layout = {}


def save_layer(k, rgb, a):
    ys, xs = np.nonzero(a > 8)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    Image.fromarray(np.dstack([rgb.astype(np.uint8), a])[y0:y1, x0:x1], 'RGBA').save(
        f'{OUT}/{k}.webp', 'WEBP', quality=88, method=6, alpha_quality=90)
    layout[k] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2)]
    print(f'{k:8s} {x1 - x0}x{y1 - y0} at {x0},{y0}')


for i, k in enumerate(ids):
    a = soft * ((owner == i) & (dist[i] < (140 if k == 'hall' else 70)))
    am = Image.fromarray((a * 255).astype(np.uint8))
    am = am.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    save_layer(k, full, np.asarray(am))

# 'front' is always drawn by the game; give it the unchanged south-wall strip so it is identical to the base
strip = np.zeros((H, W), np.uint8)
strip[round(0.80 * H):round(0.93 * H), round(0.09 * W):round(0.91 * W)] = 255
strip[diff > 0] = 0
save_layer('front', empty, strip)

Image.fromarray(empty.astype(np.uint8)).save(f'{OUT}/base.webp', 'WEBP', quality=88, method=6)
order = ['array', 'field1', 'field2', 'field3', 'forge', 'front', 'gate', 'hall', 'hut1', 'hut2', 'hut3', 'hut4',
         'hut5', 'hut6', 'kitchen', 'lumber', 'mine', 'stele', 'tree']
json.dump({k: layout[k] for k in order}, open(f'{OUT}/layers.json', 'w'), indent=1)

# where the painted lantern is (brightest spot near the centre), for the CSS lamp glow
lum = full.sum(axis=2)
win = lum[round(0.45 * H):round(0.62 * H), round(0.44 * W):round(0.56 * W)]
yy, xx = np.unravel_index(win.argmax(), win.shape)
print('lantern at', round((xx + 0.44 * W) / W * 100, 1), '%', round((yy + 0.45 * H) / H * 100, 1), '%')
