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
