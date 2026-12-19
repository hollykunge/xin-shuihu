"""原画里没有的六样（铁矿、石作场、火器营、帅旗台、桃树、石碑）：Codex 在 <项>/crop.png（母版局部放大 4 倍）上补画，
这里把选中的那版缩回原尺寸、和母版对齐，只抠出红框附近真正变了的地方，存成透明图层 <项>/layer.png。
母版不动：这些是叠在母版上面的新图层，位置记在 items.json 的 layer 里。
跑法：python3 cut.py            （items.json 里每项的 pick 是选中的 gen 序号）
      python3 cut.py mine 2      （只重抠一项，换成第 2 版）
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
master = Image.open(HERE.parent / '母版.png').convert('RGB')
items = json.loads((HERE / 'items.json').read_text())
if len(sys.argv) == 3:
    items[sys.argv[1]]['pick'] = int(sys.argv[2])
only = sys.argv[1] if len(sys.argv) > 1 else None


def align(gen, ref, keep):
    """在 0.97~1.03 倍、±10 像素里找和母版（红框外）最贴的缩放和平移"""
    h, w = ref.shape
    best = None
    for s in np.linspace(0.97, 1.03, 13):
        W, H = round(w * s), round(h * s)
        G = np.asarray(gen.resize((W, H), Image.LANCZOS).convert('L'), float)
        for dy in range(-10, 11):
            for dx in range(-10, 11):
                ox, oy = (W - w) // 2 + dx, (H - h) // 2 + dy
                if ox < 0 or oy < 0 or ox + w > W or oy + h > H:
                    continue
                e = np.abs(G[oy:oy + h, ox:ox + w] - ref)[keep].mean()
                if best is None or e < best[0]:
                    best = (e, W, H, ox, oy)
    return best


for k, it in items.items():
    if only and k != only:
        continue
    X0, Y0 = it['origin']
    w, h = it['size']
    x0, y0, x1, y1 = it['box']
    bx0, by0, bx1, by1 = x0 - X0, y0 - Y0, x1 - X0, y1 - Y0
    ref_rgb = master.crop((X0, Y0, X0 + w, Y0 + h))
    ref = np.asarray(ref_rgb.convert('L'), float)
    keep = np.ones((h, w), bool)
    keep[max(0, by0 - 15):by1 + 15, max(0, bx0 - 15):bx1 + 15] = False
    zone = np.zeros((h, w), bool)
    zone[max(0, by0 - 6):by1 + 6, max(0, bx0 - 6):bx1 + 6] = True

    def fit(path):
        im = Image.open(path).convert('RGB')
        err, W, H, ox, oy = align(im, ref, keep)
        return im.resize((W, H), Image.LANCZOS).crop((ox, oy, ox + w, oy + h)), err

    def changed(img, base):
        """img 和 base 在红框（四周放宽 6 像素）里真正不一样的地方，羽化成 alpha"""
        d = np.abs(np.asarray(img, float) - np.asarray(base, float)).mean(2)
        d = np.asarray(Image.fromarray(d.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)), float)
        core = (d > 22) & zone
        mask = Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))
        return np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)), float) * zone

    def save(img, a, name):
        im = Image.fromarray(np.dstack([np.asarray(img), a.astype(np.uint8)]))
        bb = im.getchannel('A').getbbox()
        im.crop(bb).save(HERE / k / name)
        return [X0 + bb[0], Y0 + bb[1], bb[2] - bb[0], bb[3] - bb[1]]

    g, err = fit(HERE / k / f"gen{it.get('pick', 1)}.png")
    it['align'] = round(err, 2)
    site = HERE / k / f"site{it.get('site_pick', 1)}.png"
    if 'site' in it and site.exists():
        # 分开两层：先铺地面（site：建筑拆掉后剩下的整出来的地），再立建筑（layer：建成版和空地版不一样的地方）
        sg, serr = fit(site)
        it['site_layer'] = save(sg, changed(sg, ref_rgb), 'site.png')
        it['layer'] = save(g, changed(g, sg), 'layer.png')
        print(f'{k}: 第 {it.get("pick", 1)} 版，对齐误差 {err:.1f}；空地第 {it.get("site_pick", 1)} 版，误差 {serr:.1f}；地面 {it["site_layer"]}，建筑 {it["layer"]}')
    else:
        it.pop('site_layer', None)
        it['layer'] = save(g, changed(g, ref_rgb), 'layer.png')
        print(f'{k}: 第 {it.get("pick", 1)} 版，对齐误差 {err:.1f}，图层 {it["layer"]}')
(HERE / 'items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1) + '\n')
