"""挑定的图导出进游戏：bg-<章>.webp（战斗背景 1100 见方）、sg-<敌人>.webp（高 640，朝左）、mk-*.webp（走地图的山石树木）、route-<章>.webp（空山水 800×1200）、rt-*.webp（去处小图，裁掉透明边）。用法: python build.py"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
DST = os.path.join(HERE, '..', '..', 'src', 'assets')
BASE = {'backhill': 58, 'valley': 23, 'altar': 23}
SPRITE = {'foe': 42, 'chest': 23, 'event': 23, 'boss-backhill': 23, 'boss-valley': 23, 'boss-altar': 23}

for k, sd in BASE.items():
    im = Image.open(os.path.join(OUT, f'base-{k}-{sd}.png')).convert('RGB')
    im.resize((800, 1200), Image.LANCZOS).save(os.path.join(DST, f'route-{k}.webp'), 'WEBP', quality=84, method=6)
for k, sd in SPRITE.items():
    a = np.asarray(Image.open(os.path.join(OUT, f's-{k}-{sd}.png')).convert('RGBA')).copy()
    al = np.clip((a[..., 3].astype(np.float32) - 60) / 170, 0, 1)
    lab, n = ndimage.label(al > 0.3)
    size = ndimage.sum(al > 0.3, lab, range(1, n + 1))
    al *= ndimage.binary_dilation(np.isin(lab, 1 + np.nonzero(size > 300)[0]), iterations=2)
    if k == 'chest':  # 箱子出得太白，染成旧木色
        a[..., :3] = (a[..., :3] * np.array([0.93, 0.78, 0.58])).astype(np.uint8)
    a[..., 3] = (al * 255).astype(np.uint8)
    im = Image.fromarray(a)
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    w = 420 if k.startswith('boss') else 220
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(os.path.join(DST, f'rt-{k}.webp'), 'WEBP', quality=88, method=6)
    print(k, w, round(im.height * w / im.width))

BG = {'backhill': 7, 'valley': 7, 'altar': 23}
FOE = {'rat': 7, 'wolf': 23, 'puppet': 23, 'ghost': 23, 'cultist': 23, 'guardian': 7, 'envoy': 7, 'husk': 23, 'warden': 23, 'acolyte': 23, 'keeper': 7}
WALL = {'hill1': 7, 'hill2': 7, 'rock': 7, 'peach': 7, 'willow': 7, 'reed': 7, 'poplar': 7, 'pine': 7}


def cut(path, lo=40):
    """去掉几乎透明的底噪，裁到人物；烟气是半透明的，留着"""
    a = np.asarray(Image.open(path).convert('RGBA')).copy()
    al = np.clip((a[..., 3].astype(np.float32) - lo) / (235 - lo), 0, 1)
    lab, n = ndimage.label(al > 0.25)
    size = ndimage.sum(al > 0.25, lab, range(1, n + 1))
    al *= ndimage.binary_dilation(np.isin(lab, 1 + np.nonzero(size > 250)[0]), iterations=3)
    a[..., 3] = (al * 255).astype(np.uint8)
    im = Image.fromarray(a)
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())


for k, sd in BG.items():
    im = Image.open(os.path.join(OUT, f'bg-{k}-{sd}.png')).convert('RGB')
    im.resize((1100, 1100), Image.LANCZOS).save(os.path.join(DST, f'bg-{k}.webp'), 'WEBP', quality=84, method=6)
for k, sd in FOE.items():
    im = cut(os.path.join(OUT, f'sg-{k}-{sd}.png'))
    im.resize((round(im.width * 640 / im.height), 640), Image.LANCZOS).save(os.path.join(DST, f'sg-{k}.webp'), 'WEBP', quality=86, method=6)
    print(k, round(im.width * 640 / im.height))
for k, sd in WALL.items():
    im = cut(os.path.join(OUT, f'w-{k}-{sd}.png'))
    if k == 'peach':  # 出得偏紫，拨回桃粉
        rgb = np.asarray(im).astype(np.float32).copy()
        lum = rgb[..., :3].mean(-1, keepdims=True)
        pink = np.clip((rgb[..., :1] - rgb[..., 1:2]) / 40, 0, 1)
        rgb[..., :3] = rgb[..., :3] * (1 - pink) + np.clip(lum * np.array([1.16, 0.95, 0.94]) + 8, 0, 255) * pink
        im = Image.fromarray(rgb.astype(np.uint8))
    im.thumbnail((150, 150), Image.LANCZOS)
    im.save(os.path.join(DST, f'mk-{k}.webp'), 'WEBP', quality=86, method=6)
