"""第六版主城全景：和好汉卡同一套水墨淡彩画风。空岛一张（base），每座建筑单独一张透明底小图，再由 build.py 摆上去。

用法: python gen.py [--force] [--seed N] [--tag x] [key 或前缀* ...]
  出图到 camp5/out/<key>[-tag].png；本地 ComfyUI + Qwen Image 2.1，同 qwen_gen.py。
"""
import fnmatch
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
from qwen_gen import graph, run  # noqa: E402
from items import ITEMS  # noqa: E402

args = sys.argv[1:]
force = '--force' in args
args = [a for a in args if a != '--force']
opt = {'--seed': None, '--tag': None, '--steps': '30'}
pats = []
while args:
    a = args.pop(0)
    if a in opt:
        opt[a] = args.pop(0)
    else:
        pats.append(a)
for k, it in ITEMS.items():
    if pats and not any(fnmatch.fnmatch(k, p) for p in pats):
        continue
    dst = os.path.join(HERE, 'out', k + (f'-{opt["--tag"]}' if opt['--tag'] else '') + '.png')
    if os.path.exists(dst) and not force:
        continue
    t = time.time()
    seed = int(opt['--seed']) if opt['--seed'] else it.get('seed', 7)
    im = run(graph(it['prompt'], it.get('negative', ''), it['refs'], it['size'], seed, int(opt['--steps']), 1.0))
    im.save(dst)
    print(k, im.mode, im.size, f'{time.time() - t:.0f}s', flush=True)
