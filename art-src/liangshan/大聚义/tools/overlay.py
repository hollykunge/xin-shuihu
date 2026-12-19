"""把 map.txt 的轮廓（红=建筑，蓝=舟船，黄=道路中线/范围）画到母版上，检查切得准不准：python3 overlay.py x0 y0 x1 y1 放大倍数 输出"""
import re, sys
from PIL import Image, ImageDraw, ImageFont
x0, y0, x1, y1, k = map(float, sys.argv[1:6])
im = Image.open(__file__.rsplit('/', 2)[0] + '/母版.png').convert('RGB').crop((int(x0), int(y0), int(x1), int(y1)))
im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
d = ImageDraw.Draw(im)
f = ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', 13)
T = lambda x, y: ((x - x0) * k, (y - y0) * k)
grp = None
for line in open(__file__.rsplit('/', 1)[0] + '/map.txt', encoding='utf8').read().strip().split('\n'):
    if line.startswith('#'):
        grp = line[1:]; continue
    name, *args = line.split(' ')
    col = {'建筑': (255, 0, 0), '舟船': (0, 90, 255), '道路': (255, 220, 0)}[grp]
    if ',' in args[0]:
        pts = [T(*map(float, p.split(','))) for p in args]
        d.polygon(pts, outline=col, width=2)
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    else:
        nums = [float(t) for t in re.findall(r'-?[\d.]+', ' '.join(args[1:]))]
        pts = [T(nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2)]
        d.line(pts, fill=col, width=2)
        cx, cy = pts[0]
    d.text((cx - 18, cy - 7), name, fill=(255, 255, 255), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
im.save(sys.argv[6])
