"""主城全景底图调色：只压底图（山、水、芦苇、天），建筑图层保持原色，让画面主次分明。

原图颜色太多、处处抢眼（高饱和的蓝水和密水纹、成片黄绿芦苇、红树、红日），建筑反而淹没在里面。
这一步把底图：降饱和（黄绿色额外再降）、减对比、略带纸色；水面磨柔；四周压暗，把视线收到岛上；
主峰大旗一半在底图里、一半在建筑层里，旗面的黄和红保持原色，不然会上灰下黄。

用法: python grade4.py
  读 base4-ungraded.png（cut4.py 切出来的原始底图；第一次运行时从 src/assets/camp4/base.webp 存一份），
  写 src/assets/camp4/base.webp。重新跑 cut4.py 之后先删掉 base4-ungraded.png 再跑这一步。
"""
import os

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
DST = os.path.join(HERE, '..', '..', 'src', 'assets', 'camp4', 'base.webp')
SRC = os.path.join(HERE, 'base4-ungraded.png')

SAT = 0.5          # 整体饱和度
REED_SAT = 0.45    # 黄绿色（芦苇、草坡）在整体之上再乘
CONTRAST = 0.82
TINT, TINT_AMT = (200, 190, 160), 0.10  # 略带纸色
WATER_BLUR = 2.0   # 水面磨柔
VIGNETTE = 0.28    # 四周压暗


def hsv(im):
    return np.asarray(im.convert('HSV')).astype(np.float32)


def soft(mask, grow, blur):
    im = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(grow)).filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im).astype(np.float32)[..., None] / 255


def grade(im):
    W, H = im.size
    a = hsv(im)
    h, s = a[..., 0], a[..., 1]
    rgb = np.asarray(im).astype(np.float32) / 255
    # 水面（饱和的蓝）磨柔
    water = soft(((h > 135) & (h < 175) & (s > 90)).astype(np.float32), 5, 3)
    smooth = np.asarray(im.filter(ImageFilter.GaussianBlur(WATER_BLUR))).astype(np.float32) / 255
    rgb = rgb * (1 - water * 0.7) + smooth * water * 0.7
    # 去饱和，黄绿色更多
    lum = (rgb @ np.array([0.299, 0.587, 0.114]))[..., None]
    yg = ((h > 25) & (h < 75)).astype(np.float32)[..., None]
    rgb = lum + (rgb - lum) * (SAT * (1 - yg) + SAT * REED_SAT * yg)
    rgb = 0.5 + (rgb - 0.5) * CONTRAST
    rgb = rgb * (1 - TINT_AMT) + np.array(TINT)[None, None, :] / 255 * lum / 0.55 * TINT_AMT
    out = np.clip(rgb, 0, 1) * 255
    # 主峰大旗保持原色
    flag = np.zeros((H, W), np.float32)
    x0, x1, y0, y1 = int(W * 0.50), int(W * 0.64), int(H * 0.02), int(H * 0.20)
    hs, ss = h[y0:y1, x0:x1], s[y0:y1, x0:x1]
    flag[y0:y1, x0:x1] = ((ss > 110) & ((hs < 45) | (hs > 235))).astype(np.float32)
    flag = soft(flag, 5, 2)
    out = out * (1 - flag) + np.asarray(im).astype(np.float32) * flag
    # 四周压暗
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - W * 0.5) / (W * 0.5)) ** 2 + ((yy - H * 0.5) / (H * 0.55)) ** 2)
    out *= (1 - VIGNETTE * np.clip((d - 0.55) / 0.6, 0, 1) ** 1.5)[..., None]
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))


if __name__ == '__main__':
    if not os.path.exists(SRC):
        Image.open(DST).convert('RGB').save(SRC)
    grade(Image.open(SRC).convert('RGB')).save(DST, 'WEBP', quality=88, method=6)
    print('wrote', os.path.normpath(DST))
