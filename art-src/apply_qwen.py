"""把 qwen_gen.py 出的 out/qwen/<key>.png 导出成游戏用的 webp，写进 src/assets/<key>.webp。

- fb-*（好汉全身像，朝右）、sg-*（敌人，朝左）：裁掉透明空白，缩到高 640（战斗里最高也就一两百像素，够 3 倍屏用）；画反了朝向的列在 FLIP 里，导出时左右翻过来，
  游戏里不用再翻（art.tsx 的 SPRITES 不再有 flip）；
- bg-*：战斗背景，裁成 16:9、1536×864，不透明；
- ui3-chief：寨主像，方图 512×512，不透明。
用法: python apply_qwen.py [key 或前缀* ...]   不写就导出 out/qwen 里的全部。
检查: python apply_qwen.py --sheet <拼图.png> [key ...]  把导出结果按游戏朝向排成一张图（深底），方便挑出要翻转、要重画的。
"""
import fnmatch
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'out', 'qwen')
ASSETS = os.path.join(os.path.dirname(HERE), 'src', 'assets')

# 出图后人物脸朝向画反了的（好汉该朝右、敌人该朝左），导出时翻过来
FLIP = {
    'fb-linchong',
    'sg-ghost',  # 朝右拉弓
}


def trim(im):
    a = im.getchannel('A').point(lambda v: 255 if v > 16 else 0)
    return im.crop(a.getbbox())


def export(key):
    im = Image.open(os.path.join(SRC, key + '.png'))
    if key.startswith(('fb-', 'sg-')):
        im = trim(im.convert('RGBA'))
        if key in FLIP:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if im.height > 640:
            im = im.resize((round(im.width * 640 / im.height), 640), Image.LANCZOS)
    elif key.startswith('bg-'):
        im = im.convert('RGB')
        w, h = im.size
        ch = round(w * 9 / 16)
        if ch <= h:
            im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
        im = im.resize((1536, 864), Image.LANCZOS)
    elif key == 'ui3-chief':
        im = im.convert('RGB').resize((512, 512), Image.LANCZOS)
    else:
        raise SystemExit(f'不认识的 key: {key}')
    dst = os.path.join(ASSETS, key + '.webp')
    im.save(dst, 'WEBP', quality=82, method=6, alpha_quality=85)
    print(f'{key:22s} {im.width}x{im.height} {os.path.getsize(dst) // 1024}KB')


def sheet(out, keys):
    cw, chh, cols = 200, 300, 10
    rows = (len(keys) + cols - 1) // cols
    W = Image.new('RGB', (cw * cols, (chh + 20) * rows), (28, 36, 54))
    d = ImageDraw.Draw(W)
    for i, k in enumerate(keys):
        im = Image.open(os.path.join(ASSETS, k + '.webp')).convert('RGBA')
        im.thumbnail((cw - 10, chh - 10))
        x, y = (i % cols) * cw, (i // cols) * (chh + 20)
        W.paste(im, (x + (cw - im.width) // 2, y + chh - im.height), im)
        d.text((x + 4, y + chh + 2), k, fill=(230, 220, 190))
    W.save(out)


def main():
    args = sys.argv[1:]
    out = None
    if args[:1] == ['--sheet']:
        out, args = args[1], args[2:]
    keys = sorted(f[:-4] for f in os.listdir(SRC) if f.endswith('.png'))
    if args:
        keys = [k for k in keys if any(fnmatch.fnmatch(k, p) for p in args)]
    if out:
        sheet(out, keys)
        return
    for k in keys:
        export(k)


if __name__ == '__main__':
    main()
