"""App 图标：从 out/app-icon.webp（宣纸底、竖排「水浒传」加「新」字印）生成各处用的图标。

  python3 art-src/app_icon.py

写出：
- iOS：ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png（1024，不透明，系统自己切圆角）
- 安卓：mipmap-*/ic_launcher.png、ic_launcher_round.png（老系统用），
  ic_launcher_foreground.png（自适应图标前景，字收在中间 66dp 安全圈里），底色写进 values/ic_launcher_background.xml
- 网页：public/apple-touch-icon.png（添加到主屏幕）、public/favicon.png

原图的纸面几乎是平的一种颜色，所以字挪到正中、四周用纸色补齐，看不出接缝。
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src/out/app-icon.webp'
RES = ROOT / 'android/app/src/main/res'

src = Image.open(SRC).convert('RGB')
px = np.asarray(src).astype(np.int16)
# 纸色：取左边没字的一条
paper = tuple(int(v) for v in np.median(px[:, :300].reshape(-1, 3), 0))
# 墨和印：跟纸色差得多的像素
ink = np.abs(px - np.array(paper)).max(2) > 40
ys, xs = np.nonzero(ink)
cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
# 字离中心最远的一点（自适应图标的圆形安全区要用）
reach = float(np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2).max())
height = ys.max() - ys.min() + 1


def compose(size: int, scale: float, bg=paper) -> Image.Image:
    """size 见方的图：原图按 scale 缩放，字的中心对准画面中心，露出的地方填纸色，接缝羽化。"""
    w = round(src.width * scale)
    img = src.resize((w, w), Image.LANCZOS)
    ox, oy = round(size / 2 - cx * scale), round(size / 2 - cy * scale)
    canvas = Image.new('RGB', (size, size), bg)
    feather = max(2, w // 40)
    mask = Image.new('L', (w, w), 0)
    ImageDraw.Draw(mask).rectangle((feather, feather, w - 1 - feather, w - 1 - feather), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(feather / 2))
    canvas.paste(img, (ox, oy), mask)
    return canvas


def full(size: int) -> Image.Image:
    """方形满版：字高跟原图一样占八成多。"""
    return compose(size, size / src.width)


def in_circle(size: int, radius_frac: float) -> Image.Image:
    """字整个收进半径为 size*radius_frac 的圆里。"""
    return compose(size, size * radius_frac / reach)


def ink_layer(size: int, radius_frac: float) -> Image.Image:
    """透明底的墨层：把纸色抠成透明（color-to-alpha），叠回纸色底上就是原样。"""
    img = np.asarray(in_circle(size, radius_frac)).astype(float)
    bg = np.array(paper, float)
    # 每个通道里墨要多浓才能从纸色变成当前色（墨按黑算），取最大的当 alpha
    alpha = np.clip(((bg - img) / bg).max(2), 0, 1)
    alpha[alpha < 0.05] = 0  # 纸纹的细小起伏不算墨
    a = alpha[..., None]
    rgb = np.where(a > 0, (img - (1 - a) * bg) / np.maximum(a, 1e-6), 0)
    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(out)


def round_mask(img: Image.Image) -> Image.Image:
    s = img.width * 4
    m = Image.new('L', (s, s), 0)
    ImageDraw.Draw(m).ellipse((0, 0, s - 1, s - 1), fill=255)
    out = img.convert('RGBA')
    out.putalpha(m.resize(img.size, Image.LANCZOS))
    return out


# iOS
full(1024).save(ROOT / 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')

# 安卓：48dp 老图标、108dp 自适应前景（安全区直径 66dp，留一点边按 31dp 半径收）
for name, scale in [('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)]:
    d = RES / f'mipmap-{name}'
    s48, s108 = round(48 * scale), round(108 * scale)
    full(s48).save(d / 'ic_launcher.png')
    round_mask(in_circle(s48, 0.46)).save(d / 'ic_launcher_round.png')
    ink_layer(s108, 31 / 108).save(d / 'ic_launcher_foreground.png')
(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    f'    <color name="ic_launcher_background">#{paper[0]:02X}{paper[1]:02X}{paper[2]:02X}</color>\n'
    '</resources>\n')

# 网页
full(180).save(ROOT / 'public/apple-touch-icon.png')
full(64).save(ROOT / 'public/favicon.png')

print('paper', '#%02X%02X%02X' % paper, 'ink bbox h', height, 'reach', round(reach))
