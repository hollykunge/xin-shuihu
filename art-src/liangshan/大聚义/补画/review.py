"""把每样的原处和两版补画并排拼成一张小样：python3 review.py 输出.png"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
HERE = Path(__file__).resolve().parent
items = json.loads((HERE / 'items.json').read_text())
rows = []
for k, it in items.items():
    X0, Y0 = it['origin']; x0, y0, x1, y1 = it['box']
    pad = 30
    box = [(x0 - X0 - pad) / 300, (y0 - Y0 - pad) / 225, (x1 - X0 + pad) / 300, (y1 - Y0 + pad) / 225]
    tiles = []
    for f in ['crop.png', 'gen1.png', 'gen2.png']:
        p = HERE / k / f
        if not p.exists():
            tiles.append(Image.new('RGB', (240, 180), 'gray')); continue
        im = Image.open(p).convert('RGB')
        c = im.crop([int(box[0] * im.width), int(box[1] * im.height), int(box[2] * im.width), int(box[3] * im.height)])
        tiles.append(c.resize((240, int(240 * c.height / c.width)), Image.LANCZOS))
    h = max(t.height for t in tiles)
    row = Image.new('RGB', (740, h + 16), 'black')
    ImageDraw.Draw(row).text((4, 2), k, fill='yellow')
    for i, t in enumerate(tiles):
        row.paste(t, (i * 250, 16))
    rows.append(row)
out = Image.new('RGB', (740, sum(r.height for r in rows)), 'black')
y = 0
for r in rows:
    out.paste(r, (0, y)); y += r.height
out.save(sys.argv[1])
