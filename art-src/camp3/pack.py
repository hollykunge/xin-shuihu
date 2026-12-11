"""把分层全景拼起来，并切成游戏用的图层。

底图 = 水泊 + 梁山 + 山路（out/water.png、hill.png、paths.png，由 layers.py 生成）。
每块建筑位一层 = 它的地基（sites-d.png 与 bare.png 在这块地附近不一样的地方）+ 摆上去的建筑贴图（out/<模型>[-real].png）。
山田和矿洞只有地貌，没有贴图；桃树、石碑、金沙滩的码头渡船没有建模，沿用旧全景（camp2）里画好的。
建筑图层按 2 倍分辨率出图（贴图本身够清楚），放大看不糊。

用法: python pack.py            只出预览 out/preview-full.png、out/preview-empty.png
      python pack.py --write    同时写 src/assets/camp/（base.webp、<地块>.webp、layers.json；先清掉旧的 webp）
"""
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
CAMP2 = os.path.join(HERE, '..', 'camp2')
ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets', 'camp')
SEL = os.path.join(ASSETS, 'sel')  # 点选描边
sys.path.insert(0, CAMP2)
from plan import BOX, LAYER_ORDER  # noqa: E402
sys.path.insert(0, HERE)
from yaws import sprite_name  # noqa: E402

W, H, S = 1536, 1024, 2  # 全景尺寸；建筑图层的倍数
TERRAIN = ('field1', 'mine')
OLD = {'tree': ['tree'], 'stele': ['stele'], 'gate': ['pier']}  # 图层 -> 沿用旧全景里哪些框的画面
NO_SITE = ('naval1', 'naval2', 'naval3', 'naval4')  # 立在水里，没有地基
# 个别地块的微调：(左右挪, 上下挪, 放大倍数)，单位是全景像素
TWEAK = {
    'hall': (0, 0, 1.0),
}
REAL = '--real' in sys.argv  # 写实化重画会改房子的形状（屋顶变小、边线挪位），和轮廓对不上，默认不用：直接用渲染图做旧
GROW = 1.0
# 模型自带一圈石头草皮底座的，房子本身只占贴图一小半，要再放大才看得出是什么
MODEL_GROW = {"pass": 1.35, "stockade": 1.3}


def load(p):
    return Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)


def diff(a, b):
    return np.abs(np.asarray(a.filter(ImageFilter.GaussianBlur(1)), np.int16) - np.asarray(b.filter(ImageFilter.GaussianBlur(1)), np.int16)).max(axis=2)


def model_of(spot):
    return re.sub(r'\d$', '', spot)


def owners(boxes, reach):
    """每个像素归哪个框：离得最近、且不超过 reach 的那个"""
    ids = list(boxes)
    dist = []
    for k in ids:
        m = np.ones((H, W), bool)
        x0, y0, x1, y1 = boxes[k]
        m[max(0, y0):y1, max(0, x0):x1] = False
        dist.append(ndimage.distance_transform_edt(m))
    dist = np.stack(dist)
    own = dist.argmin(axis=0)
    return {k: (own == i) & (dist[i] < reach) for i, k in enumerate(ids)}


def soft(m, grow=2, blur=1.5):
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
    if grow:
        m = ndimage.binary_dilation(m, iterations=grow)
    return Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))


bare = load(os.path.join(HERE, 'bare.png'))
sites_img = load(os.path.join(HERE, 'sites-d.png'))
full2, empty2 = load(os.path.join(CAMP2, 'full.png')), load(os.path.join(CAMP2, 'empty.png'))

base = Image.open(os.path.join(OUT, 'water.png')).convert('RGBA')
base.alpha_composite(Image.open(os.path.join(OUT, 'hill.png')))
base.alpha_composite(Image.open(os.path.join(OUT, 'paths.png')))

spots = [k for k in LAYER_ORDER if k not in OLD or k == 'gate']
site_boxes = {k: BOX[k] for k in spots if k not in NO_SITE}
d_site = diff(sites_img, bare)
site_mask = {k: (d_site > 22) & m for k, m in owners(site_boxes, 14).items()}
d_old = diff(full2, empty2)
old_mask = owners({b: BOX[b] for bs in OLD.values() for b in bs}, 10)


