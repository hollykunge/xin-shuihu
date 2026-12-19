"""路段从别家建筑底下穿过的那一截：build.cjs 只填了一片平涂的沙色，那座建筑还没盖时山上就露出一块光板。
Codex 在 <块>/crop.png（只有裸山、道路和常驻景物，局部放大 4 倍）上把光板补成接着走的路和山坡（gen.sh），
这里把 items.json 里 pick 选中的那版缩回原尺寸、对齐，只把这些「会露出来」的像素写回分层里对应的路段图层。
这些像素全建成时都压在那座建筑底下，所以回拼仍是 0 差（run.sh 最后的 check.cjs 会再验一遍）。
用法：python3 fill.py [分层目录]，run.sh 在 wild.cjs 之后调用。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / '分层'
layout = json.loads((OUT / 'layout.json').read_text())
cfg = json.loads((HERE.parent / 'tools' / 'game.json').read_text())
items = json.loads((HERE / 'items.json').read_text())
W, H = layout['width'], layout['height']
ALWAYS = {'pavilion', 'flag', '*'}
# 这几段本来就是照别处的纹理填的
KEEP = {'二坡台地', '堂前校场', '金沙滩栈桥'}

spot_of = {}
for s, names in cfg['spots'].items():
    for n in names:
        spot_of['建筑/' + n] = s
for n, s in cfg['boats'].items():
    spot_of['舟船/' + n] = s

# 每个像素被哪处的建筑整块挡住
own = np.full((H, W), '', object)
for l in layout['layers']:
    k = l['file'][:-4]
    if k.split('/')[0] in ('建筑', '舟船'):
        a = np.asarray(Image.open(OUT / l['file']).getchannel('A')) == 255
        own[l['y']:l['y'] + l['height'], l['x']:l['x'] + l['width']][a] = spot_of.get(k, '*')


def align(gen, ref, keep):
    """在 0.97~1.03 倍、±10 像素里找和参考图（光板以外）最贴的缩放和平移"""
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


# 各块对齐后的 Codex 画面，拼成一张整图；没盖到的地方是 None
paint = np.zeros((H, W, 3), np.uint8)
have = np.zeros((H, W), bool)
for k, it in items.items():
    p = HERE / k / f"gen{it.get('pick', 1)}.png"
    if not p.exists():
        continue
    X0, Y0 = it['origin']
    w, h = it['size']
    crop = Image.open(HERE / k / 'crop.png').convert('RGB').resize((w, h), Image.LANCZOS)
    ref = np.asarray(crop.convert('L'), float)
    flat = np.asarray(Image.open(HERE / 'exposed.png'), bool)[Y0:Y0 + h, X0:X0 + w]
    keep = ~binary_dilation(flat, iterations=12)
    err, GW, GH, ox, oy = align(Image.open(p).convert('RGB'), ref, keep)
    g = np.asarray(Image.open(p).convert('RGB').resize((GW, GH), Image.LANCZOS).crop((ox, oy, ox + w, oy + h)))
    sub = ~have[Y0:Y0 + h, X0:X0 + w]
    paint[Y0:Y0 + h, X0:X0 + w][sub] = g[sub]
    have[Y0:Y0 + h, X0:X0 + w] |= True
    it['align'] = round(float(err), 2)
(HERE / 'items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1) + '\n')

done = left = 0
for l in layout['layers']:
    kind, name = l['file'][:-4].split('/')
    if kind != '道路' or name in KEEP:
        continue
    road_spot = cfg['roads'].get(name, '*')
    x, y, w, h = l['x'], l['y'], l['width'], l['height']
    im = np.array(Image.open(OUT / l['file']))
    o = own[y:y + h, x:x + w]
    shown = (im[..., 3] > 0) & (o != '') & (o != road_spot) & ~np.isin(o, list(ALWAYS))
    ok = shown & have[y:y + h, x:x + w]
    if ok.any():
        im[..., :3][ok] = paint[y:y + h, x:x + w][ok]
        Image.fromarray(im).save(OUT / l['file'])
    done += int(ok.sum())
    left += int((shown & ~ok).sum())
print(f'补路：路段在别家建筑底下的 {done} 个像素换成 Codex 补的路面' + (f'，还有 {left} 个没有补画盖到' if left else ''))
