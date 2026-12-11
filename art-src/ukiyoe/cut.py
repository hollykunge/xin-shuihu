"""把浮世绘山寨全景切成游戏用的图层（夏天白天那一套，src/assets/camp/）。

full.png  全部建成的浮世绘全景（run.py ukiyoe__full，布局照 layout.png）
empty.png 同一张图拆掉所有人造物的空岛（run.py ukiyoe__empty），与 full.png 逐像素对齐
建筑框沿用 camp2/plan.py：每座建筑框附近、两张图不一样的像素归这座建筑；框外的变化（山路、断金亭、旗杆）并进底图。
同时生成点选描边 sel/（沿建筑本身轮廓的一圈金线加淡光晕）。

用法: python cut.py           写 src/assets/camp/（base.webp、<建筑>.webp、layers.json、sel/；先删掉旧的 webp）
      python cut.py --check   只写核对图 check-full.png（全部建成）、check-empty.png（底图）、check-mask.png（各层范围）
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'camp2'))
from plan import BOX, LAYER_ORDER, LAYERS  # noqa: E402

ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets', 'camp')
SEL = os.path.join(ASSETS, 'sel')
W, H = 1536, 1024
REACH = {'hall': 24, 'gate': 16}  # 离自己的框多远以内的变化还算这座建筑（px），默认 12


def load(name):
    return np.asarray(Image.open(os.path.join(HERE, name)).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.int16)


full, empty = load('full.png'), load('empty.png')
# 桃树（剧情里栽的）全景里没画，单独出了一张透明的 peach.png（run.py ukiyoe-peach），贴进桃树的框
TREE_AT = (580, 348, 58)  # 脚底中点 x、y，宽（px）
if os.path.exists(os.path.join(HERE, 'peach.png')):
    pt = Image.open(os.path.join(HERE, 'peach.png')).convert('RGBA')
    pt = pt.crop(pt.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    tw = TREE_AT[2]
    pt = pt.resize((tw, round(pt.height * tw / pt.width)), Image.LANCZOS)
    canvas = Image.fromarray(full.astype(np.uint8)).convert('RGBA')
    canvas.alpha_composite(pt, (TREE_AT[0] - tw // 2, TREE_AT[1] - pt.height))
    full = np.asarray(canvas.convert('RGB')).astype(np.int16)
blur = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.int16)
diff = np.abs(blur(full) - blur(empty)).max(axis=2).astype(np.float32)
soft = np.clip((diff - 22) / 50, 0, 1)

ids = list(LAYERS)
cores = []
for k in ids:
    m = np.zeros((H, W), bool)
    for x0, y0, x1, y1 in LAYERS[k]:
        m[max(0, y0):y1, max(0, x0):x1] = True
    cores.append(m)
dist = np.stack([ndimage.distance_transform_edt(~c) for c in cores])
owner = dist.argmin(axis=0)
mine = {k: (owner == i) & (dist[i] < REACH.get(k, 12)) for i, k in enumerate(ids)}


def smooth(a):
    """变化量 -> 图层透明度：补小洞、去零星噪点、边缘羽化"""
    m = a > 0.35
    m = ndimage.binary_opening(m, iterations=1)
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
    lab, n = ndimage.label(m)
    if n:
        sizes = ndimage.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, 1 + np.nonzero(sizes >= 40)[0])
    m = ndimage.binary_dilation(m, iterations=1)
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)))


alpha = {k: smooth(soft * mine[k]) for k in ids}
anybuild = np.any([mine[k] for k in ids], axis=0)
site = (smooth(soft * ~anybuild).astype(np.float32) / 255)[..., None]
base = (empty * (1 - site) + full * site).round().astype(np.uint8)

if '--check' in sys.argv:
    sc = Image.fromarray(base).convert('RGBA')
    for k in LAYER_ORDER:
        sc.alpha_composite(Image.fromarray(np.dstack([full.astype(np.uint8), alpha[k]])))
    sc.convert('RGB').save(os.path.join(HERE, 'check-full.png'))
    Image.fromarray(base).save(os.path.join(HERE, 'check-empty.png'))
    vis = Image.fromarray((full * 0.35).astype(np.uint8))
    rng = np.random.default_rng(1)
    for k in ids:
        col = tuple(int(c) for c in rng.integers(80, 255, 3))
        layer = Image.new('RGB', (W, H), col)
        vis = Image.composite(layer, vis, Image.fromarray((alpha[k] * 0.8).astype(np.uint8)))
    d = ImageDraw.Draw(vis)
    for k, r in BOX.items():
        d.rectangle(r, outline=(255, 0, 0), width=1)
        d.text((r[0] + 2, r[1] + 1), k, fill=(255, 255, 0))
    vis.save(os.path.join(HERE, 'check-mask.png'))
    for k in ids:
        print(f'{k:10s} {int((alpha[k] > 128).sum()):6d}')
    sys.exit()

for f in glob.glob(os.path.join(ASSETS, '*.webp')):
    os.remove(f)
Image.fromarray(base).save(os.path.join(ASSETS, 'base.webp'), 'WEBP', quality=88, method=6)
layout = {}
for k in ids:
    a = alpha[k]
    ys, xs = np.nonzero(a > 8)
    if not len(xs):
        print('  EMPTY', k)
        Image.new('RGBA', (1, 1)).save(os.path.join(ASSETS, k + '.webp'), 'WEBP')
        layout[k] = [0, 0, 0.1]
        continue
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    Image.fromarray(np.dstack([full.astype(np.uint8), a])[y0:y1, x0:x1], 'RGBA').save(
        os.path.join(ASSETS, k + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
    layout[k] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2)]
json.dump({k: layout[k] for k in sorted(layout)}, open(os.path.join(ASSETS, 'layers.json'), 'w'), indent=1)

# 点选描边：按 2 倍分辨率出，线粗七个像素，外面一圈淡淡的光晕
S = 2
os.makedirs(SEL, exist_ok=True)
for f in glob.glob(os.path.join(SEL, '*.webp')):
    os.remove(f)
ring = {}
for k in ids:
    a = np.asarray(Image.fromarray(alpha[k]).resize((W * S, H * S), Image.LANCZOS)) > 160
    if not a.any():
        continue
    line = ndimage.binary_dilation(a, iterations=7) & ~a
    halo = Image.fromarray((ndimage.binary_dilation(a, iterations=16) & ~a).astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(7))
    al = np.maximum(np.asarray(halo, np.float32) * 0.7, line * 255.0)
    al = Image.fromarray(al.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    out = Image.new('RGBA', (W * S, H * S), (255, 214, 96, 0))
    out.putalpha(al)
    box = out.getchannel('A').point(lambda v: 255 if v > 4 else 0).getbbox()
    out.crop(box).save(os.path.join(SEL, k + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    ring[k] = [round(box[0] / (W * S) * 100, 2), round(box[1] / (H * S) * 100, 2), round((box[2] - box[0]) / (W * S) * 100, 2)]
json.dump({k: ring[k] for k in sorted(ring)}, open(os.path.join(SEL, 'layers.json'), 'w'), indent=1)
print('wrote', len(layout), 'layers,', len(ring), 'outlines')
