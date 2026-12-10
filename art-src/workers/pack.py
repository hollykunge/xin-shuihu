"""Slice sprite sheets (2x2, 4x2 or, from out16/, 4x4) into feet-aligned strips for the game.
Usage: python pack.py <dest dir> [extra sheet dir ...]   (later dirs override earlier ones per type)   -> <type>.webp strips + workers.json {type: {aspect, ax}}
aspect = one frame's width/height; ax = feet x position as a fraction of the frame width;
h = frame height / typical figure height (so raised tools don't shrink the figure)."""
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = sys.argv[1]
CELL_H = 96  # px per frame in the output strip (figures are ~15pt tall on a phone)
meta = {}
sources = {}
for d in ['out'] + sys.argv[2:]:
    if not os.path.isdir(os.path.join(HERE, d)):
        continue
    for name in os.listdir(os.path.join(HERE, d)):
        if name.endswith('.png'):
            sources[name[:-4]] = os.path.join(HERE, d, name)
for t in sorted(sources):
    sheet = Image.open(sources[t]).convert('RGBA')
    # out16/ = 4x4 (16 frames); otherwise 1536x1024 = 4x2 (8 frames), 1024x1024 = 2x2 (4 frames)
    cols, rows = (4, 4) if os.path.basename(os.path.dirname(sources[t])) == 'out16' else (4, 2) if sheet.size[0] > sheet.size[1] else (2, 2)
    n = cols * rows
    w, h = sheet.size[0] // cols, sheet.size[1] // rows
    frames = []
    for i in range(n):
        cell = sheet.crop(((i % cols) * w, (i // cols) * h, (i % cols + 1) * w, (i // cols + 1) * h))
        a = np.asarray(cell.getchannel('A')) > 24
        ys, xs = np.nonzero(a)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        foot = a[y1 - max(6, (y1 - y0) // 7):y1]          # bottom ~15% of the figure
        fx = np.nonzero(foot.any(axis=0))[0]
        ax = (fx.min() + fx.max()) / 2                     # feet centre
        frames.append((cell, x0, y0, x1, y1, ax))
    left = max(ax - x0 for _, x0, _, _, _, ax in frames)
    right = max(x1 - ax for _, _, _, x1, _, ax in frames)
    top = max(y1 - y0 for _, _, y0, _, y1, _ in frames)
    fw, fh = int(np.ceil(left + right)) + 4, int(top) + 4
    strip = Image.new('RGBA', (fw * n, fh), (0, 0, 0, 0))
    for i, (cell, x0, y0, x1, y1, ax) in enumerate(frames):
        part = cell.crop((x0, y0, x1, y1))
        strip.alpha_composite(part, (int(round(i * fw + 2 + left - (ax - x0))), fh - 2 - (y1 - y0)))
    k = CELL_H / fh
    strip = strip.resize((round(fw * k) * n, CELL_H), Image.LANCZOS)
    strip.save(os.path.join(DEST, t + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
    body = float(np.median([y1 - y0 for _, _, y0, _, y1, _ in frames]))  # typical figure height, tools mostly lowered
    meta[t] = {'aspect': round(fw / fh, 3), 'ax': round(float((2 + left) / fw), 3), 'h': round(fh / body, 3), 'frames': n}
    print(t, f'frame {fw}x{fh}', meta[t], 'heights', [int(y1 - y0) for _, _, y0, _, y1, _ in frames])
json.dump(meta, open(os.path.join(DEST, 'workers.json'), 'w'), indent=1)
