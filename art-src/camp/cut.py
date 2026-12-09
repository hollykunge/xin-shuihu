"""Cut camp layers from full.png / empty.png (pixel-aligned), using the layout plan as building footprints.
Every changed pixel goes to the nearest planned building (a building may own several footprints).
Writes layers + base + layers.json into OUT.  Usage: python cut.py <out dir>"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

from plan import PLAN

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
full_im = Image.open('full.png').convert('RGB')
empty_im = Image.open('empty.png').convert('RGB')
if empty_im.size != full_im.size:
    empty_im = empty_im.resize(full_im.size, Image.LANCZOS)
full = np.asarray(full_im).astype(np.int16)
empty = np.asarray(empty_im).astype(np.int16)
H, W, _ = full.shape
diff = np.abs(full - empty).sum(axis=2).astype(np.float32)
print('unchanged pixels:', f'{(diff < 12).mean():.1%}')


def px(r):
    x0, y0, x1, y1 = r
    return round(x0 * W / 100), round(y0 * H / 100), round(x1 * W / 100), round(y1 * H / 100)


ids = list(PLAN)
cores = []
for k in ids:
    m = np.zeros((H, W), bool)
    for r in PLAN[k]:
        x0, y0, x1, y1 = px(r)
        m[y0:y1, x0:x1] = True
    cores.append(m)
dist = np.stack([distance_transform_edt(~c) for c in cores])
owner = dist.argmin(axis=0)
# 只要明显变了的像素；轻微的整体色差（重绘带来的）当作没变
soft = np.clip((diff - 24) / 60, 0, 1)
REACH = {'hall': 30}  # 离自己的地块多远以内的变化还算这座建筑（px）
layout = {}


def save_layer(k, rgb, a):
    ys, xs = np.nonzero(a > 8)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    Image.fromarray(np.dstack([rgb.astype(np.uint8), a])[y0:y1, x0:x1], 'RGBA').save(
        f'{OUT}/{k}.webp', 'WEBP', quality=88, method=6, alpha_quality=90)
    layout[k] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2)]
    print(f'{k:8s} {x1 - x0}x{y1 - y0} at {x0},{y0}')


for i, k in enumerate(ids):
    a = soft * ((owner == i) & (dist[i] < REACH.get(k, 14)))
    am = Image.fromarray((a * 255).astype(np.uint8))
    # 填掉建筑内部没变色的小洞，再把边缘柔化
    am = am.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
    save_layer(k, full, np.asarray(am))

Image.fromarray(empty.astype(np.uint8)).save(f'{OUT}/base.webp', 'WEBP', quality=86, method=6)
json.dump({k: layout[k] for k in sorted(layout)}, open(f'{OUT}/layers.json', 'w'), indent=1)
