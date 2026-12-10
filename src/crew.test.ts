import { describe, expect, it } from 'vitest'
import { CAMP_LAYOUT } from './art'
import { CAMP_CREW, campCrew, crewCss, cycleMs, jitter, WORKER_META, WORKER_MOTION } from './crew'

describe('山寨小人', () => {
  it('每种小人都有动画图和节奏，节奏里用到的帧都在图里', () => {
    for (const [type, m] of Object.entries(WORKER_MOTION)) {
      const meta = WORKER_META[type]
      expect(meta, type).toBeDefined()
      const used = [...m.beats.map(([f]) => f), ...(m.rest ? [m.rest[0]] : [])]
      for (const f of used) expect(f, type).toBeLessThan(meta.frames)
    }
  })

  it('有职业的建筑按分配人数出现，最多站满该处的位置', () => {
    const spots = (layer: string) => CAMP_CREW.find((c) => c.layer === layer)!.spots.length
    const jobs = { farmer: 2, fisher: 0, woodcutter: 0, miner: 99, gatherer: 0 }
    const crew = campCrew({ jobs }, ['field1', 'lumber', 'mine', 'forge', 'hut1'])
    const count = (layer: string) => crew.filter((c) => c.key.startsWith(layer + '-')).length
    expect(count('field1')).toBe(2)
    expect(count('lumber')).toBe(0)
    expect(count('mine')).toBe(spots('mine'))
    expect(count('forge')).toBe(1)
    expect(count('hut1')).toBe(2)
  })

  it('每处小人都跟着一个真实存在的全景图层', () => {
    for (const c of CAMP_CREW) expect(CAMP_LAYOUT[c.layer], c.layer).toBeDefined()
  })

  it('同一类建筑用同一套小人，不同类的建筑不共用', () => {
    const set = (layer: string) => CAMP_CREW.filter((c) => c.layer === layer).map((c) => c.type).sort().join()
    for (const n of [2, 3, 4, 5, 6]) expect(set(`hut${n}`)).toBe(set('hut1'))
    const kinds = ['hut1', 'field1', 'lumber', 'mine', 'array', 'forge', 'kitchen', 'hall', 'gate', 'tree', 'stele']
    const used = kinds.flatMap((k) => [...new Set(CAMP_CREW.filter((c) => c.layer === k).map((c) => c.type))])
    expect(new Set(used).size).toBe(used.length)
    for (const k of kinds) expect(set(k), k).not.toBe('')
  })

  it('没建的建筑不出现小人', () => {
    expect(campCrew({ jobs: { farmer: 9, fisher: 9, woodcutter: 9, miner: 9, gatherer: 9 } }, ['pavilion'])).toEqual([])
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
    expect(jitter('hut1-sweeper-0')).toBe(jitter('hut1-sweeper-0'))
    for (const k of ['a', 'hut1-sweeper-0', 'field2-farmer-2', 'porter']) {
      expect(jitter(k)).toBeGreaterThanOrEqual(0)
      expect(jitter(k)).toBeLessThan(1)
    }
  })
})
