"""python sheet.py <out.jpg> [key ...]：把建筑小图铺在宣纸色上拼成一张看"""
import os, sys
from PIL import Image, ImageDraw
from items import ITEMS
H = os.path.dirname(os.path.abspath(__file__))
ks = sys.argv[2:] or [k for k in ITEMS if k.startswith('b-')]
ks = [k for k in ks if os.path.exists(f'{H}/out/{k}.png')]
n, c = 6, 300
o = Image.new('RGB', (n * c, -(-len(ks) // n) * c), (240, 230, 208)); d = ImageDraw.Draw(o)
for i, k in enumerate(ks):
    a = Image.open(f'{H}/out/{k}.png').convert('RGBA'); a.thumbnail((c - 10, c - 24))
    x, y = i % n * c, i // n * c
    o.paste(a, (x + 5, y + 20), a); d.text((x + 6, y + 4), k, fill=(160, 0, 0))
o.save(sys.argv[1])
