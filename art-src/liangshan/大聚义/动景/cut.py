"""全景里会动的小东西：行人、行船（Codex 画在品红底上，<类>/gen<pick>.png），一个个抠出来存成
src/assets/dajuyi/walker-<n>.webp、sail-<n>.webp，再把路线（paths.json 的道路中线、下面的航线）写进 motion.json。
game.py 最后会调用；也可以单跑：python3 cut.py"""
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label

HERE = Path(__file__).resolve().parent
D = HERE.parents[3] / 'src' / 'assets' / 'dajuyi'
spec = importlib.util.spec_from_file_location('sprites', HERE.parent / '补全' / 'sprites.py')
lib = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lib)

PICK = {'行人': 1, '行船': 1}
# 每样东西在全景上多大（全景像素）：人按身高，船按船长；图片按这个的 6 倍存，拉近了也清楚
SIZE = {'行人': 10, '行船': 30}
FILE = {'行人': 'walker', '行船': 'sail'}
# 湖上的航线（全景像素），都在开阔水面上，避开芦苇滩和岸
LANES = [[[320, 112], [600, 118]], [[600, 75], [760, 72]], [[330, 862], [700, 860]],
         [[960, 880], [1120, 880]], [[1300, 832], [1500, 840]], [[1170, 615], [1340, 612]]]
# 不走的路：二坡横道会从大殿台阶上横穿过去
SKIP_ROADS = {'二坡横道'}

motion = {'walkers': [], 'sails': [], 'roads': {}, 'lanes': LANES}
for kind, pick in PICK.items():
    for old in D.glob(f'{FILE[kind]}-*.webp'):
        old.unlink()
    rgba, solid = lib.key(HERE / kind / f'gen{pick}.png')
    lab, n = label(gaussian_filter(solid.astype(float), 7) > 0.04)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    keep = [i for i in range(1, n + 1) if sizes[i] > 0.15 * sizes.max()]
    boxes = []
    for i in keep:
        ys, xs = np.nonzero((lab == i) & solid)
        boxes.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, i))
    # 按行（上下差不到一个身高算一行），行内从左到右
    rows = sorted(boxes, key=lambda b: (round(b[1] / (rgba.shape[0] / 3)), b[0]))
    for k, (x0, y0, x1, y1, i) in enumerate(rows):
        c = rgba[y0:y1, x0:x1].copy()
        c[..., 3] = np.where(lab[y0:y1, x0:x1] == i, c[..., 3], 0)
        im = Image.fromarray(c)
        if kind == '行人':
            im = im.resize((round(im.width * SIZE[kind] * 6 / im.height), SIZE[kind] * 6), Image.LANCZOS)
        else:
            im = im.resize((SIZE[kind] * 6, round(im.height * SIZE[kind] * 6 / im.width)), Image.LANCZOS)
        im.save(D / f'{FILE[kind]}-{k}.webp', quality=92, method=6)
        # 在全景上的宽、高（像素）
        motion['walkers' if kind == '行人' else 'sails'].append([round(im.width / 6, 1), round(im.height / 6, 1)])
    print(f'{kind}：{len(rows)} 个')

paths = json.loads((HERE / 'paths.json').read_text())
motion['roads'] = {k: v for k, v in paths.items() if k not in SKIP_ROADS}
(D / 'motion.json').write_text(json.dumps(motion, ensure_ascii=False) + '\n')
print(f"路 {len(motion['roads'])} 条，航线 {len(LANES)} 条")
