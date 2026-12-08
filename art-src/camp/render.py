import json, sys
import numpy as np
from PIL import Image
D = sys.argv[1]
ORDER = ['lumber','mine','hut3','hut4','hut1','hut2','hall','hut5','hut6','field2','field1','array','tree','kitchen','forge','stele','front','gate','field3']
lay = json.load(open(f'{D}/layers.json'))
def render(ids, out):
    W, H = 1536, 1024
    sc = Image.open(f'{D}/base.webp').convert('RGBA').resize((W, H))
    for k in ORDER:
        if k not in ids: continue
        x, y, w = lay[k]; im = Image.open(f'{D}/{k}.webp').convert('RGBA')
        pw = round(W*w/100); im = im.resize((pw, round(im.height*pw/im.width)), Image.LANCZOS)
        sc.alpha_composite(im, (round(W*x/100), round(H*y/100)))
    sc.convert('RGB').save(out); return sc
f = render(ORDER, 'r_full.png')
d = np.abs(np.asarray(f.convert('RGB')).astype(int) - np.asarray(Image.open('full.png').convert('RGB')).astype(int)).sum(2)
print('max diff vs painting', d.max(), 'mean', round(d.mean(), 2))
render(['front','hut1','hut2','field1'], 'r_early.png')
render(['front','hut1','hut2','hut3','hut4','field1','lumber','kitchen','mine','array'], 'r_mid.png')
a=Image.open('r_early.png'); b=Image.open('r_mid.png')
s=Image.new('RGB',(1536,2058),(0,0,0)); s.paste(a,(0,0)); s.paste(b,(0,1034)); s.resize((1152,1544)).save('r_states.png')
