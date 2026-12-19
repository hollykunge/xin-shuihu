"""两件事都是 Codex 在「那处还没建」的画面上补画，再把补的那块抠成图层：
1. 被前面房子挡掉一截的建筑（items.json，<名>/）：只取补出来、而且落在前面那座房子底下的像素。
   全建成时它们被前面那座压住，回拼仍是 0 差；前面那座没建时，后面这座就是完整的。
2. 聚义厅一级时的草厅（caoting/）：只取红框附近变了的地方，叠在最上面，和大殿互换。
图层存成 <名>/layer.png，位置写回 json 的 layer。
用法：python3 cut.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
D = HERE.parents[3] / 'src' / 'assets' / 'dajuyi'
scene = json.loads((D / 'scene.json').read_text())
W, H = scene['width'], scene['height']


def full_alpha(key):
    p = next(p for p in scene['pieces'] if p[0] == key)
    X, Y = round(p[2] * W / 100), round(p[3] * H / 100)
    a = np.asarray(Image.open(D / 'p' / f'{key}.webp').convert('RGBA'))[..., 3]
    m = np.zeros((H, W), np.uint8)
    h, w = a.shape
    m[Y:Y + h, X:X + w] = a[:H - Y, :W - X]
    return m


def align(gen, ref, keep):
    h, w = ref.shape
    best = None
    for s in np.linspace(0.97, 1.03, 13):
        GW, GH = round(w * s), round(h * s)
        G = np.asarray(gen.resize((GW, GH), Image.LANCZOS).convert('L'), float)
        for dy in range(-10, 11):
            for dx in range(-10, 11):
                ox, oy = (GW - w) // 2 + dx, (GH - h) // 2 + dy
                if ox < 0 or oy < 0 or ox + w > GW or oy + h > GH:
                    continue
                e = np.abs(G[oy:oy + h, ox:ox + w] - ref)[keep].mean()
                if best is None or e < best[0]:
                    best = (e, GW, GH, ox, oy)
    return best


def patch(folder, it, limit=None):
    """对齐选中的那版，取红框（放宽 6 像素）里和原画面明显不同的地方；limit 是整图坐标的硬限制"""
    X0, Y0 = it['origin']
    w, h = it['size']
    x0, y0, x1, y1 = it['box']
    ref_rgb = Image.open(folder / 'crop.png').convert('RGB').resize((w, h), Image.LANCZOS)
    ref = np.asarray(ref_rgb.convert('L'), float)
    keep = np.ones((h, w), bool)
    keep[max(0, y0 - Y0 - 15):y1 - Y0 + 15, max(0, x0 - X0 - 15):x1 - X0 + 15] = False
    gen = Image.open(folder / f"gen{it.get('pick', 1)}.png").convert('RGB')
    err, GW, GH, ox, oy = align(gen, ref, keep)
    g = gen.resize((GW, GH), Image.LANCZOS).crop((ox, oy, ox + w, oy + h))
    d = np.abs(np.asarray(g, float) - np.asarray(ref_rgb, float)).mean(2)
    d = np.asarray(Image.fromarray(d.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)), float)
    zone = np.zeros((h, w), bool)
    zone[max(0, y0 - Y0 - 6):y1 - Y0 + 6, max(0, x0 - X0 - 6):x1 - X0 + 6] = True
    m = Image.fromarray((((d > 22) & zone) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))
    a = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), float) * zone
    if limit is not None:
        a = np.minimum(a, limit[Y0:Y0 + h, X0:X0 + w])
    im = Image.fromarray(np.dstack([np.asarray(g), a.astype(np.uint8)]))
    bb = im.getchannel('A').getbbox()
    if not bb:
        return None, err
    im.crop(bb).save(folder / 'layer.png')
    return [X0 + bb[0], Y0 + bb[1], bb[2] - bb[0], bb[3] - bb[1]], err


if __name__ == '__main__':
    items = json.loads((HERE / 'items.json').read_text())
    for b, it in items.items():
        if not (HERE / b / f"gen{it.get('pick', 1)}.png").exists():
            continue
        front = full_alpha(it['occluder'])
        # 只许落在前面那座完全不透明的地方，自己已经画出来的部分不动
        limit = np.where((front == 255) & (full_alpha(b) < 255), 255, 0)
        it['layer'], err = patch(HERE / b, it, limit)
        it['align'] = round(err, 2)
        print(f'{b}: 对齐误差 {err:.1f}，补出 {it["layer"]}')
    (HERE / 'items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1) + '\n')

    cp = HERE / 'caoting' / 'item.json'
    ct = json.loads(cp.read_text())
    if (HERE / 'caoting' / f"gen{ct.get('pick', 1)}.png").exists():
        ct['layer'], err = patch(HERE / 'caoting', ct)
        ct['align'] = round(err, 2)
        cp.write_text(json.dumps(ct, ensure_ascii=False, indent=1) + '\n')
        print(f'草厅: 对齐误差 {err:.1f}，图层 {ct["layer"]}')
