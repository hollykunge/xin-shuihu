"""Side-by-side sheet: reference (left) vs new (right) for given keys, on dark bg."""
import sys
from PIL import Image, ImageDraw
keys = sys.argv[2:]
C = 300
rows = []
for k in keys:
    pair = []
    for p in (f'refs/{k}.png', f'out/{k}.png'):
        im = Image.open(p).convert('RGBA')
        print(k, p, im.size, im.mode)
        im.thumbnail((C, C))
        bg = Image.new('RGBA', (C, C), (40, 38, 34, 255)); bg.alpha_composite(im, ((C - im.width) // 2, (C - im.height) // 2))
        pair.append(bg)
    rows.append(pair)
cols = 2 * min(len(rows), 3)
nr = (len(rows) + 2) // 3
sheet = Image.new('RGB', (cols * C + 10 * len(rows), nr * (C + 16)), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, (a, b) in enumerate(rows):
    x = (i % 3) * (2 * C + 10); y = (i // 3) * (C + 16)
    sheet.paste(a.convert('RGB'), (x, y)); sheet.paste(b.convert('RGB'), (x + C, y)); d.text((x + 4, y + C + 2), keys[i], fill=(255, 255, 0))
sheet.save(sys.argv[1])
