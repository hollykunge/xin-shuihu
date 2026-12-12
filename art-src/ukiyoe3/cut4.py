"""第五版横版主城全景切图（src/assets/camp4/，照 target-parts 左两张）。

full.png  建成全景（run.py v3-camp-full，裁成 9:16 存到这里）
empty.png 同机位空山（run.py v3-camp-empty，以 full 为附图编辑得到），与 full 逐像素对齐
plan4.py  每座建筑在 full 上的像素框（1152×2048），id 沿用 src/assets/camp/spots.json

用法: python cut3.py           写 src/assets/camp3/（base.webp、<建筑>.webp、layers.json、spots.json、sel/）
      python cut3.py --check   只写核对图 check4-full.png / check4-empty.png / check4-mask.png / plan.png
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from plan4 import BOX, LANDMARKS, LAYERS, LAYER_ORDER, REACH, SPOT  # noqa: E402

ASSETS = os.path.join(HERE, '..', '..', 'src', 'assets', 'camp4')
SEL = os.path.join(ASSETS, 'sel')
from plan4 import W, H  # noqa: E402


def load(name):
    return np.asarray(Image.open(os.path.join(HERE, name)).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.int16)


full, empty = load('full4.png'), load('empty4.png')
blur = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.int16)
diff = np.abs(blur(full) - blur(empty)).max(axis=2).astype(np.float32)
soft = np.clip((diff - 24) / 50, 0, 1)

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


def plan_png(path):
    im = Image.fromarray(full.astype(np.uint8))
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 20)
    except OSError:
        f = None
    for k, r in BOX.items():
        d.rectangle(r, outline=(0, 255, 255) if k in LANDMARKS else (255, 0, 0), width=2)
        d.text((r[0] + 3, r[1] + 2), k, fill=(255, 255, 0), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
    im.save(path)


if '--check' in sys.argv:
    plan_png(os.path.join(HERE, 'plan4.png'))
    sc = Image.fromarray(base).convert('RGBA')
    for k in LAYER_ORDER:
        sc.alpha_composite(Image.fromarray(np.dstack([full.astype(np.uint8), alpha[k]])))
    sc.convert('RGB').save(os.path.join(HERE, 'check4-full.png'))
    Image.fromarray(base).save(os.path.join(HERE, 'check4-empty.png'))
    vis = Image.fromarray((full * 0.35).astype(np.uint8))
    rng = np.random.default_rng(1)
    for k in ids:
        col = tuple(int(c) for c in rng.integers(80, 255, 3))
        vis = Image.composite(Image.new('RGB', (W, H), col), vis, Image.fromarray((alpha[k] * 0.8).astype(np.uint8)))
    vis.save(os.path.join(HERE, 'check4-mask.png'))
    for k in ids:
        print(f'{k:10s} {int((alpha[k] > 128).sum()):6d}')
    sys.exit()

os.makedirs(ASSETS, exist_ok=True)
for f in glob.glob(os.path.join(ASSETS, '*.webp')):
    os.remove(f)
Image.fromarray(base).save(os.path.join(ASSETS, 'base.webp'), 'WEBP', quality=88, method=6)
Image.fromarray(full.astype(np.uint8)).save(os.path.join(ASSETS, 'full.webp'), 'WEBP', quality=86, method=6)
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
json.dump(LAYER_ORDER, open(os.path.join(ASSETS, 'order.json'), 'w'), indent=1)  # 从远到近的叠放顺序

pct = lambda r: [round(r[0] / W * 100, 2), round(r[1] / H * 100, 2), round(r[2] / W * 100, 2), round(r[3] / H * 100, 2)]
json.dump({k: pct(r) for k, r in SPOT.items()}, open(os.path.join(ASSETS, 'spots.json'), 'w'), indent=1)

# 点选描边：2 倍分辨率，线粗七个像素，外面一圈淡淡的光晕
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
print('wrote', len(layout), 'layers,', len(ring), 'outlines,', len(SPOT), 'spots')
