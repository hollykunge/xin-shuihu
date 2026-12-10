"""Batch-generate game art through `codex exec` (image generation tool).

Usage: python run.py [key ...]      (no keys = every key in spec.ITEMS without an output yet)
Writes out/<key>.png; logs to logs/<key>.txt. Runs PAR images at a time.
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from spec import CAMP_SEASON_STYLE, CAMP_STYLE, CARD_STYLE, HERO_STYLE, ITEMS, KIND_RULES, STYLE

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')
CODEX = os.environ.get('CODEX', 'codex')  # path to the Codex CLI
OUT, REFS, LOGS = (os.path.join(HERE, d) for d in ('out', 'refs', 'logs'))
BATCH, PAR = 1, int(os.environ.get('PAR', 2))
for d in (OUT, REFS, LOGS):
    os.makedirs(d, exist_ok=True)


# 每种图附哪些参考图、怎么说明它们。好汉立绘与卡片背景不附参考图。
CAMP = os.path.join(HERE, 'camp')


def style_ref(name):
    """把 src/assets 里的一张图转成 png 放进 refs/，用作画风参考"""
    p = os.path.join(REFS, name + '.png')
    if not os.path.exists(p):
        im = Image.open(os.path.join(ASSETS, name + '.webp'))
        im.thumbnail((1024, 1024))
        im.save(p)
    return p


def refs_for(kind, key=''):
    if kind in ('camp_season', 'camp_season_empty'):
        # camp_<季节>__full 改 full.png；camp_<季节>_night__full 改那一季白天的建成图；
        # __empty 改的是同名的建成图（camp/full-<季节>[-night].png）
        name, part = key[len('camp_'):].split('__')
        season, night = name.replace('_night', ''), name.endswith('_night')
        day = 'full.png' if season == 'summer' else f'full-{season}.png'
        if part == 'empty':
            src = f'full-{season}-night.png' if night else day
        else:
            src = day if night else 'full.png'
        return [os.path.join(CAMP, src)], '附图就是要修改的那张全景图。'
    if kind == 'camp_full':
        return ([os.path.join(CAMP, 'empty.png'), os.path.join(CAMP, 'ref-buildings.png')],
                '第一张附图就是要修改的那张图（空山），第二张附图是建筑样式参考。')
    if kind in ('sprite_r', 'sprite_l'):
        return ([style_ref('hr-linchong'), style_ref('hr-wuyong')],
                '两张附图是游戏里已有的好汉立绘，只参考它们的画风、笔触、配色和人物画法，不要照抄人物和服饰。')
    return [os.path.join(CAMP, 'full.png')], '附图是游戏的山寨全景，只参考它的画风、配色和视角，不要照抄内容。'


def run_batch(i, keys):
    key = keys[0]
    kind, desc = ITEMS[key]
    refs, about = refs_for(kind, key)
    style = {'hero': HERO_STYLE, 'card_bg': CARD_STYLE, 'camp_full': CAMP_STYLE, 'camp_season': CAMP_SEASON_STYLE, 'camp_season_empty': CAMP_SEASON_STYLE}.get(kind, STYLE)
    prompt = ('请用你的图像生成工具画一张游戏美术图。' + about +
              f'生成后立刻复制到当前目录下 out/{key}.png（保持 PNG 和透明通道）。'
              '不要修改当前目录里的其他文件，不要做别的事，最后只回复图片的保存路径。\n\n'
              f'{style}\n\n内容：{desc}\n要求：{KIND_RULES[kind]}')
    cmd = [CODEX, 'exec', '--skip-git-repo-check', '-C', HERE, '--sandbox', 'workspace-write']
    for r in refs:
        cmd += ['-i', r]
    cmd += ['--', prompt]
    with open(os.path.join(LOGS, f'{key}.txt'), 'w', encoding='utf-8') as log:
        r = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, timeout=1800)
    ok = os.path.exists(os.path.join(OUT, key + '.png'))
    print(f'{key} exit={r.returncode} {"OK" if ok else "MISSING"}', flush=True)


keys = sys.argv[1:] or [k for k in ITEMS if not os.path.exists(os.path.join(OUT, k + '.png'))]
batches = [keys[i:i + BATCH] for i in range(0, len(keys), BATCH)]
print(len(keys), 'images in', len(batches), 'batches', flush=True)
with ThreadPoolExecutor(PAR) as ex:
    for i, b in enumerate(batches):
        ex.submit(run_batch, i, b).add_done_callback(lambda f: f.exception() and print('ERROR', f.exception(), flush=True))
