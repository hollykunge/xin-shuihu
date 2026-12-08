"""Write Codex-generated art (out/<key>.png) into src/assets as game-ready webp.

- transparent art is trimmed to its visible pixels
- camp layers are fitted to the original layer's aspect ratio (they are positioned by layers.json)
- backgrounds are center-cropped to the original aspect ratio
Usage: python apply.py [key ...]
"""
import io
import os
import subprocess
import sys

from PIL import Image

from spec import COPIES, ITEMS

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)


# 新图没有旧版可对齐时的默认比例
NEW_SIZE = {'card_bg': (1024, 1536)}


def original_size(rel, kind):
    r = subprocess.run(['git', '-C', REPO, 'show', f'HEAD:src/assets/{rel}'], capture_output=True)
    if r.returncode == 0:
        return Image.open(io.BytesIO(r.stdout)).size
    return NEW_SIZE.get(kind, (1024, 1536))


def trim(im):
    a = im.getchannel('A').point(lambda v: 255 if v > 10 else 0)
    return im.crop(a.getbbox())


def fit_aspect(im, aspect):
    """Make im have width/height == aspect: stretch if close, else pad (keeping bottom-center)."""
    cur = im.width / im.height
    if abs(cur / aspect - 1) <= 0.12:
        return im.resize((im.width, round(im.width / aspect)), Image.LANCZOS)
    if cur > aspect:  # too wide -> pad height on top
        h = round(im.width / aspect)
        canvas = Image.new('RGBA', (im.width, h), (0, 0, 0, 0))
        canvas.alpha_composite(im, (0, h - im.height))
    else:  # too tall -> pad width on both sides
        w = round(im.height * aspect)
        canvas = Image.new('RGBA', (w, im.height), (0, 0, 0, 0))
        canvas.alpha_composite(im, ((w - im.width) // 2, 0))
    return canvas


def crop_aspect(im, aspect):
    if im.width / im.height > aspect:
        w = round(im.height * aspect); x = (im.width - w) // 2
        return im.crop((x, 0, x + w, im.height))
    h = round(im.width / aspect); y = (im.height - h) // 2
    return im.crop((0, y, im.width, y + h))


def cap_for(key, kind, ow, oh):
    if kind in ('bg', 'camp_bg'):
        return 2048
    if kind == 'card_bg':
        return 1536
    if kind == 'camp':
        return min(1024, 4 * max(ow, oh))
    if key.startswith(('ic-', 'it-')):
        return 640
    if key.startswith(('bd-', 'lm-')):
        return 768
    return 1024


keys = sys.argv[1:] or [k for k in ITEMS if os.path.exists(os.path.join(HERE, 'out', k + '.png'))]
for key in keys:
    kind = ITEMS[key][0]
    src = Image.open(os.path.join(HERE, 'out', key + '.png'))
    for target in [key] + COPIES.get(key, []):
        rel = target.replace('__', '/') + '.webp'
        ow, oh = original_size(rel, kind)
        if kind in ('bg', 'camp_bg', 'card_bg'):
            im = crop_aspect(src.convert('RGB'), ow / oh)
        else:
            im = trim(src.convert('RGBA'))
            if kind == 'camp':
                im = fit_aspect(im, ow / oh)
        cap = cap_for(key, kind, ow, oh)
        k = min(1.0, cap / max(im.size))
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        dst = os.path.join(REPO, 'src/assets', rel)
        im.save(dst, 'WEBP', quality=85, method=6, alpha_quality=90)
        print(f'{rel:24s} orig {ow}x{oh} ({ow / oh:.2f}) -> {im.width}x{im.height} ({im.width / im.height:.2f}) {os.path.getsize(dst) // 1024}KB')
