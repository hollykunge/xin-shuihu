// 经营的底子：四季的起落、房屋的养护、好汉的月例、扩建、民心、记事。
// 只依赖数值表和历法，不依赖 camp.ts，camp.ts 结算产出时从这里取数。
import { calendar, DAY_SECONDS, MONTH_DAYS } from './calendar'
import { BUILDINGS, ESTATE, HEROES, UPGRADES } from './data'
import type { BuildingId, GameState, Hero, Res, ResId } from './types'

/** 现实里多少秒是游戏里的一个月 */
export const MONTH_SECONDS = MONTH_DAYS * DAY_SECONDS

// ---------- 四季 ----------

/** 眼下这一季的收成和用度 */
export const seasonFx = (s: Pick<GameState, 'time'>) => ESTATE.season[calendar(s.time).season]

// ---------- 扩建 ----------

/** 这种房屋扩建到了几级（没扩建过是 1 级） */
export const level = (s: Pick<GameState, 'levels'>, id: BuildingId): number => s.levels?.[id] ?? 1

/** 这种房屋能不能扩建：表里有，而且该盖的几座都盖齐了 */
export const upgradable = (s: GameState, id: BuildingId): boolean => !!UPGRADES[id] && s.buildings[id] >= BUILDINGS[id].max

/** 再扩建一级要多少；不能扩建的是 null */
export function upgradeCost(s: GameState, id: BuildingId): Res | null {
  const u = UPGRADES[id]
  if (!u) return null
  const k = Math.pow(ESTATE.growth, level(s, id) - 1)
  const out: Res = {}
  for (const r of Object.keys(u.cost) as ResId[]) out[r] = Math.ceil((u.cost[r] ?? 0) * k)
  return out
}

// ---------- 养护 ----------

/** 一座这种房屋每天要修缮的木材：造价各样加起来的一个零头，扩建过的再乘等级 */
export function upkeepOf(s: Pick<GameState, 'levels'>, id: BuildingId): number {
  const c = BUILDINGS[id].cost
  const total = (Object.keys(c) as ResId[]).reduce((n, k) => n + (c[k] ?? 0), 0)
  return total * ESTATE.upkeep * level(s, id)
}

/** 全寨的房屋每天要修缮的木材 */
export function upkeepPerDay(s: GameState): number {
  return (Object.keys(s.buildings) as BuildingId[]).reduce((n, id) => n + s.buildings[id] * upkeepOf(s, id), 0)
}

/** 每秒要用掉的木材：修缮，冬天再加上烧的柴 */
export function woodUse(s: GameState): number {
  const cold = calendar(s.time).season === 'winter' ? s.population * ESTATE.firewood : 0
  return upkeepPerDay(s) / DAY_SECONDS + cold
}

// ---------- 月例 ----------

/** 这位好汉每月的月例（钱帛）：名头越大、名位越高，要得越多 */
export function wage(h: Pick<Hero, 'who' | 'realm'>): number {
  const fame = HEROES.find((d) => d.id === h.who)?.fame ?? 10
  const w = ESTATE.wage
  return Math.round((w.base + fame * w.perFame) * (1 + w.perRealm * h.realm))
}

/** 全寨好汉每月的月例。回乡不在山上的不发 */
export function wagesPerMonth(s: GameState): number {
  return s.heroes.reduce((n, h) => n + (h.away ? 0 : wage(h)), 0)
}

// ---------- 民心 ----------

/** 民心涨落（n 为负就是落），封在 0~100 */
export function addGoodwill(s: GameState, n: number) {
  s.goodwill = Math.min(100, Math.max(0, (s.goodwill ?? ESTATE.goodwill.start) + n))
}

/** 民心让流民来得快多少：开局那个数是一倍，到 100 快七成，到 0 慢三成 */
export const goodwillArrival = (s: GameState) => 1 + ((s.goodwill ?? ESTATE.goodwill.start) - ESTATE.goodwill.start) * ESTATE.goodwill.arrival

/** 民心说成人话 */
export function goodwillWord(n: number): string {
  return n >= 70 ? '乡里拥戴' : n >= 45 ? '乡里亲近' : n >= 20 ? '乡里观望' : '乡里怨恨'
}

// ---------- 记事 ----------

/** 记下一件要紧的事：往后哪一幕要应验，就来查这里 */
export function note(s: GameState, key: string, v: string, text: string) {
  s.deeds ??= {}
  s.deeds[key] = { v, t: s.time, text }
}

/** 这件事当初是怎么办的；没办过是 undefined */
export const deed = (s: GameState, key: string): string | undefined => s.deeds?.[key]?.v

/** 记下的事，按先后 */
export const deedList = (s: GameState) => Object.entries(s.deeds ?? {}).sort((a, b) => a[1].t - b[1].t)
