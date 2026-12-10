// 游戏里的时辰与季节：只由存档里流逝的秒数推出来，不另存状态。
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

/** 游戏里一昼夜有多少秒（现实时间） */
export const DAY_SECONDS = 240
/** 一季有多少天 */
export const SEASON_DAYS = 6
/** 开局是夏天的辰时（上午八点），之后秋、冬、春依次轮转 */
const START_HOUR = 8
const START_SEASON = 1

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const SEASON_NAME: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

export interface Calendar {
  /** 从开局算起第几天（从 0 起） */
  day: number
  /** 一天里的钟点，0~24 */
  hour: number
  season: Season
  /** 这一季的第几天（从 1 起） */
  seasonDay: number
  /** 时辰名，如"午时" */
  shichen: string
  /** 天有多黑：0 是白天，1 是深夜，黎明和黄昏在两者之间 */
  dark: number
}

/** 天黑的程度：酉时起渐暗，戌时到寅时全黑，卯时前后渐亮 */
export function darkness(hour: number): number {
  const ramp = (from: number, to: number) => Math.min(1, Math.max(0, (hour - from) / (to - from)))
  if (hour >= 17) return ramp(17, 19.5)
  if (hour < 7) return 1 - ramp(4.5, 7)
  return 0
}

export function calendar(time: number): Calendar {
  const days = Math.max(0, time) / DAY_SECONDS + START_HOUR / 24
  const day = Math.floor(days)
  const hour = (days - day) * 24
  return {
    day,
    hour,
    season: SEASONS[(Math.floor(day / SEASON_DAYS) + START_SEASON) % 4],
    seasonDay: (day % SEASON_DAYS) + 1,
    shichen: `${SHICHEN[Math.floor(((hour + 1) % 24) / 2)]}时`,
    dark: darkness(hour),
  }
}
