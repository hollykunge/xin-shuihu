"""把 ../分层 导出成游戏用的山寨全景（src/assets/dajuyi）。

每张分层图原样导出成无损 webp，叠放次序和 layout.json 一致：全部建成时叠出来就是母版，一个像素不差。
每张图归一处地块（game.json）：那处建成才画；归 * 的一直画。
  scene.json  {width, height, pieces: [[key, 地块, 左%, 上%, 宽%], ...]}  按从底到顶的次序
  spots.json  {地块: [左, 上, 右, 下]}  可点范围（正身建筑的外框，百分比）
  sel/*.webp + sel.json  点选时的金色描边
  pole.webp  杏黄旗没升起来时只画旗杆
跑法：python3 game.py（先跑 ./run.sh 出分层）
"""
import json
import shutil
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / '分层'
DEST = HERE.parents[3] / 'src/assets/dajuyi'
cfg = json.loads((HERE / 'game.json').read_text())
layout = json.loads((SRC / 'layout.json').read_text())
W, H = layout['width'], layout['height']

owner_of = {}  # 图层名 -> 地块
main_of = {}  # 地块 -> 正身图层名
for spot, names in cfg['spots'].items():
    main_of[spot] = names[0]
    for n in names:
        owner_of['建筑/' + n] = spot
for n, spot in cfg['roads'].items():
    owner_of['道路/' + n] = spot
for n, spot in cfg['boats'].items():
    owner_of['舟船/' + n] = spot

stem = lambda f: f[:-4]
missing = [n for n in owner_of if not (SRC / (n + '.png')).exists()]
assert not missing, f'game.json 里的图层在分层里找不到：{missing}'

shutil.rmtree(DEST, ignore_errors=True)
(DEST / 'p').mkdir(parents=True)
(DEST / 'sel').mkdir()
Image.open(SRC / '裸山.png').convert('RGB').save(DEST / 'base.webp', lossless=True, quality=100, method=4)

pct = lambda n, d: round(100 * n / d, 6)
pieces, count, boxes = [], {}, {}
for l in layout['layers']:
    name = stem(l['file'])
    spot = owner_of.get(stem(l['with'])) if 'with' in l else owner_of.get(name)
    spot = spot or '*'
    # 堂前校场切成了好几片，各跟着旁边的建筑；校场其实是大殿的，聚义厅还是草厅时一片都不铺
    if name.startswith('地面/校场-'):
        spot = 'hall'
    kind = name.split('/')[0]
    if kind == '建筑' and spot != '*' and name == '建筑/' + main_of[spot]:
        key = spot
    else:
        tag = {'地面': 'g', '道路': 'r', '舟船': 'b', '建筑': 'x'}[kind]
        n = count[(spot, tag)] = count.get((spot, tag), -1) + 1
        key = f"{'all' if spot == '*' else spot}.{tag}{n}"
    im = Image.open(SRC / l['file'])
    assert im.mode == 'RGBA' and im.size == (l['width'], l['height'])
    im.save(DEST / 'p' / f'{key}.webp', lossless=True, quality=100, method=4, exact=True)
    pieces.append([key, spot, pct(l['x'], W), pct(l['y'], H), pct(l['width'], W)])
    if kind == '建筑' and spot != '*':
        boxes.setdefault(spot, []).append((l, im))


def union(items):
    x0 = min(l['x'] for l, _ in items); y0 = min(l['y'] for l, _ in items)
    x1 = max(l['x'] + l['width'] for l, _ in items); y1 = max(l['y'] + l['height'] for l, _ in items)
    canvas = Image.new('RGBA', (x1 - x0, y1 - y0))
    for l, im in items:
        canvas.alpha_composite(im, (l['x'] - x0, l['y'] - y0))
    return canvas, x0, y0


def outline(im):
    alpha = im.getchannel('A').point(lambda a: 255 if a > 96 else 0)
    ring = Image.new('RGBA', im.size, (247, 181, 73, 0))
    ring.putalpha(ImageChops.subtract(alpha, alpha.filter(ImageFilter.MinFilter(5))))
    return ring


