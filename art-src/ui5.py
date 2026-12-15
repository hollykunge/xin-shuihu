"""经营页、出征页按钮素材：out/qwen/ui5-token-on（朱漆令牌）、ui5-tag（木挂牌）-> src/assets/ui5-*.webp 八张。
令牌、挂牌各要两种状态（能按 / 不能按，选中 / 没选中），形状必须一模一样，所以另一种状态用调色做，不重画。
用法: python ui5.py
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'out', 'qwen')
DST = os.path.join(HERE, '..', 'src', 'assets')


def load(key):
    im = Image.open(os.path.join(SRC, key + '.png')).convert('RGBA')
    a = np.asarray(im).copy()
    al = np.clip((a[..., 3].astype(np.float32) - 60) / 170, 0, 1)
    lab, n = ndimage.label(al > 0.3)
    size = ndimage.sum(al > 0.3, lab, range(1, n + 1))
    al *= ndimage.binary_dilation(np.isin(lab, 1 + np.nonzero(size > 400)[0]), iterations=2)
    a[..., 3] = (al * 255).astype(np.uint8)
    im = Image.fromarray(a)
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())


def tone(im, hue, sat, val, grain=None):
    """整体换色：hue 设成固定色相（0~255，None 不动），饱和、明暗乘系数；grain 是叠上去的木纹"""
    h, s, v = [np.asarray(c).astype(np.float32) for c in im.convert('RGB').convert('HSV').split()]
    if hue is not None:
        h = np.where(s > 40, hue, h)
    v = v * val * (1 if grain is None else grain)
    out = Image.merge('HSV', [Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)) for c in (h, s * sat, v)]).convert('RGB')
    out.putalpha(im.getchannel('A'))
    return out


def save(im, key, w):
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(os.path.join(DST, key + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    print(key, w, round(im.height * w / im.width))


token, tag = load('ui5-token-on'), load('ui5-tag')
# 令牌太瘦长：只把牌身中段纵向压短，云头和底边不变形
W, H = token.size
a, b, mid = int(H * 0.30), int(H * 0.92), int(H * 0.34)
short = Image.new('RGBA', (W, a + mid + H - b))
short.paste(token.crop((0, 0, W, a)), (0, 0))
short.paste(token.crop((0, a, W, b)).resize((W, mid), Image.LANCZOS), (0, a))
short.paste(token.crop((0, b, W, H)), (0, a + mid))
# 木纹：从挂牌中间取一块，转成竖纹
g = np.asarray(tag.convert('L')).astype(np.float32)
g = g[int(tag.height * 0.48):int(tag.height * 0.9), int(tag.width * 0.1):int(tag.width * 0.9)]
g = np.rot90(g / ndimage.gaussian_filter(g, 25))
g = np.asarray(Image.fromarray(np.clip((g - 0.5) * 255, 0, 255).astype(np.uint8)).resize(short.size, Image.BICUBIC)).astype(np.float32) / 255 + 0.5
save(tone(short, None, 0.95, 0.86, 1 + (g - 1) * 0.6), 'ui5-token-on', 216)
save(tone(short, 18, 0.66, 0.62, 1 + (g - 1) * 2.2), 'ui5-token', 216)
save(tone(tag, None, 0.72, 0.9), 'ui5-tag', 320)
save(tone(tag, 6, 1.12, 0.74), 'ui5-tag-on', 320)
# 出征的大令牌：整块令牌不压短，放倒（云头朝左）；中段由网页九宫格拉长
gl = np.asarray(Image.fromarray(np.clip((g - 0.5) * 255, 0, 255).astype(np.uint8)).resize(token.size, Image.BICUBIC)).astype(np.float32) / 255 + 0.5
for key, im in (('ui5-order-on', tone(token, None, 0.95, 0.86, 1 + (gl - 1) * 0.6)), ('ui5-order', tone(token, 18, 0.66, 0.62, 1 + (gl - 1) * 2.2))):
    save(im.transpose(Image.ROTATE_90), key, 640)

# 普通按钮的木板：挂牌去掉麻绳和绳孔（取下半块，上下对称拼成整块），网页九宫格拉伸
sol = np.asarray(tag.getchannel('A')) > 200
rows = np.nonzero(sol.mean(1) > 0.8)[0]
top, bot = int(rows[0]), tag.height
half = tag.crop((0, (top + bot) // 2, tag.width, bot))
plank = Image.new('RGBA', (tag.width, half.height * 2))
plank.paste(half.transpose(Image.FLIP_TOP_BOTTOM), (0, 0))
plank.paste(half, (0, half.height))
save(tone(plank, None, 0.72, 0.9), 'ui5-plank', 320)
save(tone(plank, 6, 1.12, 0.74), 'ui5-plank-on', 320)
