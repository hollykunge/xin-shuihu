"""第三版界面件和图标：out/<key>.png -> src/assets/<key>.webp（裁掉透明边，按显示尺寸约 3 倍导出）。

用法: python export_ui.py [key ...]（不带 key 导出全部）
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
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
SIZE.update({'ui3-card': (768, 'w'), 'ui3-btn': (600, 'w'), 'ui3-chip': (400, 'w'), 'ui3-chip-on': (400, 'w'),
             'ui3-tile': (600, 'h'), 'ui3-slot': (192, 'max'), 'ui3-cloud-l': (480, 'w')})
# 第四版：建筑卡、军械（透明，裁边）；好汉半身像（不透明，2:3 裁成 3:4 再缩到 600×800）；路线底图（800×1200）
import spec  # noqa: E402
for _k, (_kind, _d) in ((k, v) for k, v in spec.ITEMS.items() if v):
    if _kind == 'v4_bd':
        SIZE[_k] = (768, 'max-trim')
    elif _kind == 'v4_item':
        SIZE[_k] = (512, 'max-trim')
    elif _kind == 'v4_hero':
        SIZE[_k] = ((600, 800), 'portrait')
    elif _kind == 'v4_route':
        SIZE[_k] = ((800, 1200), 'cover')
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


def cover(im, w, h, top=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, round((im.height - h) * top)
    return im.crop((x, y, x + w, y + h))


for key in sys.argv[1:] or [k for k in SIZE if os.path.exists(os.path.join(OUT, k + '.png'))]:
    n, side = SIZE[key]
    src = Image.open(os.path.join(OUT, key + '.png'))
    if side in ('portrait', 'cover'):  # 不透明图：按比例裁满；半身像多裁下边，留住头顶
        im = cover(src.convert('RGB'), *n, top=0.25 if side == 'portrait' else 0.5)
        im.save(os.path.join(ASSETS, key + '.webp'), 'WEBP', quality=86, method=6)
        print(key, im.size)
        continue
    if side == 'max-trim':
        side = 'fit'
    im = trim(src.convert('RGBA'))
    if key in TILE_X:
        im = seamless_x(im)
    s = n / {'w': im.width, 'h': im.height, 'max': max(im.size), 'fit': max(im.size)}[side]
    if side == 'max' and im.width != im.height:  # 图标放进方框里居中
        sq = Image.new('RGBA', (max(im.size),) * 2, (0, 0, 0, 0))
        sq.alpha_composite(im, ((sq.width - im.width) // 2, (sq.height - im.height) // 2))
        im = sq
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(os.path.join(ASSETS, key + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    print(key, im.size)
