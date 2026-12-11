"""把 3d/ 下的建筑模型全部渲染成贴图（camp3/out/<名字>.png + .json）。

用法: python build.py [--px 1024] [--samples 128] [--force] [名字 ...]
每块地上的房子转多少度见 yaws.py；同一个模型每个用到的角度各渲一张（out/<名字>@<角度>.png）。
已经渲染过、且比模型新的会跳过，加 --force 重渲。
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', '3d')
OUT = os.path.join(HERE, 'out')
ELEV = 22

args = sys.argv[1:]
opt = {'--px': '1024', '--samples': '128'}
force = '--force' in args
names = []
i = 0
while i < len(args):
    if args[i] in opt:
        opt[args[i]] = args[i + 1]
        i += 2
    else:
        if args[i] != '--force':
            names.append(args[i])
        i += 1
sys.path.insert(0, HERE)
from yaws import yaw_of, model_of  # noqa: E402
sys.path.insert(0, os.path.join(HERE, '..', 'camp2'))
from plan import LAYER_ORDER  # noqa: E402

have = sorted(d for d in os.listdir(MODELS) if os.path.exists(os.path.join(MODELS, d, d + '.glb')))
jobs = {(n, 0) for n in have} | {(model_of(s), yaw_of(s)) for s in LAYER_ORDER if model_of(s) in have}  # 正面一张，加上每块地用到的角度
os.makedirs(OUT, exist_ok=True)
todo = []
for n, y in sorted(jobs):
    if names and n not in names:
        continue
    src, dst = os.path.join(MODELS, n, n + '.glb'), os.path.join(OUT, n + (f'@{y}' if y else '') + '.png')
    if not force and os.path.exists(dst) and os.path.getmtime(dst) > os.path.getmtime(src):
        continue
    todo.append((n, y, src, dst))


def run(job):
    n, y, src, dst = job
    r = subprocess.run(['blender', '-b', '-P', os.path.join(HERE, 'render.py'), '--', src, dst, '--yaw', str(y), '--elev', str(ELEV),
                        '--px', opt['--px'], '--samples', opt['--samples']], capture_output=True, text=True)
    print(n, y, 'OK' if os.path.exists(dst) and 'Traceback' not in r.stdout + r.stderr else 'FAILED', flush=True)


from concurrent.futures import ThreadPoolExecutor  # noqa: E402
list(ThreadPoolExecutor(3).map(run, todo))