def sprite(spot, scale):
    """这块地上的建筑贴图，以及贴图左上角在全景里的位置（全景像素，未乘 scale）"""
    name, turned = model_of(spot), sprite_name(spot)
    if not os.path.exists(os.path.join(OUT, turned + '.png')):
        turned = name
    p = os.path.join(OUT, name + '-real.png') if REAL and os.path.exists(os.path.join(OUT, name + '-real.png')) else os.path.join(OUT, turned + '.png')
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert('RGBA')
    meta = json.load(open(os.path.join(OUT, (name if '-real' in p else turned) + '.json')))
    bx0, by0, bx1, by1 = [v * im.width for v in meta['box']]
    x0, y0, x1, y1 = BOX[spot]
    cx, bottom, width = (x0 + x1) / 2, y1 - 3, (x1 - x0) * 0.9
    m = site_mask.get(spot)
    if m is not None and m.sum() > 300 and spot not in TERRAIN:  # 按实际画出来的地基摆
        ys, xs = np.nonzero(m)
        fx0, fx1, fy0, fy1 = np.percentile(xs, 2), np.percentile(xs, 98), np.percentile(ys, 2), np.percentile(ys, 98)
        # 房子退到平台中间：前檐离平台前沿留出一截空地，两边也各留一点，不压着石坎
        cx, bottom, width = (fx0 + fx1) / 2, fy0 + (fy1 - fy0) * 0.68, min(width, (fx1 - fx0) * 0.8)
    dx, dy, mul = TWEAK.get(spot, (0, 0, 1))
    k = min(width / (bx1 - bx0), (y1 - y0) * 1.5 / (by1 - by0)) * mul
    k *= MODEL_GROW.get(name, 1)
    if x1 - x0 < 150:  # 小房子按地基摆会小得看不清（手机上才三十来个像素宽），放大一些，脚底位置不变
        k *= GROW
    if '-real' not in p:  # 渲染图做旧：颜色压灰压暗，加一层深浅不匀的斑驳，罩一点天光的灰绿
        a0 = im.getchannel('A')
        rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(ImageEnhance.Color(im.convert('RGB')).enhance(0.5)).enhance(0.8)).enhance(1.05)
        rng = np.random.default_rng(sum(map(ord, name)))
        mott = Image.fromarray((rng.random((im.height // 8, im.width // 8)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(4))
        fine = Image.fromarray((rng.random((im.height // 2, im.width // 2)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)
        m = (np.asarray(mott, np.float32) / 255 - 0.5) * 0.32 + (np.asarray(fine, np.float32) / 255 - 0.5) * 0.14
        arr = np.asarray(rgb, np.float32) * (1 + m[..., None])
        arr = arr * 0.9 + np.array([112, 122, 112], np.float32) * 0.1
        im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')
        im.putalpha(a0)
    if '-real' in p:  # 写实化之后偏灰，和山体混在一起，提一点颜色和反差
        a0 = im.getchannel('A')
        im = ImageEnhance.Contrast(ImageEnhance.Color(im.convert('RGB')).enhance(1.25)).enhance(1.1).convert('RGBA')
        im.putalpha(a0)
    if name == 'naval':  # 模型里栅栏围着一汪碧绿的水：挖掉，露出水泊本身的水面
        raw = np.asarray(Image.open(os.path.join(OUT, turned + '.png')).convert('RGBA'), np.int16)
        teal = (raw[..., 1] > raw[..., 0] + 28) & (raw[..., 2] > raw[..., 0] + 20) & (raw[..., 3] > 200)
        teal = ndimage.binary_dilation(ndimage.binary_opening(teal, iterations=1), iterations=2)
        keep = Image.fromarray((~teal * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        im.putalpha(Image.fromarray(np.minimum(np.asarray(im.getchannel('A')), np.asarray(keep))))
    a = im.getchannel('A')
    crop = a.point(lambda v: 255 if v > 6 else 0).getbbox()
    out = im.crop(crop).resize((max(1, round((crop[2] - crop[0]) * k * scale)), max(1, round((crop[3] - crop[1]) * k * scale))), Image.LANCZOS)
    # 房子的外框底边中点落在 (cx, bottom)
    left = cx + dx - ((bx0 + bx1) / 2 - crop[0]) * k
    top = bottom + dy - (by1 - crop[1]) * k
    return out, left, top


def layer(spot, scale, house=False):
    """一块地的整层（scale 倍的全幅透明图）；house=True 只要房子本身，不要地基（田地、矿这类没有房子的，就用地块本身）"""
    im = Image.new('RGBA', (W * scale, H * scale))
    big = (W * scale, H * scale)
    if spot in site_mask and site_mask[spot].sum() > 60 and (not house or spot in TERRAIN):
        g = sites_img.resize(big, Image.LANCZOS).convert('RGBA')
        g.putalpha(soft(site_mask[spot]).resize(big, Image.LANCZOS))
        im.alpha_composite(g)
    for b in OLD.get(spot, []):
        g = full2.resize(big, Image.LANCZOS).convert('RGBA')
        g.putalpha(soft((d_old > 26) & old_mask[b], grow=1).resize(big, Image.LANCZOS))
        im.alpha_composite(g)
    if spot not in TERRAIN and spot not in ('tree', 'stele'):
        s = sprite(spot, scale)
        if s:
            sp, left, top = s
            tmp = Image.new('RGBA', big)
            tmp.paste(sp, (round(left * scale), round(top * scale)))
            im.alpha_composite(tmp)
        else:
            print('  no sprite', spot)
    return im


full = base.copy()
for k in LAYER_ORDER:
    full.alpha_composite(layer(k, 1))
full.convert('RGB').save(os.path.join(OUT, 'preview-full.png'))
base.convert('RGB').save(os.path.join(OUT, 'preview-empty.png'))
print('preview ok')

if '--write' in sys.argv:
    for f in glob.glob(os.path.join(ASSETS, '*.webp')):
        os.remove(f)
    base.convert('RGB').save(os.path.join(ASSETS, 'base.webp'), 'WEBP', quality=88, method=6)
    layout = {}
    for k in LAYER_ORDER:
        im = layer(k, S)
        box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if not box:
            print('  EMPTY', k)
            continue
        im.crop(box).save(os.path.join(ASSETS, k + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
        layout[k] = [round(box[0] / (W * S) * 100, 2), round(box[1] / (H * S) * 100, 2), round((box[2] - box[0]) / (W * S) * 100, 2)]
    json.dump({k: layout[k] for k in sorted(layout)}, open(os.path.join(ASSETS, 'layers.json'), 'w'), indent=1)
    # 点选时的描边：只沿房子本身的轮廓，外面一圈金线加一层淡淡的光晕，事先画好，游戏里只管显示
    os.makedirs(SEL, exist_ok=True)
    for f in glob.glob(os.path.join(SEL, '*.webp')):
        os.remove(f)
    ring = {}
    for k in layout:
        a = np.asarray(layer(k, S, house=True).getchannel('A')) > 200  # 只描实体，地上半透明的影子不算
        if not a.any():
            continue
        a = ndimage.binary_opening(a, iterations=1)  # 去掉零星的毛刺，免得描出一圈碎点
        line = ndimage.binary_dilation(a, iterations=7) & ~a  # 默认缩放下全景只有手机两三屏宽，线要粗到七八个像素才看得清
        halo = Image.fromarray((ndimage.binary_dilation(a, iterations=16) & ~a).astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(7))
        alpha = np.maximum(np.asarray(halo, np.float32) * 0.7, line * 255.0)
        alpha = np.asarray(Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)))
        out = Image.new('RGBA', (W * S, H * S), (255, 214, 96, 0))
        out.putalpha(Image.fromarray(alpha))
        box = out.getchannel('A').point(lambda v: 255 if v > 4 else 0).getbbox()
        out.crop(box).save(os.path.join(SEL, k + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
        ring[k] = [round(box[0] / (W * S) * 100, 2), round(box[1] / (H * S) * 100, 2), round((box[2] - box[0]) / (W * S) * 100, 2)]
    json.dump({k: ring[k] for k in sorted(ring)}, open(os.path.join(SEL, 'layers.json'), 'w'), indent=1)
    print('wrote', len(ring), 'outlines')
    print('wrote', len(layout), 'layers')
