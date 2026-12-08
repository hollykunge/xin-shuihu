"""Batch-generate game art through `codex exec` (image generation tool).

Usage: python run.py [key ...]      (no keys = every key in spec.ITEMS without an output yet)
Writes out/<key>.png; logs to logs/<batch>.txt. Runs batches of BATCH items, PAR batches at a time.
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from spec import CARD_STYLE, HERO_STYLE, ITEMS, KIND_RULES, STYLE

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')
CODEX = os.environ.get('CODEX', 'codex')  # path to the Codex CLI
OUT, REFS, LOGS = (os.path.join(HERE, d) for d in ('out', 'refs', 'logs'))
BATCH, PAR = 1, int(os.environ.get('PAR', 2))
for d in (OUT, REFS, LOGS):
    os.makedirs(d, exist_ok=True)


# 好汉立绘与卡片背景走新画风，不参考旧美术
OWN_STYLE = {'hero': HERO_STYLE, 'card_bg': CARD_STYLE}


def ref(key):
    p = os.path.join(REFS, key + '.png')
    if not os.path.exists(p):
        im = Image.open(os.path.join(ASSETS, key.replace('__', '/') + '.webp'))
        im.thumbnail((1024, 1024))
        im.save(p)
    return p


def run_batch(i, keys):
    lines, refs = [], []
    own = ITEMS[keys[0]][0] in OWN_STYLE
    for n, k in enumerate(keys, 1):
        kind, desc = ITEMS[k]
        head = f'第{n}张：' if own else f'第{n}张：参考第{n}张附图（它是旧版美术，只用来确定内容、姿势、朝向、视角和构图）。\n'
        lines.append(f'{head}\n内容：{desc}\n要求：{KIND_RULES[kind]}\n完成后把生成的图片复制到当前目录下 out/{k}.png')
        if not own:
            refs.append(ref(k))
    prompt = ('请用你的图像生成工具依次画下面几张游戏美术图，每张单独生成一次' + ('' if own else '（以附图为参考做重绘）') + '。'
              '所有图使用完全相同的画风，像出自同一位画师之手。'
              '每张生成后立刻复制到指定路径（保持 PNG 和透明通道），然后继续下一张。'
              '不要修改当前目录里的其他文件，不要做别的事，最后只回复每张图的保存路径。\n\n'
              + (OWN_STYLE[ITEMS[keys[0]][0]] if own else STYLE) + '\n\n' + '\n\n'.join(lines))
    cmd = [CODEX, 'exec', '--skip-git-repo-check', '-C', HERE, '--sandbox', 'workspace-write']
    for r in refs:
        cmd += ['-i', r]
    cmd += ['--', prompt]
    with open(os.path.join(LOGS, f'batch{i:02d}.txt'), 'w', encoding='utf-8') as log:
        r = subprocess.run(cmd, stdout=log, stderr=subprocess.STDOUT, timeout=1800)
    got = [k for k in keys if os.path.exists(os.path.join(OUT, k + '.png'))]
    print(f'batch{i:02d} exit={r.returncode} {len(got)}/{len(keys)} missing={[k for k in keys if k not in got]}', flush=True)


keys = sys.argv[1:] or [k for k in ITEMS if not os.path.exists(os.path.join(OUT, k + '.png'))]
batches = [keys[i:i + BATCH] for i in range(0, len(keys), BATCH)]
print(len(keys), 'images in', len(batches), 'batches', flush=True)
with ThreadPoolExecutor(PAR) as ex:
    for i, b in enumerate(batches):
        ex.submit(run_batch, i, b)
