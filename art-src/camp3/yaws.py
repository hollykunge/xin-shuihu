"""每块地上的房子朝哪边转多少度（0 = 正对镜头，正数 = 从天上看逆时针）。

山是鼓出来的，房子顺着坡朝外开门：在山左边的朝左前，在右边的朝右前，离中线越远转得越多；
再按地名加一点固定的零头，免得同一排房子转得一模一样。聚义厅、寨门坐正不转。
"""
import os
import re
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'camp2'))
from plan import BOX  # noqa: E402

W = 1536
SIGN = 1  # 正数朝画面右边
STRAIGHT = ('hall', 'gate')
GENTLE = ('pass', 'stockade', 'naval', 'shipyard')  # 跨在路上、靠在水边的，只微微偏一点
FIXED = {}  # 个别想单独定的：{'forge': -25}


def model_of(spot):
    return re.sub(r'\d$', '', spot)


def yaw_of(spot):
    if spot in FIXED:
        return FIXED[spot]
    if spot in STRAIGHT or spot not in BOX:
        return 0
    x0, _, x1, _ = BOX[spot]
    side = ((x0 + x1) / 2 - W / 2) / (W / 2)
    jitter = (zlib.crc32(spot.encode()) % 21) - 10
    y = side * 24 + jitter * 1.4
    if abs(y) < 12:  # 转得太少等于没转，至少偏出一个看得见的角度
        y = (12 + abs(jitter) * 0.6) * (1 if (y or jitter or 1) > 0 else -1)
    if model_of(spot) in GENTLE:
        y *= 0.4
    return int(round(max(-34, min(34, y)) / 2) * 2) * SIGN


def sprite_name(spot):
    y = yaw_of(spot)
    return model_of(spot) + (f'@{y}' if y else '')
