"""第四遍地基（d）的替代做法：不重新出图，把 sites-c.png 里已经画好的地基挪到新位置。

每块新地基挑一块形状相近的旧地基（同一张图里画的，光线、土色、护坡都对得上），
按新地基框缩放过去，边缘羽化后贴进 sites-c.png，存为 sites-d.png。
用法: python clone_sites.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sites import SITES, site_box  # noqa: E402
sys.path.insert(0, os.path.join(HERE, '..', 'camp2'))
from plan import BOX  # noqa: E402

W, H = 1536, 1024
DONOR = {'council': 'hut4', 'butcher': 'hut2', 'feast': 'works', 'court': 'hut5', 'ledger': 'hut6', 'scribe': 'hut3', 'seal': 'hut1'}

bare = Image.open(os.path.join(HERE, 'bare.png')).convert('RGB').resize((W, H), Image.LANCZOS)
src = Image.open(os.path.join(HERE, 'sites-c.png')).convert('RGB').resize((W, H), Image.LANCZOS)
diff = np.abs(np.asarray(src.filter(ImageFilter.GaussianBlur(1)), np.int16) - np.asarray(bare.filter(ImageFilter.GaussianBlur(1)), np.int16)).max(axis=2)
out = src.copy()
for k, r in SITES['d'].items():
    d = DONOR[k]
    x0, y0, x1, y1 = site_box(d, BOX[d])
    pad = 8
    m = np.zeros((H, W), bool)
    m[y0 - pad:y1 + pad, x0 - pad:x1 + pad] = diff[y0 - pad:y1 + pad, x0 - pad:x1 + pad] > 22
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
    ys, xs = np.nonzero(m)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    tile = src.crop((bx0, by0, bx1, by1))
    alpha = Image.fromarray((m[by0:by1, bx0:bx1] * 255).astype(np.uint8))
    tx0, ty0, tx1, ty1 = r
    size = (tx1 - tx0, ty1 - ty0)
    alpha = alpha.resize(size, Image.LANCZOS).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(2))
    out.paste(tile.resize(size, Image.LANCZOS), (tx0, ty0), alpha)
    print(k, '<-', d, (bx0, by0, bx1, by1), '->', r)
out.save(os.path.join(HERE, 'sites-d.png'))
