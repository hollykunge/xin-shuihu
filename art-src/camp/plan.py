"""New camp layout plan (percent of a 1536x1024 3:2 canvas) and a blocking schematic for Codex.

Layout follows a Han-era fortified manor (坞堡): square rammed-earth enclosure, corner watchtowers,
gate tower centred in the south wall, a central north-south axis gate -> square (lamp) -> main hall,
kitchen beside/behind the hall, dwellings in rows along the east and west walls, workshop and market
near the gate, fields / lumber / mine outside the walls.
"""
from PIL import Image, ImageDraw

W, H = 1536, 1024
# id: (x0, y0, x1, y1) in percent; drawn as blocks
PLAN = {
    'hall': (40, 19, 60, 35),
    'kitchen': (66, 19, 76, 29),
    'hut1': (16.5, 21, 23.5, 29), 'hut3': (16.5, 33, 23.5, 41), 'hut5': (16.5, 45, 23.5, 53),
    'hut2': (76.5, 33, 83.5, 41), 'hut4': (76.5, 45, 83.5, 53), 'hut6': (76.5, 57, 83.5, 65),
    'forge': (17, 63, 28, 75),
    'array': (61, 65, 73, 76),
    'tree': (43, 48, 47.5, 57),
    'stele': (54.5, 63, 57, 70),
    'gate': (43, 77, 57, 92),
    'lumber': (0.5, 17, 10.5, 33),
    'mine': (89.5, 18, 99.5, 34),
    'field1': (0.5, 40, 10.5, 58),
    'field3': (0.5, 62, 10.5, 80),
    'field2': (89.5, 42, 99.5, 60),
}
WALL = (12, 15, 88, 86)  # enclosure x0, y0, x1, y1
GATE_GAP = (45, 55)


def px(r):
    x0, y0, x1, y1 = r
    return (round(x0 * W / 100), round(y0 * H / 100), round(x1 * W / 100), round(y1 * H / 100))


if __name__ == '__main__':
    im = Image.new('RGB', (W, H), (88, 110, 60))
    d = ImageDraw.Draw(im)
    d.rectangle(px((0, 0, 100, 12)), fill=(110, 105, 100))          # distant hills
    d.rectangle(px((0, 10, 12, 40)), fill=(50, 80, 40))             # west woods
    d.rectangle(px((88, 10, 100, 40)), fill=(120, 115, 108))        # east rocky hill
    x0, y0, x1, y1 = px(WALL)
    d.rectangle((x0, y0, x1, y1), fill=(196, 160, 100))             # courtyard (rammed earth)
    d.rectangle(px((48, 36, 52, 100)), fill=(170, 135, 85))         # central road
    d.ellipse(px((44, 50, 56, 64)), fill=(175, 140, 90))            # central square
    t = 22
    for seg in [(x0, y0, x1, y0 + t), (x0, y0, x0 + t, y1), (x1 - t, y0, x1, y1),
                (x0, y1 - t, round(GATE_GAP[0] * W / 100), y1), (round(GATE_GAP[1] * W / 100), y1 - t, x1, y1)]:
        d.rectangle(seg, fill=(150, 120, 80), outline=(90, 70, 45), width=3)  # walls
    for cx, cy in [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]:
        d.rectangle((cx - 45, cy - 55, cx + 45, cy + 35), fill=(120, 95, 65), outline=(60, 45, 30), width=3)  # corner towers
    colors = {'hall': (140, 40, 40), 'kitchen': (150, 90, 50), 'forge': (60, 60, 70), 'array': (190, 170, 120),
              'gate': (130, 50, 40), 'lumber': (120, 80, 40), 'mine': (70, 70, 70), 'tree': (230, 150, 170),
              'stele': (200, 200, 200)}
    for k, r in PLAN.items():
        a, b, c, e = px(r)
        if k.startswith('field'):
            d.rectangle((a, b, c, e), fill=(110, 140, 60), outline=(90, 70, 40), width=4)
            for yy in range(b + 12, e, 18):
                d.line((a + 6, yy, c - 6, yy), fill=(80, 110, 45), width=3)
        elif k.startswith('hut'):
            d.rectangle((a, b, c, e), fill=(200, 175, 110), outline=(80, 60, 35), width=3)
            d.rectangle((a, b, c, b + (e - b) * 0.55), fill=(170, 145, 80))  # thatched roof
        elif k == 'tree':
            d.ellipse((a, b, c, e - 10), fill=colors[k])
        else:
            d.rectangle((a, b, c, e), fill=colors[k], outline=(40, 30, 20), width=3)
            d.rectangle((a, b, c, b + (e - b) * 0.5), fill=tuple(max(0, v - 50) for v in colors[k]))  # roof
    lx, ly = round(0.50 * W), round(0.57 * H)
    d.ellipse((lx - 8, ly - 8, lx + 8, ly + 8), fill=(255, 220, 140))  # lamp post
    im.save('plan.png')
    print('ok')
