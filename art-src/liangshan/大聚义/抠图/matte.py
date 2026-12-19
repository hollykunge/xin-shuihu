"""把 Codex 的品红底板（<块>/gen<pick>.png）对齐回母版，得到这块里「是建筑」的软边遮罩，存 <块>/mask.png（原尺寸）。
用法：python3 matte.py [块...]"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import binary_opening, binary_closing

HERE = Path(__file__).resolve().parent
master = Image.open(HERE.parent / '母版.png').convert('RGB')
items = json.loads((HERE / 'items.json').read_text())


def solid(rgb):
    """不是品红的地方（品红：红蓝都高、绿低）"""
    r, g, b = rgb[..., 0].astype(int), rgb[..., 1].astype(int), rgb[..., 2].astype(int)
    return ~((r > 170) & (b > 150) & (g < 110) & (abs(r - b) < 90))


for k in sys.argv[1:] or list(items):
    it = items[k]
    X, Y = it['origin']; w, h = it['size']; S = it['scale']
    ref = np.asarray(master.crop((X, Y, X + w, Y + h)).resize((w * S, h * S), Image.LANCZOS).convert('L'), float)
    gen = Image.open(HERE / k / f"gen{it.get('pick', 1)}.png").convert('RGB')
    best = None
    # 先在小图上粗找缩放和平移，再在原尺寸上细找
    for sc in np.linspace(0.97, 1.03, 13):
        GW, GH = round(w * S * sc), round(h * S * sc)
        G = gen.resize((GW, GH), Image.LANCZOS)
        g = np.asarray(G, int); keep = solid(g); L = np.asarray(G.convert('L'), float)
        for dy in range(-24, 25, 3):
            for dx in range(-24, 25, 3):
                ox, oy = (GW - w * S) // 2 + dx, (GH - h * S) // 2 + dy
                if ox < 0 or oy < 0 or ox + w * S > GW or oy + h * S > GH:
                    continue
                kk = keep[oy:oy + h * S, ox:ox + w * S]
                if kk.sum() < 500:
                    continue
                e = np.abs(L[oy:oy + h * S, ox:ox + w * S] - ref)[kk].mean()
                if best is None or e < best[0]:
                    best = (e, GW, GH, ox, oy)
    e, GW, GH, ox, oy = best
    G = gen.resize((GW, GH), Image.LANCZOS); L = np.asarray(G.convert('L'), float); keep = solid(np.asarray(G, int))
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            a, b = ox + dx, oy + dy
            if a < 0 or b < 0 or a + w * S > GW or b + h * S > GH:
                continue
            kk = keep[b:b + h * S, a:a + w * S]
            ee = np.abs(L[b:b + h * S, a:a + w * S] - ref)[kk].mean()
            if ee < e:
                e, ox, oy = ee, a, b
    m = keep[oy:oy + h * S, ox:ox + w * S]
    m = binary_closing(binary_opening(m, iterations=2), iterations=2)
    # 缩回原尺寸：每个原像素里有几成是建筑，就是它的 alpha
    a = Image.fromarray((m * 255).astype(np.uint8)).resize((w, h), Image.BOX)
    a.save(HERE / k / 'mask.png')
    it['align'] = round(float(e), 2)
    print(f'{k}: 对齐误差 {e:.1f}，建筑占 {np.asarray(a).mean() / 2.55:.0f}%')
(HERE / 'items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1) + '\n')
