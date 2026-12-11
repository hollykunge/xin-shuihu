import { describe, expect, it } from 'vitest'
import { clampView, defaultView, labelZoom, zoomAt, zoomMax, ZOOM_DEFAULT } from './panzoom'

const W = 390, H = 260
const MAX = zoomMax(W, 1536)

describe('全景缩放', () => {
  it('手机上最大放到将近两倍，宽屏上也至少能放到 1.6 倍', () => {
    expect(MAX).toBeCloseTo(1.97, 2)
    expect(zoomMax(1200, 1536)).toBe(1.6)
  })

  it('倍数不会小于铺满、不会大于上限，画面拖不出画框', () => {
    expect(clampView({ k: 0.4, x: 50, y: 50 }, W, H, MAX)).toEqual({ k: 1, x: 0, y: 0 })
    const big = clampView({ k: 9, x: -9999, y: 30 }, W, H, MAX)
    expect(big.k).toBe(MAX)
    expect(big.x).toBeCloseTo(W - W * MAX)
    expect(big.y).toBe(0)
  })

  it('缩放时手指底下的那一点不动', () => {
    const v = defaultView(W, H, MAX)
    const at = (view: typeof v) => [(200 - view.x) / view.k, (130 - view.y) / view.k]
    const z = zoomAt(v, 1.8, 200, 130, W, H, MAX)
    expect(at(z)[0]).toBeCloseTo(at(v)[0])
    expect(at(z)[1]).toBeCloseTo(at(v)[1])
  })

  it('默认比铺满大一些，对准正中', () => {
    const v = defaultView(W, H, MAX)
    expect(v.k).toBe(ZOOM_DEFAULT)
    expect(v.x).toBeCloseTo((W - W * ZOOM_DEFAULT) / 2)
    expect(v.y).toBeCloseTo((H - H * ZOOM_DEFAULT) / 2)
  })

  it('地名放大到默认倍数后不再变大', () => {
    expect(labelZoom(1)).toBe(1)
    expect(labelZoom(ZOOM_DEFAULT) * ZOOM_DEFAULT).toBeCloseTo(labelZoom(1.9) * 1.9)
  })
})

import { coverWorld, elasticView, rubberBand, rubberZoom, settleView } from './panzoom'

describe('全景手感', () => {
  it('越界拖得越远越沉，但永远拉不过半个画框', () => {
    expect(rubberBand(0, W)).toBe(0)
    expect(rubberBand(50, W)).toBeLessThan(50)
    expect(rubberBand(500, W)).toBeGreaterThan(rubberBand(100, W))
    expect(rubberBand(1e6, W)).toBeLessThan(W)
    expect(rubberBand(-80, W)).toBeCloseTo(-rubberBand(80, W))
  })

  it('边界内原样显示，越界只露出一小截', () => {
    const v = defaultView(W, H, MAX)
    expect(elasticView(v, W, H, MAX)).toEqual(v)
    const pulled = elasticView({ ...v, x: 120 }, W, H, MAX)
    expect(pulled.x).toBeGreaterThan(0)
    expect(pulled.x).toBeLessThan(120)
  })

  it('捏过头只会多放大一点，松手收回上限', () => {
    expect(rubberZoom(MAX * 2, MAX)).toBeGreaterThan(MAX)
    expect(rubberZoom(MAX * 2, MAX)).toBeLessThan(MAX * 1.3)
    expect(rubberZoom(0.5, MAX)).toBeLessThan(1)
    expect(rubberZoom(0.5, MAX)).toBeGreaterThan(0.8)
    const s = settleView({ k: MAX * 2, x: -500, y: -200 }, W, H, MAX, 200, 130)
    expect(s.k).toBe(MAX)
    expect(s).toEqual(clampView(s, W, H, MAX))
  })
})

describe('竖屏全屏铺满', () => {
  const fw = 390, fh = 760
  const world = coverWorld(fw, fh, 3 / 2)
  it('按图的宽高比盖满画框：高度铺满，左右多出来', () => {
    expect(world[1]).toBe(fh)
    expect(world[0]).toBeCloseTo(1140)
  })
  it('默认不再放大，对准正中', () => {
    const v = defaultView(fw, fh, 1.6, world)
    expect(v.k).toBe(1)
    expect(v.x).toBeCloseTo((fw - world[0]) / 2)
    expect(v.y).toBeCloseTo(0)
  })
  it('左右能拖到图的两边，再远就拖不动', () => {
    expect(clampView({ k: 1, x: 100, y: 0 }, fw, fh, 1.6, world).x).toBe(0)
    expect(clampView({ k: 1, x: -5000, y: 0 }, fw, fh, 1.6, world).x).toBeCloseTo(fw - world[0])
    expect(settleView({ k: 1, x: -5000, y: 40 }, fw, fh, 1.6, fw / 2, fh / 2, world)).toEqual({ k: 1, x: fw - world[0], y: 0 })
  })
})
