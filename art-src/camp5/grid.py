"""python grid.py <图> <左.jpg> <右.jpg>：给底图打上坐标网格（每 50 像素一条），摆房子时量位置用"""
import sys
from PIL import Image, ImageDraw, ImageFont
b = Image.open(sys.argv[1]).convert('RGB').resize((4096, 2048), Image.LANCZOS)
d = ImageDraw.Draw(b)
f = ImageFont.truetype('arial.ttf', 26)
for x in range(0, 2048, 50): d.line((2 * x, 0, 2 * x, 2048), fill=(255, 60, 60) if x % 100 == 0 else (255, 190, 190), width=2 if x % 100 == 0 else 1)
for y in range(0, 1024, 50): d.line((0, 2 * y, 4096, 2 * y), fill=(255, 60, 60) if y % 100 == 0 else (255, 190, 190), width=2 if y % 100 == 0 else 1)
for x in range(0, 2048, 100):
    for y in range(0, 1024, 100): d.text((2 * x + 3, 2 * y + 2), f'{x},{y}', fill=(0, 0, 200), font=f)
b.crop((0, 100, 2148, 2048)).save(sys.argv[2], quality=85)
b.crop((1948, 100, 4096, 2048)).save(sys.argv[3], quality=85)
