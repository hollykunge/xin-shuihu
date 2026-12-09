import { expect, it } from 'vitest'
import { runBot } from './bot'

// 机器人按"认真玩的普通玩家"策略从零打到通关。改了数值后跑这个测试，
// 就能知道整体节奏有没有被改坏。失败信息里会打印完整的里程碑时间表。
it('从零到通关的节奏在预期范围内', () => {
  const r = runBot(1, 8 * 3600)
  const min = (name: string) => (r.milestones[name] ?? Infinity) / 60
  const report = Object.entries(r.milestones).map(([k, v]) => `${k} ${(v / 60).toFixed(1)} 分`).join('\n')

  expect(r.finished, report).toBe(true)
  // 开局要快：十来分钟内能出门打第一仗
  expect(min('山门'), report).toBeGreaterThan(6)
  expect(min('山门'), report).toBeLessThan(20)
  // 三张图依次打通，每一段都要花时间发育，不能一口气推平
  expect(min('打通桃花山'), report).toBeLessThan(40)
  expect(min('打通高唐州') - min('打通桃花山'), report).toBeGreaterThan(10)
  expect(min('打通祝家庄') - min('打通高唐州'), report).toBeGreaterThan(30)
  // 两次升座都发生在对应首领之前（名位是过关的必要条件）
  expect(min('首次升座至名位1'), report).toBeLessThan(min('打通高唐州'))
  expect(min('首次升座至名位2'), report).toBeLessThan(min('打通祝家庄'))
  // 总时长：最优打法 1~4 小时
  expect(min('打通祝家庄'), report).toBeGreaterThan(60)
  expect(min('打通祝家庄'), report).toBeLessThan(240)
})
