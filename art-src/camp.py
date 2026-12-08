"""Render the fully-built camp scene like the game does (3:2 box, layers by layers.json).
Usage: python camp.py <out.png> [git-rev]   (no rev = working tree)"""
import io
import os
import json
import subprocess
import sys

from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = ['lumber', 'mine', 'hut3', 'hut4', 'hut1', 'hut2', 'hall', 'hut5', 'hut6', 'field2', 'field1',
         'array', 'tree', 'kitchen', 'forge', 'stele', 'front', 'gate', 'field3']
rev = sys.argv[2] if len(sys.argv) > 2 else None


def load(rel):
    if rev:
        return Image.open(io.BytesIO(subprocess.check_output(['git', '-C', REPO, 'show', f'{rev}:src/assets/{rel}'])))
    return Image.open(f'{REPO}/src/assets/{rel}')


W, H = 1536, 1024
layout = json.loads(load('camp/layers.json').tobytes() if False else open(f'{REPO}/src/assets/camp/layers.json').read())
scene = load('camp/base.webp').convert('RGBA').resize((W, H), Image.LANCZOS)
for id in ORDER:
    x, y, w = layout[id]
    im = load(f'camp/{id}.webp').convert('RGBA')
    pw = round(W * w / 100)
    im = im.resize((pw, round(im.height * pw / im.width)), Image.LANCZOS)
    scene.alpha_composite(im, (round(W * x / 100), round(H * y / 100)))
scene.convert('RGB').save(sys.argv[1])
