"""拼图对比，方便检查。
python review.py <sheet.png> key ...          左：参考图 refs/<key>.png，右：新图 out/<key>.png
python review.py <sheet.png> --files 路径 ...  任意几张图按原比例两列排开，每张下面标文件名（比较全景候选用）
python review.py <sheet.png> --solo key ...   只看新图：深底、浅底各一格，外加 40 像素小样，检查透明底、文字和小尺寸可读性
"""
import sys
from PIL import Image, ImageDraw

C = 300


def cell(im, bg):
    im = im.copy(); im.thumbnail((C, C))
    c = Image.new('RGBA', (C, C), bg); c.alpha_composite(im, ((C - im.width) // 2, (C - im.height) // 2))
    return c


if sys.argv[2] == '--files':
    import os
    paths = sys.argv[3:]
    W = 960
    ims = [Image.open(p).convert('RGB') for p in paths]
    ims = [im.resize((W, round(im.height * W / im.width)), Image.LANCZOS) for im in ims]
    H = max(im.height for im in ims)
    cols = 2; rows = (len(ims) + 1) // 2
    sheet = Image.new('RGB', (cols * W + 10, rows * (H + 30)), (0, 0, 0))
    d = ImageDraw.Draw(sheet)
    for i, (p, im) in enumerate(zip(paths, ims)):
        x = (i % cols) * (W + 10); y = (i // cols) * (H + 30)
        sheet.paste(im, (x, y)); d.text((x + 6, y + H + 6), os.path.basename(p), fill=(255, 255, 0))
    sheet.save(sys.argv[1], quality=85)
    sys.exit()

if sys.argv[2] == '--solo':
    keys = sys.argv[3:]
    sheet = Image.new('RGB', (2 * C + 120, len(keys) * (C + 16)), (0, 0, 0))
    d = ImageDraw.Draw(sheet)
    for i, k in enumerate(keys):
        im = Image.open(f'out/{k}.png').convert('RGBA')
        a = im.getchannel('A').getextrema()
        print(k, im.size, im.mode, 'alpha', a)
        y = i * (C + 16)
        sheet.paste(cell(im, (40, 38, 34, 255)).convert('RGB'), (0, y))
        sheet.paste(cell(im, (236, 223, 195, 255)).convert('RGB'), (C, y))
        for j, (s, bg) in enumerate(((40, (40, 38, 34, 255)), (26, (236, 223, 195, 255)), (17, (236, 223, 195, 255)))):
            t = im.copy(); t.thumbnail((s, s), Image.LANCZOS)
            c = Image.new('RGBA', (48, 48), bg); c.alpha_composite(t, ((48 - t.width) // 2, (48 - t.height) // 2))
            sheet.paste(c.convert('RGB'), (2 * C + 10 + (j % 2) * 54, y + (j // 2) * 54))
        d.text((4, y + C + 2), k, fill=(255, 255, 0))
    sheet.save(sys.argv[1])
    sys.exit()

keys = sys.argv[2:]
rows = []
for k in keys:
    pair = []
    for p in (f'refs/{k}.png', f'out/{k}.png'):
        im = Image.open(p).convert('RGBA')
        print(k, p, im.size, im.mode)
        pair.append(cell(im, (40, 38, 34, 255)))
    rows.append(pair)
cols = 2 * min(len(rows), 3)
nr = (len(rows) + 2) // 3
sheet = Image.new('RGB', (cols * C + 10 * len(rows), nr * (C + 16)), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, (a, b) in enumerate(rows):
    x = (i % 3) * (2 * C + 10); y = (i // 3) * (C + 16)
    sheet.paste(a.convert('RGB'), (x, y)); sheet.paste(b.convert('RGB'), (x + C, y)); d.text((x + 4, y + C + 2), keys[i], fill=(255, 255, 0))
sheet.save(sys.argv[1])
