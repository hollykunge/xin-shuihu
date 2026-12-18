import { describe, expect, it } from 'vitest'
import { BOWL, DIE, FPS, simulate, upFace } from './physics'

describe('骰子在碗里滚', () => {
  it('掷下去能停稳：三颗都平放在碗底，没蹦出去；算得够快', () => {
    let worst = 0
    let total = 0
    for (let seed = 1; seed <= 24; seed++) {
      const t0 = performance.now()
      const t = simulate(seed)
      const ms = performance.now() - t0
      worst = Math.max(worst, ms)
      total += t.frames.length
      const end = t.frames[t.frames.length - 1]
      for (const d of end) {
        expect(upFace(d.q).flat).toBeGreaterThan(0.999)
        expect(Math.hypot(d.p[0], d.p[2])).toBeLessThan(BOWL.floorR + 0.51)
        expect(d.p[1]).toBeCloseTo(BOWL.floorY + DIE, 3)
      }
      // 停下来的面和记下来的一致
      end.forEach((d, i) => expect(upFace(d.q).face).toBe(t.up[i]))
      expect(t.hits.length).toBeGreaterThan(2)
    }
    console.log(`最慢一次 ${worst.toFixed(0)}ms，平均 ${(total / 24 / FPS).toFixed(2)} 秒`)
    expect(worst).toBeLessThan(1500)
  })
})
