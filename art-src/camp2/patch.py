"""Patch spots where a bare-island picture kept a building: copy that box from another bare island of the same
season (e.g. the daytime one), colour-matched to the ring of pixels around it, feathered in.
Usage: python patch.py <target.png> <source.png> <id> [id ...]"""
import sys

import numpy as np
from PIL import Image, ImageFilter

from plan import BOX

tgt, src, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
t = np.asarray(Image.open(tgt).convert('RGB')).astype(np.float32)
s = np.asarray(Image.open(src).convert('RGB').resize((t.shape[1], t.shape[0]))).astype(np.float32)
H, W, _ = t.shape
for k in ids:
    x0, y0, x1, y1 = BOX[k]
    p = 14
    X0, Y0, X1, Y1 = max(x0 - p, 0), max(y0 - p, 0), min(x1 + p, W), min(y1 + p, H)
    ring = np.zeros((H, W), bool)
    ring[max(Y0 - 20, 0):Y1 + 20, max(X0 - 20, 0):X1 + 20] = True
    ring[Y0:Y1, X0:X1] = False
    out = s[Y0:Y1, X0:X1].copy()
    for c in range(3):
        a, b = t[..., c][ring], s[..., c][ring]
        out[..., c] = (out[..., c] - b.mean()) / (b.std() + 1e-3) * a.std() + a.mean()
    m = np.zeros((H, W), np.uint8)
    m[Y0 + 6:Y1 - 6, X0 + 6:X1 - 6] = 255
    m = np.asarray(Image.fromarray(m).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)[Y0:Y1, X0:X1, None] / 255
    t[Y0:Y1, X0:X1] = t[Y0:Y1, X0:X1] * (1 - m) + np.clip(out, 0, 255) * m
    print('patched', k)
Image.fromarray(t.round().astype(np.uint8)).save(tgt)
