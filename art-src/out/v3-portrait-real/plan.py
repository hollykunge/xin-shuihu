"""Liangshan camp layout plan (percent of a 1024x1536 2:3 portrait canvas) and a blocking schematic for Codex.

Layout follows the novel (第十一回、第二十回): 梁山是八百里水泊正中的一座山, seen from the south, bird's-eye.
The mountain rises straight out of the water, which rings it on every side. It is built as terraces that narrow
towards the top. Bottom: Zhu Gui's tavern on the far south shore -> the channel -> 金沙滩 with a pier and ferry boats
-> a stone path up the foot of the mountain past the stone tablet and 断金亭 -> the 山门 pass at mid-height, with the
lumber camp and iron mine on the same level and terraced fields below -> two terraces of barracks, forge and peach
tree -> the summit terrace with 聚义厅 and the kitchen, under the main peak. A palisaded 水寨 with war boats sits in
the water at the lower right.

`python plan.py` writes plan.png (schematic for image generation) and ../../src/assets/camp/spots.json
(tap areas for the game: building footprints plus landmarks that are always there).
"""
import json
import os

from PIL import Image, ImageDraw

W, H = 1024, 1536
# id: list of (x0, y0, x1, y1) in percent. A layer may own several areas (the gate is the pass plus the pier boats).
PLAN = {  # 按生成出来的全景实测
    'hall': [(21, 9.1, 68.5, 22.5)],
    'kitchen': [(68.5, 15.3, 85.3, 22)],
    'hut1': [(12.7, 25.2, 27.9, 31.2)], 'tree': [(29.8, 23.9, 43.5, 30.5)], 'hut2': [(57.4, 25.2, 73.3, 31)], 'hut4': [(74.7, 25.2, 90.9, 30.8)],
    'hut3': [(7.8, 34.3, 24.5, 40.4)], 'hut5': [(25.8, 34.1, 42, 40.1)], 'forge': [(53.7, 31.9, 75.3, 41.4)], 'hut6': [(75.6, 34.8, 92.8, 40.5)],
    'gate': [(27.2, 40.7, 73.5, 55.7), (27.3, 73.2, 62, 77.6)],
    'lumber': [(5.9, 50.1, 27, 57.7)],
    'mine': [(73.5, 50.7, 95.3, 57)],
    'stele': [(32.2, 60.5, 37.6, 66.1)],
    'field1': [(9.3, 58.6, 27.9, 69)],
    'array': [(0, 84.6, 47, 98)],
}
# 叠放顺序（从远到近），与游戏里 sceneLayers 一致
LAYER_ORDER = ['hall', 'kitchen', 'hut1', 'tree', 'hut2', 'hut4', 'hut3', 'hut5', 'forge', 'hut6', 'gate', 'lumber', 'mine',
               'stele', 'field1', 'array']
# 不随建造变化、但也能点的地点（画在底图里）
LANDMARKS = {
    'pavilion': (53.5, 56, 68.4, 64.2),    # 断金亭
    'flag': (50.3, 22.8, 53.7, 32),        # 聚义厅前的空旗杆
    'beach': (22, 70, 67.4, 73.2),         # 金沙滩（码头边的渡船归山门）
    'fort': (68.4, 63, 99.6, 77.4),        # 水寨：木栅、水门、战船
}
# 山坡上从高到低四片缓坡平地：山顶、上层、中层、山腰。每片 (x0, y0, x1, y1)
TIERS = [(28, 7.5, 80, 22), (15, 22.5, 87, 31), (9, 31.5, 91, 40.5), (6, 41, 95, 54)]
ISLAND = [(26, 8), (34, 4.5), (44, 3.5), (50, 2), (58, 3.5), (68, 4.5), (82, 8), (87, 20), (91, 30), (95, 40), (96, 52),
          (92, 58), (72, 62), (69, 72), (62, 78), (50, 80), (36, 79), (24, 75), (12, 69), (5, 58), (4, 46), (8, 36),
          (11, 28), (15, 21), (23, 15)]


def px(r):
    x0, y0, x1, y1 = r
    return (round(x0 * W / 100), round(y0 * H / 100), round(x1 * W / 100), round(y1 * H / 100))


def pts(poly):
    return [(round(x * W / 100), round(y * H / 100)) for x, y in poly]


COLORS = {
    'hall': (160, 40, 40), 'kitchen': (190, 110, 50), 'forge': (60, 60, 75), 'array': (230, 200, 90),
    'gate': (120, 30, 30), 'lumber': (120, 80, 40), 'mine': (90, 90, 100), 'tree': (240, 150, 180),
    'stele': (230, 230, 230),
}

