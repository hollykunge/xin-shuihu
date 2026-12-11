"""把渲染好的建筑贴图四座一组拼到灰底上，交给出图工具做写实化；回来的图只取颜色，透明度和影子仍用渲染图的。

用法:
  python sheets.py make    写 sheets/sheet-<n>.png 和 sheets/index.json（哪座建筑在第几张的第几格）
  python sheets.py apply   用 sheets/real-<n>.png（run.py camp3__real_<n> 的成品）给每座建筑换上写实的颜色，写 out/<名字>-real.png
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, SHEETS = os.path.join(HERE, 'out'), os.path.join(HERE, 'sheets')
W, H, CELL = 1536, 1024, 512
SLOTS = [(128, 0), (896, 0), (128, 512), (896, 512)]  # 每张四格，格子 512 见方
BG = (128, 132, 128)
os.makedirs(SHEETS, exist_ok=True)
INDEX = os.path.join(SHEETS, 'index.json')


def names():
    return sorted(f[:-5] for f in os.listdir(OUT) if f.endswith('.json') and os.path.exists(os.path.join(OUT, f[:-5] + '.png')))


if sys.argv[1] == 'make':
    index = {}
    ns = names()
    for i in range(0, len(ns), 4):
        sheet = Image.new('RGBA', (W, H), BG + (255,))
        for j, n in enumerate(ns[i:i + 4]):
            im = Image.open(os.path.join(OUT, n + '.png')).convert('RGBA').resize((CELL, CELL), Image.LANCZOS)
            sheet.alpha_composite(im, SLOTS[j])
            index[n] = [i // 4, j]
        sheet.convert('RGB').save(os.path.join(SHEETS, f'sheet-{i // 4}.png'))
    json.dump(index, open(INDEX, 'w'), indent=1)
    print(len(ns), 'buildings on', -(-len(ns) // 4), 'sheets')
else:
    index = json.load(open(INDEX))
    fit = {}
    for n, (s, j) in index.items():
        p = os.path.join(SHEETS, f'real-{s}.png')
        if not os.path.exists(p):
            print(n, 'no real sheet', s)
            continue
        im = Image.open(os.path.join(OUT, n + '.png')).convert('RGBA')
        a = im.getchannel('A')
        x, y = SLOTS[j]
        cell = Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS).crop((x, y, x + CELL, y + CELL))
        # 出图工具重画时房子会挪动、缩放一点：在小图上找一个让两边轮廓最吻合的缩放和位移，再把写实图搬过去
        small = 256
        src = Image.open(os.path.join(SHEETS, f'sheet-{s}.png')).convert('L').crop((x, y, x + CELL, y + CELL))

        def edges(g, size):
            v = np.asarray(g.resize((size, size), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1)), np.float32)
            gy, gx = np.gradient(v)
            return np.hypot(gx, gy)

        e0 = edges(src, small)  # 渲染图（连影子、灰底，和交给出图工具的那一格一模一样）
        best = (-1, 1.0, 0, 0)
        for sc in (0.96, 0.98, 1.0, 1.02, 1.04):
            nn = round(small * sc)
            canvas = np.zeros((small * 2, small * 2), np.float32)
            o = small - nn // 2
            canvas[o:o + nn, o:o + nn] = edges(cell.convert('L'), nn)
            for dy in range(-8, 9):
                for dx in range(-8, 9):
                    win = canvas[small // 2 + dy:small // 2 + dy + small, small // 2 + dx:small // 2 + dx + small]
                    score = float((win * e0).sum() / (np.linalg.norm(win) * np.linalg.norm(e0) + 1e-6))
                    if score > best[0]:
                        best = (score, sc, dx, dy)
        _, sc, dx, dy = best
        k = im.width / small
        nn = round(im.width * sc)
        big = cell.resize((nn, nn), Image.LANCZOS)
        rgb = Image.new('RGB', im.size, BG)
        # canvas 里缩放后的图左上角在 o，窗口左上角在 small/2 + d：换算到大图
        rgb.paste(big, (round((small - round(small * sc) // 2 - small // 2 - dx) * k), round((small - round(small * sc) // 2 - small // 2 - dy) * k)))
        fit[n] = [round(float(best[0]), 3), sc, dx, dy]
        solid = a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.GaussianBlur(1))
        rgb = Image.composite(rgb, Image.new('RGB', im.size, (0, 0, 0)), solid)
        out = rgb.convert('RGBA')
        out.putalpha(a)
        out.save(os.path.join(OUT, n + '-real.png'))
    print('applied', fit)
