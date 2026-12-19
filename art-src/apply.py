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
NEW_SIZE = {'card_bg': (1024, 1536), 'route': (1024, 1536), 'icon': (128, 128)}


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


def seamless(im):
    """把一张方图做成可无缝平铺：四周换成错开半张的同一张图，中间保留原图，用平滑权重过渡"""
    import numpy as np
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    h, w = a.shape[:2]
    rolled = np.roll(a, (h // 2, w // 2), axis=(0, 1))
    y = 1 - np.abs(np.linspace(-1, 1, h))[:, None]
    x = 1 - np.abs(np.linspace(-1, 1, w))[None, :]
    wgt = np.clip(np.minimum(y, x) * 2.2, 0, 1)[..., None]
    return Image.fromarray((a * wgt + rolled * (1 - wgt)).astype('uint8'))


# 出图后调色：(gamma, (r, g, b) 倍数)。Codex 画的木头偏黑，提亮暗部、加一点暖，对上界面色板的木色 #4a3322
TONE = {'ui-wood': (0.75, (1.15, 1.0, 0.8)), 'ui-btn': (0.75, (1.15, 1.0, 0.8))}


def tone(im, gamma, mul):
    import numpy as np
    a = np.asarray(im, dtype=np.float32) / 255
    a[..., :3] = np.clip(a[..., :3] ** gamma * np.array(mul, dtype=np.float32), 0, 1)
    return Image.fromarray((a * 255).astype('uint8'))


# 全局背景拉开明暗的倍数
BG_CONTRAST = 2.4

# 界面美术的导出尺寸（长边像素）：小图标按显示尺寸的约 3 倍
UI_CAP = {'ui-paper': 512, 'ui-wood': 512, 'ui-btn': 384, 'ui-btn-red': 384, 'ui-btn-gold': 384, 'ui-plaque': 960,
          'ui-rod': 720, 'ui-flag': 240, 'ui-seal': 96, 'splash': 1200}


def cap_for(key, kind, ow, oh):
    if key in UI_CAP:
        return UI_CAP[key]
    if kind == 'icon':
        return 128
    if kind == 'route':
        return 1536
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
    if key in TONE:
        src = tone(src.convert('RGBA'), *TONE[key])
    for target in [key] + COPIES.get(key, []):
        rel = target.replace('__', '/') + '.webp'
        ow, oh = original_size(rel, kind)
        if kind == 'tile':  # 迷宫地砖：做成可无缝平铺，缩到原来的 96 像素
            im = seamless(crop_aspect(src.convert('RGB'), 1).resize((512, 512), Image.LANCZOS)).resize((ow, oh), Image.LANCZOS)
        elif kind == 'route':
            im = crop_aspect(src.convert('RGB'), 2 / 3)
        elif kind == 'ui_bg':  # 全局背景：做成无缝平铺，存 1024 像素，界面上按 512 铺（高清屏一比一）
            im = seamless(crop_aspect(src.convert('RGB'), 1).resize((1024, 1024), Image.LANCZOS))
            # Codex 画得太淡，远山云气几乎看不出：围着平均色把明暗拉开一些，整体仍压在深靛青
            import numpy as np
            a = np.asarray(im, dtype=np.float32)
            m = a.reshape(-1, 3).mean(0)
            im = Image.fromarray(np.clip(m + (a - m) * BG_CONTRAST, 0, 255).astype('uint8'))
        elif kind == 'ui_tex':
            im = seamless(crop_aspect(src.convert('RGB'), 1).resize((512, 512), Image.LANCZOS))
        elif kind == 'splash':
            im = crop_aspect(src.convert('RGB'), 2 / 3)
        elif kind in ('bg', 'camp_bg', 'card_bg'):
            im = crop_aspect(src.convert('RGB'), ow / oh)
        else:
            im = trim(src.convert('RGBA'))
            if kind == 'camp':
                im = fit_aspect(im, ow / oh)
        cap = cap_for(key, kind, ow, oh)
        k = min(1.0, cap / max(im.size))
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        # 启动图要在脚本加载前就显示，放 public/ 下用绝对路径引用
        dst = os.path.join(REPO, 'public' if kind == 'splash' else 'src/assets', rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, 'WEBP', quality=85, method=6, alpha_quality=90)
        print(f'{rel:24s} orig {ow}x{oh} ({ow / oh:.2f}) -> {im.width}x{im.height} ({im.width / im.height:.2f}) {os.path.getsize(dst) // 1024}KB')
