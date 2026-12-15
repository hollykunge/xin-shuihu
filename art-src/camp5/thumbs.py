"""把同一套建筑小图导出成营造页、说明卡用的 src/assets/bd-<建筑>.webp（宽 512，透明底），和全景上的房子是同一座。
用法: python thumbs.py
"""
import os

from PIL import Image

from build import sprite

SRC = {'field': 'field1', 'innE': 'inn', 'innN': 'inn', 'innW': 'inn'}
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'assets')


def main():
    for f in sorted(os.listdir(ASSETS)):
        if f.startswith('bd-') and f.endswith('.webp'):
            k = f[3:-5]
            sp = sprite(SRC.get(k, k))
            s = min(512 / sp.width, 512 / sp.height)
            sp.resize((round(sp.width * s), round(sp.height * s)), Image.LANCZOS).save(os.path.join(ASSETS, f), 'WEBP', quality=88, method=6, alpha_quality=95)
            print(k, end=' ')
    sp = sprite('stele')
    sp.resize((round(640 * sp.width / sp.height), 640), Image.LANCZOS).save(os.path.join(ASSETS, 'ic-stele.webp'), 'WEBP', quality=88, method=6)


if __name__ == '__main__':
    main()
