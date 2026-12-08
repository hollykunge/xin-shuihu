"""Check 8-frame sheets: real transparency, and a montage on the camp ground colour for eyeballing."""
import os, sys
from PIL import Image
import numpy as np
H = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(H, 'review'), exist_ok=True)
for n in sorted(os.listdir(os.path.join(H, 'out8'))):
    if not n.endswith('.png'): continue
    im = Image.open(os.path.join(H, 'out8', n)).convert('RGBA'); a = np.array(im)[..., 3]
    opaque = (a == 255).mean()
    print(f'{n:16s} {im.size} opaque={opaque:.3f}', 'BAD-BACKGROUND' if opaque > 0.12 else 'ok')
    bg = Image.new('RGBA', im.size, (150, 120, 85, 255)); bg.alpha_composite(im)
    bg.convert('RGB').resize((im.width // 2, im.height // 2)).save(os.path.join(H, 'review', n[:-4] + '.jpg'), quality=85)
