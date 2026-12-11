"""建筑的地基：每个建筑位在梁山图上整平出来的一块空地（聚义厅是石台，梯田和矿洞口直接画成地貌）。

建筑位沿用 camp2/plan.py 的框。地基分四遍画进 bare.png：a 核心山寨，b 关隘和旱寨，c 酒店和作坊，d 聚义厅周围的中军各房；
每遍只改红框里的像素（run.py camp3__sites_a/b/c），成品存为本目录的 sites-a.png、sites-b.png、sites-c.png。
用法: python sites.py guide a|b|c   画该遍的红框示意图 guide-sites-<遍>.png
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'camp2'))
from plan import PASS  # noqa: E402

W, H = 1536, 1024
# 不要地基的：水寨和码头在水里，树、碑、亭、旗杆、沙滩不是房子
SKIP = ('naval1', 'naval2', 'naval3', 'naval4', 'pier', 'tree', 'stele', 'pavilion', 'flag', 'beach')
# 整块框都是地貌的（不是房子脚下的一小块）
TERRAIN = ('field1', 'mine')


def site_box(k, r):
    """建筑框 -> 地基框：房子脚下那一条，比房子略宽"""
    if k in TERRAIN:
        return r
    x0, y0, x1, y1 = r
    h = y1 - y0
    return (x0 - 6, round(y0 + h * (0.42 if k == 'hall' else 0.5)), x1 + 6, y1 + 6)


SITES = {p: {k: site_box(k, r) for k, r in d.items() if k not in SKIP} for p, d in PASS.items()}
SRC = {'a': 'bare.png', 'b': 'sites-a.png', 'c': 'sites-b.png', 'd': 'sites-c.png'}

if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[1] == 'guide':
    p = sys.argv[2]
    im = Image.open(os.path.join(HERE, SRC[p])).convert('RGB').resize((W, H))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 20)
    for i, (k, r) in enumerate(SITES[p].items(), 1):
        d.rectangle(r, outline=(255, 0, 0), width=3)
        d.text((r[0] + 4, r[1] - 24), str(i), fill=(255, 255, 0), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
        print(i, k, r)
    im.save(os.path.join(HERE, f'guide-sites-{p}.png'))
