"""行人走的路：从分层里的道路图层取中线（骨架上最长的一条），抽成折线，存成 paths.json（全景像素坐标）。
用法：python3 paths.py"""
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_opening
from skimage.morphology import skeletonize

HERE = Path(__file__).resolve().parent
L = HERE.parent / '分层'
layout = {l['file']: l for l in json.loads((L / 'layout.json').read_text())['layers']}
owners = json.loads((HERE.parent / 'tools' / 'game.json').read_text())['roads']
ROADS = ['山门至三关', '三关至二关', '二关至一关', '一关至金沙滩', '马院至山田', '东坡田路', '田间下山路', '西关至炉场',
         '船坞山道', '南岸西驿道', '南岸东驿道', '远岸西道', '远岸东道', '后山西道', '二坡横道', '东关至马院']


def far(adj, start):
    seen = {start: None}
    q = deque([start])
    last = start
    while q:
        last = q.popleft()
        for n in adj[last]:
            if n not in seen:
                seen[n] = last
                q.append(n)
    return last, seen


out = {}
for name in ROADS:
    l = layout.get(f'道路/{name}.png')
    if not l:
        print('没有', name)
        continue
    a = np.asarray(Image.open(L / l['file']).convert('RGBA'))[..., 3] > 140
    a = binary_opening(binary_closing(a, iterations=2), iterations=1)
    sk = skeletonize(a)
    pts = set(zip(*np.nonzero(sk)))
    adj = {p: [(p[0] + dy, p[1] + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy or dx) and (p[0] + dy, p[1] + dx) in pts] for p in pts}
    if not adj:
        continue
    # 最大的那一团里最长的一条
    a0, _ = far(adj, next(iter(adj)))
    b0, prev = far(adj, a0)
    chain = []
    p = b0
    while p is not None:
        chain.append(p)
        p = prev[p]
    step = 6
    poly = [(int(l['x'] + x), int(l['y'] + y)) for y, x in chain[::step]] + [(int(l['x'] + chain[-1][1]), int(l['y'] + chain[-1][0]))]
    if len(chain) < 40:
        print('太短', name, len(chain))
        continue
    out[name] = {'owner': owners[name], 'points': poly, 'length': len(chain)}
    print(name, owners[name], len(chain))
(HERE / 'paths.json').write_text(json.dumps(out, ensure_ascii=False) + '\n')
