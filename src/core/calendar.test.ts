import { describe, expect, it } from 'vitest'
import { calendar, darkness, DAY_SECONDS, SEASON_DAYS } from './calendar'

describe('时辰与季节', () => {
  it('开局是夏天的白天', () => {
    const c = calendar(0)
    expect(c.season).toBe('summer')
    expect(c.shichen).toBe('辰时')
    expect(c.dark).toBe(0)
  })

  it('一昼夜里有白天、有黑夜，黄昏和黎明是渐变的', () => {
    expect(darkness(12)).toBe(0)
    expect(darkness(23)).toBe(1)
    expect(darkness(2)).toBe(1)
    expect(darkness(18)).toBeGreaterThan(0)
    expect(darkness(18)).toBeLessThan(1)
    expect(darkness(6)).toBeGreaterThan(0)
    expect(darkness(6)).toBeLessThan(1)
    expect(calendar(DAY_SECONDS * (15 / 24)).shichen).toBe('子时') // 辰时过 15 个钟点是夜里 11 点
  })

  it('夏秋冬春依次轮转，一年后回到夏天', () => {
    const season = (n: number) => calendar(n * SEASON_DAYS * DAY_SECONDS + 1).season
    expect([0, 1, 2, 3, 4].map(season)).toEqual(['summer', 'autumn', 'winter', 'spring', 'summer'])
    expect(calendar(SEASON_DAYS * DAY_SECONDS - DAY_SECONDS / 2).seasonDay).toBe(SEASON_DAYS)
  })
})
