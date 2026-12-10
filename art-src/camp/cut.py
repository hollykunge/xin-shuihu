"""Cut camp layers from full.png / empty.png (pixel-aligned), using the layout plan as building footprints.
empty.png is the bare mountain (the original painting); full.png is the same picture with the whole camp added.
Every changed pixel near a planned building goes to that building's layer (a building may own several footprints).
Every other changed pixel (paths, pavilion, pier, water fort ...) is baked into the base, so the base is the bare
mountain plus whatever is there before anything is built; untouched pixels stay exactly as in empty.png.
Writes layers + base + layers.json into OUT.  Usage: python cut.py <out dir> [full.png] [empty.png]
(the two file names are for the other seasons: full-winter.png empty-winter.png ...)"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

from plan import PLAN

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
full_im = Image.open(sys.argv[2] if len(sys.argv) > 2 else 'full.png').convert('RGB')
empty_im = Image.open(sys.argv[3] if len(sys.argv) > 3 else 'empty.png').convert('RGB')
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
    if not len(xs):  # 空山那张没把它拆掉（比如秋夜的桃树本来就留在底图里）：给一张 1×1 的透明图层占位
        Image.new('RGBA', (1, 1)).save(f'{OUT}/{k}.webp', 'WEBP')
        layout[k] = [0, 0, 0.1]
        print(f'{k:8s} (no change)')
        return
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

# 底图 = 空山 + 不属于任何建筑的改动（山路、断金亭、码头、水寨……）
site = soft * ~np.any([(owner == i) & (dist[i] < REACH.get(k, 14)) for i, k in enumerate(ids)], axis=0)
sm = Image.fromarray((site * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
sa = (np.asarray(sm).astype(np.float32) / 255)[..., None]
base = empty * (1 - sa) + full * sa
print('site pixels:', f'{(sa > 0.03).mean():.1%}')
Image.fromarray(base.round().astype(np.uint8)).save(f'{OUT}/base.webp', 'WEBP', quality=88, method=6)
json.dump({k: layout[k] for k in sorted(layout)}, open(f'{OUT}/layers.json', 'w'), indent=1)