spots, sel = {}, {}
for spot, items in boxes.items():
    # 可点范围只算正身（忠义堂不连堂前的旗和兵器架），描边连附属一起描
    main = [(l, im) for l, im in items if l['file'] == f'建筑/{main_of[spot]}.png']
    im, x, y = union(main)
    box = im.getchannel('A').point(lambda a: 255 if a > 96 else 0).getbbox()
    spots[spot] = [pct(x + box[0], W), pct(y + box[1], H), pct(x + box[2], W), pct(y + box[3], H)]
    im, x, y = union(items)
    outline(im).save(DEST / 'sel' / f'{spot}.webp', lossless=True)
    sel[spot] = [pct(x, W), pct(y, H), pct(im.width, W)]

# 金沙滩：可点的沙滩
beach = next(l for l in layout['layers'] if l['file'] == '道路/金沙滩.png')
spots['beach'] = [pct(beach['x'], W), pct(beach['y'], H), pct(beach['x'] + beach['width'], W), pct(beach['y'] + beach['height'], H)]

# 杏黄旗没升起来时：只留旗杆（旗面右边那一大片抠掉），和整面旗同一个框，换图不挪位置
flag = next(l for l in layout['layers'] if l['file'] == '建筑/杏黄旗.png')
im = Image.open(SRC / flag['file'])
mask = Image.new('L', im.size, 0)
mask.paste(255, (0, 0, 801 - flag['x'] + 2, im.height))
pole = im.copy()
pole.putalpha(ImageChops.multiply(im.getchannel('A'), mask))
pole.save(DEST / 'p' / 'pole.webp', lossless=True, exact=True)
outline(pole).save(DEST / 'sel' / 'pole.webp', lossless=True)
sel['pole'] = sel['flag']

# 被前面房子挡掉一截的建筑，Codex 补完整的那截（../补全）：紧跟在这座建筑后面、前面那座底下，全建成时看不见，照样参与回拼校验
fix_cfg = json.loads((HERE.parent / '补全' / 'items.json').read_text())
for spot, it in fix_cfg.items():
    if not it.get('layer'):
        continue
    x, y, w, h = it['layer']
    Image.open(HERE.parent / '补全' / spot / 'layer.png').save(DEST / 'p' / f'{spot}.k0.webp', lossless=True, quality=100, method=4, exact=True)
    at = next(i for i, p in enumerate(pieces) if p[0] == spot)
    pieces.insert(at + 1, [f'{spot}.k0', spot, pct(x, W), pct(y, H), pct(w, W)])

# 原画里没有、Codex 局部补画的几样（../补画）：叠在最上面，不改母版
original = list(pieces)
extra_cfg = json.loads((HERE.parent / '补画' / 'items.json').read_text())
for spot, it in extra_cfg.items():
    if 'layer' not in it:
        continue
    if 'site_layer' in it:
        # 先铺的地面（建筑拆掉后剩下的整出来的地），压在建筑下面
        sx, sy, sw, _ = it['site_layer']
        Image.open(HERE.parent / '补画' / spot / 'site.png').save(DEST / 'p' / f'{spot}.g0.webp', lossless=True, quality=100, method=4, exact=True)
        pieces.append([f'{spot}.g0', spot, pct(sx, W), pct(sy, H), pct(sw, W)])
    x, y, w, h = it['layer']
    im = Image.open(HERE.parent / '补画' / spot / 'layer.png')
    im.save(DEST / 'p' / f'{spot}.webp', lossless=True, quality=100, method=4, exact=True)
    pieces.append([spot, spot, pct(x, W), pct(y, H), pct(w, W)])
    box = im.getchannel('A').point(lambda a: 255 if a > 96 else 0).getbbox()
    spots[spot] = [pct(x + box[0], W), pct(y + box[1], H), pct(x + box[2], W), pct(y + box[3], H)]
    outline(im).save(DEST / 'sel' / f'{spot}.webp', lossless=True)
    sel[spot] = [pct(x, W), pct(y, H), pct(w, W)]
