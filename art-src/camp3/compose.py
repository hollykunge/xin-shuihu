"""把分层全景叠成一张图，检查效果：水泊 + 梁山 + 地基 + 山路 + 摆上去的建筑贴图。

用法: python compose.py [3d|real] [out.png]
  3d   建筑用 Blender 渲染图，只做调色
  real 建筑的颜色用写实化之后的图（sheet-real.png），透明度和影子仍用渲染图的
PLACE 里每项是 (贴图名, 脚底中点 x, y, 房子本身的宽度)，坐标是 1536×1024 全景里的像素。
SITES 是每块地基的范围 (中心 x, y, 宽, 高)，和 guide-sites.png 里的红框一致。
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
W, H = 1536, 1024
SITES = {'hall': (812, 262, 320, 130), 'hut1': (520, 420, 130, 56), 'hut2': (650, 375, 130, 56), 'hut3': (742, 472, 130, 56)}
PLACE = [('hall', 812, 268, 250), ('hut', 520, 424, 96), ('hut', 650, 379, 92), ('hut', 742, 476, 100)]
SHEET = {'hall': 0, 'hut': 1}  # 写实化那张图里，每座建筑排第几格
mode = sys.argv[1] if len(sys.argv) > 1 else '3d'


def sites_layer():
    """地基层：sites.png 和 bare.png 在红框附近不一样的地方"""
    p = os.path.join(HERE, 'sites.png')
    if not os.path.exists(p):
        return None
    sites = Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)
    bare = Image.open(os.path.join(HERE, 'bare.png')).convert('RGB').resize((W, H), Image.LANCZOS)
    d = np.abs(np.asarray(sites.filter(ImageFilter.GaussianBlur(1)), np.int16) - np.asarray(bare.filter(ImageFilter.GaussianBlur(1)), np.int16)).max(axis=2)
    near = np.zeros((H, W), bool)
    for x, y, w, h in SITES.values():
        near[max(0, int(y - h * 0.75)):int(y + h * 0.75), max(0, int(x - w * 0.62)):int(x + w * 0.62)] = True
    m = ndimage.binary_fill_holes(ndimage.binary_closing((d > 22) & near, iterations=3))
    m = ndimage.binary_dilation(m, iterations=2)
    layer = sites.convert('RGBA')
    layer.putalpha(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)))
    return layer


def sprite(name, width):
    """裁掉四周的空白，缩到房子本身宽 width；返回贴图和脚底中点在贴图里的位置"""
    im = Image.open(os.path.join(OUT, name + '.png')).convert('RGBA')
    meta = json.load(open(os.path.join(OUT, name + '.json')))
    a = im.getchannel('A')
    real = os.path.join(HERE, 'sheet-real.png')
    if mode == 'real' and os.path.exists(real):
        sheet = Image.open(real).convert('RGB').resize((W, H), Image.LANCZOS)
        rgb = sheet.crop((768 * SHEET[name], 128, 768 * SHEET[name] + 768, 896)).resize(im.size, Image.LANCZOS)
        # 影子处写实图里是灰底，不能要：只在房子本身（不透明度高）的地方用它的颜色，影子仍用黑色
        solid = a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.GaussianBlur(1))
        rgb = Image.composite(rgb, Image.new('RGB', im.size, (0, 0, 0)), solid)
    else:
        rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(ImageEnhance.Color(im.convert('RGB')).enhance(0.62)).enhance(0.84)).enhance(0.92)
        rgb = Image.blend(rgb, Image.new('RGB', im.size, (120, 130, 122)), 0.08)  # 一点空气感
    im = rgb.convert('RGBA')
    im.putalpha(a)
    box = a.point(lambda v: 255 if v > 8 else 0).getbbox()
    fx, fy = meta['foot'][0] * im.width - box[0], meta['foot'][1] * im.height - box[1]
    k = width / ((meta['box'][2] - meta['box'][0]) * im.width)
    im = im.crop(box)
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS), fx * k, fy * k


scene = Image.open(os.path.join(OUT, 'water.png')).convert('RGBA')
scene.alpha_composite(Image.open(os.path.join(OUT, 'hill.png')))
s = sites_layer()
if s:
    scene.alpha_composite(s)
    s.save(os.path.join(OUT, 'sites.png'))
scene.alpha_composite(Image.open(os.path.join(OUT, 'paths.png')))
for name, x, y, w in sorted(PLACE, key=lambda p: p[2]):  # 远的先画
    im, fx, fy = sprite(name, w)
    scene.alpha_composite(im, (round(x - fx), round(y - fy)))
scene.convert('RGB').save(sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT, f'preview-{mode}.png'))
