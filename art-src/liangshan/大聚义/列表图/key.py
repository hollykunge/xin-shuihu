"""把 Codex 画在品红底上的列表建筑图抠成透明底，裁到边、长边 512，存成 <id>/out.webp；--apply 再拷进 src/assets/bd-<id>.webp。
用法：python3 key.py [--apply] [id...]      items.json 里每项的 pick 是选中的 gen 序号（默认 1）"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_opening, gaussian_filter, label

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[3] / 'src' / 'assets'
items = json.loads((HERE / 'items.json').read_text())
apply = '--apply' in sys.argv
only = [a for a in sys.argv[1:] if not a.startswith('--')]

for k, it in items.items():
    if only and k not in only:
        continue
    p = HERE / k / f"gen{it.get('pick', 1)}.png"
    if not p.exists():
        print(f'{k}: 还没有图')
        continue
    rgb = np.asarray(Image.open(p).convert('RGB')).astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # 离纯品红有多远：越像品红越透明
    mag = np.clip(((r + b) / 2 - g - 60) / 90, 0, 1) * np.clip(1 - np.abs(r - b) / 120, 0, 1)
    alpha = 1 - mag
    solid = binary_opening(alpha > 0.5, iterations=1)
    lab, n = label(solid)
    if n:
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        solid = sizes[lab] >= 0.01 * sizes.max()
    alpha = np.where(solid, alpha, 0)
    alpha = np.clip(gaussian_filter(alpha, 0.6) * 1.15, 0, 1) * (gaussian_filter(solid.astype(float), 1.5) > 0.02)
    # 去掉边上的品红色溢：半透明处把偏紫的成分压回去
    spill = np.clip((r + b) / 2 - g, 0, None) * (1 - alpha)
    out = rgb.copy()
    out[..., 0] -= spill * 0.6
    out[..., 2] -= spill * 0.6
    # 建筑里没有紫色：被品红底染过的（多半是烟、白墙边）一律还成灰
    tint = (out[..., 0] > out[..., 1] + 3) & (out[..., 2] > out[..., 1] + 3)
    out[tint] = out[tint].mean(1, keepdims=True) * 0.6 + out[tint][:, 1:2] * 0.4
    im = Image.fromarray(np.dstack([out.clip(0, 255), alpha * 255]).astype(np.uint8))
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
    s = 512 / max(im.size)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(HERE / k / 'out.webp', quality=92, method=6)
    if apply:
        im.save(ASSETS / f'bd-{k}.webp', quality=92, method=6)
    print(f'{k}: {im.size}' + ('，已换进游戏' if apply else ''))
