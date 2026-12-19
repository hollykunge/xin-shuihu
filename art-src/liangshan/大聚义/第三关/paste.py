"""第三关：Codex 在 crop.png 上补画（gen2.png），只把变动的那一小块贴回原图，其余像素原封不动，存成 ../母版.png"""
from PIL import Image, ImageFilter
import numpy as np
X0, Y0 = 540, 520
orig = Image.open('../原图.png').convert('RGB')
o = np.asarray(orig.crop((X0, Y0, X0 + 400, Y0 + 300)), float)
gen = Image.open('gen2.png').convert('RGB').resize((400, 300), Image.LANCZOS)
d = np.abs(o - np.asarray(gen, float)).mean(2)
d = np.asarray(Image.fromarray(d.astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), float)
core = Image.fromarray(((d > 25) * 255).astype(np.uint8))
# 只认补画处那一块（防止别处零星的差异被贴回去）
box = np.zeros((300, 400), np.uint8); box[95:195, 80:190] = 255
core = Image.fromarray(np.minimum(np.asarray(core), box))
mask = core.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(3))
patch = Image.composite(gen, orig.crop((X0, Y0, X0 + 400, Y0 + 300)), mask)
out = orig.copy(); out.paste(patch, (X0, Y0))
out.save('../母版.png')
mask.save('mask.png')
a, b = np.asarray(orig, int), np.asarray(out, int)
ch = (a != b).any(2); ys, xs = np.nonzero(ch)
print(f'母版 {out.size}，改动 {ch.sum()} 个像素，范围 x {xs.min()}-{xs.max()} y {ys.min()}-{ys.max()}')
