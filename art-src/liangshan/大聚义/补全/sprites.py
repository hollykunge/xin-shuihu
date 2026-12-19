"""game.py 导出之后跑：
1. 山顶大旗：原画里那面旗太小，放大就糊。换成 Codex 照原样重画的高清版（大旗/gen<pick>.png），
   按原旗的外框缩放进同一个框，图片放大 4 倍存，游戏里显示的位置大小不变，只是更清楚；旗杆版跟着换。
2. 云：Codex 画在品红底上的几朵云（云/gen<pick>.png），抠成透明底，一朵一张存成 cloud-<n>.webp。
大旗不参与逐像素回拼（它本来就是换上去的高清版），回拼校验在 game.py 里先做完了。
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_opening, gaussian_filter, label

HERE = Path(__file__).resolve().parent
D = HERE.parents[3] / 'src' / 'assets' / 'dajuyi'


def key(path):
    """品红底抠成透明：越像品红越透明，去掉边上的紫色溢色"""
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mag = np.clip(((r + b) / 2 - g - 60) / 90, 0, 1) * np.clip(1 - np.abs(r - b) / 120, 0, 1)
    alpha = 1 - mag
    solid = binary_opening(alpha > 0.5, iterations=1)
    alpha = np.where(gaussian_filter(solid.astype(float), 1.5) > 0.02, alpha, 0)
    out = rgb.copy()
    spill = np.clip((r + b) / 2 - g, 0, None) * (1 - alpha)
    out[..., 0] -= spill * 0.6
    out[..., 2] -= spill * 0.6
    tint = (out[..., 0] > out[..., 1] + 3) & (out[..., 2] > out[..., 1] + 3)
    out[tint] = out[tint].mean(1, keepdims=True) * 0.6 + out[tint][:, 1:2] * 0.4
    return np.dstack([out.clip(0, 255), alpha * 255]).astype(np.uint8), solid


if __name__ == '__main__':
    cfg = json.loads((HERE / 'sprites.json').read_text())
    # ---- 大旗 ----
    scene = json.loads((D / 'scene.json').read_text())
    W, H = scene['width'], scene['height']
    _, _, fx, fy, fw = next(p for p in scene['pieces'] if p[0] == 'flag')
    low = Image.open(D / 'p' / 'flag.webp').convert('RGBA')
    bx = low.getchannel('A').point(lambda a: 255 if a > 60 else 0).getbbox()
    S = 4
    rgba, solid = key(HERE / '大旗' / f"gen{cfg['flag']}.png")
    hi = Image.fromarray(rgba)
    hi = hi.crop(hi.getchannel('A').point(lambda a: 255 if a > 60 else 0).getbbox())
    canvas = Image.new('RGBA', (low.width * S, low.height * S))
    canvas.alpha_composite(hi.resize(((bx[2] - bx[0]) * S, (bx[3] - bx[1]) * S), Image.LANCZOS), (bx[0] * S, bx[1] * S))
    canvas.save(D / 'p' / 'flag.webp', lossless=True, method=4)
    # 旗杆版：旗杆是从上到下几乎整列都有的那几列，往右稍放一点就是杆子的右边
    a = np.asarray(canvas.getchannel('A')) > 128
    cover = a.sum(0) / max(1, a.any(1).sum())
    pole_cols = np.nonzero(cover > 0.8)[0]
    right = int(pole_cols.max()) + 3 * S
    pole = np.asarray(canvas).copy()
    pole[:, right:, 3] = 0
    Image.fromarray(pole).save(D / 'p' / 'pole.webp', lossless=True, method=4)
    print(f'大旗换成高清版：{canvas.size}，旗杆到第 {right} 列')

    # ---- 云 ----
    for old in D.glob('cloud-*.webp'):
        old.unlink()
    rgba, solid = key(HERE / '云' / f"gen{cfg['cloud']}.png")
    lab, n = label(gaussian_filter(solid.astype(float), 6) > 0.05)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    keep = [i for i in np.argsort(-sizes) if sizes[i] > 0.15 * sizes.max()]
    blobs = []
    for i in keep:
        ys, xs = np.nonzero(lab == i)
        blobs.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, i))
    for n, (x0, y0, x1, y1, i) in enumerate(sorted(blobs, key=lambda b: (b[1] // 200, b[0]))):
        c = rgba[y0:y1, x0:x1].copy()
        c[..., 3] = np.where(lab[y0:y1, x0:x1] == i, c[..., 3], 0)
        im = Image.fromarray(c)
        if im.width > 640:
            im = im.resize((640, round(im.height * 640 / im.width)), Image.LANCZOS)
        im.save(D / f'cloud-{n}.webp', quality=90, method=6)
    print(f'云：{len(blobs)} 朵')
