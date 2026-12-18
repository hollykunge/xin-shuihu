// 游戏里的时辰与季节：只由存档里流逝的秒数推出来，不另存状态。
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

/** 游戏里一昼夜有多少秒（现实时间） */
export const DAY_SECONDS = 240
/** 一季有多少天：三个月，每月三十天。一年是现实里的一整天 */
export const SEASON_DAYS = 90
/** 一个月有多少天 */
export const MONTH_DAYS = 30
/** 开局是秋天（七月初一）的辰时，上午八点；之后冬、春、夏依次轮转。林冲雪夜上山，正赶上头一个冬天 */
const START_HOUR = 8
const START_SEASON = 2

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const SEASON_NAME: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
/** 开局是政和五年（1115），每到开春过一年 */
const START_YEAR = 1115
/** 年号与改元的那一年。重和只用了两个多月，并进政和八年与宣和元年 */
const ERAS: [number, string][] = [
  [1111, '政和'], [1119, '宣和'], [1126, '靖康'], [1127, '建炎'], [1131, '绍兴'],
  [1163, '隆兴'], [1165, '乾道'], [1174, '淳熙'], [1190, '绍熙'], [1195, '庆元'],
]
const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']

function chineseNumber(n: number): string {
  if (n < 10) return NUM[n]
  const tens = Math.floor(n / 10)
  return `${tens > 1 ? NUM[tens] : ''}十${NUM[n % 10]}`
}

/** 公元年写成年号纪年，如 1115 → "政和五年"、1119 → "宣和元年" */
export function eraYear(year: number): string {
  const [from, name] = ERAS.findLast(([start]) => start <= year) ?? ERAS[0]
  const n = year - from + 1
  return `${name}${n === 1 ? '元' : chineseNumber(n)}年`
}

/** 月份的叫法：十一月叫冬月，十二月叫腊月 */
const MONTH_NAME = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月']

/** 一个月里的第几天，写成"初一""十五""廿三" */
export function dayName(d: number): string {
  if (d <= 10) return `初${d === 10 ? '十' : NUM[d]}`
  if (d < 20) return `十${NUM[d - 10]}`
  if (d === 20) return '二十'
  if (d < 30) return `廿${NUM[d - 20]}`
  return '三十'
}

/** 季节连着月份写，如"秋七月""冬腊月"；冬月本身带着冬字，不再叠一个 */
export function monthLabel(c: Pick<Calendar, 'season' | 'monthName'>): string {
  return c.monthName === '冬月' ? c.monthName : `${SEASON_NAME[c.season]}${c.monthName}`
}

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

export interface Calendar {
  /** 从开局算起第几天（从 0 起） */
  day: number
  /** 一天里的钟点，0~24 */
  hour: number
  season: Season
  /** 年号纪年，如"政和五年" */
  year: string
  /** 这一季的第几天（从 1 起） */
  seasonDay: number
  /** 第几个月，1~12：正月、二月、三月是春天 */
  month: number
  /** 月份的叫法，如"七月""腊月" */
  monthName: string
  /** 这个月的第几天（从 1 起） */
  monthDay: number
  /** 离这一季过完还有多少秒（现实时间） */
  seasonLeft: number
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
  const seasons = Math.floor(day / SEASON_DAYS) + START_SEASON
  const seasonDay = (day % SEASON_DAYS) + 1
  const month = (seasons % 4) * 3 + Math.floor((seasonDay - 1) / MONTH_DAYS) + 1
  return {
    day,
    hour,
    season: SEASONS[seasons % 4],
    year: eraYear(START_YEAR + Math.floor(seasons / 4)),
    seasonDay,
    month,
    monthName: MONTH_NAME[month - 1],
    monthDay: ((seasonDay - 1) % MONTH_DAYS) + 1,
    seasonLeft: ((Math.floor(day / SEASON_DAYS) + 1) * SEASON_DAYS - days) * DAY_SECONDS,
    shichen: `${SHICHEN[Math.floor(((hour + 1) % 24) / 2)]}时`,
    dark: darkness(hour),
  }
}
