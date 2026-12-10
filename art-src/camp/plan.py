"""Liangshan camp layout: where each building sits in the panorama (percent of the 1536x1024 3:2 landscape canvas).

The panorama is the bare-mountain painting (empty.png) with the camp painted onto it (full.png, same pixels elsewhere).
Layout follows the novel (第十一回、第二十回): 梁山是八百里水泊正中的一座山. 聚义厅 sits on the shoulder below the
main peak with the kitchen beside it; the barracks are scattered over the central grassy slope with the lumber camp at
its left end; the iron mine is cut into the round crag on the right; the forge and the 山门 guard the way down to the
shore, where the pier, ferry boats, 断金亭 and stone tablet are; the palisaded 水寨 floats at the lower right and
Zhu Gui's tavern stands on the reed bank at the lower left.

`python plan.py` writes plan.png (full.png with every area outlined, to check the numbers) and
../../src/assets/camp/spots.json (tap areas for the game: building footprints plus landmarks that are always there).
"""
import json
import os

from PIL import Image, ImageDraw

W, H = 1536, 1024
# id: list of (x0, y0, x1, y1) in percent, measured on full.png. A layer may own several areas
# (the gate is two towers, the gatehouse, two bits of palisade, and the pier with its ferry boats).
PLAN = {
    'hall': [(45.6, 14.2, 68.5, 28.8)],
    'kitchen': [(68.6, 16.1, 76.6, 26.9)],
    'tree': [(37.8, 25.6, 42.3, 33.2)],
    'lumber': [(13.3, 34.2, 24.1, 42.7)],
    'hut1': [(24.4, 33.5, 32, 39.8)], 'hut2': [(33.7, 34.8, 41.5, 41)], 'hut3': [(43.2, 35.5, 50.9, 41.8)],
    'hut4': [(28, 41.8, 35.8, 48)], 'hut5': [(37.1, 42.6, 44.8, 49)], 'hut6': [(45.8, 43.8, 53.5, 50)],
    'mine': [(71.6, 39.1, 81.4, 46.9)],
    'forge': [(56.5, 43, 65, 53.3)],
    'gate': [(55.5, 54, 66.5, 64), (50.5, 49.8, 55.5, 64), (66.5, 49, 71.5, 64), (47.5, 58.5, 50.5, 64), (71.5, 58, 75.8, 63),
             (58.6, 76.2, 79.1, 84.5)],
    'field1': [(34.5, 57.8, 45.5, 63), (39, 63, 50, 66.8), (43.5, 66.8, 56, 72.3)],
    'stele': [(58.9, 68.2, 61.6, 73.5)],
    'array': [(4.9, 76.2, 29.3, 91.8)],
}
# 可点范围默认取第一块；占好几块的建筑在这里给一个整体范围
SPOT = {'gate': (50.5, 49.5, 71.5, 64), 'field1': (34.5, 57.8, 56, 72.3)}
# 叠放顺序（从远到近），与游戏里 sceneLayers 一致
LAYER_ORDER = ['hall', 'kitchen', 'tree', 'hut1', 'hut2', 'hut3', 'lumber', 'mine', 'hut4', 'hut5', 'hut6', 'forge', 'gate',
               'field1', 'stele', 'array']
# 不随建造变化、但也能点的地点（画在底图里）
LANDMARKS = {
    'pavilion': (61.8, 63.3, 68.8, 73.3),  # 断金亭
    'flag': (42.4, 22.9, 44.4, 34.2),      # 聚义厅前的空旗杆
    'beach': (55.5, 73.6, 61.5, 78.5),     # 金沙滩（码头和渡船归山门）
    'fort': (77.1, 71.8, 99, 91.3),        # 水寨：木栅、水门、战船
}


def px(r):
    x0, y0, x1, y1 = r
    return (round(x0 * W / 100), round(y0 * H / 100), round(x1 * W / 100), round(y1 * H / 100))


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    im = Image.open(os.path.join(here, 'full.png')).convert('RGB').resize((W, H))
    d = ImageDraw.Draw(im)
    for k, rects in PLAN.items():
        for r in rects:
            d.rectangle(px(r), outline=(255, 60, 60), width=2)
        d.text((px(rects[0])[0] + 3, px(rects[0])[1] + 2), k, fill=(255, 255, 0))
    for k, r in LANDMARKS.items():
        d.rectangle(px(r), outline=(60, 200, 255), width=2)
        d.text((px(r)[0] + 3, px(r)[1] + 2), k, fill=(255, 255, 0))
    im.save(os.path.join(here, 'plan.png'))
    spots = {k: [round(v, 2) for v in SPOT.get(k, rects[0])] for k, rects in PLAN.items()}
    spots.update({k: list(r) for k, r in LANDMARKS.items()})
    from plan2 import PLAN2, LAYER_ORDER2
    spots.update({k: [round(v, 2) for v in PLAN2[k][0]] for k in PLAN2})
    print('order2', LAYER_ORDER2)
    out = os.path.join(here, '..', '..', 'src', 'assets', 'camp', 'spots.json')
    json.dump(spots, open(out, 'w'), indent=1)
    print('ok')
