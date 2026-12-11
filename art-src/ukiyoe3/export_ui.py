"""第三版界面件和图标：out/<key>.png -> src/assets/<key>.webp（裁掉透明边，按显示尺寸约 3 倍导出）。

用法: python export_ui.py [key ...]（不带 key 导出全部）
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'out')
ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets')

# key -> (长边像素, 按哪边量)
SIZE = {
    'ui3-avatar-ring': (384, 'w'), 'ui3-orb': (256, 'w'), 'ui3-flag': (600, 'w'), 'ui3-plaque': (720, 'h'),
    'ui3-cloud': (1024, 'w'), 'ui3-navbar': (1280, 'w'),
}
for k in ('camp', 'build', 'heroes', 'forge', 'gate', 'visitor', 'chronicle', 'back'):
    SIZE[f'nav-{k}'] = (160, 'max')
for k in ('wood', 'grain', 'iron', 'stone', 'ration', 'core'):
    SIZE[f'res-{k}'] = (128, 'max')
TILE_X = {'ui3-cloud'}  # 横向平铺：左右两端做交叉过渡，首尾相接无缝


def trim(im):
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox())


def seamless_x(im, band=48):
    a = np.asarray(im, np.float32)
    w = a.shape[1]
    out = a[:, band // 2: w - band // 2].copy()
    # 右端最后 band 像素与左端开头 band 像素混合，让末尾自然过渡到开头
    left, right = a[:, :band], a[:, w - band:]
    t = np.linspace(0, 1, band)[None, :, None]
    out[:, -band // 2:] = (right * (1 - t) + left * t)[:, band // 2:]
    out[:, :band // 2] = (right * (1 - t) + left * t)[:, :band // 2]
    return Image.fromarray(out.astype(np.uint8), 'RGBA')


for key in sys.argv[1:] or SIZE:
    n, side = SIZE[key]
    im = trim(Image.open(os.path.join(OUT, key + '.png')).convert('RGBA'))
    if key in TILE_X:
        im = seamless_x(im)
    s = n / {'w': im.width, 'h': im.height, 'max': max(im.size)}[side]
    if side == 'max' and im.width != im.height:  # 图标放进方框里居中
        sq = Image.new('RGBA', (max(im.size),) * 2, (0, 0, 0, 0))
        sq.alpha_composite(im, ((sq.width - im.width) // 2, (sq.height - im.height) // 2))
        im = sq
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(os.path.join(ASSETS, key + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    print(key, im.size)
