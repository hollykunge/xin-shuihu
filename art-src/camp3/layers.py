"""把全景拆成三层：水泊（满幅）、梁山（透明底）、山路（透明底）。

原图都在本目录：
  water.png  只有水和远山，没有岛（run.py camp3__water）
  bare.png   光秃的岛，没有路、亭子、旗杆（run.py camp3__bare）
  ../camp2/empty.png  带山路的空岛
相减：梁山 = bare 与 water 不一样的地方；山路 = empty 与 bare 不一样的地方。
用法: python layers.py   写出 out/water.png、out/hill.png、out/paths.png 和核对用的 out/check.png
"""
import os

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
W, H = 1536, 1024


def load(p):
    return Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)


def diff_mask(a, b, thresh, grow=0, feather=1.5, keep_big=None):
    """两张图差别大的地方 -> 0~255 的遮罩。keep_big: 只留面积不小于这个数的连通块"""
    d = np.abs(np.asarray(a.filter(ImageFilter.GaussianBlur(1.2)), np.int16) - np.asarray(b.filter(ImageFilter.GaussianBlur(1.2)), np.int16)).max(axis=2)
    m = d > thresh
    m = ndimage.binary_closing(m, iterations=3)
    if keep_big:
        lab, n = ndimage.label(m)
        sizes = ndimage.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= keep_big])
    m = ndimage.binary_fill_holes(m)
    if grow:
        m = ndimage.binary_dilation(m, iterations=grow)
    return Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather))


water = load(os.path.join(HERE, 'water.png'))
bare = load(os.path.join(HERE, 'bare.png'))
empty = load(os.path.join(HERE, '..', 'camp2', 'empty.png'))

hill_mask = diff_mask(bare, water, 26, grow=2, keep_big=4000)
hill = bare.convert('RGBA')
hill.putalpha(hill_mask)

path_mask = diff_mask(empty, bare, 34, grow=1, feather=1.0, keep_big=60)
paths = empty.convert('RGBA')
paths.putalpha(path_mask)

water.save(os.path.join(OUT, 'water.png'))
hill.save(os.path.join(OUT, 'hill.png'))
paths.save(os.path.join(OUT, 'paths.png'))

# 核对：三层叠回去应当和 empty.png 基本一样；右半边把遮罩涂红看范围
check = water.convert('RGBA')
check.alpha_composite(hill)
check.alpha_composite(paths)
tint = Image.new('RGBA', (W, H), (255, 0, 0, 0))
tint.putalpha(path_mask.point(lambda v: v // 2))
side = Image.new('RGB', (W * 2, H))
side.paste(check.convert('RGB'), (0, 0))
m = Image.merge('RGB', (hill_mask, path_mask, hill_mask.point(lambda v: 0)))
side.paste(m, (W, 0))
side.save(os.path.join(OUT, 'check.png'))
print('hill', int(np.asarray(hill_mask).mean() / 2.55), '% path', round(np.asarray(path_mask).mean() / 2.55, 2), '%')