# 聚义厅一级时是一座草厅（../补全/caoting），扩建以后才换成原画里的大殿
alt = {}
ct = json.loads((HERE.parent / '补全' / 'caoting' / 'item.json').read_text())
if ct.get('layer'):
    x, y, w, h = ct['layer']
    im = Image.open(HERE.parent / '补全' / 'caoting' / 'layer.png')
    im.save(DEST / 'p' / 'hall.c0.webp', lossless=True, quality=100, method=4, exact=True)
    pieces.append(['hall.c0', 'hall', pct(x, W), pct(y, H), pct(w, W)])
    box = im.getchannel('A').point(lambda a: 255 if a > 96 else 0).getbbox()
    alt['hall'] = {'layer': 'hall.c0', 'rect': [pct(x + box[0], W), pct(y + box[1], H), pct(x + box[2], W), pct(y + box[3], H)]}
    outline(im).save(DEST / 'sel' / 'hall.c0.webp', lossless=True)
    sel['hall.c0'] = [pct(x, W), pct(y, H), pct(w, W)]
# 草房、山田、伐木场、铁矿、山下酒店、水寨一级时的简陋样子（../一级）：紧跟在原画正身后面，一级时只露它
lv = json.loads((HERE.parent / '一级' / 'items.json').read_text())
for spot, it in lv.items():
    if not it.get('layer'):
        continue
    x, y, w, h = it['layer']
    im = Image.open(HERE.parent / '一级' / spot / 'layer.png')
    im.save(DEST / 'p' / f'{spot}.l0.webp', lossless=True, quality=100, method=4, exact=True)
    at = next(i for i, p in enumerate(pieces) if p[0] == spot)
    pieces.insert(at + 1, [f'{spot}.l0', spot, pct(x, W), pct(y, H), pct(w, W)])
    box = im.getchannel('A').point(lambda a: 255 if a > 96 else 0).getbbox()
    alt[spot] = {'layer': f'{spot}.l0', 'rect': [pct(x + box[0], W), pct(y + box[1], H), pct(x + box[2], W), pct(y + box[3], H)]}
    outline(im).save(DEST / 'sel' / f'{spot}.l0.webp', lossless=True)
    sel[f'{spot}.l0'] = [pct(x, W), pct(y, H), pct(w, W)]
still_missing = [k for k in cfg['缺图'] + ['mine', 'firearm', 'masonry', 'banner', 'tree', 'stele'] if k not in spots]

rows = ',\n'.join('  ' + json.dumps(p, ensure_ascii=False) for p in pieces)
(DEST / 'scene.json').write_text(f'{{"width": {W}, "height": {H}, "pieces": [\n{rows}\n]}}\n')
(DEST / 'spots.json').write_text(json.dumps(spots, indent=1) + '\n')
(DEST / 'sel.json').write_text(json.dumps(sel, indent=1) + '\n')
(DEST / 'alt.json').write_text(json.dumps(alt, indent=1) + '\n')
used = {p[1] for p in pieces}
print(f'{len(pieces)} 张图层（补画 {len(pieces) - len(original)} 张），{len(spots)} 处可点；地块：{len(used)}；还缺图：{still_missing}')

# 回拼校验：用导出的 webp 按 scene.json 的次序叠回裸山（补画的几样除外），必须和母版一个像素不差
import numpy as np
res = np.asarray(Image.open(DEST / 'base.webp').convert('RGB'), float)
for key, _, x, y, w in original:
    t = np.asarray(Image.open(DEST / 'p' / f'{key}.webp').convert('RGBA'), float)
    X, Y = round(x * W / 100), round(y * H / 100)
    a = t[..., 3:] / 255
    region = res[Y:Y + t.shape[0], X:X + t.shape[1]]
    region[:] = np.where(a > 0, np.round(t[..., :3] * a + region * (1 - a)), region)
master = np.asarray(Image.open(HERE.parent / '母版.png').convert('RGB'), float)
diff = int((res != master).any(2).sum())
print(f'游戏素材回拼：和母版不同的像素 {diff} 个')
assert diff == 0

# 高清大旗、云（../补全/sprites.py）：回拼校验之后再换上
import runpy
runpy.run_path(str(HERE.parent / "补全" / "sprites.py"), run_name="__main__")
runpy.run_path(str(HERE.parent / "动景" / "cut.py"), run_name="__main__")
