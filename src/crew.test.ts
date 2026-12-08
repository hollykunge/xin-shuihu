import { describe, expect, it } from 'vitest'
import { campCrew, crewCss, cycleMs, jitter, WORKER_META, WORKER_MOTION } from './crew'

describe('坞堡小人', () => {
  it('每种小人都有动画图和节奏，节奏里用到的帧都在图里', () => {
    for (const [type, m] of Object.entries(WORKER_MOTION)) {
      const meta = WORKER_META[type]
      expect(meta, type).toBeDefined()
      const used = [...m.beats.map(([f]) => f), ...(m.rest ? [m.rest[0]] : [])]
      for (const f of used) expect(f, type).toBeLessThan(meta.frames)
    }
  })

  it('有职业的建筑按分配人数出现，同职业的田地依次填满', () => {
    const jobs = { farmer: 4, woodcutter: 0, miner: 1, gatherer: 0 }
    const crew = campCrew({ jobs }, ['field1', 'field2', 'lumber', 'mine', 'forge', 'hut1'])
    const count = (layer: string) => crew.filter((c) => c.key.startsWith(layer + '-')).length
    expect(count('field1')).toBe(3)
    expect(count('field2')).toBe(1)
    expect(count('lumber')).toBe(0)
    expect(count('mine')).toBe(1)
    expect(count('forge')).toBe(1)
    expect(count('hut1')).toBe(1)
  })

  it('没建的建筑不出现小人', () => {
    expect(campCrew({ jobs: { farmer: 9, woodcutter: 9, miner: 9, gatherer: 9 } }, ['front'])).toEqual([])
  })

  it('关键帧覆盖整个循环，砸中时有一沉', () => {
    const css = crewCss()
    for (const type of Object.keys(WORKER_MOTION)) expect(css).toContain(`@keyframes crew-f-${type}{`)
    expect(css).toContain('@keyframes crew-s-farmer{')
    expect(css).not.toContain('@keyframes crew-s-guard{')
    const m = WORKER_MOTION.farmer
    expect(cycleMs("farmer")).toBe(m.beats.reduce((t, [, ms]) => t + ms, 0) * (m.reps ?? 1) + (m.rest?.[1] ?? 0))
  })

  it('同一个人的随机数固定且在 0~1 之间', () => {
    expect(jitter('hut1-0')).toBe(jitter('hut1-0'))
    for (const k of ['a', 'hut1-0', 'field2-2', 'porter']) {
      expect(jitter(k)).toBeGreaterThanOrEqual(0)
      expect(jitter(k)).toBeLessThan(1)
    }
  })
})
