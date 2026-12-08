// 自动通关机器人：按一套固定的"普通玩家"策略从零玩到通关，用来验证整体节奏。
// 它只调用和界面相同的核心函数，不作弊改数值（寻路时会无视迷雾）。
import { simulateBattle } from './battle'
import {
  breakthrough, build, canBreakthrough, canBuild, canEquip, canForge, cookRation, equip, forge, gatherWood, heroSkill,
  heroStats, lightLamp, newGame, party, recruit, tick,
} from './camp'
import { BALANCE, BUILDINGS, CLASSES, ITEMS, ITEM_ORDER, JOB_ORDER, MAPS, MAP_ORDER, MONSTERS } from './data'
import { findStart, key, mapUnlocked, move, returnHome, startExpedition, tileAt } from './explore'
import { makeRng } from './rng'
import type { BuildingId, ClassId, GameState, JobId, MapDef, Slot } from './types'

export interface BotReport {
  /** 各里程碑达成时的游戏内秒数 */
  milestones: Record<string, number>
  expeditions: number
  wipes: number
  seconds: number
  finished: boolean
  state: GameState
}

const STEP_SECONDS = 1.5
const BATTLE_SECONDS = 10

const BUILD_PLAN: [BuildingId, number][] = [
  ['hut', 1], ['field', 1], ['lumber', 1], ['hut', 3], ['kitchen', 1], ['mine', 1], ['hut', 4],
  ['array', 1], ['hut', 5], ['hall', 1], ['forge', 1], ['gate', 1], ['hut', 7], ['hut', 9], ['hut', 12],
]
const JOB_WEIGHT: Record<JobId, number> = { farmer: 3, woodcutter: 2, miner: 2, gatherer: 3 }
const RECRUIT_PLAN: ClassId[] = ['sword', 'body', 'pill', 'talisman']

/** 用当前队伍满血状态估算对某个编队的胜率 */
export function estimate(s: GameState, group: string[], n = 12): number {
  const allies = party(s).map((h) => ({ name: h.name, row: CLASSES[h.cls].row, stats: heroStats(h), skill: heroSkill(h) }))
  if (!allies.length) return 0
  const foes = group.map((id) => ({ name: id, row: 'front' as const, stats: MONSTERS[id].stats, skill: MONSTERS[id].skill }))
  let wins = 0
  for (let i = 0; i < n; i++) if (simulateBattle(allies, foes, makeRng(1000 + i)).win) wins++
  return wins / n
}

function assignWorkers(s: GameState) {
  const jobs = JOB_ORDER.filter((j) => s.buildings[BUILDINGS[{ farmer: 'field', woodcutter: 'lumber', miner: 'mine', gatherer: 'array' }[j] as BuildingId].id] > 0)
  if (!jobs.length) return
  const total = jobs.reduce((n, j) => n + JOB_WEIGHT[j], 0)
  let left = s.population
  for (const j of JOB_ORDER) s.jobs[j] = 0
  for (const j of jobs) {
    s.jobs[j] = Math.floor((s.population * JOB_WEIGHT[j]) / total)
    left -= s.jobs[j]
  }
  for (let i = 0; left > 0; i++, left--) s.jobs[jobs[i % jobs.length]]++
}

function gearUp(s: GameState) {
  for (const h of party(s)) {
    for (const slot of ['weapon', 'armor'] as Slot[]) {
      const tiers = ITEM_ORDER.filter((id) => ITEMS[id].slot === slot)
      const have = h[slot] ? tiers.indexOf(h[slot]!) : -1
      for (let t = tiers.length - 1; t > have; t--) {
        if (canEquip(h, tiers[t]) && canForge(s, tiers[t])) {
          forge(s, tiers[t])
          equip(s, h.id, slot, tiers[t])
          break
        }
      }
    }
  }
}

function path(map: MapDef, from: { x: number; y: number }, to: { x: number; y: number }, blocked: (x: number, y: number) => boolean): [number, number][] | null {
  const prev = new Map<string, string>()
  const queue = [from]
  const seen = new Set([key(from.x, from.y)])
  while (queue.length) {
    const c = queue.shift()!
    if (c.x === to.x && c.y === to.y) {
      const steps: [number, number][] = []
      let k = key(c.x, c.y)
      while (prev.has(k)) {
        const p = prev.get(k)!
        const [cx, cy] = k.split(',').map(Number)
        const [px, py] = p.split(',').map(Number)
        steps.unshift([cx - px, cy - py])
        k = p
      }
      return steps
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx
      const y = c.y + dy
      const k = key(x, y)
      if (seen.has(k) || tileAt(map, x, y) === '#') continue
      if (blocked(x, y) && !(x === to.x && y === to.y)) continue
      seen.add(k)
      prev.set(k, key(c.x, c.y))
      queue.push({ x, y })
    }
  }
  return null
}

