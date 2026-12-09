"""Liangshan camp layout plan (percent of a 1024x1536 2:3 portrait canvas) and a blocking schematic for Codex.

Layout follows the novel (第十一回、第二十回): 梁山是八百里水泊正中的一座岛, seen from the south, bird's-eye.
Water rings the island on every side (left, right, top and the wide channel at the bottom). Bottom: Zhu Gui's tavern
on the far south shore across the water -> the channel -> 金沙滩 with a wooden pier and ferry boats -> a stone path
past the stone tablet and 断金亭 -> the 山门 pass -> a flat plateau ringed by peaks, with 聚义厅 at the back, barracks
on both sides, kitchen beside the hall, forge and peach tree in front. Lumber camp, iron mine and terraced fields on
the island slopes; a palisaded 水寨 with war boats along the lower-right shore.

`python plan.py` writes plan.png (schematic for image generation) and ../../src/assets/camp/spots.json
(tap areas for the game: building footprints plus landmarks that are always there).
"""
import json
import os

from PIL import Image, ImageDraw

W, H = 1024, 1536
# id: list of (x0, y0, x1, y1) in percent. A layer may own several areas (the gate is the pass plus the pier boats).
PLAN = {  # 按生成出来的全景实测
    'hall': [(33.2, 6.5, 67.6, 19.9)],
    'kitchen': [(67.6, 9.8, 82.5, 19)],
    'hut1': [(17.9, 19.1, 31.7, 24.4)], 'hut3': [(16.6, 25.9, 31.1, 31.4)], 'hut5': [(16.4, 33, 31.4, 38.6)],
    'hut2': [(67.9, 20.7, 82.2, 25.7)], 'hut4': [(68.2, 27.2, 82.8, 32.6)], 'hut6': [(68.8, 34.3, 83.5, 39.6)],
    'tree': [(31.4, 23.1, 43.5, 30.9)],
    'forge': [(32.7, 33.9, 48.3, 39.1)],
    'gate': [(34.2, 41.3, 67.4, 52.4), (31.2, 71.6, 64, 76.5)],
    'stele': [(35.6, 55.2, 43, 62.2)],
    'lumber': [(9.8, 44.3, 30.8, 52.4)],
    'mine': [(67.4, 41.7, 91.8, 51.8)],
    'field1': [(11.2, 53.1, 30.8, 65.1)],
    'array': [(0, 81.7, 46, 97)],
}
# 叠放顺序（从远到近），与游戏里 sceneLayers 一致
LAYER_ORDER = ['hall', 'kitchen', 'hut1', 'hut2', 'hut3', 'tree', 'hut4', 'hut5', 'forge', 'hut6', 'gate', 'lumber', 'mine',
               'stele', 'field1', 'array']
# 不随建造变化、但也能点的地点（画在底图里）
LANDMARKS = {
    'pavilion': (54.2, 52.7, 67.4, 62.8),  # 断金亭
    'flag': (48, 19.5, 54, 30.5),          # 聚义厅前的空旗杆
    'beach': (25.4, 64, 68.4, 71.6),       # 金沙滩（码头边的渡船归山门）
    'fort': (68.8, 59.2, 97.7, 74.9),      # 水寨：木栅、水门、战船
}
PLATEAU = (17, 10, 83, 50)
ISLAND = [(9, 9), (20, 5), (50, 3.5), (80, 5), (91, 9), (93, 30), (92, 55), (88, 66), (78, 74), (66, 80),
          (50, 82), (34, 80), (20, 76), (10, 68), (7, 50), (7, 25)]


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
    d.polygon(pts(ISLAND), fill=(80, 120, 70), outline=(200, 190, 140), width=6)   # 岛
    for poly in [  # ring of peaks around the plateau
        [(9, 10), (17, 8), (19, 12), (17, 50), (9, 56)],
        [(91, 10), (83, 8), (81, 12), (83, 50), (91, 56)],
        [(17, 8), (30, 5), (50, 6), (70, 5), (83, 8), (83, 11), (17, 11)],
    ]:
        d.polygon(pts(poly), fill=(60, 95, 60), outline=(40, 60, 40))
    d.rectangle(px(PLATEAU), fill=(200, 175, 120))                     # plateau (flat ground)
    d.rectangle(px((48, 22.5, 52, 47)), fill=(175, 150, 100))          # central road
    d.ellipse(px((40, 29, 60, 38)), fill=(185, 160, 110))              # square in front of the hall
    path = [(50, 55), (45, 58), (51, 62), (46, 66), (52, 70), (50, 76)]  # winding path from the pass to the beach
    d.line(pts(path), fill=(190, 165, 115), width=26, joint='curve')
    d.ellipse(px((30, 69, 70, 79)), fill=(225, 205, 140))              # 金沙滩
    d.rectangle(px((48, 76, 52, 84)), fill=(130, 90, 50))              # 码头木栈桥
    d.rectangle(px((0, 88, 100, 100)), fill=(120, 140, 80))            # 南面对岸
    for x in range(0, 100, 5):                                          # 芦苇：对岸、岛的左右岸边
        d.rectangle(px((x, 86.5 + (x % 3), x + 2.5, 89 + (x % 3))), fill=(150, 160, 90))
    for y in range(12, 80, 7):
        d.rectangle(px((1, y, 4, y + 3)), fill=(150, 160, 90))
        d.rectangle(px((95.5, y + 3, 99, y + 6)), fill=(150, 160, 90))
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