if __name__ == '__main__':
    im = Image.new('RGB', (W, H), (60, 115, 145))                      # 八百里水泊，四面都是水
    d = ImageDraw.Draw(im)
    d.polygon(pts(ISLAND), fill=(80, 120, 70), outline=(200, 190, 140), width=6)   # 山脚（岛的轮廓）
    for poly in [  # 聚义厅背后的主峰和两肩的山峰，比山顶台地更高
        [(26, 9), (33, 3.5), (39, 7), (45, 2.5), (50, 1), (56, 3), (62, 7), (69, 3.5), (82, 9)],
    ]:
        d.polygon(pts(poly), fill=(70, 90, 75), outline=(40, 60, 40))
    for a, b, c, e in (px(t) for t in TIERS):                           # 山坡上一块块天然的缓坡平地（不是整齐的台地）
        d.ellipse((a, b - 20, c, e + 20), fill=(150, 150, 95))
    road = [(50, 21), (56, 24), (46, 27), (54, 31), (44, 34), (52, 38), (50, 42)]  # 山顶到山门的盘山土路
    d.line(pts(road), fill=(175, 150, 100), width=22, joint='curve')
    path = [(50, 54), (45, 58), (51, 62), (46, 66), (52, 70), (50, 76)]  # 从山门盘到金沙滩的山路
    d.line(pts(path), fill=(190, 165, 115), width=26, joint='curve')
    d.ellipse(px((28, 67, 70, 79)), fill=(225, 205, 140))              # 金沙滩
    d.rectangle(px((48, 76, 52, 84)), fill=(130, 90, 50))              # 码头木栈桥
    d.rectangle(px((0, 88, 100, 100)), fill=(120, 140, 80))            # 南面对岸
    for x in range(0, 100, 5):                                          # 芦苇：对岸、岛的左右岸边
        d.rectangle(px((x, 86.5 + (x % 3), x + 2.5, 89 + (x % 3))), fill=(150, 160, 90))
    for y in range(60, 82, 7):
        d.rectangle(px((1, y, 4, y + 3)), fill=(150, 160, 90))
    a, b, c, e = px(LANDMARKS['fort'])                                  # 水寨：水中木栅一圈、水门、战船
    d.rectangle((a, b, c, e), outline=(110, 75, 40), width=8)
    d.rectangle(((a + c) // 2 - 30, e - 12, (a + c) // 2 + 30, e + 4), fill=(140, 40, 30))
    for i in range(3):
        d.ellipse((a + 25 + i * 80, b + 60, a + 85 + i * 80, b + 140), fill=(110, 70, 40), outline=(40, 25, 15), width=3)
    a, b, c, e = px(LANDMARKS['pavilion'])
    d.ellipse((a, b, c, e), fill=(150, 60, 50), outline=(40, 30, 20), width=3)
    a, b, c, e = px(LANDMARKS['flag'])
    d.rectangle(((a + c) // 2 - 3, b, (a + c) // 2 + 3, e), fill=(60, 40, 30))
    for k, rects in PLAN.items():
        for r in rects:
            a, b, c, e = px(r)
            if k.startswith('field'):
                for i, yy in enumerate(range(b, e, (e - b) // 4)):
                    d.rectangle((a + i * 8, yy, c - i * 8, yy + (e - b) // 4 - 4), fill=(110, 150, 60), outline=(90, 70, 40), width=3)
            elif k.startswith('hut'):
                d.rectangle((a, b, c, e), fill=(200, 175, 110), outline=(80, 60, 35), width=3)
                d.rectangle((a, b, c, b + (e - b) * 0.55), fill=(170, 145, 80))
            elif k == 'tree':
                d.ellipse((a, b, c, e - 10), fill=COLORS[k])
            elif k == 'gate' and r[1] > 70:  # ferry boats at the pier
                for i in range(3):
                    bx = a + i * (c - a) // 3
                    d.ellipse((bx + 8, b + 20, bx + (c - a) // 3 - 8, e - 10), fill=(110, 70, 40), outline=(40, 25, 15), width=3)
            else:
                d.rectangle((a, b, c, e), fill=COLORS[k], outline=(40, 30, 20), width=3)
                d.rectangle((a, b, c, b + (e - b) * 0.5), fill=tuple(max(0, v - 50) for v in COLORS[k]))
    here = os.path.dirname(os.path.abspath(__file__))
    im.save(os.path.join(here, 'plan.png'))
    spots = {k: [round(v, 2) for v in rects[0]] for k, rects in PLAN.items()}
    spots.update({k: list(r) for k, r in LANDMARKS.items()})
    out = os.path.join(here, '..', '..', 'src', 'assets', 'camp', 'spots.json')
    json.dump(spots, open(out, 'w'), indent=1)
    print('ok')
