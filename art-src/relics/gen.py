"""宝物出图。用法: python gen.py [--seed N,N] [--force] [id 或前缀* ...]，出到 relics/out/<id>-<seed>.png（要 ComfyUI 开着，见 ../qwen_gen.py）。"""
import fnmatch
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..')]
from relic_items import RELICS  # noqa: E402
from qwen_gen import graph, run  # noqa: E402

args = sys.argv[1:]
force = '--force' in args
args = [a for a in args if a != '--force']
seeds = [7]
if '--seed' in args:
    i = args.index('--seed')
    seeds = [int(x) for x in args[i + 1].split(',')]
    del args[i:i + 2]
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
for k, it in RELICS.items():
    if args and not any(fnmatch.fnmatch(k, p) for p in args):
        continue
    for sd in seeds:
        dst = os.path.join(HERE, 'out', f'{k}-{sd}.png')
        if os.path.exists(dst) and not force:
            continue
        t = time.time()
        im = run(graph(it['prompt'], it['negative'], it['refs'], it['size'], sd, 30, 1.0))
        im.save(dst)
        print(k, sd, im.mode, im.size, f'{time.time() - t:.0f}s', flush=True)
