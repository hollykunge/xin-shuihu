"""New Liangshan panorama (picked from concept I): a walled-in island in the middle of the marsh.
Pixel boxes on the 1536x1024 canvas for every building, landmark and water fort. The full painting is made from the
bare island (empty.png) in three passes (A: the old core camp and the paths, B: passes / stockades / water forts,
C: inns and workshops); each pass only paints inside its own boxes, guided by guide-<pass>.png.

`python plan.py guide a|b|c`  draws the guide for a pass (on empty.png, add-a.png, add-b.png)
`python plan.py`              writes plan.png and ../../src/assets/camp/spots.json
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 1536, 1024
HERE = os.path.dirname(os.path.abspath(__file__))

PASS = {
    'a': {
        'hall': (700, 185, 965, 310), 'kitchen': (965, 250, 1055, 310), 'tree': (560, 300, 600, 345),
        'hut1': (390, 340, 490, 385), 'hut2': (480, 385, 575, 430), 'hut3': (520, 435, 620, 480),
        'hut4': (605, 335, 700, 380), 'hut5': (640, 390, 735, 435), 'hut6': (690, 440, 785, 485),
        'lumber': (285, 425, 385, 480), 'field1': (395, 490, 600, 570), 'mine': (1030, 565, 1115, 650),
        'forge': (905, 430, 1040, 510), 'gate': (645, 680, 740, 775), 'pier': (735, 765, 990, 915),
        'stele': (612, 775, 640, 820), 'array': (1290, 270, 1490, 410),
        'pavilion': (500, 680, 570, 745), 'flag': (705, 312, 723, 378), 'beach': (560, 820, 700, 880),
    },
    'b': {
        'pass1': (690, 575, 775, 640), 'pass2': (800, 505, 880, 565), 'pass3': (815, 340, 900, 410),
        'pass4': (1140, 470, 1230, 535), 'pass5': (240, 545, 330, 605), 'pass6': (800, 95, 890, 155),
        'stockade1': (330, 610, 470, 690), 'stockade2': (1120, 560, 1260, 640), 'stockade3': (400, 215, 525, 290),
        'stockade4': (1050, 330, 1175, 410),
        'naval1': (1180, 700, 1430, 860), 'naval2': (40, 290, 230, 380), 'naval3': (50, 840, 260, 950), 'naval4': (1260, 450, 1450, 540),
    },
    'c': {
        'innE': (1380, 180, 1500, 240), 'innW': (60, 215, 180, 275), 'innN': (300, 150, 400, 195),
        'scouts': (700, 72, 790, 140), 'banner': (620, 220, 690, 290), 'guardpost': (580, 160, 690, 215),
        'clinic': (525, 235, 615, 292), 'firearm': (1045, 440, 1135, 500), 'stable': (850, 575, 990, 640),
        'shipyard': (1000, 680, 1150, 760), 'masonry': (175, 470, 275, 540), 'granary': (440, 750, 550, 810),
        'brewery': (895, 515, 985, 570), 'relay': (455, 820, 555, 880), 'tailor': (770, 650, 860, 710),
        'works': (295, 355, 390, 415),
    },
    # 第四遍（只有新全景 camp3 有）：中军五房围着聚义厅，宰牲房、筵宴厅挨着伙房
    'd': {
        'council': (970, 188, 1055, 243), 'butcher': (1062, 205, 1140, 255), 'feast': (1062, 262, 1170, 328),
        'court': (912, 322, 1000, 378), 'ledger': (950, 380, 1040, 428), 'scribe': (738, 368, 812, 420),
        'seal': (615, 292, 700, 334),
    },
}
# 画在底图里、不随建造出现的地点（只当可点的范围）
LANDMARKS = ('pavilion', 'flag', 'beach')
# 一座建筑占好几块：山门 = 门楼 + 码头渡船
PARTS = {'pier': 'gate'}
BOX = {k: r for p in PASS.values() for k, r in p.items()}
PASS_OF = {k: p for p, d in PASS.items() for k in d}


def pct(r):
    return [round(r[0] / W * 100, 2), round(r[1] / H * 100, 2), round(r[2] / W * 100, 2), round(r[3] / H * 100, 2)]


# 图层：建筑 id -> 它占的几块（像素）
LAYERS = {}
for k, r in BOX.items():
    if k in LANDMARKS:
        continue
    LAYERS.setdefault(PARTS.get(k, k), []).append(r)
# 夜景里山顶最高处另点了一堆烽火（不在探子房的框里），也算探子房的
LAYERS['scouts'].append((815, 30, 875, 95))
LAYERS['scouts'].append((715, 25, 765, 72))
# 夜景里灯火在水里的倒影拖得比框长，也算各自建筑的
for k, r in {'naval1': (1180, 860, 1430, 1024), 'naval2': (40, 380, 230, 425), 'naval3': (50, 950, 260, 1000),
             'array': (1370, 410, 1440, 445), 'shipyard': (1000, 760, 1150, 905), 'gate': (645, 840, 990, 985)}.items():
    LAYERS[k].append(r)
# 叠放顺序（从远到近）：按每层最下沿排
LAYER_ORDER = sorted(LAYERS, key=lambda k: max(r[3] for r in LAYERS[k]))


def guide(src, boxes, out):
    im = Image.open(src).convert('RGB').resize((W, H))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype('arialbd.ttf', 22)
    for i, (k, r) in enumerate(boxes.items(), 1):
        d.rectangle(r, outline=(255, 0, 0), width=3)
        d.text((r[0] + 4, r[1] + 2), str(i), fill=(255, 255, 0), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
    im.save(out)


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'guide':
        p = sys.argv[2]
        src = {'a': 'empty.png', 'b': 'add-a.png', 'c': 'add-b.png'}[p]
        guide(os.path.join(HERE, src), {k: r for k, r in PASS[p].items() if k != 'beach'}, os.path.join(HERE, f'guide-{p}.png'))
        sys.exit()
    guide(os.path.join(HERE, 'full.png'), BOX, os.path.join(HERE, 'plan.png'))
    spots = {}
    for k, rs in LAYERS.items():
        spots[k] = pct(rs[0])
    spots['gate'] = pct((645, 680, 990, 915))
    for k in LANDMARKS:
        spots[k] = pct(BOX[k])
    json.dump(spots, open(os.path.join(HERE, '..', '..', 'src', 'assets', 'camp', 'spots.json'), 'w'), indent=1)
    print('order', LAYER_ORDER)
