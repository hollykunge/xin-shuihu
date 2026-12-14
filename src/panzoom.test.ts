import { describe, expect, it } from 'vitest'
import {
  axisRange, clampView, coverWorld, defaultView, elasticView, fitWorld, focusView, labelZoom, rubberBand, rubberZoom, settleView, zoomAt, zoomMax, ZOOM_DEFAULT,
} from './panzoom'

const W = 390, H = 260
const MAX = zoomMax(W, 1536)

describe('全景缩放', () => {
  it('最大倍数：图上一个像素占一个半屏幕点为止，至少也能放到 2.5 倍', () => {
    expect(zoomMax(375, 2048)).toBeCloseTo(3.64, 2)
    expect(zoomMax(1200, 2048)).toBe(2.5)
  })

  it('倍数不会小于装下整张、不会大于上限，画面拖不出画框', () => {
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

  it('默认倍数，对准正中', () => {
    const v = defaultView(W, H, MAX)
    expect(v.k).toBe(ZOOM_DEFAULT)
    expect(v.x).toBeCloseTo((W - W * ZOOM_DEFAULT) / 2)
    expect(v.y).toBeCloseTo((H - H * ZOOM_DEFAULT) / 2)
  })

  it('地名拉近拉远在屏幕上都一样大', () => {
    expect(labelZoom(1)).toBe(1)
    expect(labelZoom(2.4) * 2.4).toBeCloseTo(1)
  })
})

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

describe('竖屏：整张图装进画框，上下留雾', () => {
  const fw = 375, fh = 480
  const world = fitWorld(fw, fh, 2)
  const max = zoomMax(world[0], 2048)
  it('宽度撑满，高度按 2:1 算', () => {
    expect(world).toEqual([375, 187.5])
    expect(coverWorld(fw, fh, 2)).toEqual([960, 480])
  })
  it('图比画框矮时钉在正中，竖着拽一下会弹回来', () => {
    expect(axisRange(fh, 200)).toEqual([140, 140])
    expect(axisRange(fh, 600)).toEqual([-120, 0])
    const v = defaultView(fw, fh, max, world)
    expect(v.y).toBeCloseTo((fh - world[1] * v.k) / 2)
    expect(settleView({ ...v, y: v.y + 80 }, fw, fh, max, fw / 2, fh / 2, world).y).toBeCloseTo(v.y)
  })
  it('点中一处：拉近并把它摇到取景框正中，边上的地方停在最近处', () => {
    const v = defaultView(fw, fh, max, world)
    const f = focusView(v, 0.5, 0.5, 2.2, fw, fh, max, world)
    expect(f.k).toBe(2.2)
    expect(f.x + 0.5 * world[0] * f.k).toBeCloseTo(fw / 2)
    expect(f.y + 0.5 * world[1] * f.k).toBeCloseTo(fh / 2)
    const edge = focusView(v, 0.02, 0.5, 2.2, fw, fh, max, world)
    expect(edge.x).toBe(0)
    // 已经拉得比 2.2 倍还近，就不往回拉
    expect(focusView({ ...v, k: 3 }, 0.5, 0.5, 2.2, fw, fh, max, world).k).toBe(3)
  })
})

describe('出血：怎么拽都露不出图外面的底色', () => {
  const W = 390, H = 260, B = 0.07
  const world = [W * (1 + 2 * B) * 1.5, H * (1 + 2 * B), B] as const
  it('平时停在出血里面，拖过头会弹，但拉到图边为止', () => {
    const rest = clampView({ k: 1, x: 999, y: 999 }, W, H, 4, world)
    expect(rest.x).toBeCloseTo(-W * B)
    expect(rest.y).toBeCloseTo(-H * B)
    for (const d of [5, 50, 500, 5000]) {
      const v = elasticView({ k: 1, x: rest.x + d, y: rest.y + d }, W, H, 4, W / 2, H / 2, world)
      expect(v.x).toBeGreaterThan(rest.x)
      expect(v.x).toBeLessThan(0)
      expect(v.y).toBeLessThan(0)
      const far = elasticView({ k: 1, x: -99999, y: -99999 }, W, H, 4, W / 2, H / 2, world)
      expect(far.x + world[0] * far.k).toBeGreaterThan(W)
      expect(far.y + world[1] * far.k).toBeGreaterThan(H)
    }
  })
  it('捏小过头也盖满画框', () => {
    const v = elasticView({ k: 0.3, x: 0, y: 0 }, W, H, 4, W / 2, H / 2, world)
    expect(world[0] * v.k).toBeGreaterThanOrEqual(W - 1e-6)
    expect(world[1] * v.k).toBeGreaterThanOrEqual(H - 1e-6)
    expect(v.x).toBeLessThanOrEqual(0)
    expect(v.y).toBeLessThanOrEqual(0)
  })
})