/** 跑一趟出征，返回耗时（秒）和是否全灭 */
function runExpedition(s: GameState, mapId: string, ration: number): { seconds: number; wiped: boolean } {
  const map = MAPS[mapId]
  const start = findStart(map)
  startExpedition(s, mapId, ration)
  let seconds = 0
  const odds = new Map<string, number>()
  const oddsOf = (ch: string) => {
    if (!odds.has(ch)) odds.set(ch, estimate(s, map.legend[ch]))
    return odds.get(ch)!
  }
  const walk = (steps: [number, number][]): boolean => {
    for (const [dx, dy] of steps) {
      const r = move(s, dx, dy)
      seconds += STEP_SECONDS + (r.battle ? BATTLE_SECONDS : 0)
      if (r.wiped) return false
    }
    return true
  }

  for (;;) {
    const e = s.expedition!
    const team = party(s)
    const hpRatio = team.reduce((n, h) => n + h.hp, 0) / team.reduce((n, h) => n + heroStats(h).hp, 0)
    const uncleared = (x: number, y: number) => !e.cleared[key(x, y)]
    // 打不过的怪和首领当作墙绕开
    const blocked = (x: number, y: number) => {
      const ch = tileAt(map, x, y)
      return uncleared(x, y) && !!map.legend[ch] && (ch === map.boss || oddsOf(ch) < 0.85)
    }
    let best: [number, number][] | null = null
    let bossPath: [number, number][] | null = null
    map.grid.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#' || ch === '.' || ch === 'S' || !uncleared(x, y)) return
      if (ch === 'h' && hpRatio > 0.6) return
      if (map.legend[ch] && hpRatio < 0.5) return
      const p = path(map, e, { x, y }, blocked)
      if (!p) return
      if (ch === map.boss) {
        if (oddsOf(ch) >= 0.8 && hpRatio > 0.75) bossPath = p
        return
      }
      if (blocked(x, y)) return
      if (!best || p.length < best.length) best = p
    }))
    // 首领没打过且有把握时，趁状态好直奔首领；否则先清小怪
    const target: [number, number][] | null = (!s.mapsCleared[mapId] && bossPath) || best || bossPath
    if (!target) break
    const steps: [number, number][] = target
    const end = steps.reduce((c, [dx, dy]) => ({ x: c.x + dx, y: c.y + dy }), { x: e.x, y: e.y })
    const back = path(map, end, start, blocked)
    if (!back || steps.length + back.length > e.ration) break
    if (!walk(steps)) return { seconds, wiped: true }
  }

  const e = s.expedition!
  const home = path(map, e, start, (x, y) => !e.cleared[key(x, y)] && !!map.legend[tileAt(map, x, y)])
  if (home && !walk(home)) return { seconds, wiped: true }
  returnHome(s)
  return { seconds, wiped: false }
}

export function runBot(seed: number, maxSeconds: number): BotReport {
  const s = newGame(seed)
  const milestones: Record<string, number> = {}
  const mark = (name: string) => (milestones[name] ??= Math.round(s.time))
  let elapsed = 0
  let expeditions = 0
  let wipes = 0
  const lastMap = MAP_ORDER[MAP_ORDER.length - 1]

  while (elapsed < maxSeconds && !s.mapsCleared[lastMap]) {
    elapsed++
    tick(s, 1)
    if (!s.lampLit) {
      gatherWood(s)
      if (lightLamp(s)) mark('点灯')
      // 点灯前游戏时间不走，这里手动计时
      if (!s.lampLit) s.time++
      continue
    }
    if (s.jobs.woodcutter < 2) gatherWood(s)

    const next = BUILD_PLAN.find(([id, n]) => s.buildings[id] < n)
    if (next && canBuild(s, next[0]) && build(s, next[0])) {
      if (next[0] === 'hall') mark('传功堂')
      if (next[0] === 'gate') mark('山门')
    }
    assignWorkers(s)

    if (s.buildings.hall > 0 && s.heroes.length < RECRUIT_PLAN.length) {
      if (recruit(s, RECRUIT_PLAN[s.heroes.length])) mark(`第${s.heroes.length}名弟子`)
    }
    if (s.buildings.gate < 1 || s.heroes.length < RECRUIT_PLAN.length) continue

    for (const h of s.heroes) if (canBreakthrough(s, h) && breakthrough(s, h.id)) mark(`首次突破至境界${h.realm}`)
    gearUp(s)
    if (s.res.ration < BALANCE.maxRation && s.res.grain > 100) {
      cookRation(s, Math.min(BALANCE.maxRation - Math.floor(s.res.ration), Math.floor((s.res.grain - 60) / BALANCE.grainPerRation)))
    }
    if (s.res.ration < 30) continue

    // 选最深的、至少能稳赢其中一组小怪的地图
    const mapId = [...MAP_ORDER].reverse().find((id) => {
      const m = MAPS[id]
      return mapUnlocked(s, id) && Object.keys(m.legend).some((ch) => ch !== m.boss && estimate(s, m.legend[ch]) >= 0.85)
    })
    if (!mapId) continue
    const r = runExpedition(s, mapId, Math.min(BALANCE.maxRation, Math.floor(s.res.ration)))
    expeditions++
    if (r.wiped) wipes++
    tick(s, r.seconds)
    elapsed += r.seconds
    for (const id of MAP_ORDER) if (s.mapsCleared[id]) mark(`打通${MAPS[id].name}`)
  }

  return { milestones, expeditions, wipes, seconds: Math.round(s.time), finished: !!s.mapsCleared[lastMap], state: s }
}
