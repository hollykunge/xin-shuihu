import { describe, expect, it } from 'vitest'
import { calendar, darkness, DAY_SECONDS, dayName, eraYear, monthLabel, SEASON_DAYS } from './calendar'

describe('时辰与季节', () => {
  it('开局是秋天七月初一的白天', () => {
    const c = calendar(0)
    expect(c.season).toBe('autumn')
    expect([c.monthName, c.monthDay, c.year]).toEqual(['七月', 1, '政和五年'])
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

  it('一季三个月，一年是现实里的一整天', () => {
    expect(SEASON_DAYS * DAY_SECONDS * 4).toBe(24 * 3600)
    expect(calendar(30 * DAY_SECONDS).monthName).toBe('八月')
    expect(calendar(60 * DAY_SECONDS).monthName).toBe('九月')
    expect(calendar(90 * DAY_SECONDS).monthName).toBe('十月')
    expect(calendar(150 * DAY_SECONDS).monthName).toBe('腊月')
    expect(calendar(180 * DAY_SECONDS).monthName).toBe('正月')
  })

  it('秋冬春夏依次轮转，一年后回到秋天', () => {
    const season = (n: number) => calendar(n * SEASON_DAYS * DAY_SECONDS + 1).season
    expect([0, 1, 2, 3, 4].map(season)).toEqual(['autumn', 'winter', 'spring', 'summer', 'autumn'])
    expect(calendar(SEASON_DAYS * DAY_SECONDS - DAY_SECONDS / 2).seasonDay).toBe(SEASON_DAYS)
  })

  it('算得出离这一季过完还有多久', () => {
    const left = calendar(0).seasonLeft
    expect(left).toBeGreaterThan(SEASON_DAYS * DAY_SECONDS - DAY_SECONDS)
    expect(left).toBeLessThanOrEqual(SEASON_DAYS * DAY_SECONDS)
    expect(calendar(left + 1).season).toBe('winter')
    expect(calendar(left - 1).season).toBe('autumn')
  })

  it('季节连着月份写，冬月不叠字', () => {
    expect(monthLabel(calendar(0))).toBe('秋七月')
    expect(monthLabel(calendar(120 * DAY_SECONDS))).toBe('冬月')
    expect(monthLabel(calendar(150 * DAY_SECONDS))).toBe('冬腊月')
  })

  it('日子写成初一、十五、廿三', () => {
    expect([1, 10, 15, 20, 23, 30].map(dayName)).toEqual(['初一', '初十', '十五', '二十', '廿三', '三十'])
  })

  it('年份用宋朝年号，开春过年，到年头改元', () => {
    const year = (n: number) => calendar(n * SEASON_DAYS * DAY_SECONDS + 1).year
    // 政和五年秋、冬，开春是政和六年
    expect([0, 1, 2, 5, 6].map(year)).toEqual(['政和五年', '政和五年', '政和六年', '政和六年', '政和七年'])
    expect(eraYear(1118)).toBe('政和八年')
    expect(eraYear(1119)).toBe('宣和元年')
    expect(eraYear(1125)).toBe('宣和七年')
    expect(eraYear(1126)).toBe('靖康元年')
    expect(eraYear(1127)).toBe('建炎元年')
    expect(eraYear(1142)).toBe('绍兴十二年')
    expect(eraYear(1160)).toBe('绍兴三十年')
  })

  it('照这个历法，大约第 252 个小时进靖康元年', () => {
    const h = (n: number) => calendar(n * 3600).year
    expect(h(251)).toBe('宣和七年')
    expect(h(253)).toBe('靖康元年')
  })
})
