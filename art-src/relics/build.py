"""挑定的图导出进游戏：宝物 it-<id>.webp（裁掉透明边，长边 460）、奇遇横幅 ev-<id>.webp（宽 900）。用法: python build.py"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

from relic_items import RELICS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
DST = os.path.join(HERE, '..', '..', 'src', 'assets')
# 没写的用种子 7
SEED = {'ev-letter': 23, 'ev-wanted': 42, 'danshu': 23, 'jiama': 23, 'tiebang': 23, 'taie': 42, 'yangdao': 42}

for k in RELICS:
    src = os.path.join(OUT, f'{k}-{SEED.get(k, 7)}.png')
    if not os.path.exists(src):
        print('缺', src)
        continue
    if k.startswith('ev-'):
        im = Image.open(src).convert('RGB')
        im.resize((900, round(im.height * 900 / im.width)), Image.LANCZOS).save(os.path.join(DST, f'{k}.webp'), 'WEBP', quality=80, method=6)
        continue
    a = np.asarray(Image.open(src).convert('RGBA')).copy()
    al = np.clip((a[..., 3].astype(np.float32) - 40) / 195, 0, 1)
    lab, n = ndimage.label(al > 0.25)
    size = ndimage.sum(al > 0.25, lab, range(1, n + 1))
    al *= ndimage.binary_dilation(np.isin(lab, 1 + np.nonzero(size > 200)[0]), iterations=2)
    a[..., 3] = (al * 255).astype(np.uint8)
    im = Image.fromarray(a)
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    im.thumbnail((460, 460), Image.LANCZOS)
    im.save(os.path.join(DST, f'it-{k}.webp'), 'WEBP', quality=86, method=6)
